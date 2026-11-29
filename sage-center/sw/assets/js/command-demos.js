/* ==========================================================
   命令词典 · 每个命令的演示动画脚本
   每个 build(ctx) 返回 shots 数组：
   { dur, cap, cursor:[x,y], click, act(k) } —— k 为 0~1 的进度
   动画循环播放，画面尺寸 320 × 180。
   ========================================================== */

(function () {
  "use strict";

  const C = {
    ln: "#1e6db4", soft: "#8fb7dd", fill: "#dceaf8", top: "#c6dcf2", side: "#d3e4f5",
    ink: "#33404f", mut: "#94a2b1", acc: "#d99b00", ok: "#3aa54a", bad: "#d64545",
    ghost: "#b9cde0", paper: "#ffffff"
  };

  /* ---------------- 基础绘制 ---------------- */
  function E(c, tag, a) { return c.add(tag, a); }
  function rect(c, x, y, w, h, a) { return E(c, "rect", Object.assign({ x: x, y: y, width: w, height: h }, a || {})); }
  function circle(c, cx, cy, r, a) { return E(c, "circle", Object.assign({ cx: cx, cy: cy, r: r }, a || {})); }
  function ellipse(c, cx, cy, rx, ry, a) { return E(c, "ellipse", Object.assign({ cx: cx, cy: cy, rx: rx, ry: ry }, a || {})); }
  function poly(c, pts, a) { return E(c, "polygon", Object.assign({ points: pts.join(" ") }, a || {})); }
  function path(c, d, a) { return E(c, "path", Object.assign({ d: d, fill: "none" }, a || {})); }
  function line(c, x1, y1, x2, y2, a) {
    return E(c, "line", Object.assign({ x1: x1, y1: y1, x2: x2, y2: y2, stroke: C.ln, "stroke-width": 1.2, "stroke-linecap": "round" }, a || {}));
  }
  function txt(c, x, y, s, a) {
    const t = E(c, "text", Object.assign({ x: x, y: y, "font-size": 10, fill: C.mut, "text-anchor": "middle", "font-family": "ui-monospace,SFMono-Regular,monospace" }, a || {}));
    t.textContent = s;
    return t;
  }
  function chip(c, x, y, s, a) {
    const g = E(c, "g", Object.assign({ opacity: 0 }, a || {}));
    const w = s.length * 6.4 + 12;
    g.innerHTML = '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="17" rx="8.5" fill="#fff" stroke="' + C.ln + '" stroke-width="1"/>'
      + '<text x="' + (x + w / 2) + '" y="' + (y + 12) + '" font-size="9.4" fill="' + C.ln + '" text-anchor="middle" font-family="ui-monospace,monospace">' + s + "</text>";
    return g;
  }
  function dimH(c, x1, x2, y, label) {
    const g = E(c, "g", { opacity: 0 });
    g.innerHTML = '<line x1="' + x1 + '" y1="' + y + '" x2="' + x2 + '" y2="' + y + '" stroke="' + C.ln + '" stroke-width="0.9"/>'
      + '<line x1="' + x1 + '" y1="' + (y - 4) + '" x2="' + x1 + '" y2="' + (y + 4) + '" stroke="' + C.ln + '" stroke-width="0.9"/>'
      + '<line x1="' + x2 + '" y1="' + (y - 4) + '" x2="' + x2 + '" y2="' + (y + 4) + '" stroke="' + C.ln + '" stroke-width="0.9"/>'
      + '<text x="' + ((x1 + x2) / 2) + '" y="' + (y - 4.5) + '" font-size="9.5" fill="' + C.ln + '" text-anchor="middle" font-family="ui-monospace,monospace">' + label + "</text>";
    return g;
  }
  function dimV(c, x, y1, y2, label) {
    const g = E(c, "g", { opacity: 0 });
    g.innerHTML = '<line x1="' + x + '" y1="' + y1 + '" x2="' + x + '" y2="' + y2 + '" stroke="' + C.ln + '" stroke-width="0.9"/>'
      + '<line x1="' + (x - 4) + '" y1="' + y1 + '" x2="' + (x + 4) + '" y2="' + y1 + '" stroke="' + C.ln + '" stroke-width="0.9"/>'
      + '<line x1="' + (x - 4) + '" y1="' + y2 + '" x2="' + (x + 4) + '" y2="' + y2 + '" stroke="' + C.ln + '" stroke-width="0.9"/>'
      + '<text x="' + (x - 6) + '" y="' + ((y1 + y2) / 2) + '" font-size="9.5" fill="' + C.ln + '" text-anchor="end" font-family="ui-monospace,monospace">' + label + "</text>";
    return g;
  }
  /* 等轴测长方体：正面 x/w/base/h，深度 d */
  function prism(c, o) {
    const d = o.d == null ? 26 : o.d;
    const dx = d * 0.55, dy = -d * 0.42;
    const front = rect(c, o.x, o.base - (o.h || 0), o.w, o.h || 0, { fill: o.fill || C.fill, stroke: C.ln, "stroke-width": 1.3, "stroke-linejoin": "round" });
    const top = poly(c, [], { fill: o.topFill || C.top, stroke: C.ln, "stroke-width": 1.3, "stroke-linejoin": "round" });
    const side = poly(c, [], { fill: o.sideFill || C.side, stroke: C.ln, "stroke-width": 1.3, "stroke-linejoin": "round" });
    function set(h) {
      h = Math.max(0, h);
      const y = o.base - h;
      front.setAttribute("y", y); front.setAttribute("height", h);
      top.setAttribute("points", [o.x, y, o.x + dx, y + dy, o.x + o.w + dx, y + dy, o.x + o.w, y].join(" "));
      side.setAttribute("points", [o.x + o.w, y, o.x + o.w + dx, y + dy, o.x + o.w + dx, y + dy + h, o.x + o.w, y + h].join(" "));
    }
    set(o.h || 0);
    return { set: set, front: front, top: top, side: side, dx: dx, dy: dy };
  }
  const clamp = (v) => Math.max(0, Math.min(1, v));

  window.CMD_DEMOS = {
    /* ---------------- 特征 ---------------- */
    "拉伸凸台/基体": {
      build(c) {
        const pr = prism(c, { x: 92, w: 136, base: 150, d: 30, h: 30 });
        const sketch = rect(c, 92, 120, 136, 30, { fill: "none", stroke: C.ln, "stroke-width": 1.7, "stroke-dasharray": "5 3" });
        const dm = dimH(c, 92, 228, 18, "20 mm");
        return [
          { dur: 1100, cap: "① 选中闭合草图", cursor: [160, 136], click: true, act(k) {
            sketch.setAttribute("opacity", 1);
            sketch.setAttribute("stroke-width", k > 0.35 ? 2.3 : 1.7);
            pr.set(30); dm.setAttribute("opacity", 0);
          } },
          { dur: 1400, cap: "② 沿垂直草图方向拉伸", act(k) {
            pr.set(30 + 96 * k);
            sketch.setAttribute("opacity", 0.22);
          } },
          { dur: 1000, cap: "③ 给定深度 20 mm → 实体", act(k) {
            pr.set(126);
            dm.setAttribute("opacity", k);
          } }
        ];
      }
    },
    "旋转凸台/基体": {
      build(c) {
        line(c, 196, 32, 196, 164, { stroke: C.acc, "stroke-width": 1.2, "stroke-dasharray": "7 4 2 4" });
        const prof = E(c, "g");
        prof.innerHTML = '<polygon points="196,58 258,58 258,142 196,142" fill="' + C.fill + '" stroke="' + C.ln + '" stroke-width="1.7" stroke-linejoin="round"/>';
        const body = E(c, "g", { opacity: 0 });
        body.innerHTML = '<rect x="140" y="58" width="112" height="84" fill="' + C.fill + '" stroke="' + C.ln + '" stroke-width="1.4"/>'
          + '<ellipse cx="196" cy="58" rx="56" ry="15" fill="' + C.top + '" stroke="' + C.ln + '" stroke-width="1.4"/>'
          + '<path d="M140 142 a56 15 0 0 0 112 0" fill="none" stroke="' + C.ln + '" stroke-width="1.4"/>';
        const deg = txt(c, 268, 36, "0°", { fill: C.ln, "font-size": 10.5 });
        const ch = chip(c, 16, 150, "绕中心线 360°");
        return [
          { dur: 1000, cap: "① 闭合轮廓 + 中心线", cursor: [232, 100], click: true, act(k) {
            prof.setAttribute("transform", "");
            prof.setAttribute("opacity", 1);
            body.setAttribute("opacity", 0);
            deg.textContent = "0°";
            ch.setAttribute("opacity", 0);
            deg.setAttribute("opacity", k > 0.3 ? 1 : 0.4);
          } },
          { dur: 1800, cap: "② 轮廓绕轴旋转一周", act(k) {
            const a = k * Math.PI * 2;
            const sx = Math.max(0.12, Math.abs(Math.cos(a)));
            prof.setAttribute("transform", "translate(196,0) scale(" + sx.toFixed(3) + ",1) translate(-196,0)");
            prof.setAttribute("opacity", String(Math.max(0, 1 - Math.max(0, k - 0.78) / 0.22)));
            body.setAttribute("opacity", String(Math.pow(clamp((k - 0.55) / 0.45), 1.6) * 0.95));
            deg.textContent = Math.round(k * 360) + "°";
          } },
          { dur: 900, cap: "③ 回转体生成", act(k) {
            prof.setAttribute("opacity", 0);
            body.setAttribute("opacity", 1);
            deg.textContent = "360°";
            ch.setAttribute("opacity", k);
          } }
        ];
      }
    },
    "扫描": {
      build(c) {
        const d = "M 62 132 C 118 54, 196 154, 262 74";
        const meas = path(c, d, { stroke: "none" });
        const len = meas.getTotalLength();
        const track = path(c, d, { stroke: C.ghost, "stroke-width": 1.5, "stroke-dasharray": "5 4" });
        const tube = path(c, d, { stroke: "#bcd6ee", "stroke-width": 17, "stroke-linecap": "round", "stroke-dasharray": "0 " + len });
        const mid = path(c, d, { stroke: C.ln, "stroke-width": 0.9, "stroke-dasharray": "5 4", opacity: 0.55 });
        const prof = circle(c, 62, 132, 9, { fill: C.paper, stroke: C.ln, "stroke-width": 1.7 });
        const dot = circle(c, 62, 132, 3.6, { fill: C.ln });
        const ch = chip(c, 16, 150, "轮廓 + 路径");
        return [
          { dur: 1000, cap: "① 选轮廓草图与路径", cursor: [62, 132], click: true, act(k) {
            tube.setAttribute("stroke-dasharray", "0 " + len);
            mid.setAttribute("opacity", 0.55);
            prof.setAttribute("opacity", 1);
            prof.setAttribute("transform", "");
            dot.setAttribute("cx", 62); dot.setAttribute("cy", 132);
            ch.setAttribute("opacity", k > 0.4 ? 1 : 0);
            prof.setAttribute("stroke-width", k > 0.35 ? 2.2 : 1.7);
          } },
          { dur: 1900, cap: "② 轮廓沿路径移动", act(k) {
            tube.setAttribute("stroke-dasharray", (len * k).toFixed(1) + " " + len);
            const p = meas.getPointAtLength(len * k);
            prof.setAttribute("transform", "translate(" + (p.x - 62) + "," + (p.y - 132) + ")");
            dot.setAttribute("cx", p.x); dot.setAttribute("cy", p.y);
          } },
          { dur: 900, cap: "③ 生成管状实体", act(k) {
            tube.setAttribute("stroke-dasharray", len + " " + len);
            mid.setAttribute("opacity", 0.35);
            prof.setAttribute("opacity", 0);
            ch.setAttribute("opacity", 1 - k);
          } }
        ];
      }
    },
    "放样": {
      build(c) {
        const e1 = ellipse(c, 160, 140, 56, 12, { fill: C.paper, stroke: C.ln, "stroke-width": 1.6 });
        const e2 = ellipse(c, 160, 106, 38, 9, { fill: C.paper, stroke: C.ln, "stroke-width": 1.6 });
        const e3 = ellipse(c, 160, 74, 20, 6, { fill: C.paper, stroke: C.ln, "stroke-width": 1.6 });
        const s12 = poly(c, [[104, 140], [122, 106], [198, 106], [216, 140]], { fill: C.fill, stroke: "none", opacity: 0 });
        const s23 = poly(c, [[122, 106], [140, 74], [180, 74], [198, 106]], { fill: C.fill, stroke: "none", opacity: 0 });
        const l1 = line(c, 104, 140, 122, 106, { "stroke-width": 1, opacity: 0 });
        const l2 = line(c, 216, 140, 198, 106, { "stroke-width": 1, opacity: 0 });
        const l3 = line(c, 122, 106, 140, 74, { "stroke-width": 1, opacity: 0 });
        const l4 = line(c, 198, 106, 180, 74, { "stroke-width": 1, opacity: 0 });
        return [
          { dur: 900, cap: "① 选第一个轮廓", cursor: [160, 140], click: true, act(k) {
            e1.setAttribute("stroke-width", k > 0.35 ? 2.3 : 1.6);
            [s12, s23].forEach((s) => s.setAttribute("opacity", 0));
            [l1, l2, l3, l4].forEach((l) => l.setAttribute("opacity", 0));
          } },
          { dur: 1100, cap: "② 依次选上、下轮廓", cursor: [160, 74], click: true, act(k) {
            e1.setAttribute("stroke-width", 1.6);
            e2.setAttribute("stroke-width", 2.3);
            e3.setAttribute("stroke-width", k > 0.6 ? 2.3 : 1.6);
          } },
          { dur: 1300, cap: "③ 轮廓之间光滑过渡", act(k) {
            e2.setAttribute("stroke-width", 1.6);
            e3.setAttribute("stroke-width", 1.6);
            s12.setAttribute("opacity", clamp(k * 2) * 0.95);
            s23.setAttribute("opacity", clamp((k - 0.35) * 2) * 0.95);
            [l1, l2].forEach((l) => l.setAttribute("opacity", clamp(k * 2)));
            [l3, l4].forEach((l) => l.setAttribute("opacity", clamp((k - 0.35) * 2)));
          } }
        ];
      }
    },
    "抽壳": {
      build(c) {
        const pr = prism(c, { x: 96, w: 128, base: 150, d: 28, h: 92 });
        const open = poly(c, [[112, 47], [126, 40], [210, 40], [196, 47]], { fill: "#a9c6e0", stroke: C.ln, "stroke-width": 1, opacity: 0 });
        const wallL = line(c, 112, 47, 112, 66, { "stroke-width": 1.1, opacity: 0 });
        const wallR = line(c, 210, 40, 210, 58, { "stroke-width": 1.1, opacity: 0 });
        const dm = dimV(c, 288, 47, 66, "2");
        return [
          { dur: 900, cap: "① 选要移除的面（开口）", cursor: [160, 46], click: true, act(k) {
            pr.set(92);
            open.setAttribute("opacity", 0);
            wallL.setAttribute("opacity", 0); wallR.setAttribute("opacity", 0);
            dm.setAttribute("opacity", 0);
            pr.top.setAttribute("fill", k > 0.35 ? "#eef6ff" : C.top);
          } },
          { dur: 1200, cap: "② 按壁厚掏空", act(k) {
            pr.top.setAttribute("fill", "#eef6ff");
            open.setAttribute("opacity", k);
            wallL.setAttribute("opacity", clamp((k - 0.3) * 2));
            wallR.setAttribute("opacity", clamp((k - 0.3) * 2));
          } },
          { dur: 900, cap: "③ 得到等壁厚空壳", act(k) {
            open.setAttribute("opacity", 1);
            wallL.setAttribute("opacity", 1); wallR.setAttribute("opacity", 1);
            dm.setAttribute("opacity", k);
          } }
        ];
      }
    },
    "筋": {
      build(c) {
        rect(c, 122, 58, 18, 74, { fill: C.fill, stroke: C.ln, "stroke-width": 1.3 });
        rect(c, 122, 132, 112, 18, { fill: C.fill, stroke: C.ln, "stroke-width": 1.3 });
        const rib = poly(c, [[140, 132], [190, 132], [140, 132]], { fill: C.top, stroke: C.ln, "stroke-width": 1.2, "stroke-linejoin": "round" });
        const dm = dimH(c, 140, 190, 166, "3");
        return [
          { dur: 900, cap: "① 在实体上画开环直线", cursor: [176, 132], click: true, act(k) {
            rib.setAttribute("points", [[140, 132], [190, 132], [140, 132]].join(" "));
            dm.setAttribute("opacity", 0);
            rib.setAttribute("opacity", 0.6 + 0.4 * k);
          } },
          { dur: 1300, cap: "② 沿草图方向长出加强筋", act(k) {
            const tipY = 132 - 46 * k;
            rib.setAttribute("points", [[140, tipY], [190, 132], [140, 132]].join(" "));
            rib.setAttribute("opacity", 1);
          } },
          { dur: 800, cap: "③ 自动延伸到实体表面", act(k) { dm.setAttribute("opacity", k); } }
        ];
      }
    },
    "圆角": {
      build(c) {
        const p = path(c, "", { fill: C.fill, stroke: C.ln, "stroke-width": 1.6, "stroke-linejoin": "round" });
        const hl = line(c, 240, 132, 240, 50, { stroke: C.acc, "stroke-width": 2.6, opacity: 0 });
        const r = txt(c, 268, 96, "R 24", { fill: C.ln, "font-size": 10 });
        function draw(rad) {
          const R = Math.max(0.1, rad);
          p.setAttribute("d", "M 60 50 H " + (240 - R) + " A " + R + " " + R + " 0 0 1 240 " + (50 + R)
            + " V 132 H 60 Z");
        }
        return [
          { dur: 900, cap: "① 选要倒圆的边线", cursor: [240, 100], click: true, act(k) {
            hl.setAttribute("opacity", k > 0.35 ? 0.95 : 0.2);
            r.setAttribute("opacity", 0);
            draw(0.1);
          } },
          { dur: 1300, cap: "② 半径 R24，边线变圆滑", act(k) { draw(24 * k); } },
          { dur: 800, cap: "③ 圆角完成（放设计树最后）", act(k) { draw(24); r.setAttribute("opacity", k); } }
        ];
      }
    },
    "倒角": {
      build(c) {
        const p = path(c, "", { fill: C.fill, stroke: C.ln, "stroke-width": 1.6, "stroke-linejoin": "round" });
        const hl = line(c, 240, 132, 240, 50, { stroke: C.acc, "stroke-width": 2.6, opacity: 0 });
        const c1 = txt(c, 272, 96, "C2", { fill: C.ln, "font-size": 10 });
        function draw(ch) {
          const v = Math.max(0.1, ch);
          p.setAttribute("d", "M 60 50 H " + (240 - v) + " L 240 " + (50 + v) + " V 132 H 60 Z");
        }
        return [
          { dur: 900, cap: "① 选边线（孔口 / 轴端）", cursor: [240, 100], click: true, act(k) {
            hl.setAttribute("opacity", k > 0.35 ? 0.95 : 0.2);
            c1.setAttribute("opacity", 0);
            draw(0.1);
          } },
          { dur: 1200, cap: "② 45° × 2 mm 切出斜面", act(k) { draw(22 * k); } },
          { dur: 800, cap: "③ 倒角完成", act(k) { draw(22); c1.setAttribute("opacity", k); } }
        ];
      }
    },
    "线性阵列": {
      build(c) {
        rect(c, 60, 96, 204, 46, { fill: C.fill, stroke: C.ln, "stroke-width": 1.3, rx: 2 });
        const holes = [0, 1, 2, 3].map((i) =>
          circle(c, 84 + i * 46, 119, 7.5, { fill: C.paper, stroke: C.ln, "stroke-width": 1.5, opacity: i === 0 ? 1 : 0 }));
        const dm = dimH(c, 84, 130, 156, "46");
        const ch = chip(c, 16, 22, "4 × 46");
        return [
          { dur: 900, cap: "① 选要阵列的特征（孔）", cursor: [84, 119], click: true, act(k) {
            holes.forEach((h, i) => h.setAttribute("opacity", i === 0 ? 1 : 0));
            dm.setAttribute("opacity", 0); ch.setAttribute("opacity", 0);
            holes[0].setAttribute("stroke-width", k > 0.35 ? 2.2 : 1.5);
          } },
          { dur: 1500, cap: "② 沿方向按 46 mm 间距复制", act(k) {
            holes[0].setAttribute("stroke-width", 1.5);
            for (let i = 1; i < 4; i++) holes[i].setAttribute("opacity", clamp((k - (i - 1) * 0.28) / 0.22));
            dm.setAttribute("opacity", clamp(k * 2));
          } },
          { dur: 900, cap: "③ 4 个实例，间距是步距", act(k) {
            holes.forEach((h) => h.setAttribute("opacity", 1));
            dm.setAttribute("opacity", 1);
            ch.setAttribute("opacity", k);
          } }
        ];
      }
    },
    "圆周阵列": {
      build(c) {
        circle(c, 160, 100, 18, { fill: C.fill, stroke: C.ln, "stroke-width": 1.4 });
        circle(c, 160, 100, 6, { fill: C.paper, stroke: C.ln, "stroke-width": 1.2 });
        const bc = circle(c, 160, 100, 50, { fill: "none", stroke: C.ghost, "stroke-width": 1, "stroke-dasharray": "4 4" });
        line(c, 160, 34, 160, 166, { stroke: C.acc, "stroke-width": 1, "stroke-dasharray": "6 4 2 4", opacity: 0.8 });
        const holes = [];
        for (let i = 0; i < 6; i++) {
          const a = (-90 + i * 60) * Math.PI / 180;
          holes.push(circle(c, 160 + 50 * Math.cos(a), 100 + 50 * Math.sin(a), 6.5,
            { fill: C.paper, stroke: C.ln, "stroke-width": 1.4, opacity: i === 0 ? 1 : 0 }));
        }
        const ch = chip(c, 16, 22, "6 × 60°");
        return [
          { dur: 900, cap: "① 选孔 + 选阵列轴", cursor: [160, 50], click: true, act(k) {
            holes.forEach((h, i) => h.setAttribute("opacity", i === 0 ? 1 : 0));
            bc.setAttribute("opacity", k > 0.4 ? 1 : 0.3);
            ch.setAttribute("opacity", 0);
          } },
          { dur: 1700, cap: "② 绕轴 360° 等角度复制", act(k) {
            bc.setAttribute("opacity", 1);
            for (let i = 1; i < 6; i++) holes[i].setAttribute("opacity", clamp((k - (i - 1) * 0.17) / 0.14));
          } },
          { dur: 900, cap: "③ 等间距 6 个实例", act(k) {
            holes.forEach((h) => h.setAttribute("opacity", 1));
            ch.setAttribute("opacity", k);
          } }
        ];
      }
    },
    "镜向": {
      build(c) {
        line(c, 170, 28, 170, 168, { stroke: C.acc, "stroke-width": 1.2, "stroke-dasharray": "8 4 2 4" });
        const half = poly(c, [[70, 60], [150, 60], [150, 90], [110, 90], [110, 132], [70, 132]],
          { fill: C.fill, stroke: C.ln, "stroke-width": 1.5, "stroke-linejoin": "round" });
        const mirror = E(c, "g", { opacity: 0, transform: "matrix(-1,0,0,1,340,0)" });
        mirror.innerHTML = '<polygon points="70,60 150,60 150,90 110,90 110,132 70,132" fill="' + C.top + '" stroke="' + C.ln + '" stroke-width="1.5" stroke-linejoin="round"/>';
        const ch = chip(c, 16, 150, "镜像面：右视基准面");
        return [
          { dur: 900, cap: "① 选中要镜像的特征", cursor: [110, 100], click: true, act(k) {
            half.setAttribute("stroke-width", k > 0.35 ? 2.2 : 1.5);
            mirror.setAttribute("opacity", 0);
            ch.setAttribute("opacity", 0);
          } },
          { dur: 1200, cap: "② 选对称平面为镜像面", cursor: [170, 90], click: true, act(k) {
            half.setAttribute("stroke-width", 1.5);
            mirror.setAttribute("opacity", 0);
            ch.setAttribute("opacity", k > 0.4 ? 0.9 : 0);
          } },
          { dur: 1100, cap: "③ 对称复制，勾「融合」成一体", act(k) {
            mirror.setAttribute("opacity", k);
            ch.setAttribute("opacity", 1);
          } }
        ];
      }
    },
    "异型孔向导": {
      build(c) {
        const pr = prism(c, { x: 84, w: 152, base: 148, d: 24, h: 76 });
        const holeOuter = circle(c, 150, 110, 11, { fill: C.paper, stroke: C.ln, "stroke-width": 1.4, opacity: 0 });
        const holeInner = circle(c, 150, 110, 6.5, { fill: "#eef6ff", stroke: C.ln, "stroke-width": 1.2, opacity: 0 });
        const coneL = line(c, 139, 110, 143.5, 110, { "stroke-width": 1.2, opacity: 0 });
        const coneR = line(c, 161, 110, 156.5, 110, { "stroke-width": 1.2, opacity: 0 });
        const ch = chip(c, 16, 24, "GB 沉头 M8");
        return [
          { dur: 900, cap: "① 选面 + 定孔位", cursor: [150, 110], click: true, act(k) {
            pr.set(76);
            [holeOuter, holeInner, coneL, coneR].forEach((e) => e.setAttribute("opacity", 0));
            ch.setAttribute("opacity", 0);
            pr.front.setAttribute("fill", k > 0.35 ? "#eaf3fc" : C.fill);
          } },
          { dur: 1300, cap: "② 选标准、类型、规格", act(k) {
            holeOuter.setAttribute("opacity", clamp(k * 2));
            holeInner.setAttribute("opacity", clamp((k - 0.2) * 2));
            coneL.setAttribute("opacity", clamp((k - 0.5) * 2));
            coneR.setAttribute("opacity", clamp((k - 0.5) * 2));
          } },
          { dur: 900, cap: "③ 一处沉头孔成型", act(k) {
            [holeOuter, holeInner, coneL, coneR].forEach((e) => e.setAttribute("opacity", 1));
            ch.setAttribute("opacity", k);
          } }
        ];
      }
    },

    /* ---------------- 参考几何体 ---------------- */
    "基准面": {
      build(c) {
        const pr = prism(c, { x: 96, w: 128, base: 156, d: 22, h: 40 });
        const plane = poly(c, [], { fill: "rgba(30,109,180,.10)", stroke: C.ln, "stroke-width": 1.2, "stroke-dasharray": "5 4" });
        const dm = dimV(c, 62, 60, 116, "50");
        const sketch = line(c, 120, 0, 210, 0, { "stroke-width": 1.8, opacity: 0 });
        function setPlane(y) {
          plane.setAttribute("points", [86, y, 106, y - 14, 236, y - 14, 216, y].join(" "));
          sketch.setAttribute("x1", 108); sketch.setAttribute("y1", y - 6);
          sketch.setAttribute("x2", 214); sketch.setAttribute("y2", y - 6);
        }
        return [
          { dur: 900, cap: "① 选参考面作为基准", cursor: [160, 116], click: true, act(k) {
            pr.set(40);
            setPlane(116);
            dm.setAttribute("opacity", 0); sketch.setAttribute("opacity", 0);
            pr.top.setAttribute("stroke-width", k > 0.35 ? 2.4 : 1.3);
          } },
          { dur: 1300, cap: "② 偏移 50 mm 建新基准面", act(k) {
            pr.top.setAttribute("stroke-width", 1.3);
            setPlane(116 - 50 * k);
            dm.setAttribute("opacity", clamp(k * 2));
          } },
          { dur: 900, cap: "③ 新平面上可直接画草图", act(k) {
            dm.setAttribute("opacity", 1);
            sketch.setAttribute("opacity", k);
          } }
        ];
      }
    },

    /* ---------------- 装配 ---------------- */
    "配合": {
      build(c) {
        const plate = E(c, "g");
        plate.innerHTML = '<rect x="56" y="88" width="96" height="52" rx="2" fill="' + C.fill + '" stroke="' + C.ln + '" stroke-width="1.4"/>'
          + '<circle cx="104" cy="114" r="10" fill="#fff" stroke="' + C.ln + '" stroke-width="1.4"/>';
        const pin = E(c, "g", { transform: "translate(120,0)" });
        pin.innerHTML = '<rect x="132" y="102" width="44" height="26" rx="2" fill="' + C.top + '" stroke="' + C.ln + '" stroke-width="1.4"/>'
          + '<rect x="96" y="110" width="38" height="9" rx="4" fill="' + C.side + '" stroke="' + C.ln + '" stroke-width="1.2"/>';
        const badge = chip(c, 16, 24, "同轴心 · 消 4 个自由度");
        const dof = txt(c, 250, 88, "6 自由度", { "font-size": 9.5 });
        return [
          { dur: 900, cap: "① 选孔与轴（圆柱面）", cursor: [104, 114], click: true, act(k) {
            pin.setAttribute("transform", "translate(120,0)");
            badge.setAttribute("opacity", 0);
            dof.textContent = "6 自由度";
            plate.setAttribute("opacity", 1);
          } },
          { dur: 1200, cap: "② 加「同轴心」配合", cursor: [150, 114], click: true, act(k) {
            pin.setAttribute("transform", "translate(" + (120 - 70 * k) + ",0)");
            dof.textContent = k > 0.5 ? "2 自由度" : "6 自由度";
          } },
          { dur: 1100, cap: "③ 面重合，只剩绕轴旋转", act(k) {
            pin.setAttribute("transform", "translate(50,0)");
            badge.setAttribute("opacity", clamp(k * 1.6));
            dof.textContent = k > 0.4 ? "1 自由度" : "2 自由度";
          } }
        ];
      }
    },
    "干涉检查": {
      build(c) {
        const a = prism(c, { x: 76, w: 96, base: 146, d: 24, h: 66 });
        const b = prism(c, { x: 138, w: 96, base: 156, d: 24, h: 66, fill: "#f6e7cf", topFill: "#efd6ae", sideFill: "#f3dfc2" });
        const overlap = poly(c, [[138, 80], [154, 71], [172, 71], [172, 38], [172, 38], [138, 38]],
          { fill: "rgba(214,69,69,.55)", stroke: C.bad, "stroke-width": 1.4, opacity: 0 });
        const chipR = chip(c, 16, 24, "发现 1 处干涉 · 128 mm³");
        const flash = circle(c, 155, 60, 14, { fill: "none", stroke: C.bad, "stroke-width": 1.6, opacity: 0 });
        return [
          { dur: 900, cap: "① 评估页签 → 干涉检查", cursor: [200, 40], click: true, act(k) {
            a.set(66); b.set(66);
            overlap.setAttribute("opacity", 0);
            chipR.setAttribute("opacity", 0);
            flash.setAttribute("opacity", 0);
          } },
          { dur: 1300, cap: "② 自动计算零件重叠体积", act(k) {
            overlap.setAttribute("opacity", clamp(k * 1.4) * (0.55 + 0.35 * Math.abs(Math.sin(k * 12))));
            flash.setAttribute("opacity", k > 0.5 ? 0.5 + 0.4 * Math.abs(Math.sin(k * 14)) : 0);
          } },
          { dur: 1100, cap: "③ 定位干涉位置，逐处处理", act(k) {
            overlap.setAttribute("opacity", 0.8);
            flash.setAttribute("opacity", 0.7 * (1 - k));
            chipR.setAttribute("opacity", k);
          } }
        ];
      }
    },
    "爆炸视图": {
      build(c) {
        const parts = [0, 1, 2].map((i) => {
          const g = E(c, "g");
          const y = 128 - i * 26;
          g.innerHTML = '<polygon points="' + [104, y, 116, y - 9, 214, y - 9, 202, y].join(" ") + '" fill="' + (i === 1 ? C.top : C.fill) + '" stroke="' + C.ln + '" stroke-width="1.3"/>'
            + '<rect x="104" y="' + y + '" width="98" height="13" fill="' + C.fill + '" stroke="' + C.ln + '" stroke-width="1.3"/>';
          return g;
        });
        const arrows = [0, 1, 2].map((i) => {
          const y = 120 - i * 26;
          return line(c, 250, y, 288, y, { stroke: C.acc, "stroke-width": 1.6, "marker-end": "none", opacity: 0 });
        });
        const ch = chip(c, 16, 24, "爆炸步骤 1 / 2 / 3");
        return [
          { dur: 900, cap: "① 右键 → 新建爆炸视图", cursor: [160, 120], click: true, act(k) {
            parts.forEach((g) => g.setAttribute("transform", ""));
            arrows.forEach((a) => a.setAttribute("opacity", 0));
            ch.setAttribute("opacity", 0);
          } },
          { dur: 1500, cap: "② 选零件，给方向与距离", act(k) {
            parts.forEach((g, i) => {
              const d = 44 * clamp((k - i * 0.12) / 0.5);
              g.setAttribute("transform", "translate(" + d.toFixed(1) + "," + (-d * 0.55).toFixed(1) + ")");
            });
            arrows.forEach((a, i) => a.setAttribute("opacity", clamp((k - i * 0.15) * 2)));
          } },
          { dur: 1200, cap: "③ 爆炸完成，表达装配顺序", act(k) {
            const back = 1 - clamp(k * 1.4);
            parts.forEach((g, i) => {
              const d = 44 * (i === 0 ? 1 : 1) * back;
              g.setAttribute("transform", "translate(" + d.toFixed(1) + "," + (-d * 0.55).toFixed(1) + ")");
            });
            arrows.forEach((a) => a.setAttribute("opacity", back));
            ch.setAttribute("opacity", k > 0.5 ? 1 - k : k * 2);
          } }
        ];
      }
    },

    /* ---------------- 工程图 ---------------- */
    "剖面视图": {
      build(c) {
        const pr = prism(c, { x: 88, w: 140, base: 148, d: 26, h: 86 });
        circle(c, 200, 102, 10, { fill: C.paper, stroke: C.ln, "stroke-width": 1.3 });
        const cut = line(c, 120, 34, 120, 168, { stroke: C.bad, "stroke-width": 1.8, "stroke-dasharray": "8 4", opacity: 0 });
        const hatch = E(c, "g", { opacity: 0 });
        let hh = "";
        for (let i = 0; i < 12; i++) {
          const x = 88 + i * 12;
          hh += '<line x1="' + x + '" y1="146" x2="' + (x + 18) + '" y2="128" stroke="#6c7c8c" stroke-width="0.8"/>';
        }
        hatch.innerHTML = hh;
        const clip = E(c, "g");
        clip.innerHTML = "";
        const ch = chip(c, 16, 24, "剖切线 A—A");
        return [
          { dur: 900, cap: "① 在父视图上画剖切线", cursor: [200, 100], click: true, act(k) {
            pr.set(86);
            cut.setAttribute("opacity", clamp(k * 1.5));
            hatch.setAttribute("opacity", 0);
            ch.setAttribute("opacity", 0);
            cut.setAttribute("x1", 120); cut.setAttribute("x2", 120);
          } },
          { dur: 1300, cap: "② 剖切深度取全贯穿", act(k) {
            cut.setAttribute("opacity", 1);
            hatch.setAttribute("opacity", clamp((k - 0.4) * 2));
            ch.setAttribute("opacity", clamp(k * 1.5));
          } },
          { dur: 900, cap: "③ 生成剖面视图，画剖面线", act(k) {
            hatch.setAttribute("opacity", 1);
            ch.setAttribute("opacity", 1);
            cut.setAttribute("opacity", 1 - k * 0.5);
          } }
        ];
      }
    },
    "模型项目": {
      build(c) {
        const view = E(c, "g");
        view.innerHTML = '<rect x="84" y="58" width="150" height="76" rx="2" fill="#fff" stroke="' + C.ink + '" stroke-width="1.4"/>'
          + '<circle cx="159" cy="96" r="14" fill="#fff" stroke="' + C.ink + '" stroke-width="1.3"/>'
          + '<line x1="145" y1="96" x2="173" y2="96" stroke="' + C.ink + '" stroke-width="0.6" stroke-dasharray="4 2 1 2"/>'
          + '<line x1="159" y1="82" x2="159" y2="110" stroke="' + C.ink + '" stroke-width="0.6" stroke-dasharray="4 2 1 2"/>';
        const d1 = dimH(c, 84, 234, 146, "150");
        const d2 = dimV(c, 72, 58, 134, "76");
        const d3 = dimH(c, 145, 173, 40, "Ø28");
        const ch = chip(c, 16, 24, "注解 → 模型项目");
        return [
          { dur: 900, cap: "① 选「插入 → 模型项目」", cursor: [250, 40], click: true, act(k) {
            [d1, d2, d3].forEach((d) => d.setAttribute("opacity", 0));
            ch.setAttribute("opacity", clamp(k * 1.5));
          } },
          { dur: 1500, cap: "② 尺寸批量导入视图", act(k) {
            [d1, d2, d3].forEach((d, i) => d.setAttribute("opacity", clamp((k - i * 0.22) / 0.18)));
          } },
          { dur: 900, cap: "③ 整理：拖位置、删多余", act(k) {
            [d1, d2, d3].forEach((d) => d.setAttribute("opacity", 1));
            ch.setAttribute("opacity", 1);
            view.setAttribute("transform", "translate(0," + (-2 * Math.sin(k * Math.PI)).toFixed(2) + ")");
          } }
        ];
      }
    },
    "材料明细表（BOM）": {
      build(c) {
        const table = E(c, "g");
        table.innerHTML = '<rect x="150" y="40" width="152" height="18" fill="#e8f0f8" stroke="' + C.ln + '" stroke-width="1"/>'
          + '<text x="158" y="53" font-size="9" fill="' + C.ink + '" font-family="ui-monospace,monospace">序号 名称 数量</text>';
        const rows = [0, 1, 2].map((i) => {
          const g = E(c, "g", { opacity: 0 });
          const y = 58 + i * 18;
          const txts = ["底板 1", "销轴 2", "挡圈 4"][i];
          g.innerHTML = '<rect x="150" y="' + y + '" width="152" height="18" fill="#fff" stroke="' + C.ln + '" stroke-width="0.8"/>'
            + '<text x="158" y="' + (y + 12.5) + '" font-size="9" fill="' + C.ink + '" font-family="ui-monospace,monospace">' + (i + 1) + "  " + txts + "</text>";
          return g;
        });
        const parts = [0, 1, 2].map((i) => {
          const g = E(c, "g", { opacity: 0 });
          const y = 54 + i * 34;
          g.innerHTML = '<rect x="34" y="' + y + '" width="70" height="20" rx="2" fill="' + C.fill + '" stroke="' + C.ln + '" stroke-width="1.2"/>'
            + '<circle cx="106" cy="' + (y + 10) + '" r="7.5" fill="#fff" stroke="' + C.ln + '" stroke-width="1.2"/>'
            + '<text x="106" y="' + (y + 13.5) + '" font-size="8.5" fill="' + C.ln + '" text-anchor="middle" font-family="ui-monospace,monospace">' + (i + 1) + "</text>";
          return g;
        });
        const ch = chip(c, 16, 150, "数量自动统计");
        return [
          { dur: 900, cap: "① 选模板，插入材料明细表", cursor: [220, 50], click: true, act(k) {
            rows.forEach((r) => r.setAttribute("opacity", 0));
            parts.forEach((p) => p.setAttribute("opacity", 0));
            ch.setAttribute("opacity", 0);
            table.setAttribute("opacity", 0.35 + 0.65 * k);
          } },
          { dur: 1300, cap: "② 自动读零件属性生成行", act(k) {
            table.setAttribute("opacity", 1);
            rows.forEach((r, i) => r.setAttribute("opacity", clamp((k - i * 0.22) / 0.18)));
          } },
          { dur: 1100, cap: "③ 打零件序号（气球）", act(k) {
            rows.forEach((r) => r.setAttribute("opacity", 1));
            parts.forEach((p, i) => p.setAttribute("opacity", clamp((k - i * 0.2) / 0.18)));
            ch.setAttribute("opacity", k > 0.7 ? 1 : 0);
          } }
        ];
      }
    },

    /* ---------------- 钣金 ---------------- */
    "基体法兰": {
      build(c) {
        const plate = prism(c, { x: 84, w: 152, base: 138, d: 26, h: 0 });
        const side = rect(c, 84, 132, 152, 6, { fill: C.fill, stroke: C.ln, "stroke-width": 1.2, opacity: 0 });
        const dm = dimV(c, 268, 120, 138, "2");
        const ch = chip(c, 16, 24, "板厚 2 mm · 内 R1");
        return [
          { dur: 900, cap: "① 画开环/闭环轮廓草图", cursor: [160, 135], click: true, act(k) {
            plate.set(0);
            side.setAttribute("opacity", clamp(k * 1.5));
            dm.setAttribute("opacity", 0);
            ch.setAttribute("opacity", 0);
          } },
          { dur: 1300, cap: "② 给厚度，生成钣金基体", act(k) {
            side.setAttribute("opacity", 0.35);
            plate.set(12 * k);
            dm.setAttribute("opacity", clamp(k * 1.6));
          } },
          { dur: 900, cap: "③ 钣金参数生效，可继续折弯", act(k) {
            plate.set(12);
            dm.setAttribute("opacity", 1);
            ch.setAttribute("opacity", k);
          } }
        ];
      }
    },
    "边线法兰": {
      build(c) {
        const plate = prism(c, { x: 92, w: 128, base: 140, d: 22, h: 9 });
        const flange = E(c, "g");
        flange.innerHTML = '<rect x="220" y="128" width="46" height="9" fill="' + C.top + '" stroke="' + C.ln + '" stroke-width="1.3"/>';
        const dm = dimH(c, 92, 220, 158, "128");
        const ch = chip(c, 16, 24, "角度 90° · 折弯 R1");
        return [
          { dur: 900, cap: "① 选基体边缘边线", cursor: [220, 132], click: true, act(k) {
            plate.set(9);
            flange.setAttribute("transform", "");
            flange.setAttribute("opacity", 1);
            dm.setAttribute("opacity", 0); ch.setAttribute("opacity", 0);
            plate.side.setAttribute("stroke-width", k > 0.4 ? 2.4 : 1.3);
          } },
          { dur: 1300, cap: "② 拖出法兰，自动带折弯圆角", act(k) {
            plate.side.setAttribute("stroke-width", 1.3);
            flange.setAttribute("transform", "rotate(" + (-90 * k).toFixed(1) + ",224,132)");
          } },
          { dur: 900, cap: "③ 90° 折弯成型", act(k) {
            flange.setAttribute("transform", "rotate(-90,224,132)");
            dm.setAttribute("opacity", k);
            ch.setAttribute("opacity", k);
          } }
        ];
      }
    },

    /* ---------------- 曲面 ---------------- */
    "缝合曲面": {
      build(c) {
        const s1 = path(c, "M 54 120 C 90 66, 130 66, 158 112 L 158 132 C 130 88, 90 88, 54 140 Z",
          { fill: "rgba(30,109,180,.16)", stroke: C.ln, "stroke-width": 1.4 });
        const s2 = E(c, "g", { transform: "translate(12,0)" });
        s2.innerHTML = '<path d="M 158 112 C 190 64, 232 68, 266 120 L 266 140 C 232 88, 190 84, 158 132 Z" fill="rgba(30,109,180,.12)" stroke="' + C.ln + '" stroke-width="1.4"/>';
        const gap = line(c, 158, 112, 158, 132, { stroke: C.bad, "stroke-width": 2, "stroke-dasharray": "3 3" });
        const seam = line(c, 158, 112, 158, 132, { stroke: C.ok, "stroke-width": 2.4, opacity: 0 });
        const ch = chip(c, 16, 24, "缝隙公差 0.05 mm");
        return [
          { dur: 900, cap: "① 选相邻的两张曲面", cursor: [158, 122], click: true, act(k) {
            s2.setAttribute("transform", "translate(12,0)");
            gap.setAttribute("opacity", 1);
            seam.setAttribute("opacity", 0);
            ch.setAttribute("opacity", 0);
            s1.setAttribute("opacity", 1);
          } },
          { dur: 1200, cap: "② 在公差内缝合接缝", act(k) {
            s2.setAttribute("transform", "translate(" + (12 - 12 * k).toFixed(2) + ",0)");
            gap.setAttribute("opacity", 1 - k);
            seam.setAttribute("opacity", k);
            ch.setAttribute("opacity", clamp(k * 1.4) * 0.9);
          } },
          { dur: 1000, cap: "③ 曲面成一体 → 可加厚成实体", act(k) {
            s2.setAttribute("transform", "translate(0,0)");
            gap.setAttribute("opacity", 0);
            seam.setAttribute("opacity", 1);
            s1.setAttribute("fill", "rgba(30,109,180," + (0.16 + 0.3 * k) + ")");
            ch.setAttribute("opacity", 1);
          } }
        ];
      }
    },

    /* ---------------- 进阶 ---------------- */
    "配置": {
      build(c) {
        const body = rect(c, 96, 78, 70, 34, { fill: C.fill, stroke: C.ln, "stroke-width": 1.4 });
        const shaft = rect(c, 166, 88, 0, 14, { fill: C.top, stroke: C.ln, "stroke-width": 1.4 });
        const dm = dimH(c, 96, 200, 132, "70");
        const sw = E(c, "g");
        sw.innerHTML = '<rect x="96" y="40" width="146" height="18" rx="3" fill="#fff" stroke="' + C.ln + '" stroke-width="1.1"/>'
          + '<text x="104" y="53" font-size="9" fill="' + C.ink + '" font-family="ui-monospace,monospace">配置：</text>'
          + '<text id="cfg-t" x="140" y="53" font-size="9" fill="' + C.ln + '" font-family="ui-monospace,monospace">默认</text>';
        const cfgT = sw.querySelector("#cfg-t");
        function setLen(L) {
          shaft.setAttribute("width", L);
          dm.setAttribute("opacity", 1);
          dm.querySelector("text").textContent = Math.round(70 + L) + "";
          dm.setAttribute("x1", 104);
        }
        return [
          { dur: 1000, cap: "① 添加配置 A（短轴）", cursor: [150, 50], click: true, act(k) {
            setLen(46);
            cfgT.textContent = "A · 短轴";
            body.setAttribute("fill", C.fill);
          } },
          { dur: 1300, cap: "② 切换到配置 B（长轴）", cursor: [150, 50], click: true, act(k) {
            setLen(46 + 54 * k);
            cfgT.textContent = "B · 长轴";
            body.setAttribute("fill", k > 0.5 ? "#e6f2e8" : C.fill);
          } },
          { dur: 1000, cap: "③ 一个文件多个版本", act(k) {
            setLen(100 - 54 * k);
            cfgT.textContent = k > 0.5 ? "A · 短轴" : "B · 长轴";
          } }
        ];
      }
    },

    /* ---------------- 评估 ---------------- */
    "质量属性": {
      build(c) {
        const pr = prism(c, { x: 42, w: 96, base: 148, d: 26, h: 62 });
        const cross = E(c, "g", { opacity: 0 });
        cross.innerHTML = '<line x1="76" y1="118" x2="104" y2="118" stroke="' + C.bad + '" stroke-width="1.1"/>'
          + '<line x1="90" y1="104" x2="90" y2="132" stroke="' + C.bad + '" stroke-width="1.1"/>'
          + '<circle cx="90" cy="118" r="2.4" fill="none" stroke="' + C.bad + '" stroke-width="1"/>';
        const panel = E(c, "g", { opacity: 0 });
        panel.innerHTML = '<rect x="164" y="46" width="138" height="92" rx="4" fill="#fff" stroke="' + C.ln + '" stroke-width="1.2"/>'
          + '<text x="172" y="62" font-size="9.5" fill="' + C.ink + '" font-family="ui-monospace,monospace">质量属性 · 材料 45 钢</text>'
          + '<line x1="172" y1="68" x2="294" y2="68" stroke="' + C.ghost + '" stroke-width="0.8"/>'
          + '<text x="172" y="82" font-size="9" fill="' + C.mut + '" font-family="ui-monospace,monospace">体积</text>'
          + '<text x="222" y="82" font-size="9" fill="' + C.ink + '" font-family="ui-monospace,monospace">12 500 mm³</text>'
          + '<text x="172" y="98" font-size="9" fill="' + C.mut + '" font-family="ui-monospace,monospace">质量</text>'
          + '<text x="222" y="98" font-size="9" fill="' + C.ink + '" font-family="ui-monospace,monospace">0.098 kg</text>'
          + '<text x="172" y="114" font-size="9" fill="' + C.mut + '" font-family="ui-monospace,monospace">重心</text>'
          + '<text x="222" y="114" font-size="9" fill="' + C.ink + '" font-family="ui-monospace,monospace">(0, 0, 62)</text>'
          + '<text x="172" y="130" font-size="8.5" fill="' + C.acc + '" font-family="ui-monospace,monospace">单位：mm / g / °</text>';
        const ch = chip(c, 16, 24, "先指定材料再算");
        return [
          { dur: 900, cap: "① 评估 → 质量属性", cursor: [70, 60], click: true, act(k) {
            pr.set(62);
            panel.setAttribute("opacity", 0);
            cross.setAttribute("opacity", 0);
            ch.setAttribute("opacity", clamp(k * 1.4));
          } },
          { dur: 1400, cap: "② 读取体积 / 质量 / 重心", act(k) {
            panel.setAttribute("opacity", clamp((k - 0.15) * 2));
            cross.setAttribute("opacity", clamp((k - 0.6) * 2.5));
          } },
          { dur: 900, cap: "③ 单位对、材料对，结果才有效", act(k) {
            panel.setAttribute("opacity", 1);
            cross.setAttribute("opacity", 1);
            ch.setAttribute("opacity", 1);
            pr.front.setAttribute("fill", k > 0.5 ? "#e6f2e8" : C.fill);
          } }
        ];
      }
    }
  };
})();
