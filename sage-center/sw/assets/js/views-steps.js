/* ==========================================================
   Views 6：流程排序练习
   把打乱的操作步骤排回正确顺序，逐项批改。
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS, Store, toast } = window.U;
  const S = { i: 0, orders: {}, timer: null, result: null };

  const list = () => window.STEPS;
  const cur = () => list()[S.i];

  /* 题号状态：ok 已完成 / bad 答错还没过 */
  function markOf(task) {
    if (!task) return "";
    const done = Store.get("done", {});
    if (done[task.id]) return "ok";
    const wrong = Store.get("wrong", {});
    return wrong[task.id] && !wrong[task.id].mastered ? "bad" : "";
  }

  function syncNav() {
    const task = cur();
    if (task) window.U.qnavSync("st-qnav", list(), task.id, markOf);
  }

  function shuffledIdx(task) {
    if (S.orders[task.id]) return S.orders[task.id];
    let idx;
    for (let attempt = 0; attempt < 8; attempt++) {
      idx = task.items.map((_, i) => i);
      for (let k = idx.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        [idx[k], idx[r]] = [idx[r], idx[k]];
      }
      const correct = idx.every((v, i) => v === i);
      if (!correct || task.items.length < 2) break;
    }
    S.orders[task.id] = idx;
    return idx;
  }

  function view() {
    return '<div class="page">'
      + '<h1 class="page-title">流程排序</h1>'
      + '<p class="page-sub">SolidWorks 是流程的艺术：步骤对了模型才稳。把打乱的操作排回正确顺序，批改会逐项告诉你哪一步站错了位置。</p>'
      + '<div class="mod-progress">'
      + '<span>已完成 <b style="color:var(--ink)">0</b> / ' + list().length + "</span>"
      + '<div class="bar"><i style="width:0%"></i></div>'
      + "</div>"
      + '<div class="ex-pager" id="st-pager">'
      + window.U.qnavHTML(list(), (list()[S.i] || {}).id, markOf, "st-qnav")
      + '<div class="pager-head"><span class="pager-pos" id="st-pos"></span>'
      + '<div class="pager-bar"><i id="st-bar"></i></div></div>'
      + '<div id="st-body"></div>'
      + '<div class="pager-foot">'
      + '<button class="btn" id="st-prev">' + ICONS.arrowL + " 上一题</button>"
      + '<span class="pager-hint">点击 ↑↓ 调整顺序，排好点「批改」</span>'
      + '<button class="btn btn-primary" id="st-next">下一题 ' + ICONS.arrow + "</button>"
      + "</div></div></div>";
  }

  function paintProgress() {
    const done = Store.get("done", {});
    const task = cur();
    const pos = document.getElementById("st-pos");
    const bar = document.getElementById("st-bar");
    const prev = document.getElementById("st-prev");
    const next = document.getElementById("st-next");
    if (pos) pos.innerHTML = "第 <b>" + (S.i + 1) + "</b> / " + list().length + " 题 · " + esc(task.title)
      + (done[task.id] ? ' <span class="pager-done">✓ 已完成</span>' : "");
    if (bar) bar.style.width = Math.round(((S.i + 1) / list().length) * 100) + "%";
    if (prev) prev.disabled = S.i === 0;
    if (next) {
      const last = S.i === list().length - 1;
      next.innerHTML = last ? "已是最后一题" : "下一题 " + ICONS.arrow;
      next.disabled = last;
    }
    const n = list().filter((t) => done[t.id]).length;
    const label = document.querySelector(".mod-progress span b");
    const barEl = document.querySelector(".mod-progress .bar > i");
    if (label) label.textContent = n;
    if (barEl) barEl.style.width = Math.round((n / list().length) * 100) + "%";
    syncNav();
  }

  function renderBody() {
    const task = cur();
    const host = document.getElementById("st-body");
    if (!host) return;
    const order = shuffledIdx(task);
    const done = Store.get("done", {});

    host.innerHTML = '<div class="ex-panel">'
      + '<div class="ex-meta">'
      + '<span class="lvl ' + task.level + '">' + ({ 1: "入门", 2: "进阶", 3: "挑战" }[task.level]) + "</span>"
      + task.tags.map((t) => '<span class="chip">' + esc(t) + "</span>").join("")
      + (done[task.id] ? '<span class="chip green">已完成</span>' : "")
      + "</div>"
      + "<h2>" + esc(task.title) + "</h2>"
      + '<div class="req">' + esc(task.brief)
      + '<div class="st-goal"><b>目标</b>' + esc(task.goal) + "</div></div>"
      + (window.Illus
        ? '<div class="st-fig">' + window.Illus.svg(window.Illus.pick(task, "step"))
          + '<div class="cap">图解 · ' + esc(window.Illus.caption(window.Illus.pick(task, "step"))) + "</div></div>"
        : "")
      + '<div class="st-list" id="st-list">'
      + order.map((oi, pos) =>
        '<div class="st-item" data-pos="' + pos + '">'
        + '<div class="st-idx">' + (pos + 1) + "</div>"
        + '<div class="st-txt">' + esc(task.items[oi]) + "</div>"
        + '<div class="st-btns">'
        + '<button class="icon-btn st-up" data-up="' + pos + '" title="上移"' + (pos === 0 ? " disabled" : "") + ">↑</button>"
        + '<button class="icon-btn st-down" data-down="' + pos + '" title="下移"' + (pos === order.length - 1 ? " disabled" : "") + ">↓</button>"
        + "</div></div>").join("")
      + "</div>"
      + '<div class="editor-actions" style="margin-top:14px">'
      + '<button class="btn btn-primary" id="st-check">' + ICONS.check + " 批改</button>"
      + '<button class="btn" id="st-shuffle">' + ICONS.reset + " 重新打乱</button>"
      + '<button class="btn btn-ghost" id="st-show">查看正确顺序</button>'
      + "</div>"
      + '<div id="st-result"></div>'
      + "</div>";

    S.result = null;
  }

  function check() {
    const task = cur();
    const order = S.orders[task.id];
    const results = order.map((oi, pos) => oi === pos);
    const right = results.filter((r) => r).length;
    const total = task.items.length;
    const score = Math.round((right / total) * 100);
    const pass = right === total;

    if (pass) {
      const done = Store.get("done", {});
      if (!done[task.id]) {
        done[task.id] = Date.now();
        Store.set("done", done);
        const wrong = Store.get("wrong", {});
        if (wrong[task.id]) wrong[task.id].mastered = true;
        Store.set("wrong", wrong);
        window.App.updateBadge();
      }
    } else {
      const wrong = Store.get("wrong", {});
      const prev = wrong[task.id] || { count: 0 };
      const firstBad = order.findIndex((oi, pos) => oi !== pos);
      wrong[task.id] = {
        count: (prev.count || 0) + 1,
        ts: Date.now(),
        reason: "第 " + (firstBad + 1) + " 步排错了：应该是「" + task.items[firstBad] + "」",
        mastered: false,
        kind: "steps",
        title: task.title,
        score: score
      };
      Store.set("wrong", wrong);
      window.App.updateBadge();
    }

    paintProgress();
    const host = document.getElementById("st-result");
    if (!host) return;
    host.innerHTML = '<div class="st-result">'
      + '<div class="res-head ' + (pass ? "ok" : "bad") + '">'
      + (pass ? ICONS.check : ICONS.x)
      + "<span>" + (pass ? "流程完全正确" : right + " / " + total + " 步位置正确") + "</span>"
      + '<span class="score">' + score + " 分</span></div>"
      + '<div class="res-body">'
      + task.items.map((txt, i) => {
        const ok = results[i];
        return '<div class="asm-check ' + (ok ? "ok" : "bad") + '">'
          + '<span class="mark">' + (ok ? "✓" : "✕") + "</span>"
          + '<span class="txt"><b>第 ' + (i + 1) + " 步 · " + esc(txt) + "</b>"
          + (ok ? "" : "<i>你把「" + esc(task.items[order[i]]) + "」放在了这一步</i>")
          + "</span></div>";
      }).join("")
      + '<div class="asm-tip">' + ICONS.bulb + "<span>" + esc(task.explain) + "</span></div>"
      + "</div></div>";

    if (pass && S.i < list().length - 1) {
      let left = 2;
      const tick = () => {
        left -= 1;
        if (left <= 0) { clearTimeout(S.timer); S.timer = null; go(1); return; }
        const hint = document.querySelector("#st-body .res-head span");
        if (hint) hint.textContent = "流程完全正确，" + left + " 秒后进入下一题";
        S.timer = setTimeout(tick, 1000);
      };
      clearTimeout(S.timer);
      S.timer = setTimeout(tick, 1000);
    }
    toast(pass ? "全部正确！" : "还有 " + (total - right) + " 步要调整", pass ? "ok" : "");
  }

  function showAnswer() {
    const task = cur();
    clearTimeout(S.timer);
    const host = document.getElementById("st-result");
    if (!host) return;
    host.innerHTML = '<div class="st-result"><div class="res-head ok">' + ICONS.check
      + "<span>正确顺序（建议自己再排一遍）</span></div><div class=\"res-body\">"
      + task.items.map((txt, i) =>
        '<div class="asm-check ok"><span class="mark">' + (i + 1) + "</span>"
        + '<span class="txt"><b>' + esc(txt) + "</b></span></div>").join("")
      + '<div class="asm-tip">' + ICONS.bulb + "<span>" + esc(task.explain) + "</span></div>"
      + "</div></div>";
  }

  function move(pos, dir) {
    const task = cur();
    const order = S.orders[task.id];
    const to = pos + dir;
    if (to < 0 || to >= order.length) return;
    [order[pos], order[to]] = [order[to], order[pos]];
    renderBody();
  }

  /* 跳到第 i 题（上一题/下一题/点顶部题号都走这里） */
  function jumpTo(i) {
    if (i < 0 || i >= list().length || i === S.i) return;
    clearTimeout(S.timer); S.timer = null;
    S.i = i;
    renderBody();
    paintProgress();
    scrollPager();
  }

  function go(step) { jumpTo(S.i + step); }

  /* #view 是滚动容器，跳题后把题目顶到题号条下方 */
  function scrollPager() {
    const view = document.getElementById("view");
    const pager = document.getElementById("st-pager");
    if (!view || !pager) return;
    const wrap = document.querySelector(".qnav-wrap");
    const pad = (wrap ? wrap.offsetHeight : 46) + 6;
    const vr = view.getBoundingClientRect();
    const pr = pager.getBoundingClientRect();
    const target = Math.max(0, view.scrollTop + (pr.top - vr.top) - pad);
    if (Math.abs(view.scrollTop - target) > 40) view.scrollTo({ top: target, behavior: "smooth" });
  }

  function mount(root) {
    /* 点开模块先落到第一道还没完成的题，全部完成才从第 1 题回顾 */
    const done = Store.get("done", {});
    const firstUndone = list().findIndex((t) => !done[t.id]);
    S.i = firstUndone >= 0 ? firstUndone : 0;

    /* focus 定位（错题本点进来） */
    const m = (location.hash.match(/[?&]focus=([^&]+)/) || [])[1];
    if (m) {
      const idx = list().findIndex((t) => t.id === decodeURIComponent(m));
      if (idx >= 0) S.i = idx;
    }

    root._stepsClick = (e) => {
      const jb = e.target.closest("[data-qjump]");
      if (jb) { jumpTo(Number(jb.dataset.qjump)); return; }
      const up = e.target.closest("[data-up]");
      if (up) { move(Number(up.dataset.up), -1); return; }
      const down = e.target.closest("[data-down]");
      if (down) { move(Number(down.dataset.down), 1); return; }
      if (e.target.closest("#st-check")) { clearTimeout(S.timer); check(); return; }
      if (e.target.closest("#st-show")) { showAnswer(); return; }
      if (e.target.closest("#st-shuffle")) {
        delete S.orders[cur().id];
        renderBody();
        toast("已重新打乱");
        return;
      }
    };
    root.addEventListener("click", root._stepsClick);

    document.getElementById("st-prev").addEventListener("click", () => go(-1));
    document.getElementById("st-next").addEventListener("click", () => go(1));

    renderBody();
    paintProgress();
  }

  window.Steps = { view: view, mount: mount };
})();
