/* ==========================================================
   Views 1：首页 / 知识点 / 术语与易错点
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS, codeBlock } = window.U;

  /* ---------------- 首页 ---------------- */
  function home() {
    const kpCount = KNOWLEDGE.reduce((n, c) => n + c.items.length, 0);
    const totalEx = FIX_EXERCISES.length + CODE_EXERCISES.length + FILL_EXERCISES.length
      + JUDGES.length + CHOICES.length;
    const wrong = window.U.Store.get("wrong", {});
    const wrongCount = Object.keys(wrong).filter((k) => !wrong[k].mastered).length;
    const done = window.U.Store.get("done", {});
    const doneCount = Object.keys(done).length;

    const cards = [
      { icon: ICONS.spark, title: "AI 生成学习模块", desc: "想学什么输入什么，AI 现编知识点 + 代码 + 随堂小测", route: "gen", tint: "violet" },
      { icon: ICONS.book, title: "知识点全景", desc: "13 个章节、" + kpCount + " 个知识点，从变量到并发", route: "knowledge", tint: "blue" },
      { icon: ICONS.terms, title: "术语与易错点", desc: TERMS.length + " 条术语 · " + PITFALLS.length + " 个高频坑位", route: "terms", tint: "violet" },
      { icon: ICONS.search, title: "代码片段", desc: window.Snippets.total() + " 段常用代码，用中文说需求就能搜到", route: "snippets", tint: "teal" },
      { icon: ICONS.doc, title: "代码释义", desc: "贴任意代码，拆语法、逐行讲、标易错点，还有随手可用的小球", route: "explain", tint: "teal" },
      { icon: ICONS.chip, title: "在线组装", desc: ASSEMBLY.TASKS.length + " 个实战任务：拖元件、连引脚、写代码，电路和程序一起批改", route: "assembly", tint: "amber" },
      { icon: ICONS.bug, title: "代码改错", desc: FIX_EXERCISES.length + " 道带 Bug 的代码，找出并修复它们", route: "fix", tint: "amber" },
      { icon: ICONS.code, title: "动手编程", desc: CODE_EXERCISES.length + " 道题目，代码在浏览器里真实运行", route: "code", tint: "green" },
      { icon: ICONS.puzzle, title: "代码补全", desc: FILL_EXERCISES.length + " 处骨架待填，填完照跑真实测试", route: "fill", tint: "teal" },
      { icon: ICONS.judge, title: "判断题", desc: JUDGES.length + " 道「看着对其实错」的陈述，立刻给解析", route: "judge", tint: "pink" },
      { icon: ICONS.choice, title: "选择题", desc: CHOICES.length + " 道单选，含推输出、找陷阱", route: "choice", tint: "blue" },
      { icon: ICONS.wrong, title: "我的错题本", desc: wrongCount ? "还有 " + wrongCount + " 道题等待复习" : "自动收集做错的题，按掌握度排序", route: "wrong", tint: "red" }
    ];

    const tints = {
      blue: "background:var(--brand-soft);color:var(--brand)",
      violet: "background:color-mix(in srgb, var(--brand-2) 14%, transparent);color:var(--brand-2)",
      amber: "background:var(--warn-soft);color:var(--warn)",
      green: "background:var(--ok-soft);color:var(--ok)",
      teal: "background:color-mix(in srgb, #14b8a6 15%, transparent);color:#0d9488",
      pink: "background:color-mix(in srgb, #ec4899 13%, transparent);color:#db2777",
      red: "background:var(--bad-soft);color:var(--bad)"
    };

    return '<div class="page">'
      + '<section class="hero">'
      + '<span class="hero-kicker">' + ICONS.spark + " 单片机学习工作台</span>"
      + "<h1>把单片机学成<em>肌肉记忆</em></h1>"
      + "<p>从点亮一颗 LED 到跑通串口、定时器、I2C。这里有完整的知识地图、随手可查的外设片段库，还有一群等着你去修的真 Bug——每道题的批改都会告诉你缺了哪一步、为什么需要它。</p>"
      + '<div class="hero-actions">'
      + '<button class="btn btn-primary" data-go="knowledge">开始系统学习 ' + ICONS.arrow + "</button>"
      + '<button class="btn" data-go="fix">直接挑战改错</button>'
      + "</div>"
      + '<div class="hero-stats">'
      + '<div class="hero-stat"><b>' + kpCount + '</b><span>知识点</span></div>'
      + '<div class="hero-stat"><b>' + (TERMS.length + PITFALLS.length + window.Snippets.total()) + '</b><span>术语与速查</span></div>'
      + '<div class="hero-stat"><b>' + totalEx + '</b><span>在线练习</span></div>'
      + '<div class="hero-stat"><b>' + doneCount + '</b><span>你已通过</span></div>'
      + "</div>"
      + "</section>"
      + '<div class="sec-title">' + cards.length + ' 个模块</div>'
      + '<div class="mod-grid">'
      + cards.map((c) =>
        '<button class="mod-card" data-go="' + c.route + '">'
        + '<div class="mod-ico" style="' + tints[c.tint] + '">' + c.icon + "</div>"
        + "<h3>" + c.title + "</h3><p>" + c.desc + "</p>"
        + '<span class="arrow">' + ICONS.arrow + "</span>"
        + "</button>").join("")
      + "</div>"
      + '<div class="sec-title">建议的学习路径</div>'
      + '<div class="card" style="padding:22px 24px">'
      + '<div style="display:flex;gap:18px;flex-wrap:wrap">'
      + step(1, "通读地图", "在「知识点全景」里按章节过一遍，遇到不熟的先标记，不必死记。", "knowledge")
      + step(2, "建立语感", "「代码片段」当词典用，缺什么写法直接抄；看不懂的贴进「代码释义」秒懂。", "snippets")
      + step(3, "填空热身", "「代码补全」只填几个空，先把常见写法的骨架记住。", "fill")
      + step(4, "搭一遍电路", "「在线组装」从照图接线开始，把 GPIO、中断、串口真正连起来。", "assembly")
      + step(5, "读错的代码", "「代码改错」训练定位能力——这是真实工作中 80% 的时间在干的事。", "fix")
      + step(6, "从零写", "「动手编程」把想法翻译成代码，测试用例会告诉你有没有想漏。", "code")
      + step(7, "自查与复盘", "「判断」「选择」快速查漏，「错题本」按掌握度排序补短板。", "wrong")
      + "</div></div>"
      + "</div>";
  }

  function step(n, title, desc, go) {
    return '<div style="flex:1;min-width:180px">'
      + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">'
      + '<span style="width:22px;height:22px;border-radius:50%;background:var(--brand);color:#fff;font-size:11px;font-weight:700;display:grid;place-items:center;flex:none">' + n + "</span>"
      + '<b style="font-size:13.5px">' + title + "</b></div>"
      + '<p style="font-size:12.5px;color:var(--muted);margin:0;line-height:1.6">' + desc + "</p>"
      + "</div>";
  }

  /* ---------------- 知识点 ---------------- */
  function knowledge(chapterId) {
    const toc = KNOWLEDGE.map((c) =>
      '<a href="#/knowledge/' + c.id + '" data-sec="' + c.id + '">'
      + c.num + "　" + esc(c.title) + "</a>").join("");

    const body = KNOWLEDGE.map((c) =>
      '<section class="kp-section" id="' + c.id + '">'
      + '<div class="kp-sec-head"><span class="num">' + c.num + "</span><h2>" + esc(c.title) + "</h2></div>"
      + '<p class="kp-sec-desc">' + esc(c.desc) + "</p>"
      + c.items.map((it, idx) => item(it, c.id, idx)).join("")
      + "</section>").join("");

    return '<div class="page">'
      + '<h1 class="page-title">单片机知识点全景</h1>'
      + '<p class="page-sub">从语法基础到并发模型，共 ' + KNOWLEDGE.length + " 章。每一条都配了可直接运行的示例，以及最容易出错的地方。</p>"
      + '<div class="kp-layout">'
      + '<nav class="kp-toc"><div class="kp-toc-title">章节目录</div>' + toc + "</nav>"
      + '<div class="kp-content">' + body + "</div>"
      + "</div>"
      + "</div>";
  }

  function item(it, chId, idx) {
    const id = chId + "-" + idx;
    let html = '<div class="kp-item" id="' + id + '">';
    html += "<h3>" + esc(it.title) + (it.tag ? '<span class="tag">' + esc(it.tag) + "</span>" : "") + "</h3>";
    html += "<p>" + it.body + "</p>";
    if (it.code) html += codeBlock(it.code, { name: "python" });
    if (it.points && it.points.length) {
      html += "<ul>" + it.points.map((p) => "<li>" + p + "</li>").join("") + "</ul>";
    }
    if (it.note) {
      html += '<div class="kp-note"><b>注意</b>' + it.note + "</div>";
    }
    html += "</div>";
    return html;
  }

  function mountKnowledge(root, chapterId) {
    const view = document.getElementById("view");
    const tocLinks = Array.from(root.querySelectorAll(".kp-toc a"));
    const sections = Array.from(root.querySelectorAll(".kp-section"));

    function setActive(id) {
      tocLinks.forEach((a) => a.classList.toggle("active", a.dataset.sec === id));
    }

    if (chapterId) {
      const target = root.querySelector("#" + chapterId);
      if (target) {
        requestAnimationFrame(() => {
          target.scrollIntoView({ block: "start", behavior: "auto" });
        });
        setActive(chapterId);
      }
    } else {
      setActive(sections[0] ? sections[0].id : "");
    }

    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const top = view.getBoundingClientRect().top + 80;
        let current = sections[0] ? sections[0].id : "";
        for (const s of sections) {
          if (s.getBoundingClientRect().top <= top) current = s.id;
        }
        setActive(current);
        const md = window.U.Store.get("read", {});
        if (current && !md[current]) {
          md[current] = Date.now();
          window.U.Store.set("read", md);
        }
      });
    };

    view.addEventListener("scroll", onScroll, { passive: true });
  }

  /* ---------------- 术语 & 易错点 ---------------- */
  let termState = { tab: "terms", cat: "全部" };

  function terms(tab) {
    if (tab === "terms" || tab === "pitfalls") {
      if (termState.tab !== tab) termState.cat = "全部";
      termState.tab = tab;
    }
    if (termState.tab !== "pitfalls") termState.tab = "terms";
    const cats = ["全部"].concat(Array.from(new Set(TERMS.map((t) => t.cat))));
    const pCats = ["全部"].concat(Array.from(new Set(PITFALLS.map((p) => p.cat))));

    return '<div class="page">'
      + '<h1 class="page-title">术语 · 易错点</h1>'
      + '<p class="page-sub">' + TERMS.length + " 条常用术语做成速查表；" + PITFALLS.length
      + " 个高频坑位给出「错误写法 / 正确写法」对照。想找可以直接复制的代码，去 "
      + '<a href="#snippets" class="inline-link">代码片段 →</a></p>'
      + '<div class="tabs">'
      + '<button class="tab ' + (termState.tab === "terms" ? "active" : "") + '" data-tab="terms">术语速查 <span style="opacity:.6;font-weight:500">' + TERMS.length + "</span></button>"
      + '<button class="tab ' + (termState.tab === "pitfalls" ? "active" : "") + '" data-tab="pitfalls">易错点 <span style="opacity:.6;font-weight:500">' + PITFALLS.length + "</span></button>"
      + "</div>"
      + '<div id="term-body">'
      + (termState.tab === "pitfalls" ? pitBody(pCats) : termsBody(cats))
      + "</div></div>";
  }

  function filterRow(cats, active) {
    return '<div class="filter-row">' + cats.map((c) =>
      '<button class="fchip ' + (c === active ? "active" : "") + '" data-cat="' + esc(c) + '">' + esc(c) + "</button>"
    ).join("") + "</div>";
  }

  function termsBody(cats) {
    const cat = termState.cat;
    const list = cat === "全部" ? TERMS : TERMS.filter((t) => t.cat === cat);
    return filterRow(cats, cat)
      + '<div class="term-grid">'
      + list.map((t) =>
        '<div class="term">'
        + '<div class="term-top"><b>' + esc(t.en) + "</b><span>" + esc(t.cn) + "</span></div>"
        + "<p>" + esc(t.desc) + "</p>"
        + (t.ex ? '<span class="ex">' + esc(t.ex) + "</span>" : "")
        + "</div>").join("")
      + "</div>";
  }

  function pitBody(cats) {
    const cat = termState.cat === "全部" || cats.includes(termState.cat) ? termState.cat : "全部";
    const list = cat === "全部" ? PITFALLS : PITFALLS.filter((p) => p.cat === cat);
    return filterRow(cats, cat)
      + list.map((p, i) =>
        '<div class="pitfall" data-pit="' + PITFALLS.indexOf(p) + '">'
        + '<div class="pit-head">'
        + '<span class="pit-idx">' + (PITFALLS.indexOf(p) + 1) + "</span>"
        + "<h4>" + esc(p.title) + "</h4>"
        + '<span class="chev">' + ICONS.chev + "</span>"
        + "</div>"
        + '<div class="pit-body">'
        + '<div class="diff-pair">'
        + '<div><div class="lbl bad">' + ICONS.x + " 错误写法</div>" + codeBlock(p.bad, { name: "wrong.c" }) + "</div>"
        + '<div><div class="lbl good">' + ICONS.check + " 正确写法</div>" + codeBlock(p.good, { name: "right.c" }) + "</div>"
        + "</div>"
        + '<div class="pit-why"><b>为什么：</b>' + p.why + "</div>"
        + "</div></div>").join("");
  }

  function mountTerms(root) {
    if (root._termsClick) root.removeEventListener("click", root._termsClick);
    const onTermsClick = (e) => {
      const tab = e.target.closest("[data-tab]");
      if (tab) {
        termState.tab = tab.dataset.tab;
        termState.cat = "全部";
        window.App.rerender();
        return;
      }
      const chip = e.target.closest("[data-cat]");
      if (chip) {
        termState.cat = chip.dataset.cat;
        window.App.rerender();
        return;
      }
      const head = e.target.closest(".pit-head");
      if (head) {
        head.parentElement.classList.toggle("open");
      }
    };
    root._termsClick = onTermsClick;
    root.addEventListener("click", onTermsClick);
  }

  window.Views = {
    home, knowledge, mountKnowledge,
    terms, mountTerms,
    get termState() { return termState; }
  };
})();
