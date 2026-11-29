/* ==========================================================
   ViewsGen：AI 个性化学习路径生成器
   输入想学的内容 + 学习目标 → AI 拆分为循序渐进的子模块
   每个子模块含：学习目标 / 难度 / 为什么学 / 知识点 / 术语 / 小测
   学习包保存在浏览器本地，可查看路径、逐模块学习、导出、删除
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS, Store, toast, codeBlock } = window.U;
  const TARGET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>';
  const KEY = "genpacks";       // 新：学习包
  const OLD_KEY = "genmods";    // 旧版单模块数据（自动迁移）

  /* ---- 站点领域配置（同步到其他站时只需改这一段） ---- */
  const SITE = {
    domain: "SolidWorks 三维建模",
    heroTitle: "想学什么，AI 就帮你拆成一条学习路线",
    heroDesc: "输入一个想学的内容，选择你的目标，AI 会把它<strong>拆解成一组循序渐进的子模块</strong>——每个模块讲清楚目标、难点、知识点和小测，逐个击破。",
    samples: ["螺纹连接画法", "装配体配合关系", "钣金展开与 K 因子", "CSWA 考试通关要点"]
  };

  /* 学习目标：影响 AI 拆分粒度与风格 */
  const GOALS = [
    { key: "quick", label: "快速上手", desc: "拆 3 个左右模块，只讲核心，最快能用起来" },
    { key: "system", label: "系统掌握", desc: "拆 5 个左右模块，由浅入深，建完整知识框架" },
    { key: "exam", label: "应考冲刺", desc: "按考点拆分，重点标注高频陷阱与判分点" }
  ];

  const S = {
    busy: false,
    packs: [],
    goal: "system",
    openPack: null,   // 当前打开的学习包 id
    openMod: null,    // 当前打开的子模块序号
    abort: null
  };

  function load() {
    let arr = Store.get(KEY, []);
    if (!Array.isArray(arr)) arr = [];
    /* 迁移旧版单模块数据 */
    const old = Store.get(OLD_KEY, []);
    if (Array.isArray(old) && old.length) {
      arr = old.map((m) => migrate(m)).concat(arr);
      Store.remove(OLD_KEY);
      Store.set(KEY, arr);
    }
    S.packs = arr;
  }
  function migrate(m) {
    if (m && Array.isArray(m.modules)) return m;
    return {
      id: m.id || "gp-" + Date.now(),
      topic: m.topic || "",
      title: m.title || m.topic || "学习模块",
      desc: m.desc || "",
      goal: "system",
      created: m.created || Date.now(),
      modules: [{
        id: "m1", title: m.title || m.topic || "第 1 步",
        goal: "", level: "入门", reason: "",
        items: m.items || [], terms: m.terms || [], quiz: m.quiz || [], _done: false
      }]
    };
  }
  function save() { Store.set(KEY, S.packs); }

  function curPack() { return S.packs.find((p) => p.id === S.openPack) || null; }

  /* ---------------- 页面骨架 ---------------- */

  function view() {
    load();
    if (S.openPack) {
      const pack = curPack();
      if (pack) {
        if (S.openMod != null && (pack.modules || [])[S.openMod]) {
          return moduleHTML(pack, S.openMod);
        }
        return packHTML(pack);
      }
      S.openPack = null; S.openMod = null;
    }
    return homeHTML();
  }

  function homeHTML() {
    const list = S.packs;
    return '<div class="page gen-page">'
      + '<section class="gen-hero">'
      + '<div class="gen-hero-ico">' + ICONS.spark + "</div>"
      + '<div class="gen-hero-txt">'
      + '<h1>' + SITE.heroTitle + '</h1>'
      + '<p>' + SITE.heroDesc + '</p>'
      + "</div></section>"
      + '<section class="card gen-form">'
      + '<div class="gen-field">'
      + '<label for="gen-topic">你想学习的内容</label>'
      + '<textarea id="gen-topic" class="gen-topic" rows="3" placeholder="例如：想把 SolidWorks 的装配体配合彻底搞明白"></textarea>'
      + '<div class="gen-samples"><span>试试：</span>'
      + SITE.samples.map((s) => '<button class="gen-sample" data-sample="' + esc(s) + '">' + esc(s) + "</button>").join("")
      + "</div></div>"
      + '<div class="gen-field gen-goal-field">'
      + '<label>你的学习目标 <span class="gen-goal-hint">决定 AI 怎么拆分</span></label>'
      + '<div class="gen-goals">' + GOALS.map((g) =>
        '<button class="gen-goal' + (S.goal === g.key ? " active" : "") + '" data-goal="' + g.key + '">'
        + '<b>' + g.label + "</b><span>" + g.desc + "</span></button>").join("") + "</div></div>"
      + '<div class="gen-form-foot">'
      + '<span class="gen-tip" id="gen-tip">' + (window.AI && window.AI.available()
          ? ICONS.check + " AI 已就绪，可以开始生成"
          : ICONS.bulb + " 请先在右上角「设置」中配置 AI 接口与 Key") + "</span>"
      + '<button class="btn btn-primary" id="gen-go">' + ICONS.spark + " 拆解并生成学习路线</button>"
      + "</div>"
      + '<div class="gen-progress" id="gen-progress" hidden>'
      + '<div class="gen-progress-bar"><i id="gen-bar"></i></div>'
      + '<div class="gen-progress-txt" id="gen-ptext">正在分析学习内容…</div>'
      + "</div></section>"
      + '<div id="gen-result"></div>'
      + '<section class="gen-lib">'
      + '<div class="sec-title">我的学习路线 <span class="gen-count">' + list.length + "</span></div>"
      + (list.length
          ? '<div class="gen-grid">' + list.map(packCardHTML).join("") + "</div>"
          : '<div class="gen-empty">' + ICONS.doc + "<p>还没有生成过学习路线。在上面输入一个想学的内容，点「拆解并生成学习路线」试试。</p></div>")
      + "</section></div>";
  }

  function packCardHTML(p) {
    const ms = p.modules || [];
    const kp = ms.reduce((n, m) => n + (m.items || []).length, 0);
    const qz = ms.reduce((n, m) => n + (m.quiz || []).length, 0);
    const pr = packProgress(p);
    const gl = GOALS.find((g) => g.key === p.goal);
    return '<div class="gen-card" data-open="' + esc(p.id) + '">'
      + '<div class="gen-card-top"><span class="gen-card-date">' + fmt(p.created) + "</span>"
      + '<button class="icon-btn gen-del" data-del="' + esc(p.id) + '" title="删除路线">' + ICONS.trash + "</button></div>"
      + '<h3>' + esc(p.title || p.topic) + "</h3>"
      + '<p class="gen-card-topic">' + esc(p.topic) + "</p>"
      + '<div class="gen-card-meta"><span>' + ICONS.grid + " " + ms.length + " 个模块</span><span>" + ICONS.book + " " + kp + " 知识点</span><span>" + ICONS.judge + " " + qz + " 小测</span></div>"
      + '<div class="gen-card-goal">' + TARGET + " " + esc(gl ? gl.label : "系统掌握") + " · 已学 " + pr.done + "/" + pr.total + "</div>"
      + '<div class="gen-card-bar"><i style="width:' + pr.pct + '%"></i></div>'
      + '<button class="gen-card-go">查看学习路线 ' + ICONS.arrow + "</button>"
      + "</div>";
  }

  /* ---------------- 学习路线页（子模块总览） ---------------- */

  function packHTML(p) {
    const ms = p.modules || [];
    const pr = packProgress(p);
    const kp = ms.reduce((n, m) => n + (m.items || []).length, 0);
    const qz = ms.reduce((n, m) => n + (m.quiz || []).length, 0);
    const cur = ms.findIndex((m) => !isDone(m));

    /* 时间线：连线 + 节点 */
    const pathHTML = ms.map((m, i) => {
      const done = isDone(m);
      const qa = (m.quiz || []).filter((q) => q._answered).length;
      const state = done ? "done" : (i === cur ? "current" : "todo");
      return '<button class="gen-node ' + state + '" data-mod="' + i + '">'
        + '<span class="gen-node-dot">' + (done ? ICONS.check : String(i + 1).padStart(2, "0")) + "</span>"
        + '<span class="gen-node-body">'
        + '<span class="gen-node-top"><b>' + esc(m.title) + "</b>"
        + '<span class="gen-lv lv-' + esc(m.level || "入门") + '">' + esc(m.level || "入门") + "</span></span>"
        + '<span class="gen-node-goal">' + esc(m.goal || "点击开始学习这一模块") + "</span>"
        + '<span class="gen-node-meta">' + (m.items || []).length + " 知识点 · " + (m.quiz || []).length + " 小测"
        + (qa ? " · 已答 " + qa : "") + "</span>"
        + (m.reason ? '<span class="gen-node-reason">' + ICONS.bulb + " " + esc(m.reason) + "</span>" : "")
        + "</span>"
        + '<span class="gen-node-arrow">' + (done ? "已学完" : (i === cur ? "继续学" : ICONS.chev)) + "</span>"
        + "</button>";
    }).join("");

    return '<div class="page gen-page gen-pack">'
      + '<button class="btn btn-ghost gen-back" id="gen-back">' + ICONS.arrowL + " 返回路线列表</button>"
      + '<section class="gen-detail-hero gen-pack-hero">'
      + '<span class="gen-detail-kicker">' + ICONS.spark + " AI 拆解的个性化学习路线</span>"
      + "<h1>" + esc(p.title || p.topic) + "</h1>"
      + '<p>' + esc(p.desc || ("围绕「" + p.topic + "」拆解的学习路线")) + "</p>"
      + '<div class="gen-pack-stats">'
      + '<div><b>' + ms.length + '</b><span>子模块</span></div>'
      + '<div><b>' + kp + '</b><span>知识点</span></div>'
      + '<div><b>' + qz + '</b><span>小测题</span></div>'
      + '<div><b>' + pr.pct + '%</b><span>学习进度</span></div>'
      + "</div>"
      + '<div class="gen-pack-progress"><i style="width:' + pr.pct + '%"></i></div>'
      + '<div class="gen-detail-acts">'
      + '<button class="btn" id="gen-export">' + ICONS.download + " 导出 Markdown</button>"
      + '<button class="btn" id="gen-regen">' + ICONS.spark + " 按此主题重新拆解</button>"
      + '<button class="btn btn-ghost" id="gen-del2">' + ICONS.trash + " 删除路线</button>"
      + "</div></section>"
      + '<section class="gen-sec"><h2>' + ICONS.grid + " 学习路线 · 按顺序逐个击破</h2>"
      + '<div class="gen-path">' + pathHTML + "</div></section>"
      + "</div>";
  }

  /* ---------------- 子模块学习页 ---------------- */

  function moduleHTML(p, idx) {
    const m = (p.modules || [])[idx];
    const ms = p.modules || [];
    const items = (m.items || []).map((it, i) =>
      '<article class="gen-kp">'
      + '<div class="gen-kp-head"><span class="gen-kp-num">' + String(i + 1).padStart(2, "0") + "</span><h3>" + esc(it.title) + "</h3>"
      + (it.tag ? '<span class="gen-kp-tag">' + esc(it.tag) + "</span>" : "") + "</div>"
      + '<div class="gen-kp-body">' + (it.body || "") + "</div>"
      + (it.code ? codeBlock(it.code, { name: "要点 / 示例" }) : "")
      + (it.points && it.points.length
          ? '<ul class="gen-kp-points">' + it.points.map((pt) => "<li>" + pt + "</li>").join("") + "</ul>" : "")
      + "</article>").join("");

    const terms = (m.terms || []).length
      ? '<section class="gen-sec"><h2>' + ICONS.terms + " 关键术语</h2>"
        + '<div class="gen-terms">' + m.terms.map((t) =>
          '<div class="gen-term"><b>' + esc(t.en) + "</b><span>" + esc(t.cn) + "</span><p>" + esc(t.desc) + "</p></div>").join("")
        + "</div></section>"
      : "";

    const quiz = (m.quiz || []).length
      ? '<section class="gen-sec"><h2>' + ICONS.judge + " 随堂小测</h2>"
        + '<div class="gen-quiz">' + m.quiz.map((q, i) => quizHTML(q, i)).join("") + "</div></section>"
      : "";

    const done = isDone(m);
    const nav = '<div class="gen-mod-nav">'
      + (idx > 0 ? '<button class="btn" data-modgoto="' + (idx - 1) + '">' + ICONS.arrowL + " 上一模块</button>" : "<span></span>")
      + '<button class="btn' + (done ? "" : " btn-primary") + '" id="gen-mod-done">' + (done ? ICONS.check + " 已学完" : ICONS.check + " 标记学完") + "</button>"
      + (idx < ms.length - 1 ? '<button class="btn btn-primary" data-modgoto="' + (idx + 1) + '">下一模块 ' + ICONS.arrow + "</button>" : '<button class="btn btn-primary" id="gen-finish">' + ICONS.spark + " 完成路线</button>")
      + "</div>";

    return '<div class="page gen-page gen-detail">'
      + '<button class="btn btn-ghost gen-back" id="gen-mod-back">' + ICONS.arrowL + " 返回学习路线</button>"
      + '<section class="gen-detail-hero gen-mod-hero">'
      + '<span class="gen-detail-kicker">' + ICONS.grid + " 模块 " + (idx + 1) + " / " + ms.length + " · " + esc(p.title || p.topic) + "</span>"
      + "<h1>" + esc(m.title) + "</h1>"
      + (m.goal ? '<div class="gen-mod-goal"><b>' + TARGET + " 学完目标</b><span>" + esc(m.goal) + "</span></div>" : "")
      + (m.reason ? '<div class="gen-mod-reason">' + ICONS.bulb + " " + esc(m.reason) + "</div>" : "")
      + '<div class="gen-mod-badges"><span class="gen-lv lv-' + esc(m.level || "入门") + '">' + esc(m.level || "入门") + "</span>"
      + "<span>" + (m.items || []).length + " 知识点</span><span>" + (m.quiz || []).length + " 小测</span></div>"
      + "</section>"
      + '<section class="gen-sec"><h2>' + ICONS.book + " 知识点讲解</h2>"
      + '<div class="gen-kps">' + (items || '<div class="gen-empty">该模块暂无知识点内容</div>') + "</div></section>"
      + terms + quiz + nav
      + "</div>";
  }

  function quizHTML(q, i) {
    const a = q._answered;
    const ok = a && q._picked === !!q.answer;
    return '<div class="gen-q' + (a ? (ok ? " ok" : " bad") : "") + '" data-q="' + i + '">'
      + '<div class="gen-q-head"><span class="gen-q-num">' + (i + 1) + ".</span><span>" + esc(q.q) + "</span></div>"
      + '<div class="gen-q-btns">'
      + '<button class="gen-q-btn' + (a && q._picked === true ? " picked" : "") + '" data-pick="1"' + (a ? " disabled" : "") + ">" + ICONS.check + " 正确</button>"
      + '<button class="gen-q-btn' + (a && q._picked === false ? " picked" : "") + '" data-pick="0"' + (a ? " disabled" : "") + ">" + ICONS.x + " 错误</button>"
      + "</div>"
      + (a ? '<div class="gen-q-why">' + (ok ? ICONS.check : ICONS.x) + " <b>" + (q.answer ? "正确" : "错误") + "</b> · " + esc(q.why || "") + "</div>" : "")
      + "</div>";
  }

  function isDone(m) {
    if (!m) return false;
    if (m._done) return true;
    const q = m.quiz || [];
    return q.length > 0 && q.every((x) => x._answered);
  }
  function packProgress(p) {
    const ms = p.modules || [];
    const done = ms.filter(isDone).length;
    return { done: done, total: ms.length, pct: ms.length ? Math.round((done / ms.length) * 100) : 0 };
  }

  /* ---------------- 生成流程 ---------------- */

  const SYS_PROMPT = [
    "你是一位资深的技术课程设计师，擅长把一个学习主题「拆解」成一条循序渐进的个性化学习路线。",
    "",
    "你必须只输出一个 JSON 对象（不要任何解释、不要 markdown 代码围栏），严格遵循以下结构：",
    "{",
    '  "title": "学习路线标题（16 字以内）",',
    '  "desc": "整条路线的简介（60 字以内）",',
    '  "modules": [',
    "    {",
    '      "title": "子模块标题（12 字以内）",',
    '      "goal": "学完这一模块能达到什么（40 字内）",',
    '      "level": "入门 或 进阶 或 挑战",',
    '      "reason": "为什么现在学它、它和整体的关系（40 字内）",',
    '      "items": [',
    '        {"title":"知识点标题","tag":"分类标签","body":"讲解正文，可用 <b> 强调重点，100-180 字","code":"可选：操作步骤或示例代码，没有则空字符串","points":["要点1","要点2"]}',
    "      ],",
    '      "terms": [{"en":"English Term","cn":"中文术语","desc":"一句话解释（30 字内）"}],',
    '      "quiz": [{"q":"判断题陈述","answer":true 或 false,"why":"解析（50 字内）"}]',
    "    }",
    "  ]",
    "}",
    "",
    "拆解要求（最重要）：",
    "1. 把主题按知识依赖关系从前往后拆，前一个模块是后一个的基础，形成清晰的进阶路线。",
    "2. 每个模块聚焦一个明确的子目标，内容互不重复；level 依次为 入门 → 进阶 → 挑战。",
    "3. reason 要说清「为什么在这一步学它」，让学习者理解路线逻辑。",
    "4. 严格按用户给出的「学习目标」决定模块数量：快速上手=3 个、系统掌握=5 个、应考冲刺=按考点拆 4-6 个。",
    "5. 每个模块 items 2-3 个、terms 2-4 个、quiz 2-3 题；内容专业准确、有实操价值，不要空话。",
    "6. answer 必须是 JSON 布尔值 true 或 false；body/points 可用 <b>、<code>，不要出现 <script> 等危险标签。",
    "7. 全程使用用户提问的语言；中文提问就全中文回答。"
  ].join("\n");

  function setProgress(pct, text) {
    const bar = document.getElementById("gen-bar");
    const t = document.getElementById("gen-ptext");
    if (bar) bar.style.width = pct + "%";
    if (t) t.textContent = text;
  }

  function extractJSON(text) {
    let s = String(text || "").trim();
    s = s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
    const a = s.indexOf("{"), b = s.lastIndexOf("}");
    if (a < 0 || b <= a) throw new Error("AI 未返回有效的 JSON 数据");
    return JSON.parse(s.slice(a, b + 1));
  }

  function normalize(raw, topic, goal) {
    const arr = (v) => Array.isArray(v) ? v : [];
    const str = (v) => v == null ? "" : String(v);
    const lv = (v, i) => (v === "入门" || v === "进阶" || v === "挑战") ? v : (i < 2 ? "入门" : i < 4 ? "进阶" : "挑战");
    const modules = arr(raw.modules).slice(0, 10).map((mo, i) => ({
      id: "m" + (i + 1),
      title: str(mo.title).slice(0, 60) || ("第 " + (i + 1) + " 步"),
      goal: str(mo.goal).slice(0, 200),
      level: lv(mo.level, i),
      reason: str(mo.reason).slice(0, 200),
      items: arr(mo.items).slice(0, 6).map((it) => ({
        title: str(it.title).slice(0, 80), tag: str(it.tag).slice(0, 20),
        body: str(it.body), code: str(it.code),
        points: arr(it.points).slice(0, 8).map(str)
      })).filter((it) => it.title || it.body),
      terms: arr(mo.terms).slice(0, 8).map((t) => ({ en: str(t.en), cn: str(t.cn), desc: str(t.desc) })).filter((t) => t.en || t.cn),
      quiz: arr(mo.quiz).slice(0, 8).map((q) => ({
        q: str(q.q), answer: q.answer === true || q.answer === "true" || q.answer === 1,
        why: str(q.why), _answered: false, _picked: null
      })).filter((q) => q.q),
      _done: false
    })).filter((m) => m.items.length || m.terms.length || m.quiz.length || m.title);

    if (!modules.length) throw new Error("生成的内容为空，请换个主题重试");
    return {
      id: "gp-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
      topic: topic,
      title: str(raw.title).slice(0, 60) || ("学习路线：" + topic),
      desc: str(raw.desc).slice(0, 300),
      goal: goal,
      created: Date.now(),
      modules: modules
    };
  }

  async function generate(topic) {
    if (S.busy) return;
    if (!window.AI || !window.AI.available()) {
      toast("请先在右上角「设置」中配置 AI 接口与 Key");
      return;
    }
    S.busy = true;
    const go = document.getElementById("gen-go");
    if (go) { go.disabled = true; go.innerHTML = ICONS.spark + " 拆解中…"; }
    const prog = document.getElementById("gen-progress");
    if (prog) prog.hidden = false;
    setProgress(8, "正在分析学习内容…");

    const gl = GOALS.find((g) => g.key === S.goal) || GOALS[1];
    let acc = "";
    let tick = null;
    S.abort = new AbortController();
    try {
      tick = setInterval(() => {
        const pct = Math.min(88, 8 + Math.round(acc.length / 55));
        setProgress(pct, acc.length < 300 ? "正在分析学习内容…"
          : acc.length < 1200 ? "正在拆解知识模块与依赖关系…"
          : acc.length < 3000 ? "正在编写各模块的知识点…" : "正在整理术语与小测…");
      }, 260);

      acc = await window.AI.chat([
        window.AI.textMsg("system", SYS_PROMPT),
        window.AI.textMsg("user", "所属领域：" + SITE.domain + "\n学习主题：" + topic
          + "\n学习目标：" + gl.label + "（" + gl.desc + "）\n请按该目标把主题拆解成学习路线。")
      ], (piece) => { acc += piece; }, { signal: S.abort.signal, temperature: 0.4, maxTokens: 4200 });

      clearInterval(tick);
      setProgress(94, "正在校验并保存学习路线…");
      const raw = extractJSON(acc);
      const pack = normalize(raw, topic, S.goal);
      S.packs.unshift(pack);
      save();
      setProgress(100, "拆解完成！");

      const result = document.getElementById("gen-result");
      if (result) {
        result.innerHTML = '<div class="gen-done">' + ICONS.check
          + '<div><b>「' + esc(pack.title) + '」已拆成 ' + pack.modules.length + ' 个学习模块</b>'
          + '<span>' + gl.label + ' · 由浅入深的学习路线，可在下方打开逐个学习</span></div>'
          + '<button class="btn btn-primary" data-open="' + esc(pack.id) + '">查看路线 ' + ICONS.arrow + "</button></div>";
      }
      const lib = document.querySelector(".gen-lib");
      if (lib) {
        const wrap = document.createElement("div");
        wrap.innerHTML = '<section class="gen-lib">' + homeLibInner() + "</section>";
        lib.replaceWith(wrap.firstElementChild);
      }
      const cnt = document.querySelector(".gen-count");
      if (cnt) cnt.textContent = S.packs.length;
      toast("学习路线已生成并保存");
    } catch (e) {
      const msg = String(e && e.message || e);
      const result = document.getElementById("gen-result");
      if (result) {
        result.innerHTML = '<div class="gen-fail">' + ICONS.x
          + '<div><b>生成失败</b><span>' + esc(msg) + "</span></div>"
          + '<button class="btn" id="gen-retry">重试</button></div>';
      }
      toast("生成失败：" + msg);
    } finally {
      clearInterval(tick);
      S.busy = false;
      S.abort = null;
      if (go) { go.disabled = false; go.innerHTML = ICONS.spark + " 拆解并生成学习路线"; }
      const prog = document.getElementById("gen-progress");
      if (prog) setTimeout(() => { prog.hidden = true; }, 900);
    }
  }

  function homeLibInner() {
    const list = S.packs;
    return '<div class="sec-title">我的学习路线 <span class="gen-count">' + list.length + "</span></div>"
      + (list.length
          ? '<div class="gen-grid">' + list.map(packCardHTML).join("") + "</div>"
          : '<div class="gen-empty">' + ICONS.doc + "<p>还没有生成过学习路线。在上面输入一个想学的内容，点「拆解并生成学习路线」试试。</p></div>");
  }

  /* ---------------- 导出 ---------------- */

  function exportMD(p) {
    const lines = ["# " + (p.title || p.topic), "", "> " + (p.desc || ""), "",
      "原始主题：" + p.topic + "　|　生成时间：" + fmt(p.created), "",
      "## 学习路线总览", ""];
    (p.modules || []).forEach((m, i) => {
      lines.push((i + 1) + ". **" + m.title + "**〔" + (m.level || "入门") + "〕" + (m.goal || ""));
    });
    lines.push("", "---", "");
    (p.modules || []).forEach((m, i) => {
      lines.push("## 模块 " + (i + 1) + "：" + m.title, "");
      if (m.goal) lines.push("**学完目标**：" + m.goal, "");
      if (m.reason) lines.push("**为什么学**：" + m.reason, "");
      lines.push("### 知识点", "");
      (m.items || []).forEach((it, j) => {
        lines.push("#### " + (j + 1) + ". " + it.title);
        lines.push("", stripTags(it.body), "");
        if (it.code) lines.push("```", it.code, "```", "");
        (it.points || []).forEach((pt) => lines.push("- " + stripTags(pt)));
        lines.push("");
      });
      if ((m.terms || []).length) {
        lines.push("### 关键术语", "");
        m.terms.forEach((t) => lines.push("- **" + t.en + "（" + t.cn + "）**：" + t.desc));
        lines.push("");
      }
      if ((m.quiz || []).length) {
        lines.push("### 随堂小测", "");
        m.quiz.forEach((q, j) => lines.push((j + 1) + ". " + q.q + "　**" + (q.answer ? "正确" : "错误") + "**\n   - " + q.why));
        lines.push("");
      }
      lines.push("---", "");
    });
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (p.title || p.topic).replace(/[\\/:*?"<>|]/g, "_") + ".md";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast("已导出 Markdown");
  }

  function stripTags(s) {
    return String(s || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/\n{3,}/g, "\n\n").trim();
  }

  function fmt(ts) {
    const d = new Date(ts || Date.now());
    return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  /* ---------------- 事件 ---------------- */

  function mount(root) {
    load();
    /* 幂等：先移除旧监听器，避免 rerender 后重复绑定 */
    if (root._genClick) root.removeEventListener("click", root._genClick);
    if (root._genInput) root.removeEventListener("input", root._genInput);
    root._genClick = (e) => {
      const sample = e.target.closest("[data-sample]");
      if (sample) {
        const ta = document.getElementById("gen-topic");
        if (ta) { ta.value = sample.dataset.sample; ta.focus(); }
        return;
      }
      const goal = e.target.closest("[data-goal]");
      if (goal) {
        S.goal = goal.dataset.goal;
        root.querySelectorAll("[data-goal]").forEach((b) => b.classList.toggle("active", b.dataset.goal === S.goal));
        return;
      }
      if (e.target.closest("#gen-go")) {
        const ta = document.getElementById("gen-topic");
        const topic = ta ? ta.value.trim() : "";
        if (!topic) { toast("先输入你想学习的内容"); if (ta) ta.focus(); return; }
        generate(topic);
        return;
      }
      if (e.target.closest("#gen-retry")) {
        const ta = document.getElementById("gen-topic");
        generate(ta ? ta.value.trim() : "");
        return;
      }
      const del = e.target.closest("[data-del]");
      if (del) {
        e.stopPropagation();
        const id = del.dataset.del;
        if (confirm("确定删除这条学习路线？删除后无法恢复。")) {
          S.packs = S.packs.filter((p) => p.id !== id);
          save();
          window.App.rerender();
          toast("已删除");
        }
        return;
      }
      const open = e.target.closest("[data-open]");
      if (open) { S.openPack = open.dataset.open; S.openMod = null; window.App.rerender(); return; }
      const mod = e.target.closest("[data-mod]");
      if (mod) { S.openMod = Number(mod.dataset.mod); window.App.rerender(); return; }
      const goto = e.target.closest("[data-modgoto]");
      if (goto) { S.openMod = Number(goto.dataset.modgoto); window.App.rerender(); return; }
      if (e.target.closest("#gen-mod-back")) { S.openMod = null; window.App.rerender(); return; }
      if (e.target.closest("#gen-back")) { S.openPack = null; S.openMod = null; window.App.rerender(); return; }
      if (e.target.closest("#gen-export")) {
        const p = curPack(); if (p) exportMD(p); return;
      }
      if (e.target.closest("#gen-regen")) {
        const p = curPack();
        if (p) {
          S.openPack = null; S.openMod = null; S.goal = p.goal || "system";
          window.App.rerender();
          const ta = document.getElementById("gen-topic");
          if (ta) { ta.value = p.topic; ta.focus(); }
          toast("已填入原主题与学习目标，可修改后重新拆解");
        }
        return;
      }
      if (e.target.closest("#gen-del2")) {
        const p = curPack();
        if (p && confirm("确定删除「" + (p.title || p.topic) + "」？")) {
          S.packs = S.packs.filter((x) => x.id !== p.id);
          save();
          S.openPack = null; S.openMod = null;
          window.App.rerender();
          toast("已删除");
        }
        return;
      }
      if (e.target.closest("#gen-mod-done") || e.target.closest("#gen-finish")) {
        const p = curPack();
        const m = p && (p.modules || [])[S.openMod];
        if (m) {
          m._done = !isDone(m) ? true : false;
          save();
          if (e.target.closest("#gen-finish")) { S.openMod = null; }
          window.App.rerender();
          toast(m._done ? "模块已标记学完" : "已取消完成标记");
        }
        return;
      }
      /* 小测作答 */
      const qbtn = e.target.closest("[data-pick]");
      if (qbtn) {
        const qwrap = qbtn.closest("[data-q]");
        const p = curPack();
        const m = p && (p.modules || [])[S.openMod];
        if (!qwrap || !m) return;
        const idx = Number(qwrap.dataset.q);
        const q = (m.quiz || [])[idx];
        if (!q || q._answered) return;
        q._answered = true;
        q._picked = qbtn.dataset.pick === "1";
        save();
        window.App.rerender();
        return;
      }
    };
    root.addEventListener("click", root._genClick);

    root._genInput = (e) => {
      if (e.target && e.target.id === "gen-topic") root._genDraft = e.target.value;
    };
    root.addEventListener("input", root._genInput);
  }

  window.Gen = { view, mount };
})();
