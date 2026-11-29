/* ==========================================================
   Views 2：练习（改错 / 编程）/ 错题本 / 搜索
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS, codeBlock, Store, toast } = window.U;

  const LVL = { 1: "入门", 2: "进阶", 3: "挑战" };

  /* =======================================================
     练习
     ======================================================= */
  const P = {
    kind: "fix",
    index: 0,
    idx: {},              /* 每个模块各自记住看到第几题 */
    cache: {},
    fillCache: {},
    editor: null,
    lastResults: {},
    root: null
  };

  const META = {
    fix: {
      title: "代码改错",
      sub: "下面每段代码都藏着一个真实的 Bug。你的任务不是重写，而是定位——读懂它想做什么，找出那一处不对的地方。"
    },
    code: {
      title: "动手编程",
      sub: "给定需求，从零写实现。代码会在你的浏览器里用真实的 Python 解释器运行，测试用例逐条告诉你结果。"
    },
    fill: {
      title: "代码补全",
      sub: "代码骨架已经给好，只有几个空需要你填。填完照样会真实运行——思路对了，一行也能看出功力。"
    }
  };

  /* 题号状态：ok 已完成 / bad 答错还没过 */
  function markOf(ex) {
    if (!ex) return "";
    const done = Store.get("done", {});
    if (done[ex.id]) return "ok";
    const wrong = Store.get("wrong", {});
    return wrong[ex.id] && !wrong[ex.id].mastered ? "bad" : "";
  }

  function syncNav() {
    const list = listOf(P.kind);
    const cur = list[P.index];
    if (cur) window.U.qnavSync("ex-qnav", list, cur.id, markOf);
  }

  /* #view 是滚动容器，跳题后把题目顶到题号条下方 */
  function scrollPager() {
    const view = document.getElementById("view");
    const pager = document.getElementById("ex-pager");
    if (!view || !pager) return;
    const wrap = document.querySelector(".qnav-wrap");
    const pad = (wrap ? wrap.offsetHeight : 46) + 6;
    const vr = view.getBoundingClientRect();
    const pr = pager.getBoundingClientRect();
    const target = Math.max(0, view.scrollTop + (pr.top - vr.top) - pad);
    if (Math.abs(view.scrollTop - target) > 40) view.scrollTo({ top: target, behavior: "smooth" });
  }

  function listOf(kind) {
    if (kind === "fix") return FIX_EXERCISES;
    if (kind === "fill") return FILL_EXERCISES;
    return CODE_EXERCISES;
  }

  function practice(kind, exId) {
    P.kind = kind;
    const list = listOf(kind);
    const done = Store.get("done", {});

    /* 点开模块先落到第一道还没完成的题，全部完成才从第 1 题回顾 */
    const firstUndone = list.findIndex((e) => !done[e.id]);
    P.index = firstUndone >= 0 ? firstUndone : 0;

    if (exId) {
      const idx = list.findIndex((e) => e.id === exId);
      if (idx >= 0) P.index = idx;
    }
    if (P.index >= list.length) P.index = 0;
    P.idx[kind] = P.index;

    const title = META[kind].title;
    const sub = META[kind].sub;
    const doneCount = list.filter((e) => done[e.id]).length;

    const progress = '<div class="mod-progress">'
      + "<span>已完成 <b style=\"color:var(--ink)\">" + doneCount + "</b> / " + list.length + "</span>"
      + '<div class="bar"><i style="width:' + Math.round((doneCount / list.length) * 100) + '%"></i></div>'
      + '<span id="engine-pill" class="engine-pill"><span class="led"></span><span class="txt">引擎待启动</span></span>'
      + "</div>";

    /* 三种题型统一：一页一题，答对自动翻页 */
    return '<div class="page">'
      + '<h1 class="page-title">' + title + "</h1>"
      + '<p class="page-sub">' + sub + "</p>"
      + progress
      + '<div class="ex-pager" id="ex-pager">'
      + window.U.qnavHTML(list, (list[P.index] || {}).id, markOf, "ex-qnav")
      + '<div class="pager-head">'
      + '<span class="pager-pos" id="ex-pager-pos"></span>'
      + '<div class="pager-bar"><i id="ex-pager-bar"></i></div>'
      + "</div>"
      + '<div class="ex-panel" id="ex-panel"></div>'
      + '<div class="pager-foot">'
      + '<button class="btn" id="btn-e-prev">' + ICONS.arrowL + " 上一题</button>"
      + '<span class="pager-hint" id="ex-pager-hint"></span>'
      + '<button class="btn btn-primary" id="btn-e-next">下一题 ' + ICONS.arrow + "</button>"
      + "</div></div></div>";
  }

  function mountPractice(root, kind, exId) {
    P.root = root;
    P.kind = kind;
    bindPager();
    renderPanel();
    updatePager();
    setExHint(fillHint());
    updateEnginePill();
    window.PyRunner.onStateChange = () => updateEnginePill();
    window.PyRunner.warmup();
  }

  /* 翻页按钮绑定在每次新建的节点上，天然不会重复；键盘监听挂在 document，需手动摘除 */
  let keyHandler = null;
  function bindPager() {
    const prev = document.getElementById("btn-e-prev");
    const next = document.getElementById("btn-e-next");
    if (prev) prev.addEventListener("click", () => { clearExTimer(); goEx(P.index - 1); });
    if (next) next.addEventListener("click", () => { clearExTimer(); goEx(P.index + 1); });

    const pager = document.getElementById("ex-pager");
    if (pager) pager.addEventListener("click", (e) => {
      const jb = e.target.closest("[data-qjump]");
      if (jb) { clearExTimer(); goEx(Number(jb.dataset.qjump)); return; }
      if (e.target.closest("#ex-stay")) {
        clearExTimer();
        setExHint("已留在本题，点「下一题」继续");
      }
    });

    if (keyHandler) document.removeEventListener("keydown", keyHandler);
    keyHandler = (e) => {
      if (!document.getElementById("ex-pager")) {
        document.removeEventListener("keydown", keyHandler);
        keyHandler = null;
        return;
      }
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowRight") { e.preventDefault(); clearExTimer(); goEx(P.index + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); clearExTimer(); goEx(P.index - 1); }
    };
    document.addEventListener("keydown", keyHandler);
  }

  /* ---------------- 补全题翻页 ---------------- */
  function clearExTimer() {
    if (P.nextTimer) { clearTimeout(P.nextTimer); P.nextTimer = null; }
  }

  function setExHint(html, cls) {
    const el = document.getElementById("ex-pager-hint");
    if (!el) return;
    el.className = "pager-hint" + (cls ? " " + cls : "");
    el.innerHTML = html;
  }

  function updatePager() {
    const list = listOf(P.kind);
    const done = Store.get("done", {});
    const pos = document.getElementById("ex-pager-pos");
    const bar = document.getElementById("ex-pager-bar");
    const prev = document.getElementById("btn-e-prev");
    const next = document.getElementById("btn-e-next");
    if (pos) {
      pos.innerHTML = "第 <b>" + (P.index + 1) + "</b> / " + list.length + " 题 · "
        + esc(list[P.index].title) + (done[list[P.index].id] ? ' <span class="pager-done">✓ 已完成</span>' : "");
    }
    if (bar) bar.style.width = Math.round(((P.index + 1) / list.length) * 100) + "%";
    if (prev) prev.disabled = P.index === 0;
    if (next) {
      next.innerHTML = P.index === list.length - 1 ? "已是最后一题" : "下一题 " + ICONS.arrow;
      next.disabled = P.index === list.length - 1;
      next.classList.remove("pulse");
    }
    syncNav();
  }

  function goEx(idx) {
    if (!document.getElementById("ex-pager")) { clearExTimer(); return; }
    const list = listOf(P.kind);
    if (idx < 0 || idx >= list.length) return;
    if (idx === P.index) return;
    clearExTimer();
    saveCache();
    P.index = idx;
    P.idx[P.kind] = idx;
    renderPanel();
    updatePager();
    setExHint(fillHint());
    scrollPager();
  }

  function fillHint() {
    return P.kind === "fill" ? "填完点「运行并批改」，回车也能直接运行" : "改完点「运行并批改」";
  }

  /* 通过后自动翻页，可点「留在这题」取消 */
  function scheduleExNext() {
    const list = listOf(P.kind);
    if (P.index >= list.length - 1) {
      setExHint("这是本模块最后一题，全部通过后可以回错题本复盘", "auto");
      return;
    }
    clearExTimer();
    let left = 2;
    const paint = () => setExHint(
      "答对了，" + left + " 秒后进入下一题 · <button class=\"linklike\" id=\"ex-stay\">留在这题</button>",
      "auto"
    );
    paint();
    const tick = () => {
      left -= 1;
      if (left <= 0) {
        clearExTimer();
        goEx(P.index + 1);
        setExHint(fillHint());
        return;
      }
      paint();
      P.nextTimer = setTimeout(tick, 1000);
    };
    P.nextTimer = setTimeout(tick, 1000);
  }

  function updateEnginePill() {
    const pill = document.getElementById("engine-pill");
    if (!pill) return;
    const st = window.PyRunner.state;
    pill.className = "engine-pill " + st;
    const txt = pill.querySelector(".txt");
    if (!txt) return;
    txt.textContent = st === "ready" ? "Python 引擎就绪"
      : st === "loading" ? "正在加载 Python 引擎…"
        : st === "error" ? "引擎不可用（检查网络）"
          : "引擎待启动";
  }

  function saveCache() {
    if (P.editor) P.cache[listOf(P.kind)[P.index].id] = P.editor.value;
  }

  function typeLabel(ex) {
    return ex.kind === "fix" ? "改错题" : ex.kind === "fill" ? "补全题" : "编程题";
  }

  function renderPanel() {
    const panel = document.getElementById("ex-panel");
    if (!panel) return;
    const ex = listOf(P.kind)[P.index];
    const isFill = P.kind === "fill";

    panel.innerHTML = '<div class="ex-head">'
      + '<div class="ex-meta">'
      + '<span class="lvl ' + ex.level + '">' + LVL[ex.level] + "</span>"
      + ex.tags.map((t) => '<span class="chip">' + esc(t) + "</span>").join("")
      + '<span class="chip blue">' + typeLabel(ex) + " " + (P.index + 1) + "/" + listOf(P.kind).length + "</span>"
      + "</div>"
      + "<h2>" + esc(ex.title) + "</h2>"
      + '<div class="req">' + ex.prompt + "<br><br><b>要求：</b>" + ex.require
      + '<div id="hint-slot"></div>'
      + "</div></div>"
      + (isFill ? '<div id="fill-host"></div>' : '<div id="editor-host"></div>')
      + '<div class="editor-actions">'
      + '<button class="btn btn-primary" id="btn-run">' + ICONS.play + " 运行并批改</button>"
      + '<button class="btn" id="btn-hint">' + ICONS.bulb + " 提示</button>"
      + '<button class="btn" id="btn-reset">' + ICONS.reset + " 重置</button>"
      + '<button class="btn" id="btn-snip">' + ICONS.search + " 代码速查</button>"
      + '<button class="btn" id="btn-explain" title="把当前代码丢进代码释义，逐行讲清楚">' + ICONS.doc + " 代码释义</button>"
      + '<button class="btn" id="btn-ask-ai" title="截取整页并让 AI 解答这一题">' + ICONS.ai + " 问 AI</button>"
      + '<span class="spacer"></span>'
      + '<span class="kbd-hint">' + (isFill ? "回车运行" : "Ctrl / ⌘ + Enter 运行") + "</span>"
      + '<button class="btn btn-ghost" id="btn-solution">查看参考答案</button>'
      + "</div>"
      + '<div id="result-host"></div>';

    if (isFill) {
      P.editor = null;
      mountFill(ex);
    } else {
      mountEditor(ex);
    }

    const prev = P.lastResults[ex.id];
    if (prev) renderResult(prev.result, prev.diag, ex, false);

    document.getElementById("btn-run").addEventListener("click", () => (isFill ? runFill() : run()));
    document.getElementById("btn-reset").addEventListener("click", () => {
      if (isFill) {
        P.fillCache[ex.id] = {};
        mountFill(ex);
      } else {
        P.editor.value = ex.starter;
        P.cache[ex.id] = ex.starter;
        P.editor.setMarkers({});
      }
      document.getElementById("result-host").innerHTML = "";
      toast(isFill ? "已清空所有空位" : "已恢复初始代码");
    });
    document.getElementById("btn-hint").addEventListener("click", () => {
      const slot = document.getElementById("hint-slot");
      slot.innerHTML = '<div style="margin-top:10px;padding:10px 13px;background:var(--warn-soft);border-radius:8px;font-size:13px;color:var(--ink-2)"><b style="color:var(--warn)">思路提示</b><br>' + esc(ex.hint || "先理清输入和输出的关系，再逐步实现。") + "</div>";
    });
    document.getElementById("btn-solution").addEventListener("click", () => {
      clearExTimer();
      setExHint("正在看参考答案，看完点「下一题」继续");
      showSolution(ex);
    });
    document.getElementById("btn-snip").addEventListener("click", () => {
      window.Snippets.openDrawer(isFill ? null : (code) => {
        if (P.editor) P.editor.insert(code);
      });
    });
    document.getElementById("btn-explain").addEventListener("click", () => {
      const code = isFill ? assemble(ex, P.fillCache[ex.id] || {}) : (P.editor ? P.editor.value : "");
      window.Explain.openWith(code, ex.title);
    });
    document.getElementById("btn-ask-ai").addEventListener("click", () => {
      const kindName = { fix: "改错题", code: "编程题", fill: "代码补全" }[ex.kind] || "练习题";
      window.AIViews.askAboutPage(
        "我在做" + kindName + "「" + ex.title + "」，请看截图里的题目区域，结合我的代码/填空和运行结果帮我解答。"
      );
    });
  }

  function mountEditor(ex) {
    const saved = P.cache[ex.id];
    const value = saved != null ? saved : ex.starter;
    P.editor = window.U.createEditor(document.getElementById("editor-host"), {
      value: value,
      minHeight: 240,
      onChange: (v) => { P.cache[ex.id] = v; },
      onRun: () => run()
    });
  }

  /* ---------------- 补全题 ---------------- */
  function fillCodeHTML(ex, vals) {
    const parts = ex.template.split(/_{4}(\d+)_{4}/);
    let out = "";
    parts.forEach((p, i) => {
      if (i % 2 === 0) {
        out += esc(p);
      } else {
        const v = vals[p] != null ? vals[p] : "";
        out += '<input class="fill-input" data-blank="' + p + '" value="' + esc(v)
          + '" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off">';
      }
    });
    return out;
  }

  function mountFill(ex) {
    const host = document.getElementById("fill-host");
    if (!host) return;
    const vals = P.fillCache[ex.id] || {};
    P.fillCache[ex.id] = vals;

    host.innerHTML = '<div class="fill-wrap">'
      + '<div class="fill-bar"><span class="fname">template.py</span>'
      + '<span class="fill-tip">直接点击横线位置填写，共 ' + ex.answers.length + " 处</span></div>"
      + '<pre class="fill-pre">' + fillCodeHTML(ex, vals) + "</pre>"
      + "</div>";

    host.querySelectorAll(".fill-input").forEach((inp) => {
      const n = inp.dataset.blank;
      const resize = () => {
        const w = Math.max(4, (inp.value.length || 4) + 1);
        inp.style.width = w + "ch";
      };
      resize();
      inp.addEventListener("input", () => {
        vals[n] = inp.value;
        resize();
      });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          runFill();
        }
      });
    });
  }

  function assemble(ex, vals) {
    return ex.template.replace(/_{4}(\d+)_{4}/g, (m, n) => (vals[n] != null ? vals[n] : ""));
  }

  function blankOk(input, alts) {
    const v = input == null ? "" : String(input);
    return (alts || []).some((a) => {
      if (v === a) return true;
      if (!String(a).trim()) return false;
      return v.replace(/\s+/g, "") === String(a).replace(/\s+/g, "");
    });
  }

  async function runFill() {
    const ex = listOf(P.kind)[P.index];
    const vals = P.fillCache[ex.id] || {};
    const code = assemble(ex, vals);
    const host = document.getElementById("result-host");
    const btn = document.getElementById("btn-run");

    const empty = ex.answers.filter((_, i) => !String(vals[i + 1] || "").trim()).length;
    if (empty === ex.answers.length) {
      toast("还没有填任何空", "bad");
      return;
    }

    btn.disabled = true;
    btn.innerHTML = '<span class="thinking"><i></i><i></i><i></i></span> 运行中';
    host.innerHTML = '<div class="diag loading"><div class="diag-head"><span class="spark">' + ICONS.spark
      + '</span>把填好的代码拼起来运行<span class="badge">真实运行</span></div>'
      + '<div class="diag-body">Python 解释器正在执行你补全的这段代码…</div></div>';

    let result;
    try {
      result = await window.PyRunner.run(code, ex);
    } catch (e) {
      result = { status: "engine-error", cases: [], exception: null, stdout: "", warnings: [], duration: 0, engineError: e.message };
    }

    const checks = ex.answers.map((alts, i) => ({
      n: i + 1,
      ok: blankOk(vals[i + 1], alts),
      value: vals[i + 1] || ""
    }));

    const diag = window.Diagnose.analyze(code, ex, result);

    btn.disabled = false;
    btn.innerHTML = ICONS.play + " 运行并批改";

    P.lastResults[ex.id] = { result, diag };
    renderResult(result, diag, ex, true);

    const body = host.querySelector(".res-body");
    if (body) {
      const miss = checks.filter((c) => !c.ok).length;
      body.insertAdjacentHTML("afterbegin",
        '<div class="blank-checks">'
        + (empty ? '<div class="bc-note">还有 ' + empty + " 个空没填，空位会直接拼进代码，通常会导致语法错误。</div>" : "")
        + checks.map((c) =>
          '<div class="bc-row ' + (c.ok ? "ok" : "bad") + '">'
          + '<span class="bc-n">空 ' + c.n + "</span>"
          + "<code>" + (c.value ? esc(c.value) : '<i style="opacity:.5">未填写</i>') + "</code>"
          + '<span class="bc-tag">' + (c.ok ? "✓ 正确" : "✗ 不对") + "</span>"
          + "</div>").join("")
        + (miss && result.status === "pass" ? '<div class="bc-note ok">你的写法和参考答案不同，但运行结果正确——这也算对。</div>' : "")
        + "</div>");
    }
  }


  function showSolution(ex) {
    const isFill = ex.kind === "fill";
    window.U.openModal(
      '<div class="modal-head"><h3>参考答案 · ' + esc(ex.title) + "</h3>"
      + '<button class="icon-btn" data-close>' + ICONS.x + "</button></div>"
      + '<div class="modal-body">'
      + '<p style="font-size:13px;color:var(--muted);margin-bottom:10px">' + (isFill
        ? "下面是把空位填好之后的完整代码，对照看看你的思路差在哪。"
        : "先自己写一遍再看答案，效果差很多。答案不是唯一解，只要逻辑正确即可。")
      + "</p>"
      + codeBlock(ex.solution, { name: "answer.py" })
      + '<div class="sol-ai-bar">'
      + '<button class="btn btn-sm" id="sol-ai">' + ICONS.ai + " 问 AI 讲解这个答案</button>"
      + '<span class="sol-ai-tip">逐行讲清答案为什么这么写</span>'
      + "</div>"
      + '<div id="sol-ai-host"></div>'
      + "</div>"
      + '<div class="modal-foot"><button class="btn" data-close>关闭</button>'
      + (isFill ? "" : '<button class="btn btn-primary" data-fill>填入编辑器</button>')
      + "</div>",
      (ov) => {
        ov.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", window.U.closeModal));
        const solAi = ov.querySelector("#sol-ai");
        if (solAi) {
          solAi.addEventListener("click", () => {
            const host = ov.querySelector("#sol-ai-host");
            const mine = P.editor ? P.editor.value : assemble(ex, P.fillCache[ex.id] || {});
            window.AIViews.explainAnswer(host, {
              question: ex.title + "：" + stripHtml(ex.prompt),
              requirements: stripHtml(ex.require),
              userAnswer: (mine || "").trim() && mine.trim() !== ex.solution.trim() ? mine : "",
              answer: ex.solution,
              note: ""
            });
            host.scrollIntoView({ block: "nearest", behavior: "smooth" });
          });
        }
        const fill = ov.querySelector("[data-fill]");
        if (fill) fill.addEventListener("click", () => {
          P.editor.value = ex.solution;
          P.cache[ex.id] = ex.solution;
          window.U.closeModal();
          toast("已填入编辑器，试着理解每一行为什么这么写", "ok");
        });
      }
    );
  }

  async function run() {
    const ex = listOf(P.kind)[P.index];
    if (!P.editor) return;
    const code = P.editor.value;
    const host = document.getElementById("result-host");
    const btn = document.getElementById("btn-run");

    if (!code.trim()) {
      toast("代码是空的", "bad");
      return;
    }

    btn.disabled = true;
    btn.innerHTML = '<span class="thinking"><i></i><i></i><i></i></span> 运行中';
    host.innerHTML = '<div class="diag loading"><div class="diag-head"><span class="spark">' + ICONS.spark + '</span>正在执行代码与测试用例<span class="badge">真实运行</span></div>'
      + '<div class="diag-body">Python 解释器正在你的浏览器里执行这段代码…</div></div>';

    let result;
    try {
      result = await window.PyRunner.run(code, ex);
    } catch (e) {
      result = { status: "engine-error", cases: [], exception: null, stdout: "", warnings: [], duration: 0, engineError: e.message };
    }

    const diag = window.Diagnose.analyze(code, ex, result);

    btn.disabled = false;
    btn.innerHTML = ICONS.play + " 运行并批改";

    P.lastResults[ex.id] = { result, diag };
    renderResult(result, diag, ex, true);
  }

  function renderResult(result, diag, ex, animate) {
    const host = document.getElementById("result-host");
    if (!host) return;

    /* ---------- 测试用例 ---------- */
    let casesHtml = "";
    if (result.cases && result.cases.length) {
      casesHtml = '<div style="margin-top:4px">' + result.cases.map((c) =>
        '<div class="test-row ' + (c.pass ? "pass" : "fail") + '">'
        + '<span class="ti">' + (c.pass ? "✓" : "✗") + "</span>"
        + '<span class="tc">' + esc(c.label)
        + (c.pass ? "" : '<span class="val"><b>期望</b> ' + esc(c.expected) + "　<b>实际</b> " + esc(c.actual) + "</span>")
        + "</span></div>").join("") + "</div>";
    }

    const score = diag.score;
    let headCls = "ok";
    let headIcon = ICONS.check;
    let headText = "通过";
    if (result.status === "pass") {
      headCls = "ok"; headText = "全部通过"; headIcon = ICONS.check;
    } else if (result.status === "fail") {
      headCls = "warn"; headText = "测试未通过"; headIcon = ICONS.bulb;
    } else {
      headCls = "bad"; headText = diag.headline; headIcon = ICONS.x;
    }

    /* ---------- 诊断 ---------- */
    const diagHtml = '<div class="diag" id="diag-box">'
      + '<div class="diag-head">'
      + '<span class="spark">' + ICONS.spark + "</span>"
      + "AI 批改与纠正"
      + '<span class="badge">本地引擎' + (window.AI.available() ? " + 大模型" : "") + "</span>"
      + "</div>"
      + '<div class="diag-body">'
      + diag.items.map((it) => diagItem(it)).join("")
      + (diag.tip ? '<div class="diag-tip"><b>下一步：</b>' + diag.tip + "</div>" : "")
      + '<div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">'
      + '<button class="btn btn-sm" id="btn-ai">' + ICONS.spark + " 让 AI 再讲讲</button>"
      + '<button class="btn btn-sm btn-ghost" id="btn-copy-diag">复制诊断</button>'
      + "</div>"
      + '<div id="ai-slot"></div>'
      + "</div></div>";

    host.innerHTML = '<div class="result-panel">'
      + '<div class="res-head ' + headCls + '">' + headIcon + "<span>" + esc(headText) + "</span>"
      + '<span class="score">' + score + " 分</span></div>"
      + '<div class="res-body">'
      + casesHtml
      + '</div></div>'
      + diagHtml;

    /* ---------- 行号标记 ---------- */
    const marks = {};
    diag.items.forEach((it) => {
      if (!it.line) return;
      const lvl = it.kind === "error" ? "err" : "warn";
      if (marks[it.line] !== "err") marks[it.line] = lvl;
    });
    if (P.editor) P.editor.setMarkers(marks);

    /* ---------- 记录 ---------- */
    if (result.status === "pass") {
      const done = Store.get("done", {});
      done[ex.id] = Date.now();
      Store.set("done", done);
      refreshModProgress();
      updatePager();
      if (animate) scheduleExNext();
      toast("通过！" + (result.cases ? " " + result.cases.length + " 条用例全对" : ""), "ok");
    } else if (result.status !== "engine-error") {
      recordWrong(ex, P.editor ? P.editor.value : assemble(ex, P.fillCache[ex.id] || {}), result, diag);
      if (animate) setExHint("没通过，看下方诊断改一改，或者点「问 AI」", "bad");
    }

    /* ---------- AI 按钮 ---------- */
    const aiBtn = document.getElementById("btn-ai");
    if (aiBtn) {
      aiBtn.addEventListener("click", () => askAI(diag, result, ex));
    }
    const copyBtn = document.getElementById("btn-copy-diag");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        const text = diag.headline + "\n" + diag.items.map((i) => "- " + stripHtml(i.title) + "：" + stripHtml(i.detail)).join("\n");
        window.U.copyText(text).then(() => toast("诊断已复制"));
      });
    }
  }

  function diagItem(it) {
    const cls = it.kind === "ok" ? "ok" : it.kind === "suggest" ? "suggest" : "";
    const idx = it.kind === "ok" ? "✓" : it.kind === "suggest" ? "→" : "!";
    return '<div class="d-item ' + cls + '">'
      + '<span class="idx">' + idx + "</span>"
      + "<b>" + esc(it.title) + "</b>"
      + (it.line ? '<span class="line-ref">第 ' + it.line + " 行</span>" : "")
      + "<div>" + it.detail + "</div>"
      + "</div>";
  }

  async function askAI(diag, result, ex) {
    const slot = document.getElementById("ai-slot");
    if (!slot) return;

    if (!window.AI.available()) {
      slot.innerHTML = '<div class="diag-tip" style="margin-top:12px">还没有配置大模型。本地诊断已经给出了规则层面的分析；如果你想听更自然的讲解，可以在右上角设置里填入 API Key（兼容 OpenAI 接口），Key 只存在你自己的浏览器里。</div>';
      return;
    }

    slot.innerHTML = '<div style="margin-top:12px;font-size:13px;color:var(--muted)">大模型正在阅读你的代码<span class="thinking"><i></i><i></i><i></i></span></div>';

    try {
      const code = P.editor ? P.editor.value : assemble(ex, P.fillCache[ex.id] || {});
      const text = await window.AI.explain(ex, code, result, diag);
      slot.innerHTML = '<div style="margin-top:12px;padding:13px 15px;background:var(--brand-soft);border-radius:10px;font-size:13.5px;line-height:1.75;color:var(--ink-2)">'
        + '<div style="font-size:11px;font-weight:700;letter-spacing:.6px;color:var(--brand);margin-bottom:6px">大模型讲解</div>'
        + window.AI.renderText(text) + "</div>";
    } catch (e) {
      slot.innerHTML = '<div class="diag-tip" style="margin-top:12px;background:var(--bad-soft);color:var(--bad)">调用失败：' + esc(e.message) + "</div>";
    }
  }

  /* 顶部总进度 + 底部翻页位置同步刷新 */
  function refreshModProgress() {
    const done = Store.get("done", {});
    const bar = document.querySelector(".mod-progress .bar > i");
    const label = document.querySelector(".mod-progress > span b");
    const list = listOf(P.kind);
    const n = list.filter((e) => done[e.id]).length;
    if (bar) bar.style.width = Math.round((n / list.length) * 100) + "%";
    if (label) label.textContent = n;
    window.App.refreshProgress();
  }

  function recordWrong(ex, code, result, diag) {
    const wrong = Store.get("wrong", {});
    const prev = wrong[ex.id] || { count: 0 };
    const errItem = diag.items.find((i) => i.kind === "error") || diag.items[0];
    wrong[ex.id] = {
      count: (prev.count || 0) + 1,
      ts: Date.now(),
      code: code,
      reason: errItem ? (stripHtml(errItem.title) + "：" + stripHtml(errItem.detail)).slice(0, 220) : diag.headline,
      mastered: false,
      kind: ex.kind,
      title: ex.title,
      score: diag.score
    };
    Store.set("wrong", wrong);
    window.App.updateBadge();
  }

  function stripHtml(s) {
    return String(s || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  }

  /* =======================================================
     错题本
     ======================================================= */
  let wrongFilter = "todo";

  function wrongBook() {
    const wrong = Store.get("wrong", {});
    const ids = Object.keys(wrong);
    const todo = ids.filter((id) => !wrong[id].mastered);
    const mastered = ids.filter((id) => wrong[id].mastered);
    const totalErr = ids.reduce((n, id) => n + wrong[id].count, 0);
    const done = Store.get("done", {});
    const allEx = FIX_EXERCISES.length + CODE_EXERCISES.length + FILL_EXERCISES.length
      + JUDGES.length + CHOICES.length;
    const rate = allEx ? Math.round((Object.keys(done).length / allEx) * 100) : 0;

    const stats = '<div class="stat-row">'
      + stat(todo.length, "待复习", todo.length ? "var(--warn)" : "var(--ok)")
      + stat(mastered.length, "已掌握", "var(--ok)")
      + stat(totalErr, "累计出错", "var(--bad)")
      + stat(rate + "%", "练习完成率", "var(--brand)")
      + "</div>";

    if (!ids.length) {
      return '<div class="page">'
        + '<h1 class="page-title">我的错题本</h1>'
        + '<p class="page-sub">做错的题会自动收进这里，记录你当时的代码和出错原因。复习一次、真正弄懂，就标记为掌握。</p>'
        + stats
        + '<div class="empty"><div class="ico">' + ICONS.wrong + "</div>"
        + "<h3>还没有错题</h3>"
        + "<p>去练习里做几道题吧。做错的题会自动出现在这里，方便你回头复习。</p>"
        + '<button class="btn btn-primary" data-go="fix">去做改错题</button>'
        + "</div></div>";
    }

    let list = ids;
    if (wrongFilter === "todo") list = todo;
    else if (wrongFilter === "done") list = mastered;

    list.sort((a, b) => {
      if (wrong[a].mastered !== wrong[b].mastered) return wrong[a].mastered ? 1 : -1;
      return wrong[b].count - wrong[a].count || wrong[b].ts - wrong[a].ts;
    });

    const filters = '<div class="filter-row">'
      + fchip("todo", "待复习 " + todo.length, wrongFilter)
      + fchip("done", "已掌握 " + mastered.length, wrongFilter)
      + fchip("all", "全部 " + ids.length, wrongFilter)
      + "</div>";

    const items = list.map((id) => wrongItem(id, wrong[id])).join("");

    return '<div class="page">'
      + '<div style="display:flex;align-items:flex-start;gap:16px;flex-wrap:wrap;margin-bottom:6px">'
      + '<div style="flex:1;min-width:240px"><h1 class="page-title">我的错题本</h1>'
      + '<p class="page-sub" style="margin-bottom:18px">按错误次数排序，错得最多的排最前面。同一道题通过后再标记为掌握，它才算真正翻篇。</p></div>'
      + '<button class="btn btn-sm" id="btn-export" style="margin-top:6px">导出错题</button>'
      + "</div>"
      + stats
      + filters
      + '<div id="wrong-list">' + (items || '<div class="empty"><p>这个分类下暂时没有题目。</p></div>') + "</div>"
      + "</div>";
  }

  function stat(v, label, color) {
    return '<div class="stat"><b style="color:' + color + '">' + v + '</b><span>' + label + "</span></div>";
  }

  function fchip(key, label, active) {
    return '<button class="fchip ' + (key === active ? "active" : "") + '" data-wf="' + key + '">' + esc(label) + "</button>";
  }

  function wrongItem(id, w) {
    const mastery = Math.max(8, 100 - w.count * 22);
    const color = w.mastered ? "var(--ok)" : w.count >= 3 ? "var(--bad)" : "var(--warn)";
    const label = { fix: "改错", code: "编程", fill: "补全", judge: "判断", choice: "选择" }[w.kind] || "练习";
    const tint = { fix: "amber", code: "blue", fill: "violet", judge: "green", choice: "green" }[w.kind] || "";
    return '<div class="wrong-item" data-wid="' + esc(id) + '">'
      + '<div class="wrong-top">'
      + '<span class="chip ' + tint + '">' + label + "</span>"
      + "<h4>" + esc(w.title || id) + "</h4>"
      + (w.mastered ? '<span class="chip green">已掌握</span>' : '<span class="chip red">错 ' + w.count + " 次</span>")
      + "</div>"
      + '<div class="wrong-reason">' + esc(w.reason || "（未记录原因）") + "</div>"
      + '<div class="mastery"><i style="width:' + mastery + "%;background:" + color + '"></i></div>'
      + '<div class="wrong-meta">'
      + "<span>最近 " + window.U.fmtDate(w.ts) + "</span>"
      + '<span class="sep">·</span><span>掌握度 ' + mastery + "%</span>"
      + '<span style="flex:1"></span>'
      + '<button class="btn btn-sm" data-redo="' + esc(id) + '">重做</button>'
      + '<button class="btn btn-sm btn-ghost" data-toggle="' + esc(id) + '">' + (w.mastered ? "标为待复习" : "标记掌握") + "</button>"
      + '<button class="icon-btn" style="width:31px;height:31px" data-del="' + esc(id) + '" title="删除">' + ICONS.trash + "</button>"
      + "</div></div>";
  }

  function mountWrong(root) {
    if (root._wrongClick) root.removeEventListener("click", root._wrongClick);
    const onWrongClick = (e) => {
      const f = e.target.closest("[data-wf]");
      if (f) {
        wrongFilter = f.dataset.wf;
        window.App.rerender();
        return;
      }

      const redo = e.target.closest("[data-redo]");
      if (redo) {
        const id = redo.dataset.redo;
        const w = Store.get("wrong", {})[id] || {};
        const kind = w.kind || (id.startsWith("fix") ? "fix" : "code");
        if (kind === "judge" || kind === "choice") {
          location.hash = "#/" + kind + "?focus=" + id;
        } else {
          location.hash = "#/" + kind + "/" + id;
        }
        return;
      }

      const tog = e.target.closest("[data-toggle]");
      if (tog) {
        const wrong = Store.get("wrong", {});
        const id = tog.dataset.toggle;
        if (wrong[id]) {
          wrong[id].mastered = !wrong[id].mastered;
          Store.set("wrong", wrong);
          window.App.updateBadge();
          toast(wrong[id].mastered ? "已标记为掌握" : "已放回待复习", "ok");
          window.App.rerender();
        }
        return;
      }

      const del = e.target.closest("[data-del]");
      if (del) {
        const wrong = Store.get("wrong", {});
        const id = del.dataset.del;
        delete wrong[id];
        Store.set("wrong", wrong);
        window.App.updateBadge();
        toast("已从错题本移除");
        window.App.rerender();
      }
    };

    root._wrongClick = onWrongClick;
    root.addEventListener("click", onWrongClick);

    const exp = document.getElementById("btn-export");
    if (exp) {
      exp.addEventListener("click", () => {
        const wrong = Store.get("wrong", {});
        const lines = ["# 我的 Python 错题本", "", "导出时间：" + new Date().toLocaleString(), ""];
        Object.entries(wrong).forEach(([id, w]) => {
          lines.push("## " + (w.title || id) + "（错 " + w.count + " 次，" + (w.mastered ? "已掌握" : "待复习") + "）");
          lines.push("");
          lines.push("原因：" + (w.reason || "-"));
          lines.push("");
          lines.push("```python");
          lines.push(w.code || "");
          lines.push("```");
          lines.push("");
        });
        const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "python-错题本.md";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
        toast("已导出为 Markdown 文件", "ok");
      });
    }
  }

  /* =======================================================
     搜索
     ======================================================= */
  function search(q) {
    const kw = (q || "").trim();
    if (!kw) {
      return '<div class="page"><h1 class="page-title">搜索</h1><p class="page-sub">输入关键词，在知识点、术语、易错点和题目里同时查找。</p></div>';
    }
    const lower = kw.toLowerCase();

    const kp = [];
    KNOWLEDGE.forEach((c) => {
      if (c.title.toLowerCase().includes(lower)) {
        kp.push({ title: c.title, sub: c.desc, hash: "#/knowledge/" + c.id });
      }
      c.items.forEach((it, i) => {
        const plain = stripHtml(it.body) + " " + it.title;
        if (plain.toLowerCase().includes(lower)) {
          kp.push({ title: it.title, sub: stripHtml(it.body).slice(0, 90), hash: "#/knowledge/" + c.id });
        }
      });
    });

    const tm = TERMS.filter((t) =>
      (t.en + t.cn + t.desc).toLowerCase().includes(lower)
    ).map((t) => ({ title: t.en + " · " + t.cn, sub: t.desc, hash: "#/terms" }));

    const pf = PITFALLS.filter((p) =>
      (p.title + stripHtml(p.why)).toLowerCase().includes(lower)
    ).map((p) => ({ title: p.title, sub: stripHtml(p.why).slice(0, 90), hash: "#/terms" }));

    const exs = FIX_EXERCISES.concat(CODE_EXERCISES, FILL_EXERCISES).filter((e) =>
      (e.title + e.prompt + e.require + e.tags.join("")).toLowerCase().includes(lower)
    ).map((e) => ({
      title: e.title,
      sub: (e.kind === "fix" ? "改错题" : e.kind === "fill" ? "补全题" : "编程题") + " · " + e.tags.join(" / "),
      hash: "#/" + e.kind + "/" + e.id
    }));

    const qz = JUDGES.filter((q) =>
      (q.q + q.tags.join("") + stripHtml(q.why)).toLowerCase().includes(lower)
    ).map((q) => ({
      title: stripHtml(q.q).slice(0, 52),
      sub: "判断题 · " + q.tags.join(" / "),
      hash: "#/judge?focus=" + q.id
    })).concat(
      CHOICES.filter((q) =>
        (q.q + q.options.join("") + q.tags.join("") + (q.code || "")).toLowerCase().includes(lower)
      ).map((q) => ({
        title: stripHtml(q.q).slice(0, 52),
        sub: "选择题 · " + q.tags.join(" / "),
        hash: "#/choice?focus=" + q.id
      }))
    );

    const sn = SNIPPETS.filter((s) =>
      (s.title + s.desc + s.code + s.cat + (s.tip || "")).toLowerCase().includes(lower)
    ).map((s) => ({ title: s.title, sub: s.cat + " · " + s.desc, hash: "#snippets" }));

    const groups = [
      { name: "知识点", items: kp.slice(0, 8), total: kp.length },
      { name: "术语", items: tm.slice(0, 8), total: tm.length },
      { name: "易错点", items: pf.slice(0, 8), total: pf.length },
      { name: "代码片段", items: sn.slice(0, 8), total: sn.length },
      { name: "练习", items: exs.slice(0, 8), total: exs.length },
      { name: "判断与选择", items: qz.slice(0, 8), total: qz.length }
    ].filter((g) => g.items.length);

    if (!groups.length) {
      return '<div class="page"><h1 class="page-title">搜索「' + esc(kw) + '」</h1>'
        + '<div class="empty"><div class="ico">' + ICONS.search + "</div><h3>没有找到相关内容</h3>"
        + "<p>换个更短的关键词试试，比如「字典」「闭包」「return」。</p></div></div>";
    }

    return '<div class="page">'
      + '<h1 class="page-title">搜索「' + esc(kw) + "」</h1>"
      + '<p class="page-sub">共找到 ' + groups.reduce((n, g) => n + g.total, 0) + " 条相关内容。</p>"
      + groups.map((g) =>
        '<div class="sr-group"><h4>' + g.name + "（" + g.total + "）</h4>"
        + g.items.map((it) =>
          '<button class="sr-item" data-hash="' + it.hash + '">'
          + "<b>" + mark(it.title, kw) + "</b>"
          + "<span>" + mark(it.sub, kw) + "</span>"
          + "</button>").join("")
        + "</div>").join("")
      + "</div>";
  }

  function mark(text, kw) {
    const safe = esc(text || "");
    const k = esc(kw).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    try {
      return safe.replace(new RegExp("(" + k + ")", "gi"), "<mark>$1</mark>");
    } catch (e) {
      return safe;
    }
  }

  window.Practice = {
    practice, mountPractice, wrongBook, mountWrong, search,
    resetIndex() { P.index = 0; }
  };
})();
