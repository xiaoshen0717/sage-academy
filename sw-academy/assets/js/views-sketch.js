/* ==========================================================
   Views 7：在线草图
   左侧给出带尺寸标注的模板，右侧 mm 网格画布上临摹。
   批改时逐个形状比对（类型 / 位置 / 尺寸），支持矩形用 4 条线绘制。
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS, Store, toast } = window.U;
  const TOL = 8;              // 判定容差 mm
  const GRID = 5;             // 吸附网格 mm

  const S = {
    i: 0, tool: "sel", pending: null, dragV: null, dragMoved: false, downAt: null,
    ghostBy: {}, marks: null, timer: null, fully: false,
    grid: false, selIdx: -1, mod: null
  };

  const list = () => window.SKETCHES;
  const cur = () => list()[S.i];

  /* ---------------- 存取 ---------------- */
  function getDraw(id) { return Store.get("sketchdraw", {})[id] || []; }
  function setDraw(id, arr) {
    const all = Store.get("sketchdraw", {});
    all[id] = arr;
    Store.set("sketchdraw", all);
  }
  /* 已标注的尺寸约束：{ idx, kind: len|dia|w|h, value } */
  function getDims(id) { return Store.get("sketchdims", {})[id] || []; }
  function setDims(id, arr) {
    const all = Store.get("sketchdims", {});
    all[id] = arr;
    Store.set("sketchdims", all);
  }
  function saveDraw(arr) {
    S.marks = null;
    hideDim();
    setDraw(cur().id, arr);
    setDims(cur().id, getDims(cur().id).filter((d) => d.idx >= 0 && d.idx < arr.length));
    renderUser();
    renderRels();
    renderDimsLayer();
    renderTree();
    updateStatus();
  }
  /* 实体是否已被尺寸约束（矩形需要宽+高两条） */
  function covered(i, s) {
    const dims = getDims(cur().id);
    if (s.t === "rect") return dims.some((d) => d.idx === i && d.kind === "w") && dims.some((d) => d.idx === i && d.kind === "h");
    return dims.some((d) => d.idx === i);
  }

  /* ---------------- 几何工具 ---------------- */
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  function fmt(v) { const r = Math.round(v * 10) / 10; return (r % 1 === 0) ? String(r) : r.toFixed(1); }
  function snap(v, max) { return Math.min(max, Math.max(0, Math.round(v / GRID) * GRID)); }

  function shapeSvg(s, cls, extra) {
    const a = extra || "";
    if (s.t === "line") return '<line class="' + cls + '" x1="' + s.x1 + '" y1="' + s.y1 + '" x2="' + s.x2 + '" y2="' + s.y2 + '"' + a + "/>";
    if (s.t === "rect") return '<rect class="' + cls + '" x="' + s.x + '" y="' + s.y + '" width="' + s.w + '" height="' + s.h + '" rx="1.5"' + a + "/>";
    if (s.t === "circle") return '<circle class="' + cls + '" cx="' + s.cx + '" cy="' + s.cy + '" r="' + s.r + '"' + a + "/>";
    return "";
  }

  /* ---------------- 匹配 ---------------- */
  function shapeMatch(t, u) {
    if (t.t !== u.t) return false;
    if (t.t === "line") return (dist(t.x1, t.y1, u.x1, u.y1) <= TOL && dist(t.x2, t.y2, u.x2, u.y2) <= TOL)
      || (dist(t.x1, t.y1, u.x2, u.y2) <= TOL && dist(t.x2, t.y2, u.x1, u.y1) <= TOL);
    if (t.t === "rect") return dist(t.x, t.y, u.x, u.y) <= TOL && Math.abs(t.w - u.w) <= TOL && Math.abs(t.h - u.h) <= TOL;
    if (t.t === "circle") return dist(t.cx, t.cy, u.cx, u.cy) <= TOL * 1.2 && Math.abs(t.r - u.r) <= TOL;
    return false;
  }
  function shapeDist(t, u) {
    if (t.t !== u.t) return Infinity;
    if (t.t === "line") return Math.min(
      dist(t.x1, t.y1, u.x1, u.y1) + dist(t.x2, t.y2, u.x2, u.y2),
      dist(t.x1, t.y1, u.x2, u.y2) + dist(t.x2, t.y2, u.x1, u.y1));
    if (t.t === "rect") return dist(t.x, t.y, u.x, u.y) + Math.abs(t.w - u.w) + Math.abs(t.h - u.h);
    if (t.t === "circle") return dist(t.cx, t.cy, u.cx, u.cy) + Math.abs(t.r - u.r);
    return Infinity;
  }
  /* 目标矩形：允许用户画一个矩形，或 4 条边线 */
  function matchRectByLines(t, users) {
    const edges = [
      { t: "line", x1: t.x, y1: t.y, x2: t.x + t.w, y2: t.y },
      { t: "line", x1: t.x + t.w, y1: t.y, x2: t.x + t.w, y2: t.y + t.h },
      { t: "line", x1: t.x + t.w, y1: t.y + t.h, x2: t.x, y2: t.y + t.h },
      { t: "line", x1: t.x, y1: t.y + t.h, x2: t.x, y2: t.y }
    ];
    const picked = [];
    const used = users.map(() => false);
    for (const e of edges) {
      let best = -1, bd = Infinity;
      users.forEach((u, i) => {
        if (used[i]) return;
        const d = shapeDist(e, u);
        if (d < bd) { bd = d; best = i; }
      });
      if (best < 0 || !shapeMatch(e, users[best])) return null;
      used[best] = true;
      picked.push(best);
    }
    return picked;
  }

  function descShape(s) {
    if (s.t === "line") return "直线 (" + fmt(s.x1) + "," + fmt(s.y1) + ") → (" + fmt(s.x2) + "," + fmt(s.y2) + ")";
    if (s.t === "rect") return "矩形 起点 (" + fmt(s.x) + "," + fmt(s.y) + ")，尺寸 " + fmt(s.w) + " × " + fmt(s.h);
    if (s.t === "circle") return "圆 圆心 (" + fmt(s.cx) + "," + fmt(s.cy) + ")，直径 Ø" + fmt(s.r * 2);
    return "";
  }

  /* ---------------- SW 风格交互辅助 ---------------- */
  const TOOL_ICONS = {
    sel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M6.5 3.5 18 13.2l-5.5 1 2.9 6.1-2.7 1.3-2.9-6.2-3.3 3.3Z"/></svg>',
    line: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M6 18 18 6"/><circle cx="6" cy="18" r="1.7" fill="currentColor" stroke="none"/><circle cx="18" cy="6" r="1.7" fill="currentColor" stroke="none"/></svg>',
    rect: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="6" width="16" height="12"/></svg>',
    circle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="7.5"/><path d="M12 12h7.5" stroke-dasharray="2 2"/></svg>',
    dim: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M5 8v8M19 8v8M5 12h14"/><path d="m8 9-3 3 3 3M16 9l3 3-3 3"/></svg>',
    del: null /* 用 ICONS.trash */
  };
  function toolBtn(t, label) {
    const ico = t === "del" ? ICONS.trash : TOOL_ICONS[t];
    return '<button class="sk-tool' + (S.tool === t ? " active" : "") + '" data-tool="' + t + '" title="' + label + '">'
      + '<span class="sk-ico">' + ico + "</span><span>" + label + "</span></button>";
  }

  /* SW 式中心原点：X 向右，Y 向上（显示层换算，内部坐标不变） */
  function originGroup(light) {
    const task = cur();
    const x = task.cw / 2, y = task.ch / 2;
    const c = light ? "#d99a94" : "#c0392b";
    return '<g class="sk-origin" transform="translate(' + x + "," + y + ')">'
      + '<line x1="0" y1="0" x2="34" y2="0" stroke="' + c + '" stroke-width="1.5" marker-end="url(#sk-oarr)"/>'
      + '<line x1="0" y1="0" x2="0" y2="-34" stroke="' + c + '" stroke-width="1.5" marker-end="url(#sk-oarr)"/>'
      + '<circle cx="0" cy="0" r="3.4" fill="none" stroke="' + c + '" stroke-width="1.5"/>'
      + "</g>";
  }

  function updateCoords(p) {
    const el = document.getElementById("sk-coord");
    if (!el) return;
    if (!p) { el.textContent = "x: — , y: —"; return; }
    const task = cur();
    el.textContent = "x: " + Math.round(p.rx - task.cw / 2) + " , y: " + Math.round(task.ch / 2 - p.ry) + " mm";
  }

  function updateStatus() {
    const el = document.getElementById("sk-status");
    if (!el) return;
    const arr = getDraw(cur().id);
    const fully = arr.length > 0 && arr.every((s, i) => covered(i, s));
    el.innerHTML = fully
      ? '<span class="st-chip st-full">完全定义</span> · 实体 ' + arr.length
      : '<span class="st-chip st-under">欠定义</span> · 实体 ' + arr.length;
  }

  /* 推断线：拖动点与原点 / 已有端点、圆心对齐时出现黄色虚线 */
  function inferGuides(p) {
    const task = cur();
    const pts = [[0, 0]];
    getDraw(cur().id).forEach((s) => {
      if (s.t === "line") pts.push([s.x1, s.y1], [s.x2, s.y2]);
      else if (s.t === "rect") pts.push([s.x, s.y], [s.x + s.w, s.y], [s.x + s.w, s.y + s.h], [s.x, s.y + s.h]);
      else pts.push([s.cx, s.cy]);
    });
    let h = "";
    const eps = 2.2;
    pts.forEach(([rx, ry]) => {
      if (Math.abs(rx - p.x) <= eps && rx > 6 && rx < task.cw - 6)
        h += '<line class="sk-infer" x1="' + rx + '" y1="0" x2="' + rx + '" y2="' + task.ch + '"/>';
      if (Math.abs(ry - p.y) <= eps && ry > 6 && ry < task.ch - 6)
        h += '<line class="sk-infer" x1="0" y1="' + ry + '" x2="' + task.cw + '" y2="' + ry + '"/>';
    });
    return h;
  }

  /* 智能尺寸：点实体 → SW「修改」框输入数值 → 尺寸驱动几何 */
  function shapeName(arr, i) {
    const counts = {};
    for (let k = 0; k <= i; k++) counts[arr[k].t] = (counts[arr[k].t] || 0) + 1;
    return { line: "直线", rect: "矩形", circle: "圆" }[arr[i].t] + counts[arr[i].t];
  }

  function openModBox(e, idx, kind) {
    const task = cur();
    const s = getDraw(task.id)[idx];
    const wrap = document.querySelector(".sk-canvas-wrap");
    const boxEl = document.getElementById("sk-modbox");
    if (!wrap || !boxEl) return;
    let v = 0;
    if (kind === "dia") v = s.r * 2;
    else if (kind === "len") v = dist(s.x1, s.y1, s.x2, s.y2);
    else if (kind === "w") v = s.w;
    else v = s.h;
    boxEl.innerHTML = '<div class="mb-title"><b>' + esc(shapeName(getDraw(task.id), idx)) + "</b> · 修改</div>"
      + '<div class="mb-row"><input id="sk-modval" type="number" min="0.1" step="0.1" value="' + (Math.round(v * 10) / 10) + '"><span class="mb-unit">mm</span></div>'
      + '<div class="mb-foot">'
      + '<button class="mb-btn mb-ok" id="sk-mod-ok" title="应用尺寸驱动">✓</button>'
      + '<button class="mb-btn mb-no" id="sk-mod-no" title="取消">✕</button>'
      + "</div>";
    boxEl.style.display = "block";
    const wr = wrap.getBoundingClientRect();
    boxEl.style.left = Math.min(wr.width - 132, Math.max(4, e.clientX - wr.left - 50)) + "px";
    boxEl.style.top = Math.min(wr.height - 92, Math.max(4, e.clientY - wr.top - 58)) + "px";
    S.mod = { idx, kind };
    const inp = document.getElementById("sk-modval");
    inp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") applyMod();
      if (ev.key === "Escape") closeModBox();
      ev.stopPropagation();
    });
    inp.focus();
    inp.select();
  }

  function closeModBox() {
    const b = document.getElementById("sk-modbox");
    if (b) b.style.display = "none";
    S.mod = null;
  }

  function applyMod() {
    if (!S.mod) return;
    const task = cur();
    const v = parseFloat(document.getElementById("sk-modval").value);
    if (!(v > 0)) { toast("请输入大于 0 的数值", "bad"); return; }
    const arr = getDraw(task.id);
    const s = arr[S.mod.idx];
    if (!s) { closeModBox(); return; }
    const kind = S.mod.kind;
    if (kind === "dia") s.r = v / 2;
    else if (kind === "len") {
      const L = dist(s.x1, s.y1, s.x2, s.y2) || 1;
      s.x2 = Math.round((s.x1 + ((s.x2 - s.x1) / L) * v) * 10) / 10;
      s.y2 = Math.round((s.y1 + ((s.y2 - s.y1) / L) * v) * 10) / 10;
    } else if (kind === "w") s.w = v;
    else s.h = v;
    const dims = getDims(task.id).filter((d) => !(d.idx === S.mod.idx && d.kind === kind));
    dims.push({ idx: S.mod.idx, kind, value: v });
    setDims(task.id, dims);
    S.marks = null;
    S.selIdx = S.mod.idx;
    setDraw(task.id, arr);
    closeModBox();
    renderUser();
    renderDimsLayer();
    renderTree();
    updateStatus();
    toast("尺寸已驱动：" + fmt(v) + " mm", "ok");
  }

  function hideDim() {
    const t = document.getElementById("sk-dimtip");
    if (t) t.style.display = "none";
  }

  /* 删除实体并平移尺寸约束索引 */
  function removeShape(i) {
    const task = cur();
    const arr = getDraw(task.id);
    if (i < 0 || i >= arr.length) return;
    arr.splice(i, 1);
    const dims = getDims(task.id)
      .filter((d) => d.idx !== i)
      .map((d) => d.idx > i ? { idx: d.idx - 1, kind: d.kind, value: d.value } : d);
    setDims(task.id, dims);
    S.selIdx = -1;
    saveDraw(arr);
  }

  /* 几何关系徽章：自动识别水平 / 竖直直线 */
  function shapeRels(s) {
    if (s.t !== "line") return "";
    if (Math.abs(s.y1 - s.y2) < 0.6) return "水平";
    if (Math.abs(s.x1 - s.x2) < 0.6) return "竖直";
    return "";
  }

  function renderRels() {
    const g = document.getElementById("sk-rels");
    if (!g) return;
    const arr = getDraw(cur().id);
    g.innerHTML = arr.map((s, i) => {
      const rel = shapeRels(s);
      if (!rel) return "";
      const mx = (s.x1 + s.x2) / 2, my = (s.y1 + s.y2) / 2;
      const sym = rel === "水平" ? "═" : "∥";
      return '<g class="sk-rel" transform="translate(' + mx + "," + my + ')">'
        + '<rect x="-8" y="-7" width="16" height="14" rx="2.5"/>'
        + '<text y="4">' + sym + "</text>"
        + '<title>' + rel + " · " + shapeName(arr, i) + "</title></g>";
    }).join("");
  }

  /* 已标注尺寸的显示层（SW 蓝色标注样式） */
  function renderDimsLayer() {
    const g = document.getElementById("sk-dims2");
    if (!g) return;
    const task = cur();
    const arr = getDraw(task.id);
    const dims = getDims(task.id);
    g.innerHTML = dims.map((d) => {
      const s = arr[d.idx];
      if (!s) return "";
      let x1, y1, x2, y2, label;
      if (d.kind === "len") {
        const L = dist(s.x1, s.y1, s.x2, s.y2) || 1;
        const nx = -(s.y2 - s.y1) / L * 8, ny = (s.x2 - s.x1) / L * 8;
        x1 = s.x1 + nx; y1 = s.y1 + ny; x2 = s.x2 + nx; y2 = s.y2 + ny;
        label = fmt(d.value);
      } else if (d.kind === "dia") {
        x1 = s.cx; y1 = s.cy; x2 = s.cx + s.r; y2 = s.cy;
        label = "Ø" + fmt(d.value);
      } else if (d.kind === "w") {
        x1 = s.x; y1 = s.y - 9; x2 = s.x + s.w; y2 = s.y - 9;
        label = fmt(d.value);
      } else {
        x1 = s.x - 9; y1 = s.y; x2 = s.x - 9; y2 = s.y + s.h;
        label = fmt(d.value);
      }
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const vert = Math.abs(x2 - x1) < Math.abs(y2 - y1);
      return '<g class="sk-dimg" data-dimidx="' + d.idx + '" data-dimkind="' + d.kind + '" style="cursor:pointer">'
        + '<line class="sk-dimL" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" marker-start="url(#sk-darr)" marker-end="url(#sk-darr)"/>'
        + '<text class="sk-dimT" x="' + (vert ? mx - 8 : mx) + '" y="' + (vert ? my : my - 4) + '">' + esc(label) + "</text></g>";
    }).join("");
  }

  /* FeatureManager 风格特征树 */
  function renderTree() {
    const el = document.getElementById("sk-tree");
    if (!el) return;
    const task = cur();
    const arr = getDraw(task.id);
    const dims = getDims(task.id);
    const items = arr.map((s, i) => {
      const cov = covered(i, s);
      return '<span class="tr-item' + (S.selIdx === i ? " sel" : "") + '" data-selidx="' + i + '" title="' + esc(shapeName(arr, i)) + " · " + (cov ? "已定义" : "欠定义") + '">'
        + '<span class="tr-ico">' + ({ line: "／", rect: "▭", circle: "○" }[s.t]) + "</span>"
        + "<span>" + esc(shapeName(arr, i)) + "</span>"
        + '<i class="tr-st' + (cov ? " ok" : "") + '">' + (cov ? "已定义" : "欠定义") + "</i>"
        + '<button class="tr-del" data-delidx="' + i + '" title="删除">✕</button></span>';
    }).join("");
    const dimItems = dims.map((d) =>
      '<span class="tr-dim" title="尺寸约束">' + ({ len: "", dia: "Ø", w: "", h: "" }[d.kind] || "") + fmt(d.value) + "</span>").join("");
    el.innerHTML = '<span class="tr-root">▤ 草图1</span>' + (items || '<span class="tr-empty">空草图——先用左侧工具画点什么</span>')
      + (dims.length ? '<span class="tr-root">▤ 注解</span>' + dimItems : "");
  }

  /* ---------------- SVG 渲染 ---------------- */
  function gridDefs() {
    return '<defs><pattern id="sk-grid" width="' + GRID + '" height="' + GRID + '" patternUnits="userSpaceOnUse">'
      + '<path d="M ' + GRID + ' 0 H 0 V ' + GRID + '" fill="none" stroke="var(--line)" stroke-width="0.4" opacity="0.55"/></pattern>'
      + '<marker id="sk-oarr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0 0 10 5 0 10z" fill="#c0392b"/></marker>'
      + '<marker id="sk-darr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="#1e6db4"/></marker></defs>';
  }

  function renderTemplate() {
    const svg = document.getElementById("sk-tpl");
    if (!svg) return;
    const task = cur();
    let h = '<rect width="' + task.cw + '" height="' + task.ch + '" fill="url(#sk-grid)"/>'
      + '<rect class="sk-sheet" x="5" y="5" width="' + (task.cw - 10) + '" height="' + (task.ch - 10) + '" rx="2"/>'
      + originGroup(true);
    h += '<g>' + task.shapes.map((s) => shapeSvg(s, "sk-tpl-shape")).join("") + "</g>";
    /* 圆心标记 */
    h += "<g>" + task.shapes.filter((s) => s.t === "circle").map((s) => {
      const l = Math.min(10, s.r * 0.45);
      return '<line class="sk-center" x1="' + (s.cx - l) + '" y1="' + s.cy + '" x2="' + (s.cx + l) + '" y2="' + s.cy + '"/>'
        + '<line class="sk-center" x1="' + s.cx + '" y1="' + (s.cy - l) + '" x2="' + s.cx + '" y2="' + (s.cy + l) + '"/>';
    }).join("") + "</g>";
    h += "<g>" + task.dims.map((d) => {
      let x1, y1, x2, y2;
      if (d.t === "h") { x1 = d.x1; y1 = d.y; x2 = d.x2; y2 = d.y; }
      else if (d.t === "v") { x1 = d.x; y1 = d.y1; x2 = d.x; y2 = d.y2; }
      else { x1 = d.x1; y1 = d.y1; x2 = d.x2; y2 = d.y2; }
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const vertical = d.t === "v" || (d.t === "r" && Math.abs(x2 - x1) < Math.abs(y2 - y1));
      const tx = vertical ? mx - 7 : mx;
      const ty = vertical ? my : my - 4;
      return '<line class="sk-dim" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" marker-start="url(#sk-ar)" marker-end="url(#sk-ar)"/>'
        + '<text class="sk-dimtxt" x="' + tx + '" y="' + ty + '">' + esc(d.label) + "</text>";
    }).join("") + "</g>";
    svg.setAttribute("viewBox", "0 0 " + task.cw + " " + task.ch);
    svg.innerHTML = '<defs><marker id="sk-ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="var(--brand)"/></marker></defs>' + h;
  }

  function renderEditor() {
    const svg = document.getElementById("sk-canvas");
    if (!svg) return;
    const task = cur();
    svg.setAttribute("viewBox", "0 0 " + task.cw + " " + task.ch);
    svg.innerHTML = gridDefs()
      + '<rect id="sk-gridrect" width="' + task.cw + '" height="' + task.ch + '" fill="url(#sk-grid)" style="display:' + (S.grid ? "" : "none") + '"/>'
      + originGroup()
      + '<g id="sk-ghost"></g><g id="sk-user"></g><g id="sk-rels"></g><g id="sk-dims2"></g><g id="sk-preview"></g><g id="sk-handles"></g>';
    renderGhost();
    renderUser();
    renderRels();
    renderDimsLayer();
    renderTree();
  }

  function renderGhost() {
    const g = document.getElementById("sk-ghost");
    if (!g) return;
    const task = cur();
    const on = S.ghostBy[task.id];
    g.style.display = on ? "" : "none";
    g.innerHTML = task.shapes.map((s) => shapeSvg(s, "sk-ghost")).join("");
    const btn = document.getElementById("sk-ghost-lbl");
    if (btn) btn.textContent = on ? "底图 开" : "底图 关";
  }

  function renderUser() {
    const g = document.getElementById("sk-user");
    if (!g) return;
    const arr = getDraw(cur().id);
    g.innerHTML = arr.map((s, i) => {
      let cls = "sk-u";
      if (S.marks) cls = S.marks[i] === "ok" ? "sk-u sk-u-full" : "sk-u sk-u-extra";
      else if (covered(i, s)) cls = "sk-u sk-u-full";
      if (S.selIdx === i) cls += " sk-u-sel";
      return shapeSvg(s, cls);
    }).join("");
  }

  /* ---------------- 绘制交互（SolidWorks 点-点式） ---------------- */
  function svgPt(svg, ev) {
    const pt = svg.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    const m = svg.getScreenCTM();
    if (!m) return null;
    const p = pt.matrixTransform(m.inverse());
    const task = cur();
    return { x: snap(p.x, task.cw), y: snap(p.y, task.ch), rx: p.x, ry: p.y };
  }

  function hitTest(p) {
    const arr = getDraw(cur().id);
    for (let i = arr.length - 1; i >= 0; i--) {
      const s = arr[i];
      if (s.t === "line") {
        const len = dist(s.x1, s.y1, s.x2, s.y2) || 1;
        const t2 = ((p.x - s.x1) * (s.x2 - s.x1) + (p.y - s.y1) * (s.y2 - s.y1)) / (len * len);
        const cx = s.x1 + t2 * (s.x2 - s.x1), cy = s.y1 + t2 * (s.y2 - s.y1);
        if (t2 >= -0.05 && t2 <= 1.05 && dist(p.x, p.y, cx, cy) <= TOL) return i;
      } else if (s.t === "rect") {
        const dx = Math.max(s.x - p.x, 0, p.x - (s.x + s.w));
        const dy = Math.max(s.y - p.y, 0, p.y - (s.y + s.h));
        const onBorder = (Math.abs(p.x - s.x) <= TOL || Math.abs(p.x - s.x - s.w) <= TOL) && p.y >= s.y - TOL && p.y <= s.y + s.h + TOL
          || (Math.abs(p.y - s.y) <= TOL || Math.abs(p.y - s.y - s.h) <= TOL) && p.x >= s.x - TOL && p.x <= s.x + s.w + TOL;
        if (onBorder && dx === 0 && dy === 0) return i;
        if (dx <= TOL && dy <= TOL && (Math.abs(p.x - s.x) <= TOL || Math.abs(p.x - s.x - s.w) <= TOL || Math.abs(p.y - s.y) <= TOL || Math.abs(p.y - s.y - s.h) <= TOL)) return i;
      } else if (s.t === "circle") {
        const d = dist(p.x, p.y, s.cx, s.cy);
        if (Math.abs(d - s.r) <= TOL) return i;
      }
    }
    return -1;
  }

  function previewEl(tag, attrs, prefix) {
    const g = document.getElementById("sk-preview");
    if (!g) return;
    g.innerHTML = (prefix || "") + "<" + tag + " " + attrs.map((a) => a[0] + '="' + a[1] + '"').join(" ") + ' class="sk-pv"/>';
  }

  /* 左下角消息区：像 SW 一样提示当前该做什么 */
  function updateDrawMsg() {
    const el = document.getElementById("sk-msg");
    if (!el) return;
    const pend = !!S.pending;
    el.textContent = {
      sel: "单击选中实体 · 拖动绿色控制点修改形状",
      line: pend ? "单击下一点继续（链式画线）· Esc / 右键结束" : "单击确定起点",
      rect: pend ? "单击对角完成矩形" : "单击第一个角",
      circle: pend ? "单击确定半径" : "单击圆心",
      dim: "单击实体 → 在「修改」框输入尺寸驱动几何",
      del: "单击要删除的实体"
    }[S.tool] || "";
  }

  /* Esc / 右键：结束链条并取消选择（SW 结束草图实体） */
  function escPending() {
    S.pending = null;
    S.dragMoved = false;
    S.selIdx = -1;
    const pg = document.getElementById("sk-preview");
    if (pg) pg.innerHTML = "";
    renderUser();
    renderHandles();
    renderTree();
    updateDrawMsg();
  }

  /* 选中实体的控制点（SW 绿色小方块，圆心为小圆点） */
  function handlesOf(s) {
    if (s.t === "line") return [[s.x1, s.y1, "0"], [s.x2, s.y2, "1"]];
    if (s.t === "rect") return [[s.x, s.y, "0"], [s.x + s.w, s.y, "1"], [s.x + s.w, s.y + s.h, "2"], [s.x, s.y + s.h, "3"]];
    return [[s.cx, s.cy, "c"], [s.cx + s.r, s.cy, "0"]];
  }
  function renderHandles() {
    const g = document.getElementById("sk-handles");
    if (!g) return;
    if (S.tool !== "sel" || S.selIdx < 0 || S.marks) { g.innerHTML = ""; return; }
    const s = getDraw(cur().id)[S.selIdx];
    if (!s) { g.innerHTML = ""; return; }
    g.innerHTML = handlesOf(s).map((hd) => {
      const x = hd[0], y = hd[1], w = hd[2];
      return w === "c"
        ? '<circle class="sk-hd" data-hd="c" cx="' + x + '" cy="' + y + '" r="3"/>'
        : '<rect class="sk-hd" data-hd="' + w + '" x="' + (x - 3.2) + '" y="' + (y - 3.2) + '" width="6.4" height="6.4"/>';
    }).join("");
  }
  function handleHit(p) {
    if (S.tool !== "sel" || S.selIdx < 0 || S.marks) return null;
    const s = getDraw(cur().id)[S.selIdx];
    if (!s) return null;
    for (const hd of handlesOf(s)) if (dist(p.x, p.y, hd[0], hd[1]) <= 7) return { which: hd[2] };
    return null;
  }

  /* 拖动控制点：欠定义实体随手改形状（SW 拖动行为） */
  function dragVertex(p) {
    const task = cur();
    const arr = getDraw(task.id);
    const s = arr[S.selIdx];
    if (!s) return;
    const w = S.dragV.which;
    if (s.t === "line") {
      if (w === "0") { s.x1 = p.x; s.y1 = p.y; } else { s.x2 = p.x; s.y2 = p.y; }
    } else if (s.t === "rect") {
      /* 固定对角，重算包围盒 */
      const cs = [[s.x, s.y], [s.x + s.w, s.y], [s.x + s.w, s.y + s.h], [s.x, s.y + s.h]];
      const fx = cs[(Number(w) + 2) % 4];
      s.x = Math.min(fx[0], p.x); s.y = Math.min(fx[1], p.y);
      s.w = Math.abs(p.x - fx[0]); s.h = Math.abs(p.y - fx[1]);
    } else {
      if (w === "c") { s.cx = p.x; s.cy = p.y; }
      else s.r = Math.max(2, dist(s.cx, s.cy, p.x, p.y));
    }
    setDraw(task.id, arr);
    renderUser();
    renderRels();
    renderDimsLayer();
    renderHandles();
    renderTree();
    updateStatus();
  }

  /* 点-点式收笔：由 pending 与当前点生成实体 */
  function finalizeClick(p) {
    const a = S.pending;
    let shape = null;
    if (S.tool === "line" && dist(a.x, a.y, p.x, p.y) >= 2) shape = { t: "line", x1: a.x, y1: a.y, x2: p.x, y2: p.y };
    else if (S.tool === "rect" && p.x !== a.x && p.y !== a.y) shape = { t: "rect", x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) };
    else if (S.tool === "circle" && dist(a.x, a.y, p.x, p.y) >= 2) shape = { t: "circle", cx: a.x, cy: a.y, r: dist(a.x, a.y, p.x, p.y) };
    const pg = document.getElementById("sk-preview");
    if (pg) pg.innerHTML = "";
    if (!shape) return false;
    const arr = getDraw(cur().id);
    arr.push(shape);
    saveDraw(arr);
    return true;
  }

  function onDown(e) {
    const svg = document.getElementById("sk-canvas");
    if (!svg) return;
    if (e.button === 2) return;
    const p = svgPt(svg, e);
    if (!p) return;
    updateCoords(p);
    /* 单击已有尺寸标注 → 重新编辑数值（SW 双击尺寸行为） */
    const dg = e.target.closest ? e.target.closest("[data-dimidx]") : null;
    if (dg) { openModBox(e, Number(dg.dataset.dimidx), dg.dataset.dimkind); return; }
    if (S.tool === "dim") {
      hideDim();
      const i = hitTest(p);
      if (i < 0) return;
      const s = getDraw(cur().id)[i];
      let kind = null;
      if (s.t === "line") kind = "len";
      else if (s.t === "circle") kind = "dia";
      else {
        /* 矩形：点哪条边就标哪个尺寸（靠横边→宽，靠竖边→高） */
        const dH = Math.min(Math.abs(p.y - s.y), Math.abs(p.y - s.y - s.h));
        const dV = Math.min(Math.abs(p.x - s.x), Math.abs(p.x - s.x - s.w));
        kind = dH <= dV ? "w" : "h";
      }
      S.selIdx = i;
      renderUser();
      openModBox(e, i, kind);
      return;
    }
    if (S.tool === "del") {
      removeShape(hitTest(p));
      return;
    }
    if (S.tool === "sel") {
      const h = handleHit(p);
      if (h) {
        S.dragV = h;
        try { svg.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
        e.preventDefault();
        return;
      }
      S.selIdx = hitTest(p);
      renderUser();
      renderHandles();
      renderTree();
      return;
    }
    /* 绘制工具：SW 点-点式（也兼容按住拖动） */
    S.dragMoved = false;
    S.downAt = p;
    if (!S.pending) {
      S.pending = p;
      updateDrawMsg();
    } else {
      const doneShape = finalizeClick(p);
      S.pending = doneShape && S.tool === "line" ? { x: p.x, y: p.y, rx: p.rx, ry: p.ry } : null;
      updateDrawMsg();
    }
    e.preventDefault();
  }

  function onMove(e) {
    const svg = document.getElementById("sk-canvas");
    if (!svg) return;
    const p = svgPt(svg, e);
    updateCoords(p);
    if (S.dragV) { dragVertex(p); return; }
    if (!S.pending) return;
    /* 按住拖动的兼容模式：移动超过 6px 视为拖拽绘制 */
    if (S.downAt && dist(p.x, p.y, S.downAt.x, S.downAt.y) > 6) S.dragMoved = true;
    const a = S.pending;
    const guides = inferGuides(p);
    if (S.tool === "line") previewEl("line", [["x1", a.x], ["y1", a.y], ["x2", p.x], ["y2", p.y]], guides);
    else if (S.tool === "rect") previewEl("rect", [["x", Math.min(a.x, p.x)], ["y", Math.min(a.y, p.y)], ["width", Math.abs(p.x - a.x)], ["height", Math.abs(p.y - a.y)]], guides);
    else if (S.tool === "circle") previewEl("circle", [["cx", a.x], ["cy", a.y], ["r", dist(a.x, a.y, p.x, p.y)]], guides);
  }

  function onUp(e) {
    if (S.dragV) {
      S.dragV = null;
      saveDraw(getDraw(cur().id));
      updateDrawMsg();
      return;
    }
    if (!S.pending || !S.dragMoved) { S.dragMoved = false; return; }
    S.dragMoved = false;
    const svg = document.getElementById("sk-canvas");
    if (!svg) return;
    const p = svgPt(svg, e);
    if (!p) return;
    updateCoords(p);
    finalizeClick(p);
    S.pending = null;   /* 拖拽模式不续链 */
    updateDrawMsg();
  }

  /* ---------------- 批改 ---------------- */
  function check() {
    const task = cur();
    const users = getDraw(task.id).slice();
    const targetMarks = [];
    const used = users.map(() => false);
    const okIdx = [];

    task.shapes.forEach((t) => {
      let hit = -1, bd = Infinity;
      users.forEach((u, i) => {
        if (used[i]) return;
        const d = shapeDist(t, u);
        if (d < bd) { bd = d; hit = i; }
      });
      if (hit >= 0 && shapeMatch(t, users[hit])) {
        used[hit] = true;
        okIdx.push(hit);
        targetMarks.push({ ok: true, shape: t, note: "" });
        return;
      }
      /* 目标矩形：接受 4 条边线的画法 */
      if (t.t === "rect") {
        const picks = matchRectByLines(t, users.map((u, i) => used[i] ? { t: "zzz" } : u));
        if (picks) {
          picks.forEach((gi) => { used[gi] = true; okIdx.push(gi); });
          targetMarks.push({ ok: true, shape: t, note: "（用 4 条直线画的，也算对）" });
          return;
        }
      }
      targetMarks.push({ ok: false, shape: t, note: "" });
    });

    const extras = users.map((u, i) => ({ u, i })).filter((o) => !used[o.i]);
    const matched = targetMarks.filter((m) => m.ok).length;
    const total = task.shapes.length;
    const score = Math.max(0, Math.round((matched / total) * 100) - extras.length * 8);
    const pass = matched === total && extras.length === 0;

    S.marks = users.map((_, i) => okIdx.indexOf(i) >= 0 ? "ok" : "extra");
    S.fully = pass;
    renderUser();
    updateStatus();

    /* 记录完成 / 错题 */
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
      const bad = targetMarks.find((m) => !m.ok);
      wrong[task.id] = {
        count: (prev.count || 0) + 1,
        ts: Date.now(),
        reason: bad ? "这个形状没画对：" + descShape(bad.shape) : "画布上有多余的线条",
        mastered: false,
        kind: "sketch",
        title: task.title,
        score: score
      };
      Store.set("wrong", wrong);
      window.App.updateBadge();
    }
    paintProgress();

    const host = document.getElementById("sk-result");
    if (!host) return;
    host.innerHTML = '<div class="st-result">'
      + '<div class="res-head ' + (pass ? "ok" : "bad") + '">'
      + (pass ? ICONS.check : ICONS.x)
      + "<span>" + (pass ? "草图完全正确，尺寸都压在公差内" : matched + " / " + total + " 个形状正确" + (extras.length ? "，另有 " + extras.length + " 条多余线条（每条 −8 分）" : "")) + "</span>"
      + '<span class="score">' + score + " 分</span></div>"
      + '<div class="res-body">'
      + targetMarks.map((m) => '<div class="asm-check ' + (m.ok ? "ok" : "bad") + '">'
        + '<span class="mark">' + (m.ok ? "✓" : "✕") + "</span>"
        + '<span class="txt"><b>' + esc(descShape(m.shape)) + esc(m.note) + "</b></span></div>").join("")
      + extras.map((o) => '<div class="asm-check bad"><span class="mark">−</span>'
        + '<span class="txt"><b>多余的' + ({ line: "直线", rect: "矩形", circle: "圆" }[o.u.t] || "图形") + "</b><i>模板里没有这个形状，画错了就删掉（选中「删除」工具点它）</i></span></div>").join("")
      + '<div class="asm-tip">' + ICONS.bulb + "<span>" + esc(task.tips[Math.floor(Math.random() * task.tips.length)]) + "</span></div>"
      + "</div></div>";

    if (pass && S.i < list().length - 1) {
      let left = 2;
      const tick = () => {
        left -= 1;
        if (left <= 0) { clearTimeout(S.timer); S.timer = null; go(1); return; }
        const hint = document.querySelector("#sk-body .res-head span");
        if (hint) hint.textContent = "草图完全正确，" + left + " 秒后进入下一题";
        S.timer = setTimeout(tick, 1000);
      };
      clearTimeout(S.timer);
      S.timer = setTimeout(tick, 1000);
    }
    toast(pass ? "全部正确！" : "还有形状要调整", pass ? "ok" : "");
  }

  /* ---------------- 视图 ---------------- */
  function view() {
    return '<div class="page">'
      + '<h1 class="page-title">在线草图</h1>'
      + '<p class="page-sub">SolidWorks 的一切都从草图开始。左边是带尺寸的模板，右边是你的画布——照着尺寸亲手画出来，批改会逐个形状告诉你哪里偏了。</p>'
      + '<div class="mod-progress">'
      + '<span>已完成 <b style="color:var(--ink)">0</b> / ' + list().length + "</span>"
      + '<div class="bar"><i style="width:0%"></i></div>'
      + "</div>"
      + '<div class="ex-pager" id="sk-pager">'
      + window.U.qnavHTML(list(), (list()[S.i] || {}).id, markOf, "sk-qnav")
      + '<div class="pager-head"><span class="pager-pos" id="sk-pos"></span>'
      + '<div class="pager-bar"><i id="sk-bar"></i></div></div>'
      + '<div id="sk-body"></div>'
      + '<div class="pager-foot">'
      + '<button class="btn" id="sk-prev">' + ICONS.arrowL + " 上一题</button>"
      + '<span class="pager-hint">像 SW 一样单击画图 · 快捷键 L直线 R矩形 C圆 D尺寸 · Esc 取消</span>'
      + '<button class="btn btn-primary" id="sk-next">下一题 ' + ICONS.arrow + "</button>"
      + "</div></div></div>";
  }

  /* 题号状态：ok 已画对 / bad 有错题没过 */
  function markOf(task) {
    if (!task) return "";
    const done = Store.get("done", {});
    if (done[task.id]) return "ok";
    const wrong = Store.get("wrong", {});
    return wrong[task.id] && !wrong[task.id].mastered ? "bad" : "";
  }

  function syncNav() {
    const task = cur();
    if (task) window.U.qnavSync("sk-qnav", list(), task.id, markOf);
  }

  function paintProgress() {
    const done = Store.get("done", {});
    const task = cur();
    const pos = document.getElementById("sk-pos");
    const bar = document.getElementById("sk-bar");
    const prev = document.getElementById("sk-prev");
    const next = document.getElementById("sk-next");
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
    const host = document.getElementById("sk-body");
    if (!host) return;
    const done = Store.get("done", {});
    if (!(task.id in S.ghostBy)) S.ghostBy[task.id] = task.level <= 2;
    S.marks = null;
    S.pending = null;
    S.dragV = null;
    S.dragMoved = false;
    clearTimeout(S.timer); S.timer = null;

    host.innerHTML = '<div class="ex-panel">'
      + '<div class="ex-meta">'
      + '<span class="lvl ' + task.level + '">' + ({ 1: "入门", 2: "进阶", 3: "挑战" }[task.level]) + "</span>"
      + task.tags.map((t) => '<span class="chip">' + esc(t) + "</span>").join("")
      + (done[task.id] ? '<span class="chip green">已完成</span>' : "")
      + "</div>"
      + "<h2>" + esc(task.title) + "</h2>"
      + '<div class="req">' + esc(task.brief)
      + '<div class="st-goal"><b>目标</b>' + esc(task.goal) + "</div></div>"
      + '<div class="sk-wrap">'
      + '<div class="sk-panel"><div class="sk-cap">📐 模板 · 照着画（单位 mm）</div>'
      + '<svg id="sk-tpl" xmlns="http://www.w3.org/2000/svg"></svg></div>'
      + '<div class="sk-panel sk-editor"><div class="sk-cap">✏️ 你的画布（单击绘制 · Esc 结束 · 单位 mm）</div>'
      + '<div class="sk-canvas-wrap">'
      + '<svg id="sk-canvas" xmlns="http://www.w3.org/2000/svg"></svg>'
      + '<div class="sk-corner"><i class="c-ok">✓</i><i class="c-no">✗</i></div>'
      + '<div id="sk-dimtip" class="sk-dimtip" style="display:none"></div>'
      + '<div id="sk-modbox" class="sk-modbox" style="display:none"></div>'
      + "</div>"
      + '<div class="sk-tree" id="sk-tree"></div>'
      + '<div class="sk-tools">'
      + toolBtn("sel", "选择")
      + toolBtn("line", "直线")
      + toolBtn("rect", "矩形")
      + toolBtn("circle", "圆")
      + toolBtn("dim", "智能尺寸")
      + toolBtn("del", "删除")
      + '<button class="sk-tool" id="sk-undo" title="撤销上一步"><span class="sk-ico">' + ICONS.reset + '</span><span>撤销</span></button>'
      + '<button class="sk-tool" id="sk-clear" title="清空画布"><span class="sk-ico">' + ICONS.trash + '</span><span>清空</span></button>'
      + '<button class="sk-tool" id="sk-grid-btn" title="显示 / 隐藏网格（SolidWorks 默认不显示）"><span class="sk-ico">' + ICONS.grid + '</span><span id="sk-grid-lbl">网格 关</span></button>'
      + '<button class="sk-tool" id="sk-ghost-btn" title="把模板虚影叠在画布上对照"><span class="sk-ico">' + ICONS.eye + '</span><span id="sk-ghost-lbl">底图 开</span></button>'
      + "</div>"
      + '<div class="sk-statusbar"><span id="sk-coord">x: — , y: —</span><span id="sk-msg" class="sk-msg"></span><span id="sk-status"></span></div>'
      + '<div class="sk-hintline">和 SolidWorks 一样的操作逻辑：<b>① 点-点画</b>——选工具后单击放置第一点，移动再单击放下一段（直线会链式连续画，Esc / 右键结束）；<b>② 标</b>——「智能尺寸」单击实体，在弹出的「修改」框输入数值驱动几何（单击已有尺寸可改数）；<b>③ 拖</b>——「选择」工具点实体出现绿色控制点，拖动端点/圆心随手改形状；<b>④ 快捷键</b>——S 选择 / L 直线 / R 矩形 / C 圆 / D 智能尺寸 / Del 删除 / Ctrl+Z 撤销。画线自动加水平/竖直关系，吸附 5mm 网格，黄虚线是对齐推断线。</div>'
      + "</div></div>"
      + '<div class="editor-actions" style="margin-top:14px">'
      + '<button class="btn btn-primary" id="sk-check">' + ICONS.check + " 批改</button>"
      + '<button class="btn btn-ghost" id="sk-answer">看参考画法</button>'
      + "</div>"
      + '<div id="sk-result"></div>'
      + "</div>";

    renderTemplate();
    renderEditor();
    updateStatus();
    updateDrawMsg();

    const svg = document.getElementById("sk-canvas");
    svg.style.cursor = S.tool === "sel" ? "default" : "crosshair";
    svg.addEventListener("pointerdown", onDown);
    svg.addEventListener("pointermove", onMove);
    svg.addEventListener("pointerup", onUp);
    svg.addEventListener("pointercancel", onUp);
    /* 右键结束链条（SW 行为），并屏蔽默认菜单 */
    svg.addEventListener("contextmenu", (e) => { e.preventDefault(); escPending(); });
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

  /* #view 是滚动容器，跳题后把画布顶到题号条下方 */
  function scrollPager() {
    const view = document.getElementById("view");
    const pager = document.getElementById("sk-pager");
    if (!view || !pager) return;
    const wrap = document.querySelector(".qnav-wrap");
    const pad = (wrap ? wrap.offsetHeight : 46) + 6;
    const vr = view.getBoundingClientRect();
    const pr = pager.getBoundingClientRect();
    const target = Math.max(0, view.scrollTop + (pr.top - vr.top) - pad);
    if (Math.abs(view.scrollTop - target) > 40) view.scrollTo({ top: target, behavior: "smooth" });
  }

  function setTool(t) {
    S.tool = t;
    S.pending = null;
    S.dragMoved = false;
    const pg = document.getElementById("sk-preview");
    if (pg) pg.innerHTML = "";
    document.querySelectorAll("#sk-body .sk-tool[data-tool]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tool === t);
    });
    const svg = document.getElementById("sk-canvas");
    if (svg) svg.style.cursor = t === "sel" ? "default" : "crosshair";
    renderHandles();
    updateDrawMsg();
  }

  function mount(root) {
    /* 点开模块先落到第一道还没画对的题，全部完成才从第 1 题回顾 */
    const doneRec = Store.get("done", {});
    const firstUndone = list().findIndex((t) => !doneRec[t.id]);
    S.i = firstUndone >= 0 ? firstUndone : 0;

    const m = (location.hash.match(/[?&]focus=([^&]+)/) || [])[1];
    if (m) {
      const idx = list().findIndex((t) => t.id === decodeURIComponent(m));
      if (idx >= 0) S.i = idx;
    }
    S.tool = "sel";
    S.mod = null;
    S.selIdx = -1;
    S.pending = null;

    /* SolidWorks 快捷键：S 选择 / L 直线 / R 矩形 / C 圆 / D 智能尺寸 / Esc 取消 / Del 删除 / Ctrl+Z 撤销 */
    if (root._skKey) document.removeEventListener("keydown", root._skKey);
    root._skKey = (e) => {
      if (!document.getElementById("sk-canvas")) return;
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      if (e.ctrlKey && (e.key === "z" || e.key === "Z")) {
        e.preventDefault();
        if (S.pending) { escPending(); return; }
        const arr = getDraw(cur().id);
        if (arr.length) { arr.pop(); saveDraw(arr); }
        return;
      }
      if (e.key === "Escape") { escPending(); return; }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (S.tool === "sel" && S.selIdx >= 0) { e.preventDefault(); removeShape(S.selIdx); }
        return;
      }
      const map = { s: "sel", l: "line", r: "rect", c: "circle", d: "dim", e: "del" };
      const t = map[e.key.toLowerCase()];
      if (t && !e.ctrlKey && !e.metaKey && !e.altKey) setTool(t);
    };
    document.addEventListener("keydown", root._skKey);

    if (root._skClick) root.removeEventListener("click", root._skClick);
    root._skClick = (e) => {
      const jb = e.target.closest("[data-qjump]");
      if (jb) { jumpTo(Number(jb.dataset.qjump)); return; }
      const toolBtn = e.target.closest("[data-tool]");
      if (toolBtn) { clearTimeout(S.timer); S.timer = null; setTool(toolBtn.dataset.tool); return; }
      if (e.target.closest("#sk-undo")) {
        clearTimeout(S.timer); S.timer = null;
        if (S.pending) { escPending(); return; }
        const arr = getDraw(cur().id);
        if (arr.length) { arr.pop(); saveDraw(arr); }
        return;
      }
      if (e.target.closest("#sk-clear")) {
        clearTimeout(S.timer); S.timer = null;
        saveDraw([]);
        return;
      }
      if (e.target.closest("[data-selidx]")) {
        S.selIdx = Number(e.target.closest("[data-selidx]").dataset.selidx);
        renderUser();
        renderTree();
        return;
      }
      if (e.target.closest("[data-delidx]")) {
        clearTimeout(S.timer); S.timer = null;
        closeModBox();
        removeShape(Number(e.target.closest("[data-delidx]").dataset.delidx));
        return;
      }
      if (e.target.closest("#sk-grid-btn")) {
        S.grid = !S.grid;
        const gr = document.getElementById("sk-gridrect");
        if (gr) gr.style.display = S.grid ? "" : "none";
        const lbl = document.getElementById("sk-grid-lbl");
        if (lbl) lbl.textContent = S.grid ? "网格 开" : "网格 关";
        return;
      }
      if (e.target.closest("#sk-ghost-btn")) {
        const task = cur();
        S.ghostBy[task.id] = !S.ghostBy[task.id];
        renderGhost();
        return;
      }
      if (e.target.closest("#sk-check")) { clearTimeout(S.timer); S.timer = null; closeModBox(); check(); return; }
      if (e.target.closest("#sk-mod-ok")) { applyMod(); return; }
      if (e.target.closest("#sk-mod-no")) { closeModBox(); return; }
      if (e.target.closest("#sk-answer")) {
        clearTimeout(S.timer); S.timer = null;
        closeModBox();
        setDims(cur().id, []);
        saveDraw(cur().shapes.map((s) => JSON.parse(JSON.stringify(s))));
        document.getElementById("sk-result").innerHTML = "";
        toast("已载入参考画法——建议清空后自己画一遍、自己标一遍尺寸");
        return;
      }
    };
    root.addEventListener("click", root._skClick);

    document.getElementById("sk-prev").addEventListener("click", () => go(-1));
    document.getElementById("sk-next").addEventListener("click", () => go(1));

    renderBody();
    paintProgress();
  }

  window.Sketch = { view: view, mount: mount };
})();
