/* ==========================================================
   Illus：SolidWorks 图解库
   - 统一线稿风格（等轴测体 + 尺寸标注 + 指引标签）
   - 每个学习条目按语义匹配到最贴切的一张图
   - Illus.svg(key, opts) 返回可直接插入的 <svg>
   ========================================================== */
(function () {
  "use strict";

  const C = {
    ln: "#33465f",        /* 轮廓线 */
    face: "#e8f1fa",      /* 正面 */
    top: "#f6fafd",       /* 顶面 */
    side: "#cbdcf0",      /* 侧面 */
    soft: "#dbe8f6",      /* 浅填充 */
    brand: "#1e6db4",     /* 主色（实体/尺寸） */
    brand2: "#5b9bd5",
    ok: "#2f9e4f",
    bad: "#d33c3c",
    warn: "#d99a00",
    ink: "#3c4a5e",
    mute: "#8a97a8",
    white: "#ffffff"
  };

  /* ---------------- 基础图元 ---------------- */
  const S = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function ln(x1, y1, x2, y2, cls, x) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" class="' + (cls || "il-ln") + '"' + (x || "") + "/>";
  }
  function rc(x, y, w, h, cls, x2) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" class="' + (cls || "il-ln") + '"' + (x2 || "") + "/>";
  }
  function ci(cx, cy, r, cls, x) {
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" class="' + (cls || "il-ln") + '"' + (x || "") + "/>";
  }
  function pg(d, cls, x) {
    return '<path d="' + d + '" class="' + (cls || "il-ln") + '"' + (x || "") + "/>";
  }
  function pl(pts, cls, x) {
    return '<polygon points="' + pts + '" class="' + (cls || "il-ln") + '"' + (x || "") + "/>";
  }
  function tx(x, y, s, cls, anchor) {
    return '<text x="' + x + '" y="' + y + '" class="' + (cls || "il-txt") + '"' + (anchor ? ' text-anchor="' + anchor + '"' : "") + ">" + S(s) + "</text>";
  }
  const txt = tx;

  /* 等轴测长方体： (x,y) 为正面左上角，w 宽 h 高 d 深度 */
  function box(x, y, w, h, d, o) {
    const op = o || {};
    const k = op.k || 0.5;
    const dx = d * k, dy = -d * k;
    const f = op.face || "il-face", t = op.top || "il-top", s = op.side || "il-side";
    return pl(x + "," + y + " " + (x + w) + "," + y + " " + (x + w) + "," + (y + h) + " " + x + "," + (y + h), "il-shape " + f, ' stroke="' + (op.stroke || C.ln) + '"')
      + pl((x + " " + y + " " + (x + w) + " " + y + " " + (x + w + dx) + " " + (y + dy) + " " + (x + dx) + " " + (y + dy)), "il-shape " + t, ' stroke="' + (op.stroke || C.ln) + '"')
      + pl(((x + w) + " " + y + " " + (x + w + dx) + " " + (y + dy) + " " + (x + w + dx) + " " + (y + h + dy) + " " + (x + w) + " " + (y + h)), "il-shape " + s, ' stroke="' + (op.stroke || C.ln) + '"');
  }

  /* 圆柱：中心 (cx,cy) 底部中心, rx 半径, h 高 */
  function cyl(cx, cy, r, h, o) {
    const op = o || {};
    return pg("M" + (cx - r) + " " + cy + " L" + (cx - r) + " " + (cy - h) + " A" + r + " " + (r * 0.42) + " 0 0 1 " + (cx + r) + " " + (cy - h)
      + " L" + (cx + r) + " " + cy + " A" + r + " " + (r * 0.42) + " 0 0 0 " + (cx - r) + " " + cy + " Z", "il-shape " + (op.body || "il-side"), ' stroke="' + (op.stroke || C.ln) + '"')
      + pg("M" + (cx - r) + " " + (cy - h) + " A" + r + " " + (r * 0.42) + " 0 0 0 " + (cx + r) + " " + (cy - h) + " A" + r + " " + (r * 0.42) + " 0 0 1 " + (cx - r) + " " + (cy - h) + " Z", "il-shape " + (op.cap || "il-top"), ' stroke="' + (op.stroke || C.ln) + '"');
  }

  /* 水平尺寸线 */
  function dimH(x1, x2, y, label, o) {
    const op = o || {};
    const col = op.color || C.brand;
    return ln(x1, y, x2, y, "il-dim", ' stroke="' + col + '"')
      + ln(x1, y - 4, x1, y + 4, "il-dim", ' stroke="' + col + '"')
      + ln(x2, y - 4, x2, y + 4, "il-dim", ' stroke="' + col + '"')
      + '<text x="' + ((x1 + x2) / 2) + '" y="' + (y - 5) + '" class="il-dimtxt" text-anchor="middle" fill="' + col + '">' + S(label) + "</text>";
  }

  /* 竖直尺寸线 */
  function dimV(x, y1, y2, label, o) {
    const op = o || {};
    const col = op.color || C.brand;
    return ln(x, y1, x, y2, "il-dim", ' stroke="' + col + '"')
      + ln(x - 4, y1, x + 4, y1, "il-dim", ' stroke="' + col + '"')
      + ln(x - 4, y2, x + 4, y2, "il-dim", ' stroke="' + col + '"')
      + '<text x="' + (x - 6) + '" y="' + ((y1 + y2) / 2 + 4) + '" class="il-dimtxt" text-anchor="end" fill="' + col + '">' + S(label) + "</text>";
  }

  /* 箭头（实体箭头，用于方向/变化） */
  function arr(x1, y1, x2, y2, col, w) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + (col || C.brand) + '" stroke-width="' + (w || 1.6) + '" marker-end="url(#il-ah)" class="il-arrow"/>';
  }

  /* 点划线中心/轴 */
  function axis(x1, y1, x2, y2) {
    return ln(x1, y1, x2, y2, "il-axis");
  }

  /* 标签徽章 */
  function badge(x, y, s, col) {
    const w = Math.max(30, s.length * 6.4 + 10);
    return rc(x, y, w, 15, "il-badge", ' rx="7" fill="' + (col || C.brand) + '" stroke="none"')
      + '<text x="' + (x + w / 2) + '" y="' + (y + 10.5) + '" class="il-badgetx" text-anchor="middle" fill="#fff">' + S(s) + "</text>";
  }

  /* 指引线标签（从图形指向文字） */
  function callout(x1, y1, x2, y2, s, col) {
    const w = Math.max(34, s.length * 11 + 12);
    const left = x2 > x1;
    return ln(x1, y1, x2, y2, "il-lead", ' stroke="' + (col || C.mute) + '"')
      + rc(left ? x2 : x2 - w, y2 - 12, w, 17, "il-callout", ' rx="4" fill="' + C.white + '" stroke="' + (col || C.mute) + '"')
      + '<text x="' + (left ? x2 + 6 : x2 - w + 6) + '" y="' + (y2 + 0.5) + '" class="il-callouttx">' + S(s) + "</text>";
  }

  const DEFS = '<defs>'
    + '<marker id="il-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">'
    + '<path d="M0 0 10 5 0 10z" fill="context-stroke"/></marker>'
    + '<pattern id="il-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
    + '<line x1="0" y1="0" x2="0" y2="6" stroke="#93a9c2" stroke-width="1"/></pattern>'
    + "</defs>";

  function wrap(inner) {
    return '<svg viewBox="0 0 320 200" class="il" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">'
      + DEFS + inner + "</svg>";
  }

  /* ==========================================================
     图库
     ========================================================== */
  const FIG = {};

  /* ---------- 界面与效率 ---------- */

  FIG["ui-zones"] = () => wrap(
    rc(14, 14, 292, 172, "il-window", ' rx="5"')
    + rc(14, 14, 292, 20, "il-title", ' rx="5"')
    + rc(14, 30, 292, 8, "il-title")
    + rc(14, 38, 292, 22, "il-cmdb")
    + txt(22, 53, "CommandManager  草图 | 特征 | 装配 | 评估")
    + rc(14, 60, 74, 126, "il-pane")
    + txt(20, 74, "FeatureManager")
    + rc(14, 118, 74, 68, "il-pane2")
    + txt(20, 132, "PropertyManager")
    + rc(88, 60, 218, 126, "il-canvas")
    + txt(197, 128, "图形区", "il-txtc")
    + rc(14, 186, 292, 10, "il-status")
    + txt(20, 194, "状态栏：MMGS · 完全定义")
    + axis(120, 100, 196, 100)
    + axis(196, 60, 196, 140)
  );

  FIG["mouse-nav"] = () => wrap(
    pg("M150 52 q0 -16 15 -16 q15 0 15 16 v34 h-30 z", "il-shape il-face")
    + pg("M150 86 q0 8 15 8 q15 0 15 -8", "il-shape il-face")
    + axis(165, 60, 165, 80)
    + arr(196, 116, 246, 96, C.brand)
    + arr(196, 116, 146, 96, C.bad)
    + arr(196, 116, 196, 166, C.ok)
    + txt(252, 98, "旋转", "il-txts")
    + txt(120, 98, "平移", "il-txts")
    + txt(204, 174, "缩放", "il-txts")
    + badge(112, 20, "中键拖动 = 旋转", C.brand)
    + badge(112, 40, "Shift + 中键 = 平移", C.brand2)
    + badge(112, 176, "滚轮 = 缩放", C.ok)
  );

  FIG["file-types"] = () => wrap(
    '<g>'
    + pg("M60 58 h34 l12 12 v62 h-46 z", "il-shape il-face")
    + pg("M94 58 l12 12 h-12 z", "il-shape il-side")
    + txt(66, 96, ".sldprt", "il-txts")
    + txt(70, 110, "零件", "il-txtm")
    + "</g>"
    + '<g>'
    + pg("M128 66 h34 l12 12 v62 h-46 z", "il-shape il-face")
    + pg("M162 66 l12 12 h-12 z", "il-shape il-side")
    + txt(134, 104, ".sldasm", "il-txts")
    + txt(138, 118, "装配体", "il-txtm")
    + "</g>"
    + '<g>'
    + pg("M196 74 h34 l12 12 v62 h-46 z", "il-shape il-face")
    + pg("M230 74 l12 12 h-12 z", "il-shape il-side")
    + txt(202, 112, ".slddrw", "il-txts")
    + txt(206, 126, "工程图", "il-txtm")
    + "</g>"
    + arr(96, 60, 126, 70, C.warn)
    + arr(164, 68, 194, 78, C.warn)
    + txt(96, 178, "均为引用关系：源文件改名/移动 → 参考丢失", "il-txtw")
  );

  FIG["design-tree"] = () => wrap(
    rc(24, 20, 140, 160, "il-pane", ' rx="5"')
    + txt(34, 38, "FeatureManager")
    + axis(40, 46, 40, 168)
    + txt(48, 60, "Front Plane")
    + txt(48, 80, "草图1")
    + txt(56, 100, "凸台-拉伸1")
    + txt(64, 120, "草图2")
    + txt(72, 140, "切除-拉伸1")
    + axis(64, 46, 64, 132)
    + axis(72, 86, 84, 106)
    + ci(40, 60, 2.6, "il-dot")
    + ci(56, 100, 2.6, "il-dot")
    + ci(72, 140, 2.6, "il-dot")
    + callout(96, 100, 182, 84, "父特征", C.brand)
    + callout(96, 140, 182, 136, "子特征", C.brand2)
    + txt(180, 172, "点谁改谁 · 顺序即历史", "il-txtm")
  );

  FIG["rollback"] = () => wrap(
    rc(28, 18, 264, 164, "il-pane", ' rx="5"')
    + txt(38, 36, "设计树")
    + txt(46, 58, "凸台-拉伸1")
    + txt(46, 78, "圆角1")
    + txt(46, 98, "抽壳1")
    + txt(46, 118, "切除-拉伸1")
    + rc(34, 104, 250, 9, "il-rollbar", ' rx="4"')
    + txt(150, 140, "回退棒拖到这里 → 后面的特征暂时隐藏", "il-txtm")
    + arr(140, 100, 200, 100, C.warn)
    + txt(150, 158, "改完再拖回底部，模型自动重建", "il-txtm")
  );

  FIG["mouse-gesture"] = () => wrap(
    ci(160, 104, 54, "il-dashc")
    + ci(160, 104, 22, "il-shape il-face")
    + txt(160, 108, "右键", "il-txtc")
    + arr(160, 82, 160, 40, C.brand)
    + arr(182, 104, 224, 104, C.brand)
    + arr(160, 126, 160, 168, C.brand)
    + arr(138, 104, 96, 104, C.brand)
    + txt(160, 34, "拉伸", "il-txts", "middle")
    + txt(258, 108, "切除", "il-txts")
    + txt(160, 180, "退出草图", "il-txts", "middle")
    + txt(70, 108, "正视于", "il-txts", "middle")
    + badge(12, 178, "按住右键划向某个方向", C.brand2)
  );

  FIG["instant3d"] = () => wrap(
    box(78, 76, 108, 62, 46)
    + dimV(62, 76, 138, "40")
    + arr(196, 100, 244, 100, C.warn)
    + txt(248, 104, "拖动面", "il-txts")
    + badge(96, 160, "开启 Instant3D：直接拖面改尺寸", C.warn)
    + rc(110, 88, 44, 20, "il-shape il-top", ' rx="2"')
    + txt(132, 102, "即时", "il-txtc")
  );

  /* ---------- 草图 ---------- */

  FIG["sk-fully"] = () => wrap(
    rc(58, 44, 204, 116, "il-shape il-skfull")
    + dimH(58, 262, 176, "60")
    + dimV(42, 44, 160, "40")
    + rc(119, 88, 20, 20, "il-shape il-fill")
    + axis(129, 52, 129, 172)
    + badge(96, 12, "全部变黑 = 完全定义", C.ok)
    + txt(60, 196, "自由度被尺寸 + 几何关系全部锁死", "il-txtm")
  );

  FIG["sk-under"] = () => wrap(
    rc(70, 52, 180, 104, "il-shape il-skblue")
    + ci(70, 156, 4, "il-pt", ' fill="' + C.brand + '" stroke="none"')
    + ci(250, 156, 4, "il-pt", ' fill="' + C.brand + '" stroke="none"')
    + dimH(70, 250, 176, "60?")
    + arr(250, 156, 286, 178, C.brand)
    + arr(70, 156, 34, 178, C.brand)
    + badge(88, 12, "蓝色 = 欠定义，可拖动变形", C.brand)
    + txt(62, 196, "还缺约束：拖端点会改变形状", "il-txtm")
  );

  FIG["sk-over"] = () => wrap(
    rc(70, 52, 180, 104, "il-shape il-skbad")
    + dimH(70, 250, 168, "60")
    + dimH(70, 250, 184, "60")
    + ci(160, 104, 13, "il-xc")
    + pg("M154 98 l12 12 M166 98 l-12 12", "il-xmark")
    + badge(76, 12, "红色 = 过定义：约束冲突", C.bad)
    + txt(60, 62, "同一尺寸标了两次 → 必须删掉多余约束", "il-txtm")
  );

  FIG["sk-relations"] = () => wrap(
    axis(160, 24, 160, 178)
    + rc(74, 58, 76, 40, "il-shape il-skfull")
    + rc(170, 58, 76, 40, "il-shape il-skfull")
    + ln(74, 58, 150, 58, "il-hl")
    + ln(170, 58, 246, 58, "il-hl")
    + badge(66, 24, "水平", C.brand)
    + badge(178, 24, "竖直 ∥", C.brand)
    + ci(160, 78, 20, "il-shape il-skblue")
    + badge(122, 128, "同心 ◎", C.ok)
    + badge(176, 128, "对称 ⇔", C.warn)
    + txt(60, 170, "几何关系锁定形状逻辑，尺寸锁定大小", "il-txtm")
  );

  FIG["sk-centerline"] = () => wrap(
    axis(160, 20, 160, 184)
    + pg("M160 52 l44 54 h-88 z", "il-shape il-skblue")
    + rc(104, 116, 112, 44, "il-shape il-skblue")
    + ln(104, 116, 216, 116, "il-hl")
    + ln(104, 160, 216, 160, "il-hl")
    + badge(172, 26, "中心线（点划线）", C.warn)
    + txt(58, 188, "对称轴 / 旋转轴，不参与建模", "il-txtm")
  );

  FIG["sk-construction"] = () => wrap(
    ci(160, 100, 54, "il-dashc")
    + ci(160, 100, 4, "il-pt", ' fill="' + C.brand + '" stroke="none"')
    + [0, 60, 120, 180, 240, 300].map((a) => {
      const r = 54, x = 160 + r * Math.cos(a * Math.PI / 180), y = 100 + r * Math.sin(a * Math.PI / 180);
      return ci(x, y, 7, "il-shape il-face");
    }).join("")
    + badge(88, 12, "构造圆：只定位，不出实体", C.brand2)
    + txt(58, 184, "6 个孔位由构造圆均分", "il-txtm")
  );

  FIG["sk-convert"] = () => wrap(
    box(76, 72, 96, 62, 44)
    + pg("M76 72 h96 v-18 h-96 z", "il-shape il-top")
    + pg("M100 54 a36 15 0 0 1 48 0", "il-dashc2")
    + arr(196, 92, 244, 92, C.brand)
    + txt(248, 96, "转换", "il-txts")
    + rc(196, 112, 96, 44, "il-shape il-skblue")
    + ci(244, 134, 10, "il-dashc2")
    + badge(70, 12, "把模型边线「借」进草图", C.brand)
    + txt(56, 186, "投影边线 → 可直接用于切除/偏移", "il-txtm")
  );

  FIG["sk-offset"] = () => wrap(
    rc(80, 52, 160, 96, "il-shape il-skblue")
    + rc(64, 38, 192, 124, "il-dashc2")
    + dimH(80, 64, 24, "5")
    + badge(84, 168, "等距实体：整体偏移 5mm（可双向）", C.brand)
  );

  FIG["sk-mirror"] = () => wrap(
    axis(160, 18, 160, 184)
    + pg("M160 62 l-40 40 h40 z", "il-shape il-skblue")
    + pg("M160 62 l40 40 h-40 z", "il-shape il-skblue")
    + ci(140, 116, 10, "il-shape il-skblue")
    + ci(180, 116, 10, "il-shape il-skblue")
    + badge(74, 12, "镜向实体：沿中心线对称", C.warn)
    + txt(58, 184, "改一侧，另一侧同步更新", "il-txtm")
  );

  FIG["sk-inference"] = () => wrap(
    rc(60, 60, 90, 60, "il-shape il-skblue")
    + ci(240, 140, 4, "il-pt", ' fill="' + C.brand + '" stroke="none"')
    + ln(150, 90, 240, 90, "il-infer")
    + ln(240, 90, 240, 140, "il-infer")
    + arr(196, 112, 236, 112, C.warn)
    + badge(64, 16, "黄色虚线 = 推理线（自动对齐）", C.warn)
    + txt(58, 184, "光标经过端点/圆心/原点时出现", "il-txtm")
  );

  FIG["sk-picture"] = () => wrap(
    rc(64, 40, 192, 130, "il-shape il-photo", ' rx="4"')
    + pg("M110 128 q20 -46 40 -8 q18 30 38 -18 q16 -26 32 10", "il-photo-line")
    + pg("M96 66 h48 v10 h-48 z", "il-dashc2")
    + txt(70, 186, "插入图片 → 调透明度 → 描轮廓", "il-txtm")
    + badge(150, 12, "草图图片", C.brand2)
  );

  FIG["sk-trim"] = () => wrap(
    ln(56, 96, 264, 96, "il-skblue")
    + ci(160, 96, 10, "il-shape il-face")
    + ln(150, 86, 170, 106, "il-xmark")
    + ln(150, 106, 170, 86, "il-xmark")
    + pg("M150 96 h-94", "il-cut")
    + badge(104, 20, "裁剪实体：剪掉多余线段", C.bad)
    + txt(58, 184, "按住拖动划过要删掉的部分", "il-txtm")
  );

  FIG["sk-fillet"] = () => wrap(
    pg("M60 156 V76 q0 -20 20 -20 H244", "il-skblue")
    + pg("M60 156 V96 q0 -40 40 -40 H244", "il-dashc2")
    + dimH(60, 100, 42, "R20")
    + badge(84, 172, "草图圆角", C.brand)
    + txt(180, 160, "拐角变圆弧，自动相切", "il-txtm")
  );

  FIG["sk-text"] = () => wrap(
    rc(54, 46, 212, 108, "il-shape il-skblue")
    + '<text x="160" y="112" class="il-sketchtx" text-anchor="middle">SW 2024</text>'
    + axis(160, 30, 160, 170)
    + badge(102, 12, "文字工具：可沿曲线排列", C.brand2)
    + txt(58, 184, "字高、字体、对齐方式都可调", "il-txtm")
  );

  /* ---------- 特征 ---------- */

  FIG["ft-extrude"] = () => wrap(
    pg("M56 120 l52 -26 l52 26 l-52 26 z", "il-shape il-skblue")
    + arr(56, 120, 56, 46, C.warn)
    + txt(64, 48, "给定深度 20", "il-txts")
    + box(118, 96, 52, 46, 34)
    + dimV(104, 96, 142, "20")
    + badge(140, 172, "草图轮廓 → 沿法向长出实体", C.brand)
  );

  FIG["ft-cut"] = () => wrap(
    box(66, 70, 150, 76, 40)
    + pg("M116 70 h50 v76 h-50 z", "il-shapecut")
    + ci(141, 108, 14, "il-hole")
    + arr(141, 40, 141, 74, C.bad)
    + txt(150, 36, "贯穿", "il-txts")
    + badge(72, 168, "拉伸切除：从实体上挖掉材料", C.bad)
  );

  FIG["ft-revolve"] = () => wrap(
    axis(150, 24, 150, 180)
    + pg("M150 52 h50 l0 24 h-22 v52 h-28 z", "il-shape il-skblue")
    + arr(206, 90, 206, 130, C.warn)
    + '<path d="M200 92 a58 22 0 1 1 -4 -1" class="il-rotarr"/>'
    + txt(214, 118, "360°", "il-txts")
    + badge(70, 172, "轮廓绕中心线旋转成回转体", C.brand)
    + txt(52, 40, "轴 / 皮带轮 / 法兰都靠它", "il-txtm")
  );

  FIG["ft-sweep"] = () => wrap(
    pg("M62 150 C 110 150, 108 60, 160 60 S 226 120, 258 62", "il-path")
    + ci(62, 150, 15, "il-shape il-skblue")
    + arr(74, 150, 110, 148, C.warn)
    + txt(56, 178, "轮廓", "il-txts")
    + txt(196, 44, "路径", "il-txts")
    + badge(96, 12, "扫描：轮廓沿路径扫出实体", C.brand)
  );

  FIG["ft-loft"] = () => wrap(
    pg("M90 158 l46 -26 l46 26 l-46 24 z", "il-shape il-skblue")
    + pg("M100 112 l36 -20 l36 20 l-36 18 z", "il-shape il-face")
    + pg("M110 70 l26 -14 l26 14 l-26 13 z", "il-shape il-face")
    + pg("M90 158 l20 -88 M182 158 l-20 -88", "il-dashc2")
    + badge(108, 12, "放样：多个截面光滑过渡", C.brand)
    + txt(58, 184, "截面 + 引导线控制外形", "il-txtm")
  );

  FIG["ft-shell"] = () => wrap(
    box(64, 62, 150, 88, 40)
    + pg("M64 62 h150 v88 h-150 z", "il-shapecut2")
    + pg("M79 77 h120 v58 h-120 z", "il-shape il-top")
    + dimH(64, 79, 168, "3")
    + badge(80, 174, "抽壳：挖空内部，保留壁厚", C.brand)
    + txt(228, 100, "移除面", "il-txts")
  );

  FIG["ft-rib"] = () => wrap(
    box(56, 96, 118, 62, 30)
    + pg("M174 158 l0 -56 l56 56 z", "il-shape il-side")
    + pg("M174 102 l56 56", "il-hl")
    + dimH(174, 230, 74, "长")
    + badge(86, 30, "筋：加强肋，撑住悬空结构", C.brand)
    + arr(200, 78, 200, 100, C.warn)
  );

  FIG["ft-fillet"] = () => wrap(
    pg("M66 158 V66 H254 V158 Z", "il-shape il-face")
    + pg("M66 158 V96 Q66 66 96 66 H254", "il-dashc2")
    + pg("M66 158 V96 Q66 66 96 66", "il-skblue2")
    + dimH(66, 96, 44, "R30")
    + badge(112, 174, "圆角：边线倒圆，消除应力集中", C.brand)
  );

  FIG["ft-chamfer"] = () => wrap(
    pg("M66 158 V96 L96 66 H254 V158 Z", "il-shape il-face")
    + pg("M66 158 V96 L96 66", "il-skblue2")
    + dimH(66, 96, 52, "C10")
    + badge(118, 174, "倒角：45° 斜切，去毛刺 / 好装配", C.warn)
  );

  FIG["ft-pattern-linear"] = () => wrap(
    box(52, 96, 46, 46, 20)
    + box(122, 96, 46, 46, 20)
    + box(192, 96, 46, 46, 20)
    + ci(75, 119, 8, "il-hole")
    + ci(145, 119, 8, "il-hole")
    + ci(215, 119, 8, "il-hole")
    + dimH(52, 122, 168, "间距 46")
    + badge(96, 36, "线性阵列：沿方向复制 N 个", C.brand)
    + txt(252, 122, "×3", "il-txts")
  );

  FIG["ft-pattern-circular"] = () => wrap(
    ci(160, 104, 66, "il-dashc2")
    + [0, 60, 120, 180, 240, 300].map((a) => {
      const r = 66, x = 160 + r * Math.cos(a * Math.PI / 180), y = 104 + r * Math.sin(a * Math.PI / 180);
      return ci(x, y, 12, "il-shape il-face") + ci(x, y, 6, "il-hole");
    }).join("")
    + ci(160, 104, 16, "il-shape il-top")
    + axis(160, 26, 160, 182)
    + badge(74, 12, "圆周阵列：绕轴均布 6 个", C.brand)
  );

  FIG["ft-mirror"] = () => wrap(
    axis(160, 20, 160, 184)
    + box(66, 84, 62, 52, 22)
    + box(192, 84, 62, 52, 22)
    + pg("M66 84 h62 v-14 h-62 z", "il-shape il-top")
    + pg("M192 84 h62 v-14 h-62 z", "il-shape il-top")
    + badge(112, 176, "镜向特征：对称面另一侧生成", C.warn)
    + txt(160, 44, "对称面", "il-txts", "middle")
  );

  FIG["ft-hole"] = () => wrap(
    pg("M56 62 h208 v96 h-208 z", "il-shape il-face")
    + pg("M112 62 v28 h96 v-28", "il-shapecut2")
    + pg("M112 90 h96 v20 h-96 z", "il-shapecut2")
    + pg("M144 110 v48 h32 v-48 z", "il-shapecut2")
    + axis(160, 62, 160, 158)
    + dimH(112, 208, 176, "Ø16")
    + dimH(112, 144, 50, "沉头 Ø24")
    + badge(64, 16, "异型孔向导：标准孔一次成型", C.brand)
  );

  FIG["ft-draft"] = () => wrap(
    pg("M76 158 L96 60 H174 L194 158 Z", "il-shape il-face")
    + pg("M76 158 L76 120 L194 120 L194 158 Z", "il-shape il-side")
    + ln(96, 60, 96, 20, "il-dashc2")
    + ln(96, 20, 174, 20, "il-dashc2")
    + ln(96, 20, 96, 60, "il-dim")
    + '<path d="M96 88 a30 30 0 0 0 9 -22" class="il-rotarr"/>'
    + txt(112, 84, "3°", "il-txts")
    + badge(96, 174, "拔模：给侧面加脱模斜度", C.brand)
  );

  FIG["ft-dome"] = () => wrap(
    box(80, 96, 140, 62, 32)
    + pg("M80 96 Q150 32 220 96", "il-skblue2")
    + dimV(232, 44, 96, "8")
    + badge(96, 176, "圆顶：平面隆起成球面", C.brand2)
  );

  /* ---------- 参考几何 ---------- */

  FIG["ref-plane"] = () => wrap(
    pg("M48 156 l58 -30 l64 30 l-58 26 z", "il-shape il-face")
    + pg("M48 96 l58 -30 l64 30 l-58 26 z", "il-shape il-top")
    + pg("M48 96 v60 M106 66 v60 M170 96 v56 M48 156 l58 -30 M170 96 l-58 -30", "il-dashc2")
    + arr(150, 108, 150, 76, C.warn)
    + dimV(210, 76, 116, "50")
    + badge(74, 22, "基准面：偏移 / 角度 / 过点", C.brand)
    + txt(190, 150, "新建草图平面", "il-txtm")
  );

  FIG["ref-axis"] = () => wrap(
    cyl(120, 150, 44, 74)
    + axis(120, 44, 120, 172)
    + axis(196, 60, 196, 172)
    + txt(200, 54, "临时轴", "il-txts")
    + badge(150, 176, "圆柱面 / 两点 / 基准面交线都可成轴", C.brand)
  );

  /* ---------- 装配 ---------- */

  const plate = (x, y) => rc(x, y, 74, 46, "il-shape il-face", ' rx="3"')
    + ci(x + 36, y + 23, 12, "il-hole");

  FIG["asm-mate"] = () => wrap(
    plate(48, 56)
    + box(126, 40, 62, 34, 22)
    + ci(157, 74, 11, "il-hole")
    + ci(112, 79, 4, "il-dot")
    + txt(122, 108, "同轴心", "il-txts")
    + dimH(48, 122, 160, "重合")
    + badge(92, 174, "配合：同轴心 + 端面重合", C.brand)
  );

  FIG["asm-dof"] = () => wrap(
    box(96, 74, 104, 62, 38)
    + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
      const r = 86, x = 148 + r * Math.cos(a * Math.PI / 180), y = 105 + r * Math.sin(a * Math.PI / 180) * 0.6;
      return arr(148 + (x - 148) * 0.25, 105 + (y - 105) * 0.25, x, y, a % 90 === 0 ? C.bad : C.mute, 1.2);
    }).join("")
    + badge(94, 176, "未配合 6 自由度 → 配合后剩 1", C.brand)
    + txt(94, 30, "绕 3 轴转动 + 沿 3 轴平移", "il-txtm")
  );

  FIG["asm-interference"] = () => wrap(
    box(70, 78, 120, 66, 30)
    + box(150, 100, 110, 56, 26)
    + pg("M150 100 h40 v44 h-40 z", "il-ifc")
    + ci(170, 122, 10, "il-xc")
    + txt(90, 176, "干涉区域会高亮显示", "il-txtm")
    + badge(120, 24, "干涉检查：找出穿模的零件对", C.bad)
  );

  FIG["asm-explode"] = () => wrap(
    box(56, 108, 80, 50, 24)
    + box(160, 70, 74, 44, 22)
    + box(232, 34, 56, 34, 18)
    + arr(96, 100, 96, 66, C.warn)
    + arr(196, 62, 196, 34, C.warn)
    + arr(258, 26, 258, 8, C.warn)
    + badge(84, 174, "爆炸视图：按方向拉开装配关系", C.brand)
  );

  FIG["asm-sub"] = () => wrap(
    rc(40, 34, 116, 132, "il-pane", ' rx="5"')
    + txt(50, 52, "子装配 A.sldasm")
    + txt(58, 74, "零件 1")
    + txt(58, 92, "零件 2")
    + txt(50, 116, "子装配 B.sldasm")
    + txt(58, 138, "零件 3")
    + rc(186, 56, 104, 88, "il-shape il-face", ' rx="4"')
    + ci(238, 100, 24, "il-shape il-top")
    + txt(238, 160, "同一子装配多次引用", "il-txtm", "middle")
    + badge(88, 174, "子装配可复用 · 轻化打开省内存", C.brand)
  );

  /* ---------- 工程图 ---------- */

  FIG["drw-views"] = () => wrap(
    rc(30, 26, 260, 148, "il-paper", ' rx="2"')
    + rc(52, 52, 92, 66, "il-shape il-face")
    + rc(52, 52, 92, 16, "il-shape il-top")
    + rc(52, 128, 92, 26, "il-shape il-top")
    + rc(166, 52, 46, 66, "il-shape il-side")
    + axis(98, 44, 98, 156)
    + axis(144, 88, 212, 88)
    + txt(72, 46, "主视图", "il-txtm")
    + txt(58, 146, "俯视图", "il-txtm")
    + txt(168, 46, "左视图", "il-txtm")
    + badge(90, 176, "三视图：长对正 · 高平齐 · 宽相等", C.brand)
  );

  FIG["drw-section"] = () => wrap(
    rc(34, 30, 152, 140, "il-paper", ' rx="2"')
    + box(58, 68, 98, 66, 26)
    + axis(44, 101, 176, 101)
    + pg("M44 88 l12 13 l-12 13 z", "il-secarrow")
    + pg("M176 88 l-12 13 l12 13 z", "il-secarrow")
    + txt(46, 84, "A", "il-txts")
    + txt(172, 84, "A", "il-txts")
    + rc(196, 46, 92, 108, "il-shape il-face")
    + rc(210, 60, 64, 80, "il-hatch")
    + txt(206, 40, "A-A 剖视", "il-txtm")
    + badge(70, 176, "剖切线扫过 → 显示内部结构", C.brand)
  );

  FIG["drw-detail"] = () => wrap(
    rc(30, 34, 180, 132, "il-paper", ' rx="2"')
    + box(58, 76, 118, 62, 26)
    + ci(150, 100, 18, "il-dashc2")
    + txt(154, 68, "B", "il-txts")
    + ci(262, 96, 42, "il-shape il-face")
    + ci(262, 96, 30, "il-shape il-top")
    + txt(238, 156, "B 向放大 5:1", "il-txtm")
    + ln(168, 100, 220, 96, "il-dim")
    + badge(78, 176, "局部视图：细节放大看", C.brand2)
  );

  FIG["drw-dim"] = () => wrap(
    rc(30, 30, 260, 140, "il-paper", ' rx="2"')
    + rc(76, 62, 128, 76, "il-shape il-face")
    + ci(140, 100, 18, "il-hole")
    + dimH(76, 204, 156, "60")
    + dimV(58, 62, 138, "40")
    + ln(140, 100, 196, 62, "il-lead")
    + txt(200, 60, "Ø36 H7", "il-txts")
    + badge(90, 22, "尺寸 + 公差 + 表面粗糙度", C.brand)
  );

  FIG["drw-bom"] = () => wrap(
    rc(26, 24, 160, 132, "il-paper", ' rx="2"')
    + box(44, 76, 62, 56, 20)
    + box(110, 96, 50, 40, 16)
    + ci(75, 104, 4, "il-dot") + txt(70, 116, "1", "il-txts")
    + ci(135, 114, 4, "il-dot") + txt(130, 126, "2", "il-txts")
    + rc(196, 48, 100, 100, "il-shape il-face")
    + ln(196, 72, 296, 72, "il-ln")
    + ln(196, 96, 296, 96, "il-ln")
    + ln(196, 120, 296, 120, "il-ln")
    + txt(202, 66, "序号 名称 数量", "il-txtm")
    + txt(202, 90, "1   底板   1", "il-txtm")
    + txt(202, 114, "2   销轴   2", "il-txtm")
    + badge(86, 176, "材料明细表 BOM + 零件序号", C.brand)
  );

  /* ---------- 钣金 ---------- */

  FIG["sm-base"] = () => wrap(
    pg("M66 120 l84 -22 l84 22 l-84 22 z", "il-shape il-top")
    + pg("M66 120 v8 l84 22 v-8 z", "il-shape il-side")
    + dimV(252, 120, 128, "1.5")
    + badge(96, 40, "基体法兰：从草图直接长成钣金", C.brand)
    + txt(70, 176, "统一板厚 + 折弯半径", "il-txtm")
  );

  FIG["sm-edge"] = () => wrap(
    pg("M56 128 l84 -26 l84 26 l-84 24 z", "il-shape il-top")
    + pg("M56 128 v-40 l-0 40 z", "il-shape il-side")
    + pg("M56 128 v-44 l84 -26 v44 z", "il-shape il-side")
    + pg("M56 84 l84 -26", "il-skblue2")
    + arr(120, 60, 120, 92, C.warn)
    + txt(128, 58, "折弯 90°", "il-txts")
    + badge(88, 176, "边线法兰：沿边线折出高度", C.brand)
  );

  FIG["sm-bend"] = () => wrap(
    pg("M52 140 h88 q34 0 34 -34 v-58", "il-thick")
    + pg("M52 152 h88 q46 0 46 -46 v-58", "il-thick2")
    + dimH(52, 140, 176, "展开长度 = 直边 + 折弯补偿")
    + txt(150, 60, "中性层 r + K·t", "il-txts")
    + badge(88, 24, "K 因子：决定展开长度", C.brand)
  );

  FIG["sm-flat"] = () => wrap(
    rc(48, 52, 224, 96, "il-shape il-face", ' rx="2"')
    + axis(48, 100, 272, 100)
    + axis(126, 52, 126, 148)
    + axis(194, 52, 194, 148)
    + txt(60, 44, "下料展开图", "il-txtm")
    + dimH(48, 272, 168, "展开总长")
    + badge(94, 176, "展开 → 出 DXF 给激光切割", C.ok)
  );

  /* ---------- 曲面 ---------- */

  FIG["sf-stitch"] = () => wrap(
    pg("M60 128 q50 -72 100 -18 q50 54 100 18", "il-surf")
    + pg("M60 128 q50 -56 100 -4 q50 42 100 -4", "il-surf2")
    + ln(110, 106, 110, 120, "il-gap")
    + txt(96, 158, "缝隙", "il-txts")
    + arr(110, 96, 110, 78, C.ok)
    + badge(112, 34, "缝合曲面：缝隙闭合 → 实体", C.brand)
  );

  FIG["sf-trim"] = () => wrap(
    pg("M56 130 q54 -78 108 -20 q54 58 100 14", "il-surf")
    + axis(160, 40, 160, 170)
    + pg("M160 40 q-20 60 0 130", "il-dashc2")
    + pg("M160 62 q46 34 96 20", "il-shapecut2")
    + badge(96, 176, "剪裁曲面：用剪裁工具切掉多余部分", C.brand2)
  );

  FIG["sf-thicken"] = () => wrap(
    pg("M60 120 q52 -74 104 -18 q52 56 96 16", "il-surf")
    + pg("M60 136 q52 -74 104 -18 q52 56 96 16", "il-surf2")
    + dimV(80, 116, 132, "2")
    + badge(104, 176, "加厚：曲面变实体，可继续切除", C.brand)
  );

  /* ---------- 评估 / 参数 ---------- */

  FIG["ev-mass"] = () => wrap(
    box(64, 70, 110, 66, 36)
    + ci(252, 92, 40, "il-dashc2")
    + pg("M252 92 v-24 M252 92 h20", "il-dim")
    + ci(252, 92, 3, "il-dot")
    + txt(232, 148, "重心", "il-txtm")
    + rc(56, 150, 120, 30, "il-callout", ' rx="4"')
    + txt(64, 162, "体积 12.4 cm³", "il-txts")
    + txt(64, 174, "质量 97.2 g", "il-txts")
    + badge(178, 26, "质量属性：材料密度自动算", C.brand)
  );

  FIG["ev-check"] = () => wrap(
    box(72, 72, 116, 68, 34)
    + ci(164, 106, 16, "il-ifc")
    + ci(164, 106, 8, "il-hole")
    + rc(206, 58, 90, 82, "il-callout", ' rx="4"')
    + txt(214, 76, "检查结果", "il-txts")
    + txt(214, 96, "✕ 面相交", "il-txtbad")
    + txt(214, 114, "✓ 无零厚度", "il-txtok")
    + badge(84, 174, "检查：几何合法性 / 零厚度 / 锐边", C.bad)
  );

  FIG["pm-config"] = () => wrap(
    box(70, 66, 96, 60, 30)
    + box(70, 118, 96, 60, 30)
    + badge(184, 74, "配置 A：短轴", C.brand)
    + badge(184, 132, "配置 B：长轴", C.brand2)
    + txt(58, 188, "一套模型 · 多个规格", "il-txtm")
  );

  FIG["pm-table"] = () => wrap(
    rc(40, 34, 240, 132, "il-paper", ' rx="2"')
    + rc(54, 48, 212, 22, "il-shape il-top")
    + ln(54, 70, 266, 70, "il-ln")
    + ln(54, 96, 266, 96, "il-ln")
    + ln(54, 122, 266, 122, "il-ln")
    + ln(120, 48, 120, 150, "il-ln")
    + ln(190, 48, 190, 150, "il-ln")
    + txt(60, 63, "配置", "il-txts")
    + txt(126, 63, "D1", "il-txts")
    + txt(196, 63, "D2", "il-txts")
    + txt(60, 89, "A", "il-txts") + txt(126, 89, "60", "il-txts") + txt(196, 89, "40", "il-txts")
    + txt(60, 115, "B", "il-txts") + txt(126, 115, "90", "il-txts") + txt(196, 115, "40", "il-txts")
    + badge(112, 176, "设计表：Excel 驱动批量规格", C.ok)
  );

  FIG["pm-equation"] = () => wrap(
    box(70, 78, 108, 62, 32)
    + dimH(70, 178, 160, "D1")
    + dimV(54, 78, 140, "D2")
    + rc(190, 58, 106, 46, "il-callout", ' rx="4"')
    + txt(198, 76, "D2 = D1 / 2", "il-txts")
    + txt(198, 94, "全局变量联动", "il-txtm")
    + badge(98, 26, "方程式：参数化，改一处全联动", C.brand)
  );

  /* ---------- 考试 ---------- */

  FIG["exam-cswa"] = () => wrap(
    rc(30, 34, 140, 130, "il-paper", ' rx="2"')
    + txt(40, 56, "CSWA 题型", "il-txts")
    + txt(40, 78, "① 零件建模", "il-txtm")
    + txt(40, 98, "② 装配配合", "il-txtm")
    + txt(40, 118, "③ 工程图", "il-txtm")
    + txt(40, 138, "④ 修改/评估", "il-txtm")
    + rc(186, 46, 106, 106, "il-shape il-face", ' rx="4"')
    + txt(239, 82, "180 min", "il-txts", "middle")
    + txt(239, 106, "13 题", "il-txtm", "middle")
    + txt(239, 128, "60% 及格", "il-txtm", "middle")
    + badge(94, 176, "先拿满基础分，再啃难题", C.brand)
  );

  FIG["exam-tip"] = () => wrap(
    axis(46, 160, 282, 160)
    + [0, 1, 2, 3, 4].map((i) => rc(60 + i * 44, 160 - (i + 1) * 18, 28, (i + 1) * 18, "il-bar")).join("")
    + txt(60, 176, "读题", "il-txtm") + txt(104, 176, "建模", "il-txtm")
    + txt(148, 176, "装配", "il-txtm") + txt(192, 176, "出图", "il-txtm")
    + txt(236, 176, "检查", "il-txtm")
    + badge(90, 20, "时间分配：读题 5% · 检查 15%", C.warn)
  );

  /* ---------------- 兜底图 ---------------- */
  FIG["generic"] = () => wrap(
    box(84, 74, 112, 66, 36)
    + ci(244, 108, 26, "il-dashc2")
    + ci(244, 108, 4, "il-dot")
    + dimH(84, 196, 164, "尺寸")
    + txt(58, 40, "SolidWorks 建模：草图 → 特征 → 实体", "il-txtm")
  );

  /* ==========================================================
     语义匹配
     ========================================================== */
  const RULES = [
    /* 界面 */
    [/五大区域|CommandManager|界面组成|设计树.*组成/i, "ui-zones"],
    [/鼠标笔势|Gesture/i, "mouse-gesture"],
    [/鼠标|视图操作|滚轮|中键|正视于/i, "mouse-nav"],
    [/文件类型|sldprt|sldasm|slddrw|模板|单位|MMGS/i, "file-types"],
    [/设计树|FeatureManager|父子|建模历史|特征顺序/i, "design-tree"],
    [/回退|Rollback/i, "rollback"],
    [/Instant3D|动态尺寸|拖.*面/i, "instant3d"],

    /* 草图 */
    [/完全定义|Fully Defined|黑色/i, "sk-fully"],
    [/欠定义|Under Defined|蓝色/i, "sk-under"],
    [/过定义|Over Defined|红色.*冲突|冲突/i, "sk-over"],
    [/几何关系|Relation|水平|竖直|相切|同心|对称|相等/i, "sk-relations"],
    [/中心线|Centerline|旋转轴|点划线/i, "sk-centerline"],
    [/构造|Construction/i, "sk-construction"],
    [/转换实体|Convert Entities|借线|投影边/i, "sk-convert"],
    [/等距|Offset/i, "sk-offset"],
    [/镜向实体|Mirror Entities|镜像实体/i, "sk-mirror"],
    [/对称草图|对称.*画法/i, "sk-mirror"],
    [/推理|Inference|对齐提示|虚线/i, "sk-inference"],
    [/草图图片|描图|图片/i, "sk-picture"],
    [/裁剪|剪裁实体|Trim/i, "sk-trim"],
    [/草图圆角|圆角.*草图/i, "sk-fillet"],
    [/文字工具|草图文字/i, "sk-text"],

    /* 特征 */
    [/拉伸凸台|拉伸.*实体|凸台|给定深度|长成实体/i, "ft-extrude"],
    [/拉伸切除|切除|挖|开槽|贯穿/i, "ft-cut"],
    [/旋转凸台|旋转切除|旋转特征|回转体|Revolve|轴类|盘类/i, "ft-revolve"],
    [/扫描|Sweep|弹簧|弯管|管路/i, "ft-sweep"],
    [/放样|Loft|过渡|漏斗/i, "ft-loft"],
    [/抽壳|Shell|壁厚|薄壁|空壳/i, "ft-shell"],
    [/筋|加强肋|Rib/i, "ft-rib"],
    [/拔模|Draft|脱模|斜度/i, "ft-draft"],
    [/圆顶|Dome/i, "ft-dome"],
    [/异型孔|孔向导|沉头|螺纹孔|标准孔/i, "ft-hole"],
    [/线性阵列|阵列.*间距|矩形阵列/i, "ft-pattern-linear"],
    [/圆周阵列|环形阵列|均布|法兰孔/i, "ft-pattern-circular"],
    [/镜向特征|镜向.*特征/i, "ft-mirror"],
    [/圆角|Fillet|过渡圆角/i, "ft-fillet"],
    [/倒角|Chamfer|C1|45/i, "ft-chamfer"],

    /* 参考几何 */
    [/基准面|参考几何|偏移面/i, "ref-plane"],
    [/基准轴|临时轴|轴线/i, "ref-axis"],

    /* 装配 */
    [/配合|Mate|同轴心|重合|自由度/i, "asm-mate"],
    [/干涉|Interference|穿模|碰撞/i, "asm-interference"],
    [/爆炸|Explode/i, "asm-explode"],
    [/子装配|轻化|装配体结构/i, "asm-sub"],
    [/自由度|6 个自由度/i, "asm-dof"],

    /* 工程图 */
    [/工程图|三视图|投影视图|模型视图/i, "drw-views"],
    [/剖视|剖面|Section/i, "drw-section"],
    [/局部视图|局部放大|Detail/i, "drw-detail"],
    [/尺寸标注|公差|粗糙度|智能尺寸.*工程图/i, "drw-dim"],
    [/BOM|材料明细表|零件序号|明细表/i, "drw-bom"],

    /* 钣金 */
    [/基体法兰|钣金.*草图|钣金/i, "sm-base"],
    [/边线法兰|折弯.*高度/i, "sm-edge"],
    [/K ?因子|折弯扣除|折弯补偿|展开长度|折弯|闭合角/i, "sm-bend"],
    [/展开|下料|平板型式/i, "sm-flat"],

    /* 曲面 */
    [/缝合|Stitch/i, "sf-stitch"],
    [/剪裁曲面|裁剪曲面|Trim Surface/i, "sf-trim"],
    [/加厚|Thicken/i, "sf-thicken"],
    [/曲面/i, "sf-stitch"],

    /* 评估 / 参数 */
    [/质量属性|重心|体积|密度|Mass/i, "ev-mass"],
    [/检查|诊断|零厚度|几何合法性/i, "ev-check"],
    [/配置|Configuration/i, "pm-config"],
    [/设计表|系列零件|Excel 驱动/i, "pm-table"],
    [/方程式|全局变量|参数化|联动/i, "pm-equation"],

    /* 考试 */
    [/时间分配|答题策略/i, "exam-tip"],
    [/CSWA|CSWP|考证|考试/i, "exam-cswa"]
  ];

  /* 分类兜底 */
  const CAT_FALLBACK = {
    "界面操作": "ui-zones",
    "草图": "sk-fully",
    "特征": "ft-extrude",
    "参考几何": "ref-plane",
    "装配": "asm-mate",
    "工程图": "drw-views",
    "钣金": "sm-base",
    "曲面": "sf-stitch",
    "评估": "ev-mass",
    "参数化": "pm-equation",
    "考试": "exam-cswa",
    "界面效率": "mouse-nav",
    "特征建模": "ft-extrude",
    "装配配合": "asm-mate",
    "工程图出图": "drw-views"
  };

  function textOf(item) {
    if (!item) return "";
    if (typeof item === "string") return item;
    return [item.title, item.cn, item.en, item.desc, item.body, item.cat, item.tag, item.ex, item.goal, item.why]
      .filter(Boolean).join(" ");
  }

  /* 标题精确校正表：自动匹配拿不准的条目在这里人工指定 */
  const OVERRIDE = {
    "参数化建模思想": "pm-equation",
    "基准面与草图平面": "ref-plane",
    "拉伸凸台/基体": "ft-extrude",
    "旋转凸台/基体": "ft-revolve",
    "筋、抽壳、圆角与倒角": "ft-shell",
    "基准面：自定义草图平面": "ref-plane",
    "拔模与中性面": "ft-draft",
    "镜向：镜向特征与镜向实体": "ft-mirror",
    "特征顺序、回退棒与父子关系": "rollback",
    "自底向上装配与零部件固定": "asm-mate",
    "爆炸视图": "asm-explode",
    "标准三视图与模型视图": "drw-views",
    "剖视图、局部视图与断开的剖视": "drw-section",
    "尺寸标注与模型项目": "drw-dim",
    "材料明细表（BOM）与零件序号": "drw-bom",
    "基体法兰与边线法兰": "sm-base",
    "折弯、闭合角与成型工具": "sm-bend",
    "曲面建模路线": "sf-stitch",
    "配置与系列零件设计表": "pm-table",
    "建模自查清单": "ev-check",
    "[step] 在实体上打一个贯穿孔": "ft-hole",
    "[step] 自底向上装配一个法兰接头": "asm-mate",
    "[step] 做一个折边钣金盒": "sm-edge",
    "[snip] S 键快捷工具条自定义": "ui-zones",
    "[snip] 对称草图的正确画法": "sk-mirror",
    "[snip] 镜向做对称零件": "ft-mirror",
    "[snip] 配合报警的排查": "asm-mate",
    "[snip] 模型项目一键标注": "drw-dim",
    "[snip] 剖视图快速画法": "drw-section",
    "[snip] 局部放大图": "drw-detail",
    "[snip] BOM 自动生成": "drw-bom",
    "[snip] 工程图尺寸不重不漏自查": "drw-dim",
    "[snip] 闭合角封缝": "sm-edge",
    "[snip] CSWA 时间分配": "exam-tip",
    "[snip] 考试开卷第一件事": "file-types",
    "[snip] 改图题只改变量": "pm-config",
    "[snip] Pack and Go 打包发文件": "file-types",
    "[snip] 自动备份与恢复": "file-types",
    "[snip] 单位改成 MMGS": "file-types"
  };

  function matchRules(t) {
    for (let i = 0; i < RULES.length; i++) {
      if (RULES[i][0].test(t)) return RULES[i][1];
    }
    return null;
  }

  /* 指定 fig → 人工校正表 → 标题匹配 → 全文匹配 → 分类兜底 */
  function pick(item, kind) {
    if (item && item.fig && FIG[item.fig]) return item.fig;
    const ovKey = item && item.title ? "[" + (kind === "step" ? "step" : kind === "snippet" ? "snip" : "kp") + "] " + item.title : null;
    if (ovKey && OVERRIDE[ovKey]) return OVERRIDE[ovKey];
    if (item && item.title && OVERRIDE[item.title]) return OVERRIDE[item.title];
    const short = [item && item.title, item && item.cn, item && item.en].filter(Boolean).join(" ");
    let k = short ? matchRules(short) : null;
    if (!k) k = matchRules(textOf(item));
    if (!k && item && item.cat && CAT_FALLBACK[item.cat]) k = CAT_FALLBACK[item.cat];
    if (k) return k;
    const byKind = { knowledge: "generic", term: "generic", pitfall: "ev-check", snippet: "ft-extrude", step: "design-tree" };
    return byKind[kind] || "generic";
  }

  function svg(key, opts) {
    const f = FIG[key] || FIG.generic;
    const html = f(opts || {});
    if (!opts || !opts.cls) return html;
    return html.replace('class="il"', 'class="il ' + opts.cls + '"');
  }

  function fig(item, kind, opts) {
    return svg(pick(item, kind), opts);
  }


  /* 每张图一句人话注解（图注用） */
  const CAPTION = {
    "ui-zones": "界面五大区域：命令管理器、设计树、图形区、属性管理器、状态栏。",
    "mouse-nav": "中键旋转、Shift+中键平移、滚轮缩放，Ctrl+8 正视于。",
    "file-types": "零件 / 装配体 / 工程图之间是引用关系，源文件动了引用就断。",
    "design-tree": "设计树按建模顺序排列，父特征改了几何，子特征跟着重建。",
    "rollback": "回退棒拖到哪，模型就回到哪一步，改完再拖回底部。",
    "mouse-gesture": "按住右键划向某个方向，直接呼出对应命令。",
    "instant3d": "开启 Instant3D 后拖动面或边，尺寸实时改变。",
    "sk-fully": "完全定义的草图线条变黑，拖动也不会变形。",
    "sk-under": "欠定义时线条是蓝色，拖端点会改变形状。",
    "sk-over": "过定义线条变红，多标一个尺寸就会冲突。",
    "sk-relations": "水平、竖直、相切、同心、对称等关系负责锁定形状逻辑。",
    "sk-centerline": "中心线是点划线，用作对称轴或旋转轴，不参与建模。",
    "sk-construction": "构造几何体只辅助定位，不会生成实体。",
    "sk-convert": "转换实体引用把模型边线投影进草图，直接拿来用。",
    "sk-offset": "等距实体把现有轮廓整体偏移一个距离。",
    "sk-mirror": "镜向实体沿中心线复制一份，改一侧另一侧同步。",
    "sk-inference": "画图时经过端点、圆心、原点会出现黄色推理虚线。",
    "sk-picture": "插入草图图片后调低透明度，可以对着描轮廓。",
    "sk-trim": "裁剪实体：划过哪里就剪掉哪一段。",
    "sk-fillet": "草图圆角把尖角变成相切圆弧。",
    "sk-text": "文字工具可以输入文字，也能沿曲线排列。",
    "ft-extrude": "草图轮廓沿法向拉伸给定深度，长成实体。",
    "ft-cut": "拉伸切除从实体上挖掉材料，可贯穿或给定深度。",
    "ft-revolve": "轮廓绕中心线旋转，得到轴类、盘类回转体。",
    "ft-sweep": "扫描是轮廓沿路径走一圈，弹簧、弯管都靠它。",
    "ft-loft": "放样在多个截面之间做光滑过渡，可加引导线控制。",
    "ft-shell": "抽壳把实体内部挖空，只保留指定壁厚。",
    "ft-rib": "筋是加强肋，用来撑住悬空或薄壁结构。",
    "ft-fillet": "圆角把尖锐边线倒圆，降低应力集中。",
    "ft-chamfer": "倒角把边线切成 45° 斜面，去毛刺、好装配。",
    "ft-pattern-linear": "线性阵列沿一个方向按间距复制特征。",
    "ft-pattern-circular": "圆周阵列绕轴把特征均布一圈。",
    "ft-mirror": "镜向特征以对称面为界，在另一侧生成同样的特征。",
    "ft-hole": "异型孔向导一次做出沉头孔、螺纹孔等标准孔。",
    "ft-draft": "拔模给侧面加脱模斜度，注塑件和铸件必用。",
    "ft-dome": "圆顶把平面隆起成球面。",
    "ref-plane": "基准面可以偏移、带角度、过点，是新建草图的平面。",
    "ref-axis": "圆柱面、两点、基准面交线都可以生成基准轴。",
    "asm-mate": "配合用同轴心、重合等关系把零件装到一起。",
    "asm-dof": "一个零件有 6 个自由度，配合就是逐步锁掉它们。",
    "asm-interference": "干涉检查找出零件互相穿模的区域。",
    "asm-explode": "爆炸视图按方向拉开零件，用来说明装配关系。",
    "asm-sub": "子装配可以反复引用，轻化打开能省大量内存。",
    "drw-views": "三视图遵循长对正、高平齐、宽相等。",
    "drw-section": "剖视图用剖切线切开模型，显示内部结构。",
    "drw-detail": "局部视图把关键细节放大，标注更清楚。",
    "drw-dim": "工程图上标尺寸、公差和表面粗糙度。",
    "drw-bom": "材料明细表列出零件序号、名称和数量。",
    "sm-base": "基体法兰从草图直接生成钣金件，统一板厚。",
    "sm-edge": "边线法兰沿已有边线折出高度和角度。",
    "sm-bend": "K 因子决定中性层位置，直接影响展开长度。",
    "sm-flat": "展开图用于下料，可导出 DXF 给激光切割。",
    "sf-stitch": "缝合曲面把相邻面缝成一体，闭合后能变实体。",
    "sf-trim": "剪裁曲面用剪裁工具切掉多余的部分。",
    "sf-thicken": "加厚把曲面变成有厚度的实体，之后可继续切除。",
    "ev-mass": "指定材料后，质量属性自动算出体积、质量和重心。",
    "ev-check": "检查工具诊断几何合法性、零厚度和锐边。",
    "pm-config": "一套模型可以有多套配置，切规格不用重画。",
    "pm-table": "设计表用 Excel 驱动尺寸，批量生成系列零件。",
    "pm-equation": "方程式把尺寸写成公式，改一处全联动。",
    "exam-cswa": "CSWA 考零件建模、装配、工程图和修改评估。",
    "exam-tip": "合理分配时间：读题要快，留足检查时间。",
    "generic": "SolidWorks 建模主线：草图 → 特征 → 实体。"
  };

  function caption(key) { return CAPTION[key] || ""; }

  /* 点击图解放大查看（矢量，放大不糊） */
  function enableZoom() {
    if (document.getElementById("il-zoom")) return;
    const ov = document.createElement("div");
    ov.id = "il-zoom";
    ov.innerHTML = '<div class="il-zoom-box"><div class="il-zoom-inner"></div>'
      + '<div class="il-zoom-cap"></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener("click", () => { ov.classList.remove("open"); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") ov.classList.remove("open");
    });
    document.addEventListener("click", (e) => {
      const svgEl = e.target.closest && e.target.closest(".kp-fig svg, .snip-fig svg, .st-fig svg");
      if (!svgEl) return;
      const figEl = svgEl.closest(".kp-fig, .snip-fig, .st-fig");
      const capEl = figEl.querySelector("figcaption, .cap");
      ov.querySelector(".il-zoom-inner").innerHTML = svgEl.outerHTML.replace('class="il', 'class="il il-zoomed');
      ov.querySelector(".il-zoom-cap").textContent = capEl ? capEl.textContent.replace(/^图解\s*·?\s*/, "") : "";
      ov.classList.add("open");
    });
  }
  enableZoom();

  window.Illus = { svg, fig, pick, caption, keys: Object.keys(FIG), has: (k) => !!FIG[k] };
})();
