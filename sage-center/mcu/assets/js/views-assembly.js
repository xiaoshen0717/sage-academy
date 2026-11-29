/* ==========================================================
   Views 4：在线组装
   左边开发板 + 右边装配区，拖元件、点引脚连线，再写代码。
   一级只考接线、二级只考代码、三级两样都考。
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS, toast, Store, codeBlock } = window.U;
  const A = window.ASSEMBLY;

  const LEVELS = {
    1: { tag: "一级", name: "照着接", sub: "代码和接线要求都给你，把电路拼出来就行", need: { wire: true, code: false } },
    2: { tag: "二级", name: "写代码", sub: "接线（模型）已经给好，你只写程序", need: { wire: false, code: true } },
    3: { tag: "三级", name: "全自主", sub: "只给需求，接线和代码全部自己完成", need: { wire: true, code: true } }
  };

  /* 画布坐标系 */
  const VB = { w: 960, h: 648 };
  const BOARD = { x: 26, y: 58, w: 236, h: 452 };
  const WORK = { x: 288, y: 44, w: 646, h: 480 };
  const TRAY = { x: 26, y: 540, w: 906, h: 92 };

  const S = {
    level: 1,
    idx: { 1: 0, 2: 0, 3: 0 },
    states: {},
    boardPins: {},
    drag: null,
    sel: null,
    timer: null,
    editor: null,
    preview: false,
    last: {}
  };

  const byLevel = (l) => A.TASKS.filter((t) => t.level === l);
  const list = () => byLevel(S.level);
  const cur = () => list()[Math.min(S.idx[S.level], list().length - 1)];

  /* 题号状态：ok 已完成 */
  function markOf(t) {
    if (!t) return "";
    const done = Store.get("asmDone", {}) || {};
    return done[t.id] ? "ok" : "";
  }

  function syncNav() {
    const task = cur();
    if (task) window.U.qnavSync("asm-qnav", list(), task.id, markOf);
  }

  /* ---------------- 状态存取 ---------------- */
  const SAVE_KEY = "asm";

  function loadStates() {
    S.states = Store.get(SAVE_KEY, {}) || {};
  }

  function saveStates() {
    Store.set(SAVE_KEY, S.states);
  }

  function fresh(task) {
    const pos = {};
    const locked = !!task.lockedWiring;
    task.parts.forEach((p, i) => {
      const k = A.KINDS[p.kind];
      if (locked) {
        const perRow = 3;
        pos[p.id] = {
          x: WORK.x + 34 + (i % perRow) * 200,
          y: WORK.y + 44 + Math.floor(i / perRow) * 165
        };
      } else {
        pos[p.id] = { x: TRAY.x + 16 + i * 132, y: TRAY.y + 8 };
      }
      if (!k) console.warn("unknown kind", p.kind);
    });
    return { pos: pos, wires: [], code: task.codeMode === "given" ? task.code : (task.starter || "") };
  }

  function stateOf(task) {
    if (!S.states[task.id]) S.states[task.id] = fresh(task);
    const st = S.states[task.id];
    if (!st.pos) st.pos = fresh(task).pos;
    if (!st.wires) st.wires = [];
    if (st.code == null) st.code = task.codeMode === "given" ? task.code : (task.starter || "");
    return st;
  }

  /* ---------------- 页面骨架 ---------------- */
  function view() {
    loadStates();
    const l = S.level;
    const tasks = list();
    const done = Store.get("asmDone", {}) || {};
    const doneCount = tasks.filter((t) => done[t.id]).length;

    const tabs = [1, 2, 3].map((n) => {
      const cfg = LEVELS[n];
      const cnt = byLevel(n).length;
      return '<button class="asm-tab' + (n === l ? " active" : "") + '" data-level="' + n + '">'
        + '<span class="t-tag">' + cfg.tag + "</span>"
        + "<b>" + cfg.name + "</b>"
        + '<span class="t-sub">' + cnt + " 个任务</span>"
        + "</button>";
    }).join("");

    return '<div class="page">'
      + '<h1 class="page-title">在线组装</h1>'
      + '<p class="page-sub">给你一张开发板、一盒元件和一份需求：先拖元件、连引脚，再写代码。批改会同时检查电路接法和你写的程序。</p>'
      + '<div class="asm-tabs">' + tabs + "</div>"
      + '<div class="asm-level-desc" id="asm-level-desc">' + LEVELS[l].sub + "</div>"
      + '<div class="mod-progress">'
      + "<span>本模块已完成 <b style=\"color:var(--ink)\">" + doneCount + "</b> / " + tasks.length + "</span>"
      + '<div class="bar"><i style="width:' + Math.round((doneCount / tasks.length) * 100) + '%"></i></div>'
      + '<span class="engine-pill ready"><span class="led"></span><span class="txt">批改引擎就绪</span></span>'
      + "</div>"
      + '<div class="ex-pager" id="asm-pager">'
      + window.U.qnavHTML(list(), (list()[S.idx[S.level]] || {}).id, markOf, "asm-qnav")
      + '<div class="pager-head"><span class="pager-pos" id="asm-pos"></span>'
      + '<div class="pager-bar"><i id="asm-bar"></i></div></div>'
      + '<div id="asm-body"></div>'
      + '<div class="pager-foot">'
      + '<button class="btn" id="asm-prev">' + ICONS.arrowL + " 上一题</button>"
      + '<span class="pager-hint" id="asm-hint"></span>'
      + '<button class="btn btn-primary" id="asm-next">下一题 ' + ICONS.arrow + "</button>"
      + "</div></div></div>";
  }

  function mount(root) {
    S.root = root;
    S.editor = null;
    S.sel = null;
    S.preview = false;

    /* 点开模块先落到第一道还没完成的题，全部完成才从第 1 题回顾 */
    const doneRec = Store.get("asmDone", {}) || {};
    const firstUndone = list().findIndex((t) => !doneRec[t.id]);
    S.idx[S.level] = firstUndone >= 0 ? firstUndone : 0;

    const qn = document.getElementById("asm-qnav");
    if (qn) qn.addEventListener("click", (e) => {
      const jb = e.target.closest("[data-qjump]");
      if (jb) jumpTo(Number(jb.dataset.qjump));
    });

    root.querySelectorAll(".asm-tab").forEach((b) => {
      b.addEventListener("click", () => {
        const n = Number(b.getAttribute("data-level"));
        if (n === S.level) return;
        clearTimer();
        S.level = n;
        S.editor = null;
        S.sel = null;
        S.preview = false;
        /* 切难度也落到该级别第一道还没完成的题 */
        const doneRec = Store.get("asmDone", {}) || {};
        const fu = byLevel(n).findIndex((t) => !doneRec[t.id]);
        S.idx[n] = fu >= 0 ? fu : 0;
        const desc = document.getElementById("asm-level-desc");
        if (desc) desc.textContent = LEVELS[n].sub;
        root.querySelectorAll(".asm-tab").forEach((x) => x.classList.toggle("active", x === b));
        renderBody();
        paintProgress();
      });
    });

    document.getElementById("asm-prev").addEventListener("click", () => { clearTimer(); go(-1); });
    document.getElementById("asm-next").addEventListener("click", () => { clearTimer(); go(1); });

    renderBody();
    paintProgress();
  }

  /* 跳到第 i 题（上一题/下一题/点顶部题号都走这里） */
  function jumpTo(i) {
    const tasks = list();
    if (i < 0 || i >= tasks.length || i === S.idx[S.level]) return;
    clearTimer();
    S.idx[S.level] = i;
    S.sel = null;
    S.editor = null;
    S.preview = false;
    renderBody();
    paintProgress();
    setHint(defaultHint());
    scrollPager();
  }

  function go(step) { jumpTo(S.idx[S.level] + step); }

  /* #view 是滚动容器，跳题后把题目顶到题号条下方 */
  function scrollPager() {
    const view = document.getElementById("view");
    const pager = document.getElementById("asm-pager");
    if (!view || !pager) return;
    const wrap = document.querySelector(".qnav-wrap");
    const pad = (wrap ? wrap.offsetHeight : 46) + 6;
    const vr = view.getBoundingClientRect();
    const pr = pager.getBoundingClientRect();
    const target = Math.max(0, view.scrollTop + (pr.top - vr.top) - pad);
    if (Math.abs(view.scrollTop - target) > 40) view.scrollTo({ top: target, behavior: "smooth" });
  }

  function paintProgress() {
    const tasks = list();
    const task = cur();
    const done = Store.get("asmDone", {}) || {};
    const pos = document.getElementById("asm-pos");
    const bar = document.getElementById("asm-bar");
    const prev = document.getElementById("asm-prev");
    const next = document.getElementById("asm-next");
    if (pos) {
      pos.innerHTML = "第 <b>" + (S.idx[S.level] + 1) + "</b> / " + tasks.length + " 题 · "
        + esc(task.title) + (done[task.id] ? ' <span class="pager-done">✓ 已完成</span>' : "");
    }
    if (bar) bar.style.width = Math.round(((S.idx[S.level] + 1) / tasks.length) * 100) + "%";
    if (prev) prev.disabled = S.idx[S.level] === 0;
    if (next) {
      const last = S.idx[S.level] === tasks.length - 1;
      next.innerHTML = last ? "已是最后一题" : "下一题 " + ICONS.arrow;
      next.disabled = last;
    }
    /* 顶部完成数 */
    const doneCount = tasks.filter((t) => done[t.id]).length;
    const label = document.querySelector(".mod-progress span");
    const barEl = document.querySelector(".mod-progress .bar > i");
    if (label) label.innerHTML = "本模块已完成 <b style=\"color:var(--ink)\">" + doneCount + "</b> / " + tasks.length;
    if (barEl) barEl.style.width = Math.round((doneCount / tasks.length) * 100) + "%";
    syncNav();
  }

  function defaultHint() {
    const t = cur();
    return t.lockedWiring ? "接线已给好，写代码后点「运行并批改」" : "拖元件到装配区，点两个引脚即可连线";
  }

  function setHint(html, cls) {
    const el = document.getElementById("asm-hint");
    if (!el) return;
    el.className = "pager-hint" + (cls ? " " + cls : "");
    el.innerHTML = html;
  }

  function clearTimer() {
    if (S.timer) { clearTimeout(S.timer); S.timer = null; }
  }

  /* ---------------- 主体 ---------------- */
  function renderBody() {
    const task = cur();
    const cfg = LEVELS[task.level];
    const st = stateOf(task);
    const host = document.getElementById("asm-body");
    if (!host) return;

    const needCode = cfg.need.code;
    const needWire = cfg.need.wire;

    host.innerHTML = '<div class="asm-task">'
      + '<div class="ex-meta">'
      + '<span class="lvl ' + task.level + '">' + cfg.tag + " · " + cfg.name + "</span>"
      + task.parts.map((p) => '<span class="chip">' + esc(A.KINDS[p.kind] ? A.KINDS[p.kind].short : p.kind) + "</span>").join("")
      + '<span class="chip blue">' + (needWire ? (needCode ? "接线 + 写码" : "只考接线") : "只考写码") + "</span>"
      + "</div>"
      + "<h2>" + esc(task.title) + "</h2>"
      + '<div class="req">' + task.brief
      + '<ul>' + task.require.map((r) => "<li>" + esc(r) + "</li>").join("") + "</ul>"
      + '<div id="asm-hint-slot"></div>'
      + "</div>"
      + "</div>"
      + '<div class="asm-stage">'
      + '<div class="asm-stage-head">'
      + '<span class="asm-stage-title">' + ICONS.puzzle + " 硬件装配</span>"
      + '<span class="asm-legend">点引脚选起点 → 点另一个引脚成线 · 点已有的线可删除</span>'
      + '<span class="asm-mobile-tip">← 画布可左右滑动 · 建议先用「自动摆放」→</span>'
      + '<span class="spacer"></span>'
      + (needWire ? '<button class="btn btn-sm" id="asm-arrange">自动摆放</button>'
        + '<button class="btn btn-sm" id="asm-clear-wire">清空连线</button>' : "")
      + "</div>"
      + '<div class="asm-canvas-wrap"><svg id="asm-svg" viewBox="0 0 ' + VB.w + " " + VB.h + '"'
      + ' xmlns="http://www.w3.org/2000/svg" role="img" aria-label="电路装配画布">'
      + '<g id="asm-static"></g><g id="asm-wires"></g><g id="asm-parts"></g><g id="asm-preview"></g>'
      + "</svg></div>"
      + '<div class="asm-wire-count" id="asm-wire-count"></div>'
      + "</div>"
      + '<div class="asm-code">'
      + '<div class="asm-code-head">'
      + '<span class="asm-stage-title">' + ICONS.code + " 程序代码</span>"
      + (needCode ? "" : '<span class="asm-badge">本题代码已给出，照它接线即可</span>')
      + '<span class="spacer"></span>'
      + (needCode ? '<span class="kbd-hint">Ctrl / ⌘ + Enter 运行</span>' : "")
      + "</div>"
      + (needCode ? '<div id="asm-editor"></div>' : '<div class="asm-given-code">' + codeBlock(task.code, { name: "main.c" }) + "</div>")
      + "</div>"
      + '<div class="editor-actions">'
      + '<button class="btn btn-primary" id="asm-run">' + ICONS.play + " 运行并批改</button>"
      + '<button class="btn" id="asm-hintbtn">' + ICONS.bulb + " 提示</button>"
      + '<button class="btn btn-ghost" id="asm-sol">查看参考答案</button>'
      + '<button class="btn" id="asm-reset">' + ICONS.reset + " 重做本题</button>"
      + "</div>"
      + '<div id="asm-result"></div>';

    S.boardPins = {};
    paintStatic(task);
    paintParts(task);
    paintWires();
    paintPreview();
    updateWireCount();

    if (needCode) {
      S.editor = window.U.createEditor(document.getElementById("asm-editor"), {
        value: st.code,
        minHeight: 300,
        onChange: (v) => { st.code = v; saveStates(); },
        onRun: () => run()
      });
    }

    bindStageButtons(task);
    bindCanvas();
    setHint(defaultHint());
  }

  function bindStageButtons(task) {
    const cfg = LEVELS[task.level];
    const runBtn = document.getElementById("asm-run");
    if (runBtn) runBtn.addEventListener("click", () => run());

    document.getElementById("asm-hintbtn").addEventListener("click", () => {
      const slot = document.getElementById("asm-hint-slot");
      if (slot) {
        slot.innerHTML = '<div class="asm-hint-box"><b>思路提示</b><br>' + esc(task.hint || "") + "</div>";
      }
    });

    const arrange = document.getElementById("asm-arrange");
    if (arrange) {
      arrange.addEventListener("click", () => {
        const st = stateOf(task);
        const perRow = 3;
        task.parts.forEach((p, i) => {
          st.pos[p.id] = {
            x: WORK.x + 34 + (i % perRow) * 200,
            y: WORK.y + 44 + Math.floor(i / perRow) * 165
          };
        });
        saveStates();
        paintParts(task);
        paintWires();
        updateWireCount();
        toast("元件已摆到装配区，现在开始连线");
      });
    }

    const clearWire = document.getElementById("asm-clear-wire");
    if (clearWire) {
      clearWire.addEventListener("click", () => {
        stateOf(task).wires = [];
        S.sel = null;
        saveStates();
        paintWires();
        paintParts(task);
        updateWireCount();
        toast("连线已清空");
      });
    }

    document.getElementById("asm-sol").addEventListener("click", () => {
      clearTimer();
      const st = stateOf(task);
      if (cfg.need.wire) {
        S.preview = true;
        paintPreview();
      }
      if (cfg.need.code) {
        st.code = task.solution || task.code || "";
        saveStates();
        if (S.editor) S.editor.value = st.code;
      }
      setHint("已显示参考答案" + (cfg.need.wire ? "（绿色虚线是标准接线）" : "") + "，建议自己再默写一遍");
      toast(cfg.need.code ? "已填入参考代码" : "已显示标准接线");
    });

    document.getElementById("asm-reset").addEventListener("click", () => {
      clearTimer();
      S.states[task.id] = fresh(task);
      S.sel = null;
      S.preview = false;
      saveStates();
      renderBody();
      paintProgress();
      toast("已重做本题");
      setHint(defaultHint());
    });

    /* 键盘运行 */
    if (S._key) document.removeEventListener("keydown", S._key);
    S._key = (e) => {
      if (!document.getElementById("asm-svg")) { document.removeEventListener("keydown", S._key); S._key = null; return; }
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); run(); }
    };
    document.addEventListener("keydown", S._key);
  }

  /* ---------------- 画布：静态层 ---------------- */
  function paintStatic(task) {
    const g = document.getElementById("asm-static");
    if (!g) return;
    const b = A.BOARDS[task.board];
    const pins = b.pins.filter((p) => task.pins.indexOf(p.id) >= 0);
    const left = pins.filter((p) => p.side === "l");
    const right = pins.filter((p) => p.side === "r");

    let s = "";
    /* 装配区 */
    s += '<rect x="' + WORK.x + '" y="' + WORK.y + '" width="' + WORK.w + '" height="' + WORK.h + '" rx="16" class="asm-work"/>'
      + '<text x="' + (WORK.x + 16) + '" y="' + (WORK.y + 24) + '" class="asm-zone-label">装配区 · 把元件拖到这里再连线</text>';

    /* 材料盒 */
    s += '<rect x="' + TRAY.x + '" y="' + TRAY.y + '" width="' + TRAY.w + '" height="' + TRAY.h + '" rx="14" class="asm-tray"/>'
      + '<text x="' + (TRAY.x + 16) + '" y="' + (TRAY.y + 20) + '" class="asm-zone-label">材料盒</text>';

    /* 开发板 */
    s += '<rect x="' + BOARD.x + '" y="' + BOARD.y + '" width="' + BOARD.w + '" height="' + BOARD.h + '" rx="14" class="asm-board"/>'
      + '<text x="' + (BOARD.x + 14) + '" y="' + (BOARD.y + 26) + '" class="asm-board-name">' + esc(b.name.split(" ")[0]) + "</text>"
      + '<text x="' + (BOARD.x + 14) + '" y="' + (BOARD.y + 44) + '" class="asm-board-sub">' + esc(b.sub) + "</text>"
      + '<line x1="' + (BOARD.x + 12) + '" y1="' + (BOARD.y + 56) + '" x2="' + (BOARD.x + BOARD.w - 12) + '" y2="' + (BOARD.y + 56) + '" class="asm-board-line"/>';

    const top = BOARD.y + 84;
    const bottom = BOARD.y + BOARD.h - 22;

    function place(arr, side) {
      const n = arr.length;
      arr.forEach((p, i) => {
        const y = n === 1 ? (top + bottom) / 2 : top + ((bottom - top) * i) / (n - 1);
        const x = side === "l" ? BOARD.x + 12 : BOARD.x + BOARD.w - 12;
        S.boardPins[p.id] = { x: x, y: y };
        const cls = "asm-pin board-pin" + (p.kind === "pwr" ? " pwr" : p.kind === "gnd" ? " gnd" : "");
        s += '<g class="asm-pin-g"><circle class="' + cls + '" data-pin="' + p.id + '" cx="' + x + '" cy="' + y + '" r="8"/>'
          + '<text class="asm-pin-label" x="' + (side === "l" ? x + 15 : x - 15) + '" y="' + (y + 4) + '"'
          + ' text-anchor="' + (side === "l" ? "start" : "end") + '">' + p.id + "</text></g>";
      });
    }
    place(left, "l");
    place(right, "r");

    g.innerHTML = s;
  }

  /* ---------------- 画布：元件层 ---------------- */
  function partIcon(kind) {
    if (kind === "led") {
      return '<circle cx="0" cy="-2" r="12" class="ico"/><path d="M-5 -2h10M0 -12v-5M6 -7l5 -5" class="ico"/>';
    }
    if (kind === "res") {
      return '<rect x="-24" y="-8" width="48" height="16" rx="3" class="ico"/>'
        + '<path d="M-14 -8l4 6 4-6 4 6 4-6 4 6 4-6" class="ico"/>';
    }
    if (kind === "btn") {
      return '<rect x="-21" y="-6" width="42" height="20" rx="6" class="ico"/>'
        + '<circle cx="0" cy="2" r="7" class="ico"/><path d="M0 -12v6" class="ico"/>';
    }
    if (kind === "buzzer") {
      return '<circle cx="0" cy="-4" r="15" class="ico"/><path d="M-5 -10v12l10-6z" class="ico"/><path d="M12 -10a9 9 0 0 1 0 12" class="ico"/>';
    }
    if (kind === "pot") {
      return '<rect x="-24" y="-9" width="48" height="18" rx="4" class="ico"/><path d="M-14 0h20M4 -8l6 8-6 8" class="ico"/>';
    }
    if (kind === "oled") {
      return '<rect x="-28" y="-18" width="56" height="34" rx="4" class="ico"/>'
        + '<rect x="-22" y="-13" width="44" height="20" rx="2" class="ico-fill"/>';
    }
    if (kind === "dht") {
      return '<rect x="-17" y="-20" width="34" height="38" rx="4" class="ico"/>'
        + '<circle cx="-6" cy="-8" r="2.2" class="ico-fill"/><circle cx="6" cy="-8" r="2.2" class="ico-fill"/>'
        + '<circle cx="-6" cy="2" r="2.2" class="ico-fill"/><circle cx="6" cy="2" r="2.2" class="ico-fill"/>';
    }
    if (kind === "uart") {
      return '<rect x="-28" y="-15" width="56" height="30" rx="4" class="ico"/>'
        + '<rect x="-22" y="-9" width="12" height="10" rx="2" class="ico-fill"/>'
        + '<path d="M-2 -8h18M-2 -3h18M-2 2h12" class="ico"/>';
    }
    return '<rect x="-20" y="-12" width="40" height="24" rx="4" class="ico"/>';
  }

  function paintParts(task) {
    const g = document.getElementById("asm-parts");
    if (!g) return;
    const st = stateOf(task);
    let s = "";
    task.parts.forEach((p) => {
      const k = A.KINDS[p.kind];
      if (!k) return;
      const pos = st.pos[p.id] || { x: 0, y: 0 };
      s += '<g class="asm-part' + (task.lockedWiring ? " locked" : "") + '" data-part="' + p.id + '"'
        + ' transform="translate(' + pos.x + "," + pos.y + ')">'
        + '<rect x="0" y="0" width="' + k.w + '" height="' + k.h + '" rx="10" class="part-body"/>'
        + '<g transform="translate(' + k.w / 2 + "," + (k.h / 2 - 8) + ')">' + partIcon(p.kind) + "</g>"
        + '<text class="part-label" x="' + k.w / 2 + '" y="' + (k.h - 12) + '" text-anchor="middle">' + esc(p.label) + "</text>";

      k.pins.forEach((pin, i) => {
        const px = (k.w * (i + 1)) / (k.pins.length + 1);
        s += '<circle class="asm-pin part-pin" data-pin="' + p.id + "." + pin.id + '" cx="' + px + '" cy="' + k.h + '" r="7"/>'
          + '<text class="part-pin-label" x="' + px + '" y="' + (k.h + 20) + '" text-anchor="middle">' + pin.label + "</text>";
      });
      s += "</g>";
    });
    g.innerHTML = s;
  }

  function pinPos(id) {
    if (id.indexOf(".") < 0) return S.boardPins[id];
    const pid = id.split(".")[0];
    const pn = id.split(".")[1];
    const task = cur();
    const part = task.parts.find((p) => p.id === pid);
    if (!part) return null;
    const k = A.KINDS[part.kind];
    const pos = stateOf(task).pos[pid];
    if (!k || !pos) return null;
    const i = k.pins.findIndex((x) => x.id === pn);
    if (i < 0) return null;
    return { x: pos.x + (k.w * (i + 1)) / (k.pins.length + 1), y: pos.y + k.h };
  }

  function wkey(a, b) {
    return a < b ? a + "|" + b : b + "|" + a;
  }

  function wirePath(a, b) {
    const dx = b.x - a.x;
    const bend = Math.max(36, Math.min(150, Math.abs(dx) * 0.42 + Math.abs(b.y - a.y) * 0.16));
    const sgn = dx >= 0 ? 1 : -1;
    return "M " + a.x.toFixed(1) + " " + a.y.toFixed(1)
      + " C " + (a.x + sgn * bend * 0.25).toFixed(1) + " " + (a.y + bend).toFixed(1)
      + ", " + (b.x - sgn * bend * 0.25).toFixed(1) + " " + (b.y + bend).toFixed(1)
      + ", " + b.x.toFixed(1) + " " + b.y.toFixed(1);
  }

  function paintWires() {
    const g = document.getElementById("asm-wires");
    if (!g) return;
    const task = cur();
    const st = stateOf(task);
    const wires = task.lockedWiring ? task.wiring : st.wires;
    let s = "";
    wires.forEach((w, i) => {
      const a = pinPos(w.a);
      const b = pinPos(w.b);
      if (!a || !b) return;
      const d = wirePath(a, b);
      s += '<g class="asm-wire' + (task.lockedWiring ? " fixed" : "") + '" data-wire="' + i + '">'
        + '<path class="wire-line" d="' + d + '"/>'
        + '<path class="wire-hit" d="' + d + '"/></g>';
    });
    g.innerHTML = s;
  }

  function paintPreview() {
    const g = document.getElementById("asm-preview");
    if (!g) return;
    if (!S.preview) { g.innerHTML = ""; return; }
    const task = cur();
    let s = "";
    task.wiring.forEach((w) => {
      const a = pinPos(w.a);
      const b = pinPos(w.b);
      if (!a || !b) return;
      s += '<path class="wire-preview" d="' + wirePath(a, b) + '"/>';
    });
    g.innerHTML = s;
  }

  function updateWireCount() {
    const el = document.getElementById("asm-wire-count");
    if (!el) return;
    const task = cur();
    if (task.lockedWiring) {
      el.innerHTML = '<span class="wc-ok">' + ICONS.check + "</span> 模型接线已固定（" + task.wiring.length + " 条），不需要你再接";
      return;
    }
    const n = stateOf(task).wires.length;
    el.innerHTML = "已接 <b>" + n + "</b> 条线 · 目标 " + task.wiring.length + " 条";
  }

  function paintSel() {
    document.querySelectorAll("#asm-svg .asm-pin.sel").forEach((e) => e.classList.remove("sel"));
    if (!S.sel) return;
    document.querySelectorAll('#asm-svg .asm-pin[data-pin="' + S.sel + '"]').forEach((e) => e.classList.add("sel"));
  }

  /* ---------------- 画布交互 ---------------- */
  function toSvg(ev) {
    const svg = document.getElementById("asm-svg");
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = ev.clientX;
    pt.y = ev.clientY;
    const m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = pt.matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }

  function bindCanvas() {
    const svg = document.getElementById("asm-svg");
    if (!svg) return;

    svg.addEventListener("pointerdown", (e) => {
      const pin = e.target.closest("[data-pin]");
      if (pin) {
        e.preventDefault();
        onPin(pin.getAttribute("data-pin"));
        return;
      }
      const wire = e.target.closest(".asm-wire");
      if (wire) {
        const i = Number(wire.getAttribute("data-wire"));
        if (S.preview) return;
        stateOf(cur()).wires.splice(i, 1);
        saveStates();
        paintWires();
        updateWireCount();
        toast("已删除这条连线");
        return;
      }
      const part = e.target.closest(".asm-part");
      if (part && !cur().lockedWiring) {
        const id = part.getAttribute("data-part");
        const pos = stateOf(cur()).pos[id];
        const pt = toSvg(e);
        S.drag = { id: id, dx: pt.x - pos.x, dy: pt.y - pos.y, move: false };
        try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
    });

    svg.addEventListener("pointermove", (e) => {
      if (!S.drag) return;
      const task = cur();
      const st = stateOf(task);
      const part = task.parts.find((p) => p.id === S.drag.id);
      const k = A.KINDS[part.kind];
      const pt = toSvg(e);
      let x = pt.x - S.drag.dx;
      let y = pt.y - S.drag.dy;
      x = Math.max(4, Math.min(VB.w - k.w - 4, x));
      y = Math.max(WORK.y - 30, Math.min(VB.h - k.h - 26, y));
      st.pos[S.drag.id] = { x: x, y: y };
      S.drag.move = true;
      const g = document.querySelector('#asm-parts [data-part="' + S.drag.id + '"]');
      if (g) g.setAttribute("transform", "translate(" + x + "," + y + ")");
      paintWires();
    });

    const up = () => {
      if (!S.drag) return;
      if (S.drag.move) saveStates();
      S.drag = null;
    };
    svg.addEventListener("pointerup", up);
    svg.addEventListener("pointercancel", up);
    svg.addEventListener("pointerleave", up);
  }

  function onPin(id) {
    const task = cur();
    if (task.lockedWiring) {
      toast("本题接线已固定，直接写代码就行");
      return;
    }
    if (!S.sel) {
      S.sel = id;
      paintSel();
      return;
    }
    if (S.sel === id) {
      S.sel = null;
      paintSel();
      return;
    }
    const st = stateOf(task);
    const key = wkey(S.sel, id);
    const idx = st.wires.findIndex((w) => wkey(w.a, w.b) === key);
    if (idx >= 0) {
      st.wires.splice(idx, 1);
      toast("两端已经连过了，已删除这条线");
    } else if (st.wires.length >= 12) {
      toast("线太多了，先删掉几条再接", "bad");
    } else {
      st.wires.push({ a: S.sel, b: id });
    }
    S.sel = null;
    saveStates();
    paintWires();
    paintSel();
    updateWireCount();
  }

  /* ---------------- 批改 ---------------- */
  function pinName(task, id) {
    if (id.indexOf(".") < 0) return id;
    const pid = id.split(".")[0];
    const pn = id.split(".")[1];
    const part = task.parts.find((p) => p.id === pid);
    return part ? part.label + " · " + pn : id;
  }

  function checkWires(task, wires) {
    const want = task.wiring.map((w) => wkey(w.a, w.b));
    const got = wires.map((w) => wkey(w.a, w.b));
    const items = task.wiring.map((w) => {
      const hit = got.indexOf(wkey(w.a, w.b)) >= 0;
      return {
        ok: hit,
        label: pinName(task, w.a) + " → " + pinName(task, w.b),
        note: w.note || ""
      };
    });
    const extra = wires.filter((w) => want.indexOf(wkey(w.a, w.b)) < 0)
      .map((w) => pinName(task, w.a) + " → " + pinName(task, w.b));
    const matched = items.filter((i) => i.ok).length;
    return {
      items: items,
      extra: extra,
      ok: matched === items.length && extra.length === 0,
      matched: matched,
      total: items.length,
      ratio: items.length ? matched / items.length : 1
    };
  }

  async function run() {
    const task = cur();
    const cfg = LEVELS[task.level];
    const st = stateOf(task);
    const btn = document.getElementById("asm-run");
    const host = document.getElementById("asm-result");
    if (!btn || !host) return;

    clearTimer();
    btn.disabled = true;
    btn.innerHTML = '<span class="thinking"><i></i><i></i><i></i></span> 批改中';
    host.innerHTML = '<div class="diag loading"><div class="diag-head"><span class="spark">' + ICONS.spark
      + '</span>正在核对电路与代码<span class="badge">静态批改</span></div>'
      + '<div class="diag-body">' + (cfg.need.wire ? "逐条比对连线… " : "") + (cfg.need.code ? "检查关键代码步骤…" : "") + "</div></div>";

    const wireRes = cfg.need.wire ? checkWires(task, st.wires) : null;

    let codeRes = null;
    let diag = null;
    if (cfg.need.code) {
      try {
        codeRes = await window.Runner.run(st.code, task);
      } catch (e) {
        codeRes = { status: "engine-error", cases: [], engineError: e.message };
      }
      diag = window.Diagnose.analyze(st.code, task, codeRes);
    }

    btn.disabled = false;
    btn.innerHTML = ICONS.play + " 运行并批改";

    const passCases = codeRes ? (codeRes.cases || []).filter((c) => c.pass).length : 0;
    const totalCases = codeRes ? (codeRes.cases || []).length : 0;
    const codeOk = !codeRes || codeRes.status === "pass";
    const wireOk = !wireRes || wireRes.ok;

    const parts = [];
    let score;
    if (cfg.need.wire && cfg.need.code) {
      const w = wireRes.ratio * 0.5;
      const c = (codeOk ? 1 : (totalCases ? passCases / totalCases : 0)) * 0.5;
      let extraPenalty = wireRes.extra.length ? Math.min(0.15, wireRes.extra.length * 0.05) : 0;
      score = Math.round((w + c - extraPenalty) * 100);
    } else if (cfg.need.wire) {
      score = Math.round(wireRes.ratio * 100) - (wireRes.extra.length ? Math.min(15, wireRes.extra.length * 5) : 0);
    } else {
      score = codeOk ? 100 : (totalCases ? Math.round((passCases / totalCases) * 100) : 0);
    }
    score = Math.max(0, Math.min(100, score));
    const allOk = wireOk && codeOk;

    host.innerHTML = panelHTML(task, cfg, score, allOk, wireRes, codeRes, diag, passCases, totalCases);

    /* 记录完成 */
    if (allOk) {
      const done = Store.get("asmDone", {}) || {};
      if (!done[task.id]) {
        done[task.id] = Date.now();
        Store.set("asmDone", done);
        paintProgress();
      }
      setHint("全部正确，" + 3 + " 秒后进入下一题 · <button class=\"linklike\" id=\"asm-stay\">留在这题</button>", "auto");
      const stay = document.getElementById("asm-stay");
      if (stay) stay.addEventListener("click", () => { clearTimer(); setHint("已留在本题，点「下一题」继续"); });
      scheduleNext();
    } else {
      setHint(cfg.need.code && !codeOk ? "还有关键步骤没对上，按提示补上再试" : "电路还差几条线，点引脚补齐");
    }
  }

  function scheduleNext() {
    const tasks = list();
    if (S.idx[S.level] >= tasks.length - 1) {
      setHint("这是本模块最后一题，全部通过后可以切换上面的一级/二级/三级继续", "auto");
      return;
    }
    let left = 3;
    const tick = () => {
      left -= 1;
      if (left <= 0) {
        clearTimer();
        go(1);
        return;
      }
      const cell = document.getElementById("asm-hint");
      if (!cell) { clearTimer(); return; }
      cell.innerHTML = "全部正确，" + left + " 秒后进入下一题 · <button class=\"linklike\" id=\"asm-stay\">留在这题</button>";
      const stay = document.getElementById("asm-stay");
      if (stay) stay.addEventListener("click", () => { clearTimer(); setHint("已留在本题，点「下一题」继续"); });
      S.timer = setTimeout(tick, 1000);
    };
    S.timer = setTimeout(tick, 1000);
  }

  function panelHTML(task, cfg, score, allOk, wireRes, codeRes, diag, passCases, totalCases) {
    let s = '<div class="asm-result">';
    s += '<div class="res-head ' + (allOk ? "ok" : "bad") + '">'
      + (allOk ? ICONS.check : ICONS.x)
      + "<span>" + (allOk ? "接线与代码全部正确" : "还差一点，看下面的逐项反馈") + "</span>"
      + '<span class="score">' + score + " 分</span></div>";

    s += '<div class="res-body">';

    if (wireRes) {
      s += '<div class="asm-sec"><div class="asm-sec-title">' + ICONS.puzzle + " 接线检查 <span class=\"sub\">"
        + wireRes.matched + " / " + wireRes.total + " 条正确</span></div>";
      wireRes.items.forEach((it) => {
        s += '<div class="asm-check ' + (it.ok ? "ok" : "bad") + '">'
          + '<span class="mark">' + (it.ok ? "✓" : "✕") + "</span>"
          + '<span class="txt"><b>' + esc(it.label) + "</b>"
          + (it.ok ? "" : '<i>' + esc(it.note) + "</i>") + "</span></div>";
      });
      if (wireRes.extra.length) {
        s += '<div class="asm-extra">多余的连线（不该接）：' + wireRes.extra.map(esc).join("、") + "</div>";
      }
      s += "</div>";
    }

    if (codeRes) {
      s += '<div class="asm-sec"><div class="asm-sec-title">' + ICONS.code + " 代码检查 <span class=\"sub\">"
        + passCases + " / " + totalCases + " 个关键点</span></div>";
      if (codeRes.status === "compile-error") {
        const errs = (codeRes.compile && codeRes.compile.errors) || [];
        errs.slice(0, 4).forEach((e) => {
          s += '<div class="asm-check bad"><span class="mark">!</span><span class="txt"><b>第 ' + e.line + " 行</b><i>" + esc(e.message) + "</i></span></div>";
        });
      } else {
        (codeRes.cases || []).forEach((c) => {
          s += '<div class="asm-check ' + (c.pass ? "ok" : "bad") + '">'
            + '<span class="mark">' + (c.pass ? "✓" : "✕") + "</span>"
            + '<span class="txt"><b>' + esc(c.label) + "</b>"
            + (c.pass ? "" : "<i>" + esc(hintOf(task, c.label)) + "</i>") + "</span></div>";
        });
      }
      s += "</div>";
    }

    if (diag && diag.tip && !allOk) {
      s += '<div class="asm-tip">' + ICONS.bulb + "<span>" + esc(diag.tip) + "</span></div>";
    }
    if (allOk && task.note) {
      s += '<div class="asm-tip ok">' + ICONS.bulb + "<span><b>工程经验：</b>" + esc(task.note) + "</span></div>";
    }

    s += "</div></div>";
    return s;
  }

  function hintOf(task, label) {
    const c = (task.checks || []).find((x) => x.label === label);
    return c && c.hint ? c.hint : "对照题目要求检查这一步。";
  }

  window.Assembly = { view: view, mount: mount };
})();
