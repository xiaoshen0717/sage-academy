/* ==========================================================
   命令词典 · 动图演示播放器
   每个命令用一段循环 SVG 动画演示操作过程：
   工具 → 光标点击 → 模型变化 → 结果，底部配步骤字幕。
   ========================================================== */
(function () {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  const W = 320, H = 180;
  const LIVE = [];

  function stopAll() {
    LIVE.forEach((h) => { if (h._cdStop) { h._cdStop(); h._cdStop = null; } });
    LIVE.length = 0;
  }

  function nsvg(tag, attrs) {
    const e = document.createElementNS(NS, tag);
    if (attrs) Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k]));
    return e;
  }

  function easeOut(k) { return 1 - Math.pow(1 - k, 3); }

  function mount(host, name) {
    if (!host) return;
    if (host._cdStop) { host._cdStop(); host._cdStop = null; }
    const old = LIVE.indexOf(host);
    if (old >= 0) LIVE.splice(old, 1);
    const spec = window.CMD_DEMOS && window.CMD_DEMOS[name];
    if (!spec) return;

    host.classList.add("cd-on");
    host.innerHTML = '<div class="cd-bar"><b class="cd-badge">动图演示</b>'
      + '<span class="cd-cap"></span>'
      + '<button class="cd-btn" type="button" title="暂停 / 继续">❚❚</button></div>'
      + '<svg class="cd-svg" viewBox="0 0 ' + W + " " + H + '" xmlns="' + NS + '" aria-label="' + name + ' 操作演示"></svg>'
      + '<div class="cd-dots"></div>';

    const svg = host.querySelector(".cd-svg");
    const capEl = host.querySelector(".cd-cap");
    const btn = host.querySelector(".cd-btn");
    const dotsEl = host.querySelector(".cd-dots");

    /* 背景：浅色画布 + 淡网格 */
    svg.appendChild(nsvg("rect", { width: W, height: H, fill: "#f7fafd" }));
    const grid = nsvg("g", { stroke: "#e2ecf4", "stroke-width": 0.6 });
    [45, 90, 135].forEach((y) => grid.appendChild(nsvg("line", { x1: 0, y1: y, x2: W, y2: y })));
    [80, 160, 240].forEach((x) => grid.appendChild(nsvg("line", { x1: x, y1: 0, x2: x, y2: H })));
    svg.appendChild(grid);

    const scene = nsvg("g");
    svg.appendChild(scene);
    const ctx = {
      W: W, H: H,
      add(tag, attrs) { const e = nsvg(tag, attrs || {}); scene.appendChild(e); return e; }
    };

    let shots = [];
    try { shots = spec.build(ctx) || []; }
    catch (err) { console.error("demo build fail:", name, err); return; }
    if (!shots.length) return;
    shots.forEach((s) => { s.dur = s.dur || 1200; });

    /* 鼠标光标 + 点击波纹 */
    const cur = nsvg("g", { opacity: 0 });
    cur.innerHTML = '<path d="M0 0 L0 15.5 L4.3 11.8 L6.8 17 L9.6 15.7 L7.1 10.6 L12.4 10.2 Z" fill="#2b3440" stroke="#fff" stroke-width="1.1" stroke-linejoin="round"/>';
    svg.appendChild(cur);
    const rip = nsvg("circle", { r: 3, fill: "none", stroke: "#1e6db4", "stroke-width": 1.8, opacity: 0 });
    svg.appendChild(rip);

    dotsEl.innerHTML = shots.map(() => "<i></i>").join("");
    const dots = Array.prototype.slice.call(dotsEl.children);

    const total = shots.reduce((s, x) => s + x.dur, 0);
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, t0 = performance.now(), pausedAt = 0;
    let paused = reduce, curPos = null, lastShot = -1;

    function paint(now) {
      const t = ((now - t0) % total + total) % total;
      let acc = 0, si = 0, k = 0;
      for (let i = 0; i < shots.length; i++) {
        const d = shots[i].dur;
        if (t < acc + d || i === shots.length - 1) { si = i; k = Math.min(1, (t - acc) / d); break; }
        acc += d;
      }
      const shot = shots[si];
      if (si !== lastShot) {
        lastShot = si;
        if (shot.cap) capEl.textContent = shot.cap;
        dots.forEach((d, i) => d.classList.toggle("on", i === si));
      }
      if (shot.cursor) {
        const from = curPos || shot.cursor;
        const kk = easeOut(Math.min(1, k / 0.32));
        const x = from[0] + (shot.cursor[0] - from[0]) * kk;
        const y = from[1] + (shot.cursor[1] - from[1]) * kk;
        cur.setAttribute("transform", "translate(" + x.toFixed(1) + "," + y.toFixed(1) + ")");
        cur.setAttribute("opacity", 1);
        curPos = kk >= 1 ? shot.cursor.slice() : [x, y];
      } else {
        cur.setAttribute("opacity", 0);
      }
      if (shot.click && shot.cursor && k > 0.28 && k < 0.62) {
        const kk = (k - 0.28) / 0.34;
        rip.setAttribute("cx", shot.cursor[0] + 2);
        rip.setAttribute("cy", shot.cursor[1] + 2);
        rip.setAttribute("r", (3 + 10 * kk).toFixed(1));
        rip.setAttribute("opacity", (0.85 * (1 - kk)).toFixed(2));
      } else {
        rip.setAttribute("opacity", 0);
      }
      if (shot.act) {
        try { shot.act(k); } catch (err) { /* 单帧异常不影响整体 */ }
      }
    }

    function loop(now) {
      raf = requestAnimationFrame(loop);
      paint(now);
    }
    function playNow() {
      if (raf) return;
      if (pausedAt) { t0 += performance.now() - pausedAt; pausedAt = 0; }
      raf = requestAnimationFrame(loop);
    }
    function pause() {
      if (!raf) return;
      cancelAnimationFrame(raf); raf = 0;
      pausedAt = performance.now();
    }

    btn.textContent = paused ? "▶" : "❚❚";
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      paused = !paused;
      btn.textContent = paused ? "▶" : "❚❚";
      if (paused) pause(); else playNow();
    });

    /* 只播放视口内的演示，滚出视口自动暂停 */
    let io = null;
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) { if (!paused) playNow(); }
          else pause();
        });
      }, { threshold: 0.12 });
      io.observe(host);
    }

    paint(performance.now());
    if (!paused) playNow();

    host._cdStop = function () {
      cancelAnimationFrame(raf); raf = 0;
      if (io) io.disconnect();
    };
    LIVE.push(host);
  }

  window.CmdDemo = { mount: mount, stopAll: stopAll };
})();
