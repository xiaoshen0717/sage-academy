/* ==========================================================
   Views 1：个性化首页 / 知识点 / 术语与易错点
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS, codeBlock, Store, toast } = window.U;

  /* ---------------- 学习目标 ---------------- */
  const GOALS = {
    cswa: {
      name: "考证冲刺", tag: "CSWA / CSWP",
      desc: "以官方认证为目标：实操速度、单位纪律、质量属性验算。",
      path: [
        { t: "草图基本功", desc: "几何关系 + 完全定义，考试每道题的起点", routes: [["knowledge/ch02", "第 2 章 · 草图"], ["sketch", "在线草图 · 临摹模板"], ["steps", "流程排序 · 草图题"]] },
        { t: "特征建模提速", desc: "拉伸/旋转/阵列，30 分钟一题的节奏", routes: [["knowledge/ch03", "第 3 章 · 拉伸与旋转"], ["steps", "流程排序 · 特征题"]] },
        { t: "装配与干涉", desc: "配合、干涉检查、爆炸视图", routes: [["knowledge/ch07", "第 7 章 · 装配体"], ["choice", "选择题"]] },
        { t: "质量属性冲刺", desc: "材料 + 单位 + 验算，CSWA 的真正得分点", routes: [["knowledge/ch10", "第 10 章 · 考证备考"], ["steps", "考证答题流程题"]] }
      ]
    },
    course: {
      name: "课程设计", tag: "作业 / 答辩",
      desc: "以课程作业为目标：零件 → 装配 → 工程图一条龙。",
      path: [
        { t: "草图与基础特征", desc: "拉伸旋转搞定大部分零件", routes: [["knowledge/ch02", "第 2 章 · 草图"], ["knowledge/ch03", "第 3 章 · 拉伸与旋转"]] },
        { t: "进阶特征", desc: "阵列镜向、基准面、扫描放样", routes: [["knowledge/ch05", "第 5 章 · 扫描放样拔模"], ["knowledge/ch06", "第 6 章 · 特征复用"]] },
        { t: "装配体", desc: "配合、干涉检查、爆炸视图", routes: [["knowledge/ch07", "第 7 章 · 装配体"]] },
        { t: "工程图出图", desc: "三视图、剖视、尺寸、BOM", routes: [["knowledge/ch08", "第 8 章 · 工程图"], ["steps", "三视图流程题"]] }
      ]
    },
    hobby: {
      name: "兴趣入门", tag: "零基础友好",
      desc: "从零开始玩三维：先能做出东西，再谈规范。",
      path: [
        { t: "认识软件", desc: "界面、鼠标操作、改单位，先练手感", routes: [["knowledge/ch01", "第 1 章 · 初识 SolidWorks"]] },
        { t: "画出第一个零件", desc: "草图 + 拉伸 + 打孔", routes: [["knowledge/ch02", "第 2 章 · 草图"], ["knowledge/ch03", "第 3 章 · 拉伸与旋转"]] },
        { t: "做点好玩的东西", desc: "扫描弹簧、放样漏斗、抽壳杯子", routes: [["knowledge/ch05", "第 5 章 · 扫描放样拔模"]] },
        { t: "装个小机器", desc: "装配体初体验", routes: [["knowledge/ch07", "第 7 章 · 装配体"]] }
      ]
    }
  };

  function profile() {
    return Store.get("profile", null);
  }

  /* ---------------- 首页 ---------------- */
  function home() {
    const kpCount = KNOWLEDGE.reduce((n, c) => n + c.items.length, 0);
    const totalEx = STEPS.length + JUDGES.length + CHOICES.length;
    const wrong = Store.get("wrong", {});
    const wrongCount = Object.keys(wrong).filter((k) => !wrong[k].mastered).length;
    const done = Store.get("done", {});
    const doneCount = Object.keys(done).length;
    const notes = Store.get("notes", {});
    const noteCount = Object.keys(notes).length;
    const p = profile();

    const cards = [
      { icon: ICONS.spark, title: "AI 生成学习模块", desc: "想学什么输入什么，AI 现编知识点 + 术语 + 随堂小测", route: "gen", tint: "violet" },
      { icon: ICONS.book, title: "知识点全景", desc: KNOWLEDGE.length + " 个章节、" + kpCount + " 个知识点，从草图到考证", route: "knowledge", tint: "blue" },
      { icon: ICONS.terms, title: "术语与易错点", desc: TERMS.length + " 条术语 · " + PITFALLS.length + " 个高频坑位", route: "terms", tint: "violet" },
      { icon: ICONS.search, title: "操作技巧", desc: window.Snippets.total() + " 条技巧，用中文说需求就能搜到", route: "snippets", tint: "teal" },
      { icon: ICONS.doc, title: "命令词典", desc: COMMANDS.length + " 个常用命令的参数、要点与坑", route: "commands", tint: "teal" },
      { icon: ICONS.chip, title: "流程排序", desc: STEPS.length + " 道操作流程题，把步骤排回正确顺序", route: "steps", tint: "amber" },
      { icon: ICONS.pencil, title: "在线草图", desc: SKETCHES.length + " 张带尺寸模板，照着亲手画出来", route: "sketch", tint: "teal" },
      { icon: ICONS.judge, title: "判断题", desc: JUDGES.length + " 道「看着对其实错」的陈述，立刻给解析", route: "judge", tint: "pink" },
      { icon: ICONS.choice, title: "选择题", desc: CHOICES.length + " 道单选，含配合、标注、钣金陷阱", route: "choice", tint: "blue" },
      { icon: ICONS.wrong, title: "我的错题本", desc: wrongCount ? "还有 " + wrongCount + " 道题等待复习" : "自动收集做错的题，按掌握度排序", route: "wrong", tint: "red" },
      { icon: ICONS.insert, title: "我的笔记", desc: noteCount ? "已积累 " + noteCount + " 条个人笔记" : "收藏你的建模心得、易忘操作，随时翻", route: "notes", tint: "green" }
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
      + '<span class="hero-kicker">' + ICONS.spark + " SolidWorks 学习工作台</span>"
      + "<h1>把三维建模学成<em>肌肉记忆</em></h1>"
      + (p
        ? '<p>你的目标：<b>' + esc(GOALS[p.goal].name) + "</b>（" + esc(GOALS[p.goal].tag) + "）· 基础：" + esc(p.base === "zero" ? "零基础" : "用过其他 CAD") + "。首页会按你的进度和错题，持续调整推荐。</p>"
        : "<p>从草图几何关系到装配干涉检查。这里有完整的知识地图、随手可查的技巧库，还有会自己找上门的推荐——你哪里薄弱，它就推哪里。</p>")
      + '<div class="hero-actions">'
      + '<button class="btn btn-primary" data-go="knowledge">开始系统学习 ' + ICONS.arrow + "</button>"
      + (p ? '<button class="btn" data-go="onboard">更换学习目标</button>' : '<button class="btn" data-go="onboard">定制学习路线</button>')
      + "</div>"
      + '<div class="hero-stats">'
      + '<div class="hero-stat"><b>' + kpCount + '</b><span>知识点</span></div>'
      + '<div class="hero-stat"><b>' + (TERMS.length + PITFALLS.length + window.Snippets.total() + COMMANDS.length) + '</b><span>术语与速查</span></div>'
      + '<div class="hero-stat"><b>' + totalEx + '</b><span>在线练习</span></div>'
      + '<div class="hero-stat"><b>' + doneCount + '</b><span>你已通过</span></div>'
      + "</div>"
      + "</section>"
      + (p ? recommend() : onboard())
      + (p ? pathSection(p) : "")
      + '<div class="sec-title">' + cards.length + " 个模块</div>"
      + '<div class="mod-grid">'
      + cards.map((c) =>
        '<button class="mod-card" data-go="' + c.route + '">'
        + '<span class="mod-ico" style="' + tints[c.tint] + '">' + c.icon + "</span>"
        + "<h3>" + c.title + "</h3><p>" + c.desc + "</p>"
        + "</button>").join("")
      + "</div></div>";
  }

  /* ---------------- 首次定制：选目标 ---------------- */
  function onboard() {
    const ob = S.ob;
    const goalRow = Object.keys(GOALS).map((k) =>
      '<button class="ob-card' + (ob.goal === k ? " active" : "") + '" data-obgoal="' + k + '">'
      + "<b>" + esc(GOALS[k].name) + "</b><span>" + esc(GOALS[k].tag) + "</span>"
      + "<p>" + esc(GOALS[k].desc) + "</p></button>").join("");
    const baseRow = [["zero", "零基础"], ["some", "用过其他 CAD"]].map((b) =>
      '<button class="ob-chip' + (ob.base === b[0] ? " active" : "") + '" data-obbase="' + b[0] + '">' + b[1] + "</button>").join("");

    return '<div class="sec-title">先花 10 秒，定制你的路线</div>'
      + '<div class="onboard">'
      + '<div class="ob-label">① 你的目标</div>'
      + '<div class="ob-grid">' + goalRow + "</div>"
      + '<div class="ob-label">② 你的基础</div>'
      + '<div class="ob-chips">' + baseRow + "</div>"
      + '<div class="ob-actions"><button class="btn btn-primary" id="ob-go"' + (ob.goal && ob.base ? "" : " disabled") + ">生成我的学习路线 " + ICONS.arrow + "</button></div>"
      + "</div>";
  }

  /* ---------------- 按进度推荐 ---------------- */
  function recommend() {
    const wrong = Store.get("wrong", {});
    const quiz = Store.get("quiz", {});
    const tagStat = {};

    function itemTags(id) {
      const j = JUDGES.find((x) => x.id === id);
      if (j) return j.tags;
      const c = CHOICES.find((x) => x.id === id);
      if (c) return c.tags;
      const s = STEPS.find((x) => x.id === id);
      return s ? s.tags : [];
    }
    function addTag(tags, bad) {
      tags.forEach((t) => {
        if (!tagStat[t]) tagStat[t] = { bad: 0, total: 0 };
        tagStat[t].total += 1;
        if (bad) tagStat[t].bad += 1;
      });
    }
    Object.keys(wrong).forEach((id) => {
      const tags = itemTags(id);
      if (tags.length) addTag(tags, !wrong[id].mastered);
    });
    Object.keys(quiz).forEach((id) => addTag(itemTags(id), !quiz[id].ok));

    const ranked = Object.keys(tagStat)
      .filter((t) => tagStat[t].bad > 0)
      .sort((a, b) => (tagStat[b].bad / tagStat[b].total) - (tagStat[a].bad / tagStat[a].total) || tagStat[b].bad - tagStat[a].bad);

    if (ranked.length) {
      const t = ranked[0];
      const st = tagStat[t];
      const chMap = { "草图": "ch02", "特征": "ch03", "装配": "ch07", "工程图": "ch08", "钣金曲面": "ch09", "进阶": "ch10", "考证": "ch10", "界面效率": "ch01" };
      const ch = chMap[t] || "ch02";
      return '<div class="sec-title">今日推荐 · 哪里薄弱练哪里</div>'
        + '<div class="reco">'
        + '<div class="reco-badge">' + ICONS.spark + "</div>"
        + '<div class="reco-body">'
        + "<h3>「" + esc(t) + "」是你的薄弱项</h3>"
        + "<p>该类题目共做 " + st.total + " 次，错 " + st.bad + " 次（正确率 " + Math.round(((st.total - st.bad) / st.total) * 100) + "%）。建议先复习对应章节，再清一轮练习。</p>"
        + '<div class="reco-actions">'
        + '<button class="btn btn-primary btn-sm" data-go="knowledge/' + ch + '">复习对应章节</button>'
        + '<button class="btn btn-sm" data-go="wrong">去错题本清题</button>'
        + "</div></div></div>";
    }

    /* 没有错题：推下一章未读知识点 */
    const read = Store.get("read", {});
    const next = KNOWLEDGE.find((c) => !read[c.id]);
    if (next) {
      return '<div class="sec-title">今日推荐 · 按进度推进</div>'
        + '<div class="reco ok">'
        + '<div class="reco-badge">' + ICONS.book + "</div>"
        + '<div class="reco-body">'
        + "<h3>下一步：第 " + next.num + " 章 " + esc(next.title) + "</h3>"
        + "<p>" + esc(next.desc) + "</p>"
        + '<div class="reco-actions"><button class="btn btn-primary btn-sm" data-go="knowledge/' + next.id + '">开始阅读</button></div>'
        + "</div></div>";
    }
    return '<div class="sec-title">今日推荐</div>'
      + '<div class="reco ok"><div class="reco-badge">' + ICONS.check + "</div>"
      + '<div class="reco-body"><h3>知识点全部读完，进入刷题模式</h3>'
      + "<p>去流程排序和判断题里把正确率刷上去，错题本会自动收集。</p>"
      + '<div class="reco-actions"><button class="btn btn-primary btn-sm" data-go="steps">去做流程排序</button></div></div></div>';
  }

  /* ---------------- 学习路线 ---------------- */
  function pathSection(p) {
    const goal = GOALS[p.goal];
    const read = Store.get("read", {});
    const done = Store.get("done", {});
    const pathDone = Store.get("pathDone", {});

    const steps = goal.path.map((s, i) => {
      const key = p.goal + "-" + i;
      const hasKp = s.routes.some((r) => r[0].indexOf("knowledge/") === 0);
      const kpRead = s.routes.filter((r) => r[0].indexOf("knowledge/") === 0).every((r) => read[r[0].split("/")[1]]);
      const hasEx = s.routes.some((r) => ["sketch", "steps", "judge", "choice"].indexOf(r[0]) >= 0);
      const exDone = hasEx && s.routes.some((r) => ["sketch", "steps", "judge", "choice"].indexOf(r[0]) >= 0
        && ((r[0] === "sketch" && SKETCHES.some((x) => done[x.id]))
          || (r[0] === "steps" && STEPS.some((x) => done[x.id]))
          || (r[0] === "judge" && JUDGES.some((x) => done[x.id]))
          || (r[0] === "choice" && CHOICES.some((x) => done[x.id]))));
      const autoDone = (hasKp ? kpRead : true) && (hasEx ? exDone : true);
      const manual = !!pathDone[key];
      const state = manual || autoDone ? "done" : "active";

      return '<div class="path-step ' + state + '">'
        + '<div class="path-dot">' + (state === "done" ? ICONS.check : i + 1) + "</div>"
        + '<div class="path-body">'
        + "<b>" + esc(s.t) + "</b>"
        + "<p>" + esc(s.desc) + (state === "done" ? ' <span class="chip green">已完成</span>' : "") + "</p>"
        + '<div class="path-links">' + s.routes.map((r) =>
          '<button class="linklike" data-go="' + r[0] + '">' + esc(r[1]) + ' ' + ICONS.arrow + "</button>").join("") + "</div>"
        + "</div>"
        + '<button class="btn btn-sm' + (state === "done" ? "" : " btn-ghost") + '" data-pathdone="' + key + '">' + (state === "done" ? "回退进度" : "标记完成") + "</button>"
        + "</div>";
    }).join("");

    return '<div class="sec-title">你的学习路线 · ' + esc(goal.name) + "</div>"
      + '<div class="path-list">' + steps + "</div>";
  }

  /* ---------------- 知识点全景 ---------------- */
  function knowledge(chapterId) {
    const read = Store.get("read", {});
    const toc = KNOWLEDGE.map((c) =>
      '<a href="#knowledge/' + c.id + '" data-sec="' + c.id + '" class="toc-item">'
      + '<span class="toc-num">' + c.num + "</span>"
      + "<span>" + esc(c.title) + (read[c.id] ? ' <i class="toc-read">✓</i>' : "") + "</span></a>").join("");

    const body = KNOWLEDGE.map((c) =>
      '<section class="kp-section" id="' + c.id + '">'
      + '<div class="kp-sec-head"><span class="kp-sec-num">' + c.num + "</span>"
      + "<h2>" + esc(c.title) + "</h2></div>"
      + '<p class="kp-sec-desc">' + esc(c.desc) + "</p>"
      + c.items.map((it, idx) => item(it, c.id, idx)).join("")
      + "</section>").join("");

    return '<div class="page">'
      + '<h1 class="page-title">SolidWorks 知识点全景</h1>'
      + '<p class="page-sub">从草图到考证，共 ' + KNOWLEDGE.length + " 章。每一条都配了操作要点，以及最容易踩的坑。</p>"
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
    if (window.Illus) {
      const fk = window.Illus.pick(it, "knowledge");
      html += '<figure class="kp-fig">' + window.Illus.svg(fk)
        + "<figcaption><b>图解</b> " + esc(window.Illus.caption(fk)) + "</figcaption></figure>";
    }
    if (it.code) html += codeBlock(it.code, { name: "操作要点" });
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
          const link = root.querySelector('.kp-toc a[data-sec="' + current + '"] .toc-read');
          if (link && !link.length) { /* 下次进入时刷新 */ }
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
      + " 个高频坑位给出「错误做法 / 正确做法」对照。想找操作技巧，去 "
      + '<a href="#snippets" class="inline-link">操作技巧 →</a></p>'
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
      + list.map((t) => {
        const fk = window.Illus ? window.Illus.pick(t, "term") : "generic";
        return '<div class="term">'
          + '<div class="term-fig" aria-hidden="true">' + (window.Illus ? window.Illus.svg(fk, { cls: "il-mini" }) : "") + "</div>"
          + '<div class="term-body">'
          + '<div class="term-top"><b>' + esc(t.en) + "</b><span>" + esc(t.cn) + "</span></div>"
          + "<p>" + esc(t.desc) + "</p>"
          + (t.ex ? '<span class="ex">' + esc(t.ex) + "</span>" : "")
          + "</div></div>";
      }).join("")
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
        + (window.Illus
          ? '<div class="pit-fig">'
            + '<div class="pf bad"><span>错误</span>' + window.Illus.svg(window.Illus.pick(p, "pitfall"), { cls: "il-mini" }) + "</div>"
            + '<div class="pf good"><span>正确</span>' + window.Illus.svg(window.Illus.pick(p, "pitfall"), { cls: "il-mini" }) + "</div>"
            + "</div>"
          : "")
        + '<div class="diff-pair">'
        + '<div><div class="lbl bad">' + ICONS.x + " 错误做法</div>" + codeBlock(p.bad, { name: "错误做法" }) + "</div>"
        + '<div><div class="lbl good">' + ICONS.check + " 正确做法</div>" + codeBlock(p.good, { name: "正确做法" }) + "</div>"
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

  const S = { ob: { goal: null, base: null } };

  function mountHome(root) {
    /* 首页点击路由 */
    if (root._homeClick) root.removeEventListener("click", root._homeClick);
    const onClick = (e) => {
      const g = e.target.closest("[data-go]");
      if (g) {
        location.hash = "#/" + g.dataset.go;
        return;
      }
      const og = e.target.closest("[data-obgoal]");
      if (og) {
        S.ob.goal = og.dataset.obgoal;
        window.App.rerender();
        return;
      }
      const obase = e.target.closest("[data-obbase]");
      if (obase) {
        S.ob.base = obase.dataset.obbase;
        window.App.rerender();
        return;
      }
      const goBtn = e.target.closest("#ob-go");
      if (goBtn && !goBtn.disabled) {
        Store.set("profile", { goal: S.ob.goal, base: S.ob.base, ts: Date.now() });
        toast("学习路线已生成，随时可以更换目标", "ok");
        window.App.rerender();
        return;
      }
      const pd = e.target.closest("[data-pathdone]");
      if (pd) {
        const key = pd.dataset.pathdone;
        const map = Store.get("pathDone", {});
        if (map[key]) delete map[key]; else map[key] = Date.now();
        Store.set("pathDone", map);
        window.App.rerender();
        return;
      }
    };
    root._homeClick = onClick;
    root.addEventListener("click", onClick);

    /* 返回目标时预填已保存的选择 */
    const p = profile();
    if (p) { S.ob.goal = p.goal; S.ob.base = p.base; }
  }

  window.Views = {
    home, mountHome, knowledge, mountKnowledge,
    terms, mountTerms,
    GOALS: GOALS,
    get termState() { return termState; }
  };
})();
