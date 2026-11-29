/* ==========================================================
   Util：工具函数 / 存储 / 语法高亮 / 编辑器 / 弹层
   ========================================================== */
(function () {
  "use strict";

  /* ---------------- 基础工具 ---------------- */
  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const Store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem("swsage." + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem("swsage." + key, JSON.stringify(value)); }
      catch (e) { /* ignore */ }
    },
    remove(key) {
      try { localStorage.removeItem("swsage." + key); } catch (e) { /* ignore */ }
    }
  };

  /* ---------------- 语法高亮（C） ---------------- */
  const KW = new Set(("auto break case char const continue default do double else enum extern float for goto if "
    + "inline int long register restrict return short signed sizeof static struct switch typedef union unsigned "
    + "void volatile while _Bool bool true false NULL size_t").split(" "));

  const BI = new Set(("printf scanf puts gets fgets fputs fopen fclose fprintf fscanf fread fwrite sprintf snprintf "
    + "malloc calloc realloc free strlen strcpy strncpy strcmp strncmp strcat strncat strstr strchr strrchr strtok "
    + "memset memcpy memmove atoi atof atol abs fabs sqrt pow sin cos tan floor ceil round rand srand time qsort "
    + "bsearch exit assert isdigit isalpha isspace toupper tolower putchar getchar main").split(" "));

  function highlight(code) {
    let out = "";
    let i = 0;
    const n = code.length;

    while (i < n) {
      const ch = code[i];
      const nx = code[i + 1];

      /* 行注释 */
      if (ch === "/" && nx === "/") {
        let j = code.indexOf("\n", i);
        if (j === -1) j = n;
        out += '<span class="tk-com">' + esc(code.slice(i, j)) + "</span>";
        i = j;
        continue;
      }

      /* 块注释 */
      if (ch === "/" && nx === "*") {
        let j = code.indexOf("*/", i + 2);
        j = j === -1 ? n : j + 2;
        out += '<span class="tk-com">' + esc(code.slice(i, j)) + "</span>";
        i = j;
        continue;
      }

      /* 预处理指令整行高亮 */
      if (ch === "#") {
        let j = code.indexOf("\n", i);
        if (j === -1) j = n;
        out += '<span class="tk-dec">' + esc(code.slice(i, j)) + "</span>";
        i = j;
        continue;
      }

      if (ch === '"' || ch === "'") {
        let j = i + 1;
        while (j < n) {
          if (code[j] === "\\") { j += 2; continue; }
          if (code[j] === ch) { j++; break; }
          if (code[j] === "\n") break;
          j++;
        }
        out += '<span class="tk-str">' + esc(code.slice(i, j)) + "</span>";
        i = j;
        continue;
      }

      if (/[0-9]/.test(ch)) {
        let j = i;
        while (j < n && /[0-9a-fA-FxXbB._]/.test(code[j])) j++;
        if (j < n && /[uUlLfF]/.test(code[j])) j++;
        out += '<span class="tk-num">' + esc(code.slice(i, j)) + "</span>";
        i = j;
        continue;
      }

      if (/[A-Za-z_]/.test(ch)) {
        let j = i;
        while (j < n && /\w/.test(code[j])) j++;
        const word = code.slice(i, j);
        if (KW.has(word)) {
          out += '<span class="tk-kw">' + word + "</span>";
        } else if (BI.has(word)) {
          out += '<span class="tk-bi">' + word + "</span>";
        } else if (code[j] === "(") {
          out += '<span class="tk-fn">' + word + "</span>";
        } else {
          out += esc(word);
        }
        i = j;
        continue;
      }

      out += esc(ch);
      i++;
    }
    return out;
  }

  function codeBlock(code, opts) {
    const o = opts || {};
    const lang = o.lang || "c";
    const name = o.name || (lang === "c" ? "main.c" : "snippet");
    const id = "cb-" + Math.random().toString(36).slice(2, 9);
    return '<div class="code-block">'
      + '<div class="code-head">'
      + '<span class="dot r"></span><span class="dot y"></span><span class="dot g"></span>'
      + '<span class="fname">' + esc(name) + "</span>"
      + '<button class="code-copy" data-copy="' + id + '">复制</button>'
      + "</div>"
      + '<pre><code id="' + id + '">' + highlight(code) + "</code></pre>"
      + "</div>";
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
    return Promise.resolve();
  }

  /* ---------------- Toast ---------------- */
  function toast(msg, type) {
    const wrap = $("#toasts");
    if (!wrap) return;
    const el = document.createElement("div");
    el.className = "toast" + (type ? " " + type : "");
    el.innerHTML = (type === "ok" ? checkIcon() : type === "bad" ? alertIcon() : "") + "<span>" + esc(msg) + "</span>";
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.transition = "opacity .3s, transform .3s";
      el.style.opacity = "0";
      el.style.transform = "translateY(10px)";
      setTimeout(() => el.remove(), 320);
    }, 2600);
  }

  /* ---------------- 图标 ---------------- */
  const ICONS = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2Z"/><path d="M8 7h7M8 11h7"/></svg>',
    terms: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 12h10M4 17h7"/></svg>',
    bug: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="7" width="10" height="12" rx="5"/><path d="M9 7V5a3 3 0 0 1 6 0v2M3 11h4M17 11h4M3 16h4M17 16h4M12 19v3"/></svg>',
    code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m8 8-4 4 4 4M16 8l4 4-4 4"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 12h5M10 16h4"/></svg>',
    wrong: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10Z"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 9 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.6 9a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M8 5.5v13a1 1 0 0 0 1.5.87l11-6.5a1 1 0 0 0 0-1.74l-11-6.5A1 1 0 0 0 8 5.5Z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m5 13 4 4L19 7"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 5.6L19 9.5l-5.2 1.9L12 17l-1.8-5.6L5 9.5l5.2-1.9L12 2Z"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    arrowL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/></svg>',
    bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.6.6 1 1.5 1 2.5h6c0-1 .4-1.9 1-2.5A6 6 0 0 0 12 3Z"/></svg>',
    puzzle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4a2 2 0 1 1 4 0v2h3a1 1 0 0 1 1 1v3h-2a2 2 0 1 0 0 4h2v3a1 1 0 0 1-1 1h-3v-2a2 2 0 1 0-4 0v2H7a1 1 0 0 1-1-1v-3H4a2 2 0 1 1 0-4h2V7a1 1 0 0 1 1-1h3V4Z"/></svg>',
    judge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/></svg>',
    choice: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="7" r="2.2"/><circle cx="7" cy="17" r="2.2"/><path d="M11 7h9M11 17h9"/></svg>',
    chip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/></svg>',
    insert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
    ai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3Z"/><path d="M18.5 14l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1Z"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="14" r="3.5"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M3.4 20.3 21 12 3.4 3.7 3.4 10l12 2-12 2v6.3Z"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m16.5 3.5 4 4L8 20l-5 1 1-5Z"/><path d="m14 6 4 4"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 4h16v16H4z"/><path d="M4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 19h16"/></svg>'
  };

  function checkIcon() { return '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 13 4 4L19 7"/></svg>'; }
  function alertIcon() { return '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/></svg>'; }

  /* ---------------- 弹窗 ---------------- */
  function openModal(html, onMount) {
    const ov = $("#overlay");
    ov.innerHTML = '<div class="modal">' + html + "</div>";
    ov.classList.add("show");
    ov.onclick = (e) => { if (e.target === ov) closeModal(); };
    if (onMount) onMount(ov);
  }

  function closeModal() {
    const ov = $("#overlay");
    ov.classList.remove("show");
    ov.innerHTML = "";
  }

  /* ---------------- 代码编辑器 ---------------- */
  function createEditor(host, opts) {
    const o = opts || {};
    host.innerHTML = '<div class="editor-wrap">'
      + '<div class="editor-bar">'
      + '<span class="dot r"></span><span class="dot y"></span><span class="dot g"></span>'
      + '<span class="fname">main.c</span>'
      + '<span class="ln">1 行</span>'
      + "</div>"
      + '<div class="editor-body">'
      + '<div class="gutter"></div>'
      + '<textarea spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off"></textarea>'
      + "</div></div>";

    const ta = $("textarea", host);
    const gutter = $(".gutter", host);
    const lnLabel = $(".ln", host);
    let marker = {};

    ta.value = o.value || "";

    function paint() {
      const lines = ta.value.split("\n");
      let html = "";
      for (let i = 0; i < lines.length; i++) {
        const cls = marker[i + 1] ? " class=\"" + marker[i + 1] + "\"" : "";
        html += "<i" + cls + ">" + (i + 1) + "</i>";
      }
      gutter.innerHTML = html;
      lnLabel.textContent = lines.length + " 行";
    }

    function grow() {
      ta.style.height = "auto";
      const min = o.minHeight || 220;
      ta.style.height = Math.max(min, ta.scrollHeight + 4) + "px";
      gutter.style.height = ta.style.height;
    }

    function changed() {
      paint();
      grow();
      if (o.onChange) o.onChange(ta.value);
    }

    paint();
    requestAnimationFrame(grow);

    ta.addEventListener("input", changed);

    ta.addEventListener("keydown", (e) => {
      const val = ta.value;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;

      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (o.onRun) o.onRun();
        return;
      }

      if (e.key === "Tab") {
        e.preventDefault();
        if (e.shiftKey) {
          const lineStart = val.lastIndexOf("\n", start - 1) + 1;
          const segment = val.slice(lineStart, end);
          const replaced = segment.replace(/^ {1,4}/gm, "");
          ta.setRangeText(replaced, lineStart, end, "select");
        } else if (start !== end) {
          const lineStart = val.lastIndexOf("\n", start - 1) + 1;
          const block = val.slice(lineStart, end);
          const replaced = block.split("\n").map((l) => "    " + l).join("\n");
          ta.setRangeText(replaced, lineStart, end, "select");
        } else {
          ta.setRangeText("    ", start, end, "end");
        }
        changed();
        return;
      }

      if (e.key === "Enter") {
        const lineStart = val.lastIndexOf("\n", start - 1) + 1;
        const line = val.slice(lineStart, start);
        const indentMatch = line.match(/^[ \t]*/);
        let indent = indentMatch ? indentMatch[0] : "";
        if (/:\s*(#.*)?$/.test(line)) indent += "    ";
        e.preventDefault();
        ta.setRangeText("\n" + indent, start, end, "end");
        changed();
      }
    });

    ta.addEventListener("scroll", () => {
      gutter.scrollTop = ta.scrollTop;
    });

    return {
      get value() { return ta.value; },
      set value(v) { ta.value = v; changed(); },
      setMarkers(map) { marker = map || {}; paint(); },
      focus() { ta.focus(); },
      insert(text) {
        const start = ta.selectionStart;
        const end = ta.selectionEnd;
        const before = ta.value.slice(0, start);
        const pad = before.length && !before.endsWith("\n") ? "\n" : "";
        ta.setRangeText(pad + text + "\n", start, end, "end");
        changed();
        ta.focus();
      },
      el: ta
    };
  }

  /* ---------------- 其它 ---------------- */
  function fmtDate(ts) {
    const d = new Date(ts);
    const now = new Date();
    const diff = now - d;
    if (diff < 60000) return "刚刚";
    if (diff < 3600000) return Math.floor(diff / 60000) + " 分钟前";
    if (diff < 86400000) return Math.floor(diff / 3600000) + " 小时前";
    if (diff < 604800000) return Math.floor(diff / 86400000) + " 天前";
    return (d.getMonth() + 1) + " 月 " + d.getDate() + " 日";
  }

  function debounce(fn, ms) {
    let t;
    return function () {
      clearTimeout(t);
      const args = arguments;
      t = setTimeout(() => fn.apply(this, args), ms);
    };
  }

  /* ---------------- 题号导航（答题页顶部快速跳转） ----------------
     items：全部题目；curId：当前题 id；stateOf(item, i)：返回状态类名 */
  function qnavHTML(items, curId, stateOf, navId) {
    const id = navId || "qnav";
    const body = items.map((it, i) => {
      const st = (stateOf && stateOf(it, i)) || "";
      const cls = "qnav-b" + (st ? " " + st : "") + (it.id === curId ? " cur" : "");
      return '<button type="button" class="' + cls + '" data-qjump="' + i + '"'
        + ' title="第 ' + (i + 1) + " 题 · " + qnavWord(st) + '">' + (i + 1) + "</button>";
    }).join("");
    return '<div class="qnav-wrap"><span class="qnav-lbl">题号</span>'
      + '<div class="qnav" id="' + id + '">' + body + "</div></div>";
  }

  function qnavWord(st) {
    if (st.indexOf("ok") >= 0) return "已完成";
    if (st.indexOf("bad") >= 0) return "答错了";
    return "未作答";
  }

  /* 只刷状态与高亮，不重建 DOM；当前题自动滚到视野中间 */
  function qnavSync(navId, items, curId, stateOf) {
    const nav = document.getElementById(navId || "qnav");
    if (!nav || !items) return;
    const bs = nav.querySelectorAll("[data-qjump]");
    for (let i = 0; i < bs.length && i < items.length; i++) {
      const st = (stateOf && stateOf(items[i], i)) || "";
      bs[i].className = "qnav-b" + (st ? " " + st : "") + (items[i].id === curId ? " cur" : "");
      bs[i].title = "第 " + (i + 1) + " 题 · " + qnavWord(st);
    }
    const a = nav.querySelector(".qnav-b.cur");
    if (a) {
      const left = a.offsetLeft - nav.clientWidth / 2 + a.offsetWidth / 2;
      nav.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
    }
  }

  window.U = {
    esc, $, $$, Store, highlight, codeBlock, copyText, toast,
    ICONS, openModal, closeModal, createEditor, fmtDate, debounce,
    qnavHTML, qnavSync
  };
})();
