/* ==========================================================
   Views 3：判断题 / 选择题
   两者都是「一页一题」翻页式
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS, Store, toast } = window.U;

  const LVL = { 1: "入门", 2: "进阶", 3: "挑战" };
  const Q = { kind: "judge", filter: "all", focus: "", lastFocus: "", i: null, show: [], timer: null, jump: "" };

  /* ---------------- 存储 ---------------- */
  function getRecords() { return Store.get("quiz", {}); }

  function saveRecord(id, ans, ok) {
    const all = getRecords();
    all[id] = { ans: ans, ok: ok, ts: Date.now() };
    Store.set("quiz", all);

    const done = Store.get("done", {});
    if (ok) {
      done[id] = Date.now();
      Store.set("done", done);
      const wrong = Store.get("wrong", {});
      if (wrong[id]) {
        wrong[id].mastered = true;
        Store.set("wrong", wrong);
      }
    } else {
      const list = Q.kind === "judge" ? JUDGES : CHOICES;
      const q = list.find((x) => x.id === id);
      const wrong = Store.get("wrong", {});
      const prev = wrong[id] || { count: 0 };
      wrong[id] = {
        count: (prev.count || 0) + 1,
        ts: Date.now(),
        code: q && q.code ? q.code : "",
        reason: (q ? stripHtml(q.why) : "回答错误").slice(0, 220),
        mastered: false,
        kind: Q.kind,
        title: q ? stripHtml(q.q).slice(0, 46) : id,
        score: 0
      };
      Store.set("wrong", wrong);
      window.App.updateBadge();
    }
  }

  function stripHtml(s) {
    return String(s || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  }

  /* ---------------- 列表 ---------------- */
  function listOf(kind) {
    return kind === "judge" ? JUDGES : CHOICES;
  }

  function filtered(kind, rec) {
    const list = listOf(kind);
    if (Q.filter === "undone") return list.filter((q) => !rec[q.id]);
    if (Q.filter === "wrong") return list.filter((q) => rec[q.id] && !rec[q.id].ok);
    return list;
  }

  function quiz(kind, focus) {
    if (Q.kind !== kind) { Q.i = null; Q.filter = "all"; }
    Q.kind = kind;
    Q.focus = focus || "";
    /* 每次点开模块都重新定位到「第一道还没答的题」，而不是停在页首或上次看的那道 */
    Q.i = null;

    const list = listOf(kind);
    const rec = getRecords();
    const right = list.filter((q) => rec[q.id] && rec[q.id].ok).length;
    const wrong = list.filter((q) => rec[q.id] && !rec[q.id].ok).length;
    const undone = list.length - right - wrong;
    const pct = list.length ? Math.round((right / list.length) * 100) : 0;

    const isJudge = kind === "judge";
    const title = isJudge ? "判断题" : "选择题";

    const show = filtered(kind, rec);
    Q.show = show;

    const stats = statsHTML(right, wrong, undone, pct);

    const filters = '<div class="filter-row" style="align-items:center">'
      + fchip("all", "全部 " + list.length)
      + fchip("undone", "未做 " + undone)
      + fchip("wrong", "答错 " + wrong)
      + '<span style="flex:1"></span>'
      + '<button class="btn btn-sm" id="btn-quiz-ask-ai" title="截取整页让 AI 解答当前题目">' + ICONS.ai + " 问 AI</button>"
      + '<button class="btn btn-sm btn-ghost" id="btn-quiz-reset">重做本组</button>'
      + "</div>";

    const body = pagerHTML(rec);

    return '<div class="page">'
      + '<h1 class="page-title">' + title + "</h1>"
      + '<p class="page-sub">' + (isJudge
        ? JUDGES.length + " 道判断，专挑那些「看着对、其实错」的说法。一页一题，选完立刻批改并给解析，答对会自动翻到下一题。"
        : CHOICES.length + " 道单选，一页一题。选完立刻批改并给解析，答对会自动翻到下一题。")
      + "</p>"
      + '<div id="quiz-stats">' + stats + "</div>"
      + filters
      + body
      + "</div>";
  }

  function statsHTML(right, wrong, undone, pct) {
    return '<div class="quiz-stat">'
      + '<div class="stat"><b style="color:var(--ok)">' + right + "</b><span>答对</span></div>"
      + '<div class="stat"><b style="color:var(--bad)">' + wrong + "</b><span>答错</span></div>"
      + '<div class="stat"><b style="color:var(--muted)">' + undone + "</b><span>未做</span></div>"
      + '<div class="stat" style="flex:1"><b style="color:var(--brand)">' + pct + '%</b><span>正确率</span>'
      + '<div class="bar" style="margin-top:8px"><i style="width:' + pct + '%"></i></div></div>'
      + "</div>";
  }

  /* 作答后即时刷新顶部统计卡 */
  function updateStats() {
    const host = document.getElementById("quiz-stats");
    if (!host) return;
    const list = listOf(Q.kind);
    const rec = getRecords();
    const right = list.filter((q) => rec[q.id] && rec[q.id].ok).length;
    const wrong = list.filter((q) => rec[q.id] && !rec[q.id].ok).length;
    const undone = list.length - right - wrong;
    const pct = list.length ? Math.round((right / list.length) * 100) : 0;
    host.innerHTML = statsHTML(right, wrong, undone, pct);
  }

  function emptyHTML() {
    return '<div class="empty"><div class="ico">' + ICONS.check + "</div><h3>这个分类下没有题目</h3><p>换个筛选条件试试。</p></div>";
  }

  /* ---------------- 翻页（判断题 / 选择题共用） ---------------- */
  /* 落点：focus（错题本带进来）→ 第一道没答的 → 第一道答错的 → 第 1 题 */
  function startIndex(show, rec) {
    if (Q.jump) {
      const ji = show.findIndex((q) => q.id === Q.jump);
      Q.jump = "";
      if (ji >= 0) return ji;
    }
    if (Q.focus) {
      const fi = show.findIndex((q) => q.id === Q.focus);
      if (fi >= 0) return fi;
    }
    const undone = show.findIndex((q) => !rec[q.id]);
    if (undone >= 0) return undone;
    const bad = show.findIndex((q) => rec[q.id] && !rec[q.id].ok);
    return bad >= 0 ? bad : 0;
  }

  /* 顶部题号的状态：ok 答对 / bad 答错 / dim 被当前筛选隐藏 */
  function navState(show, rec) {
    const inShow = {};
    show.forEach((q) => { inShow[q.id] = 1; });
    return (q) => {
      const r = rec[q.id];
      return (r ? (r.ok ? "ok" : "bad") : "") + (inShow[q.id] ? "" : " dim");
    };
  }

  function origNoOf(q) {
    return listOf(Q.kind).findIndex((x) => x.id === q.id) + 1;
  }

  function pagerHTML(rec) {
    const show = Q.show;
    if (!show.length) return emptyHTML();
    if (Q.i == null || Q.i >= show.length) Q.i = startIndex(show, rec);

    const i = Q.i;
    const q = show[i];
    const all = listOf(Q.kind);
    const no = origNoOf(q);

    return '<div class="quiz-pager" id="quiz-pager">'
      + window.U.qnavHTML(all, q.id, navState(show, rec), "qnav")
      + '<div class="pager-head">'
      + '<span class="pager-pos">第 <b>' + no + "</b> / " + all.length + " 题</span>"
      + '<div class="pager-bar"><i style="width:' + Math.round((no / all.length) * 100) + '%"></i></div>'
      + "</div>"
      + '<div class="quiz-stage" id="quiz-stage">' + cardOf(Q.kind, q, rec[q.id], no) + "</div>"
      + '<div class="pager-foot">'
      + '<button class="btn" id="btn-q-prev"' + (i === 0 ? " disabled" : "") + ">" + ICONS.arrowL + " 上一题</button>"
      + '<span class="pager-hint" id="pager-hint">' + (rec[q.id] ? (rec[q.id].ok ? "这题已经答对了" : "这题答错过，再看看解析") : "答完自动翻到下一题") + "</span>"
      + '<button class="btn btn-primary" id="btn-q-next">' + (i === show.length - 1 ? "完成本组" : "下一题 " + ICONS.arrow) + "</button>"
      + "</div></div>";
  }

  function renderStage(dir) {
    const show = Q.show;
    const stage = document.getElementById("quiz-stage");
    const pager = document.getElementById("quiz-pager");
    if (!stage || !pager || !show.length) return;

    clearTimer();
    if (Q.i >= show.length) Q.i = show.length - 1;
    if (Q.i < 0) Q.i = 0;

    const i = Q.i;
    const q = show[i];
    const rec = getRecords();
    const all = listOf(Q.kind);
    const no = origNoOf(q);
    stage.innerHTML = cardOf(Q.kind, q, rec[q.id], no);
    stage.classList.remove("slide-l", "slide-r");
    void stage.offsetWidth;
    stage.classList.add(dir === "back" ? "slide-r" : "slide-l");

    pager.querySelector(".pager-pos").innerHTML = "第 <b>" + no + "</b> / " + all.length + " 题";
    const bar = pager.querySelector(".pager-bar i");
    if (bar) bar.style.width = Math.round((no / all.length) * 100) + "%";

    const prev = document.getElementById("btn-q-prev");
    const next = document.getElementById("btn-q-next");
    if (prev) prev.disabled = i === 0;
    if (next) {
      next.innerHTML = i === show.length - 1 ? "完成本组" : "下一题 " + ICONS.arrow;
      next.classList.remove("pulse");
    }
    const hint = document.getElementById("pager-hint");
    if (hint) {
      hint.className = "pager-hint";
      hint.innerHTML = rec[q.id] ? (rec[q.id].ok ? "这题已经答对了" : "这题答错过，再看看解析") : "答完自动翻到下一题";
    }

    syncNav();
    scrollPager();
  }

  function syncNav() {
    const q = Q.show[Q.i];
    if (!q) return;
    window.U.qnavSync("qnav", listOf(Q.kind), q.id, navState(Q.show, getRecords()));
  }

  /* #view 才是滚动容器（window 不滚）；把题干顶到题号条正下方 */
  function scrollPager() {
    const view = document.getElementById("view");
    const pager = document.getElementById("quiz-pager");
    if (!view || !pager) return;
    const wrap = document.querySelector(".qnav-wrap");
    const pad = (wrap ? wrap.offsetHeight : 46) + 6;
    const vr = view.getBoundingClientRect();
    const pr = pager.getBoundingClientRect();
    const target = Math.max(0, view.scrollTop + (pr.top - vr.top) - pad);
    if (Math.abs(view.scrollTop - target) > 40) view.scrollTo({ top: target, behavior: "smooth" });
  }

  /* 点顶部题号跳题；被筛选隐藏的题会先切回「全部」 */
  function jumpTo(allIdx) {
    const all = listOf(Q.kind);
    const target = all[allIdx];
    if (!target) return;
    clearTimer();
    Q.focus = "";
    const si = Q.show.findIndex((x) => x.id === target.id);
    if (si < 0) {
      Q.filter = "all";
      Q.i = null;
      Q.jump = target.id;
      window.App.rerender();
      return;
    }
    if (si === Q.i) return;
    const dir = si < Q.i ? "back" : "next";
    Q.i = si;
    renderStage(dir);
  }

  function goNext() {
    if (!document.getElementById("quiz-stage")) { clearTimer(); return; }
    if (!Q.show.length) return;
    if (Q.i >= Q.show.length - 1) {
      clearTimer();
      const rec = getRecords();
      const right = Q.show.filter((q) => rec[q.id] && rec[q.id].ok).length;
      const wrong = Q.show.filter((q) => rec[q.id] && !rec[q.id].ok).length;
      toast("本组已到最后：答对 " + right + "，答错 " + wrong + "，还剩 " + (Q.show.length - right - wrong) + " 道未做", "ok");
      return;
    }
    Q.i += 1;
    renderStage("next");
  }

  function goPrev() {
    if (!document.getElementById("quiz-stage")) { clearTimer(); return; }
    if (Q.i <= 0) return;
    Q.i -= 1;
    renderStage("back");
  }

  function clearTimer() {
    if (Q.timer) { clearTimeout(Q.timer); Q.timer = null; }
  }

  /* 答对后自动翻页；期间有倒计时提示，可点一下留在本题 */
  function scheduleNext(fromCardId) {
    clearTimer();
    const hint = document.getElementById("pager-hint");
    if (!hint) return;
    let left = 2;
    hint.className = "pager-hint auto";
    hint.innerHTML = "答对了，" + left + " 秒后进入下一题 · <button class=\"linklike\" id=\"pager-stay\">留在这题</button>";
    const tick = () => {
      const el = document.getElementById("pager-hint");
      if (!el) return;
      left -= 1;
      if (left <= 0) {
        clearTimer();
        goNext();
        return;
      }
      el.innerHTML = "答对了，" + left + " 秒后进入下一题 · <button class=\"linklike\" id=\"pager-stay\">留在这题</button>";
      Q.timer = setTimeout(tick, 1000);
    };
    Q.timer = setTimeout(tick, 1000);
  }

  function fchip(key, label) {
    return '<button class="fchip ' + (key === Q.filter ? "active" : "") + '" data-qf="' + key + '">' + esc(label) + "</button>";
  }

  function cardOf(kind, q, st, no) {
    return kind === "judge" ? judgeCard(q, st, no) : choiceCard(q, st, no);
  }

  function judgeCard(q, st, no) {
    const answered = st && typeof st.ans === "boolean";
    const ok = answered && st.ok;
    const cls = answered ? (ok ? " answered ok" : " answered bad") : "";
    const chosen = answered ? (st.ans ? "t" : "f") : "";

    return '<div class="quiz-card' + cls + '" data-qid="' + q.id + '">'
      + '<div class="quiz-top">'
      + '<span class="quiz-idx">' + String(no).padStart(2, "0") + "</span>"
      + '<span class="lvl ' + q.level + '">' + LVL[q.level] + "</span>"
      + q.tags.map((t) => '<span class="chip">' + esc(t) + "</span>").join("")
      + '<span style="flex:1"></span>'
      + (answered ? '<span class="quiz-verdict ' + (ok ? "ok" : "bad") + '">' + (ok ? "答对了" : "答错了") + "</span>" : "")
      + "</div>"
      + '<p class="quiz-q">' + q.q + "</p>"
      + '<div class="qz-judge">'
      + '<button class="qz-btn ' + (chosen === "t" ? "picked right" : "") + (answered ? " locked" : "") + '" data-jans="1">'
      + ICONS.check + " 正确</button>"
      + '<button class="qz-btn ' + (chosen === "f" ? "picked wrong" : "") + (answered ? " locked" : "") + '" data-jans="0">'
      + ICONS.x + " 错误</button>"
      + "</div>"
      + explainHTML(q, st, answered)
      + "</div>";
  }

  function choiceCard(q, st, no) {
    const answered = st && typeof st.ans === "number";
    const ok = answered && st.ok;
    const cls = answered ? (ok ? " answered ok" : " answered bad") : "";

    return '<div class="quiz-card' + cls + '" data-qid="' + q.id + '">'
      + '<div class="quiz-top">'
      + '<span class="quiz-idx">' + String(no).padStart(2, "0") + "</span>"
      + '<span class="lvl ' + q.level + '">' + LVL[q.level] + "</span>"
      + q.tags.map((t) => '<span class="chip">' + esc(t) + "</span>").join("")
      + '<span style="flex:1"></span>'
      + (answered ? '<span class="quiz-verdict ' + (ok ? "ok" : "bad") + '">' + (ok ? "答对了" : "答错了") + "</span>" : "")
      + "</div>"
      + '<p class="quiz-q">' + q.q + "</p>"
      + (q.code ? '<pre class="quiz-code"><code>' + window.U.highlight(q.code) + "</code></pre>" : "")
      + '<div class="qz-options">'
      + q.options.map((opt, oi) => {
        let c = "qz-opt";
        if (answered) {
          if (oi === q.answer) c += " correct";
          else if (oi === st.ans) c += " wrong";
          c += " locked";
        }
        return '<button class="' + c + '" data-opt="' + oi + '">'
          + '<span class="oi">' + "ABCD"[oi] + "</span>"
          + "<span>" + esc(opt) + "</span>"
          + "</button>";
      }).join("")
      + "</div>"
      + explainHTML(q, st, answered)
      + "</div>";
  }

  function explainHTML(q, st, answered) {
    if (!answered) {
      return '<div class="quiz-explain"><div class="qe-inner">'
        + '<div class="qe-title">' + ICONS.bulb + " 解析</div>"
        + "<div>" + q.why + "</div></div></div>";
    }
    const ok = st.ok;
    const correctText = q.answer === true ? "正确" : q.answer === false ? "错误" : ("ABCD"[q.answer] + ". " + esc(q.options[q.answer]));
    return '<div class="quiz-explain show"><div class="qe-inner">'
      + '<div class="qe-title">' + (ok ? ICONS.check + " 回答正确" : ICONS.x + " 正确答案：" + correctText) + "</div>"
      + "<div>" + q.why + "</div>"
      + '<button class="linklike qe-ai" data-ask-ans>' + ICONS.ai + " 问 AI 讲讲这个答案</button>"
      + '</div><div class="ans-slot"></div></div>';
  }

  /* ---------------- 交互 ---------------- */
  function mountQuiz(root, kind, focus) {
    Q.kind = kind;
    if (Q.unbindKey) { Q.unbindKey(); Q.unbindKey = null; }
    /* 路由复用了同一个容器，重复挂载时必须先摘掉上一次的监听，否则一次点击会执行多次 */
    if (Q.root && Q.clickHandler) Q.root.removeEventListener("click", Q.clickHandler);

    const onClick = (e) => {
      if (e.target.closest("[data-ask-ans]")) { askAnswer(e); return; }
      const jb = e.target.closest("[data-qjump]");
      if (jb) { jumpTo(Number(jb.dataset.qjump)); return; }
      const fc = e.target.closest("[data-qf]");
      if (fc) {
        Q.filter = fc.dataset.qf;
        Q.i = null;
        window.App.rerender();
        return;
      }

      if (e.target.closest("#pager-stay")) {
        clearTimer();
        const hint = document.getElementById("pager-hint");
        if (hint) { hint.className = "pager-hint"; hint.textContent = "已留在本题，点「下一题」继续"; }
        return;
      }
      if (e.target.closest("#btn-q-next")) { goNext(); return; }
      if (e.target.closest("#btn-q-prev")) { goPrev(); return; }

      const card = e.target.closest(".quiz-card");
      if (!card) return;
      if (card.classList.contains("answered")) {
        if (e.target.closest(".qz-btn") || e.target.closest(".qz-opt")) {
          toast("这题已经答过了，点上方的「重做」按钮可以清空重来");
        }
        return;
      }

      const id = card.dataset.qid;
      const isJudge = kind === "judge";
      const btn = e.target.closest(isJudge ? "[data-jans]" : "[data-opt]");
      if (!btn) return;
      const ans = isJudge ? btn.dataset.jans === "1" : Number(btn.dataset.opt);
      const q = (isJudge ? JUDGES : CHOICES).find((x) => x.id === id);
      if (!q) return;
      answer(card, q, ans);
    };

    Q.root = root;
    Q.clickHandler = onClick;
    root.addEventListener("click", onClick);

    /* 键盘：← → 翻页 */
    const onKey = (e) => {
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.target && e.target.closest && e.target.closest("#ai-panel")) return;
      if (e.key === "ArrowRight") { e.preventDefault(); goNext(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); goPrev(); }
    };
    document.addEventListener("keydown", onKey);
    Q.unbindKey = () => document.removeEventListener("keydown", onKey);

    const reset = document.getElementById("btn-quiz-reset");
    if (reset) {
      reset.addEventListener("click", () => {
        const all = getRecords();
        listOf(kind).forEach((q) => delete all[q.id]);
        Store.set("quiz", all);
        Q.i = null;
        Q.focus = "";
        toast("已清空本模块的作答记录");
        window.App.rerender();
      });
    }

    const askBtn = document.getElementById("btn-quiz-ask-ai");
    if (askBtn) askBtn.addEventListener("click", () => {
      window.AIViews.askAboutPage(
        "我在做" + (kind === "judge" ? "判断题" : "选择题") + "，请结合截图里这道题和我的作答讲解。"
      );
    });

    if (focus) {
      const el = root.querySelector('.quiz-card[data-qid="' + focus + '"]');
      if (el) {
        requestAnimationFrame(() => {
          el.scrollIntoView({ block: "center", behavior: "smooth" });
          el.classList.add("focus");
          setTimeout(() => el.classList.remove("focus"), 2400);
        });
      }
    }
  }

  /* ---------------- 让 AI 讲答案 ---------------- */
  function askAnswer(e) {
    const card = e.target.closest(".quiz-card");
    if (!card) return;
    const id = card.dataset.qid;
    const isJudge = Q.kind === "judge";
    const q = (isJudge ? JUDGES : CHOICES).find((x) => x.id === id);
    const slot = card.querySelector(".ans-slot");
    if (!q || !slot) return;

    const rec = getRecords()[id] || {};
    const correct = q.answer === true ? "正确" : q.answer === false ? "错误"
      : ("ABCD"[q.answer] + ". " + stripHtml(q.options[q.answer]));
    let mine = "";
    if (typeof rec.ans === "boolean") mine = rec.ans ? "正确" : "错误";
    else if (typeof rec.ans === "number") mine = "ABCD"[rec.ans] + ". " + stripHtml(q.options[rec.ans]);

    /* 正在看答案讲解，别被自动翻页打断 */
    clearTimer();
    const hint = document.getElementById("pager-hint");
    if (hint) { hint.className = "pager-hint"; hint.textContent = "已留在本题，AI 正在讲这个答案"; }

    const box = card.querySelector(".quiz-explain");
    if (box) box.classList.add("has-ai");
    window.AIViews.explainAnswer(slot, {
      question: stripHtml(q.q) + (q.code ? "\n\n```python\n" + q.code + "\n```" : ""),
      requirements: q.options ? q.options.map((o, i) => "ABCD"[i] + ". " + o).join("\n") : "",
      userAnswer: mine,
      answer: correct,
      note: stripHtml(q.why)
    });
    slot.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  /* ---------------- 作答（判断题 / 选择题共用） ---------------- */
  function answer(card, q, ans) {
    if (!card || !card.parentNode) return;
    const ok = ans === q.answer;
    saveRecord(q.id, ans, ok);
    card.outerHTML = cardOf(Q.kind, q, { ans: ans, ok: ok }, origNoOf(q));
    window.App.updateBadge();
    window.App.refreshProgress();
    updateStats();
    syncNav();

    const next = document.getElementById("btn-q-next");
    const hint = document.getElementById("pager-hint");

    if (ok) {
      toast("答对了", "ok");
      if (next) next.classList.add("pulse");
      if (Q.i < Q.show.length - 1) {
        scheduleNext();
      } else if (hint) {
        hint.className = "pager-hint auto";
        hint.textContent = "答对了，这是本组最后一题";
      }
    } else {
      if (hint) {
        hint.className = "pager-hint bad";
        hint.textContent = "答错了，看完解析点「下一题」继续";
      }
      if (next) next.classList.add("pulse");
    }
  }

  window.Quiz = { quiz, mountQuiz, getRecords };
})();
