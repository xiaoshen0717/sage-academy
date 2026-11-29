/* ==========================================================
   Snippets：代码片段（独立模块 #/snippets）
   - 分类筛选 + 中文意图搜索（「把列表去重」「读取文件」都能找到）
   - 搜不到时可以让 AI 按意思再找一遍
   - 练习页仍保留抽屉形态 openDrawer
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS, toast } = window.U;

  const state = {
    cat: "全部",
    kw: "",
    aiPicks: null,     /* AI 找到的片段 */
    aiBusy: false,
    aiErr: "",
    aiNote: ""
  };

  /* ---------------- 中文意图 → 关键词 ---------------- */
  const STOP = ["怎么", "如何", "怎样", "我想", "我要", "帮我", "请问", "请问一下", "代码", "写法", "写一个",
    "写段", "实现", "一个", "一下", "可以", "需要", "有没有", "什么", "哪些", "以及", "或者", "就是",
    "应该", "使用", "进行", "这个", "那个", "我要写", "我想要", "怎么用", "如何用"];

  const SYN = [
    ["排序", "qsort 排序 sort 冒泡 选择 插入"],
    ["冒泡", "bubble 冒泡 排序"],
    ["查找", "查找 search 二分 binary 顺序查找"],
    ["二分", "binary 二分 查找"],
    ["数组", "array 数组 下标 遍历"],
    ["二维数组", "二维 矩阵 matrix 数组"],
    ["遍历", "for 遍历 循环 数组"],
    ["求和", "sum 求和 累计 合计"],
    ["平均", "average 平均 均值"],
    ["最大最小", "max min 最大 最小 最值"],
    ["统计", "count 统计 计数 频次"],
    ["交换", "swap 交换 临时变量"],
    ["反转", "reverse 反转 倒序"],
    ["去重", "去重 unique 重复"],
    ["指针", "pointer 指针 地址 解引用"],
    ["地址", "address 地址 取地址 &"],
    ["动态内存", "malloc calloc realloc free 动态 堆 内存"],
    ["内存", "malloc free memory 内存 拷贝 memset memcpy"],
    ["字符串", "char string 字符串 字符数组"],
    ["长度", "strlen 长度 字符数"],
    ["复制", "strcpy strncpy memcpy 复制 拷贝"],
    ["拼接", "strcat strncat sprintf 拼接 连接"],
    ["比较", "strcmp strncmp 比较 相等"],
    ["拆分", "strtok split 分割 拆分"],
    ["转换", "atoi atof sprintf 转换 字符串转数字"],
    ["大小写", "toupper tolower 大小写"],
    ["结构体", "struct 结构体 成员"],
    ["链表", "linked list 链表 节点"],
    ["枚举", "enum 枚举"],
    ["联合体", "union 联合体"],
    ["类型别名", "typedef 别名 类型"],
    ["宏", "define 宏 宏定义"],
    ["条件编译", "ifdef ifndef 条件编译 头文件保护"],
    ["位运算", "位运算 移位 与 或 异或 掩码"],
    ["置位", "置位 清零 翻转 bit 位"],
    ["文件", "file fopen fclose 文件 读写"],
    ["读取文件", "fopen fgets fread 读文件"],
    ["写文件", "fopen fputs fprintf fwrite 写文件"],
    ["输入", "scanf fgets 输入 键盘"],
    ["输出", "printf puts 输出 打印"],
    ["格式化", "printf 格式 保留小数 对齐 宽度"],
    ["随机", "rand srand 随机 随机数"],
    ["时间", "time clock 时间 日期 计时"],
    ["计时", "clock 计时 耗时 性能"],
    ["数学", "math sqrt pow abs 数学 开方"],
    ["递归", "recursion 递归"],
    ["循环", "for while 循环 重复"],
    ["分支", "if else switch 分支 判断"],
    ["菜单", "menu switch 菜单"],
    ["函数指针", "函数指针 callback 回调"],
    ["参数", "argc argv 命令行 参数"],
    ["缓冲区", "buffer 缓冲 清空 fflush"],
    ["错误处理", "errno perror 错误 异常"],
    ["断言", "assert 断言 调试"],
    ["编译", "gcc 编译 链接 头文件"],
    ["进制", "十六进制 二进制 进制 转换"],
    ["素数", "prime 素数 质数"],
    ["阶乘", "factorial 阶乘"],
    ["斐波那契", "fibonacci 斐波那契"],
    ["矩阵", "matrix 矩阵 二维数组"],
    ["状态机", "state machine 状态机"],
    ["延时", "delay sleep 延时 等待"],
    ["清屏", "清屏 clear screen"],
    ["字符串数组", "字符串数组 多个字符串"],
    ["指针数组", "指针数组 argv"],
    ["二级指针", "二级指针 **"],
    ["const", "const 常量 只读"],
    ["static", "static 静态 局部 全局"]
  ];

  /* 查询 → 关键词集合 */
  function expand(q) {
    const raw = String(q || "").toLowerCase().trim();
    if (!raw) return { raw: "", terms: [] };
    let s = raw;
    STOP.slice().sort((a, b) => b.length - a.length).forEach((w) => { s = s.split(w).join(" "); });

    const terms = new Set();
    if (raw.length >= 2) terms.add(raw);
    s.split(/[\s,，。;；、/|+()（）]+/).filter(Boolean).forEach((t) => terms.add(t));

    SYN.forEach(([k, v]) => {
      const hit = raw.indexOf(k) >= 0 || (raw.length >= 2 && k.indexOf(raw) >= 0);
      if (hit) v.split(/\s+/).forEach((t) => terms.add(t.toLowerCase()));
    });

    return { raw: raw, terms: Array.from(terms).filter((t) => t && STOP.indexOf(t) < 0) };
  }

  function scoreOf(s, q) {
    const title = String(s.title || "").toLowerCase();
    const desc = String(s.desc || "").toLowerCase();
    const cat = String(s.cat || "").toLowerCase();
    const tip = String(s.tip || "").toLowerCase();
    const code = String(s.code || "").toLowerCase();
    const raw = q.raw;
    let score = 0;

    if (raw) {
      if (title === raw) score += 260;
      else if (title.indexOf(raw) >= 0) score += 90;
      if (desc.indexOf(raw) >= 0) score += 45;
      if (cat.indexOf(raw) >= 0) score += 30;
    }
    q.terms.forEach((t) => {
      if (!t) return;
      if (title.indexOf(t) >= 0) score += 28;
      if (cat.indexOf(t) >= 0) score += 15;
      if (desc.indexOf(t) >= 0) score += 11;
      if (tip.indexOf(t) >= 0) score += 7;
      if (code.indexOf(t) >= 0) score += 5;
    });
    return score;
  }

  function filtered(cat, kw) {
    const c = cat || "全部";
    const base = SNIPPETS.filter((s) => c === "全部" || s.cat === c);
    const k = String(kw || "").trim();
    if (!k) return base;
    const q = expand(k);
    const scored = base
      .map((s) => ({ s: s, sc: scoreOf(s, q) }))
      .filter((x) => x.sc > 0)
      .sort((a, b) => b.sc - a.sc || a.s.title.localeCompare(b.s.title, "zh"));
    if (!scored.length) return [];
    /* 只保留与最佳结果同量级的，避免一个泛词带出半个库 */
    const floor = Math.max(18, scored[0].sc * 0.5);
    return scored.filter((x) => x.sc >= floor).slice(0, 12).map((x) => x.s);
  }

  function cats() {
    return ["全部"].concat(Array.from(new Set(SNIPPETS.map((s) => s.cat))));
  }

  function cardHTML(s, opts) {
    const o = opts || {};
    return '<div class="snip' + (o.compact ? " compact" : "") + '">'
      + '<div class="snip-head">'
      + "<b>" + esc(s.title) + "</b>"
      + '<span class="snip-cat">' + esc(s.cat) + "</span>"
      + "</div>"
      + '<p class="snip-desc">' + esc(s.desc) + "</p>"
      + window.U.codeBlock(s.code, { name: "snippet.c" })
      + (s.tip ? '<div class="snip-tip"><b>要点</b>' + esc(s.tip) + "</div>" : "")
      + ((o.insert || o.explain)
        ? '<div class="snip-actions">'
        + (o.explain ? '<button class="btn btn-sm" data-snip-explain="' + esc(s.title) + '">' + ICONS.doc + " 解释这段代码</button>" : "")
        + (o.insert ? '<button class="btn btn-sm" data-snip-insert="' + esc(s.title) + '">插入到编辑器</button>' : "")
        + "</div>"
        : "")
      + "</div>";
  }

  /* ---------------- 页面 ---------------- */

  function view() {
    return '<div class="page">'
      + '<h1 class="page-title">代码片段</h1>'
      + '<p class="page-sub">' + SNIPPETS.length + " 段常用代码，拿来就能用。支持用中文说你要做什么——"
      + "「数组排序」「读取文件」「字符串拼接」「结构体排序」都能直接搜到，搜不到还可以让 AI 按意思再找一遍。</p>"
      + '<div class="snip-search">' + ICONS.search
      + '<input id="snip-kw" type="text" value="' + esc(state.kw) + '" autocomplete="off" spellcheck="false" '
      + 'placeholder="用中文说你要做什么：数组排序 / 读取文件 / 字符串拼接 / 保留两位小数"></div>'
      + '<div class="filter-row">'
      + cats().map((c) => '<button class="fchip ' + (c === state.cat ? "active" : "") + '" data-scat="' + esc(c) + '">' + esc(c) + "</button>").join("")
      + "</div>"
      + '<div id="snip-result">' + resultHTML() + "</div>"
      + "</div>";
  }

  function resultHTML() {
    const list = filtered(state.cat, state.kw);
    const kw = state.kw.trim();

    const head = '<div class="snip-countbar">'
      + '<span class="snip-count">共 ' + list.length + " 个片段"
      + (kw ? " · 关键词「" + esc(kw) + "」" : "") + "</span>"
      + (kw ? '<button class="btn btn-sm btn-ghost" id="snip-ai-find">' + ICONS.ai + (state.aiBusy ? " 匹配中…" : " 让 AI 按意思找") + "</button>" : "")
      + "</div>";

    let aiBox = "";
    if (state.aiErr) {
      aiBox = '<div class="snip-aibox err">' + esc(state.aiErr) + "</div>";
    } else if (state.aiPicks && state.aiPicks.length) {
      aiBox = '<div class="snip-aibox">'
        + '<div class="sa-head">' + ICONS.ai + "<b>AI 按意思找到了这些</b>"
        + '<button class="icon-btn" id="snip-ai-clear" title="收起">' + ICONS.x + "</button></div>"
        + (state.aiNote ? '<div class="sa-note">' + esc(state.aiNote) + "</div>" : "")
        + '<div class="snip-grid">' + state.aiPicks.map((s) => cardHTML(s, { explain: true })).join("") + "</div>"
        + "</div>";
    } else if (state.aiPicks && !state.aiPicks.length) {
      aiBox = '<div class="snip-aibox err">AI 也没找到合适的片段，换个说法再试试，比如「结构体排序」「文件读写」。</div>';
    }

    const grid = list.length
      ? '<div class="snip-grid">' + list.map((s) => cardHTML(s, { explain: true })).join("") + "</div>"
      : '<div class="empty"><div class="ico">' + ICONS.search + "</div><h3>没找到匹配的片段</h3>"
      + "<p>换个更短的说法试试，比如「排序」「读文件」；或者让 AI 按你的描述找。</p>"
      + (kw ? '<button class="btn btn-primary" data-ai-find>' + ICONS.ai + " 让 AI 帮我找</button>" : "")
      + "</div>";

    return head + aiBox + grid;
  }

  /* ---------------- AI 按意思找 ---------------- */

  async function aiFind() {
    const kw = state.kw.trim();
    if (!kw || state.aiBusy) return;
    if (!window.AI.available()) { toast("还没配置 AI，请在右上角设置里填 Key", "bad"); return; }

    state.aiBusy = true;
    state.aiErr = "";
    state.aiPicks = null;
    state.aiNote = "";
    repaint();

    const catalog = SNIPPETS.map((s, i) => (i + 1) + ". " + s.title + " — " + s.desc).join("\n");
    try {
      const text = await window.AI.chat([
        {
          role: "system",
          content: "你是代码片段检索助手。用户用中文描述想做的事，你要从给定目录中挑出最匹配的 3-5 条，"
            + "只输出编号，用英文逗号分隔，例如：3,12,27。不要输出解释、不要输出其它任何内容。"
        },
        { role: "user", content: "目录：\n" + catalog + "\n\n用户需求：" + kw + "\n\n只输出编号。" }
      ], null, { temperature: 0.1, maxTokens: 40 });

      const ids = (String(text).match(/\d+/g) || [])
        .map((n) => Number(n))
        .filter((n) => n >= 1 && n <= SNIPPETS.length);
      const uniq = Array.from(new Set(ids)).slice(0, 5);
      state.aiPicks = uniq.map((n) => SNIPPETS[n - 1]);
      state.aiNote = "按「" + kw + "」理解，AI 从 " + SNIPPETS.length + " 个片段里挑了 " + state.aiPicks.length + " 个";
    } catch (e) {
      state.aiErr = "AI 匹配失败：" + (e.message || "未知错误");
      state.aiPicks = null;
    } finally {
      state.aiBusy = false;
      repaint();
    }
  }

  function repaint() {
    const host = document.getElementById("snip-result");
    if (!host) return;
    host.innerHTML = resultHTML();
  }

  /* ---------------- 挂载 ---------------- */

  let deb = null;

  function mount(root) {
    if (root._snipClick) root.removeEventListener("click", root._snipClick);
    if (root._snipInput) root.removeEventListener("input", root._snipInput);

    const onClick = (e) => {
      const chip = e.target.closest("[data-scat]");
      if (chip) {
        state.cat = chip.dataset.scat;
        window.App.rerender();
        return;
      }
      if (e.target.closest("#snip-ai-find") || e.target.closest("[data-ai-find]")) { aiFind(); return; }
      if (e.target.closest("#snip-ai-clear")) {
        state.aiPicks = null;
        state.aiErr = "";
        repaint();
        return;
      }
      const ex = e.target.closest("[data-snip-explain]");
      if (ex) {
        const s = SNIPPETS.find((x) => x.title === ex.dataset.snipExplain);
        if (s) window.Explain.openWith(s.code, s.title);
      }
    };

    const onInput = (e) => {
      if (e.target.id !== "snip-kw") return;
      state.kw = e.target.value;
      state.aiPicks = null;
      state.aiErr = "";
      if (!deb) deb = window.U.debounce(repaint, 200);
      deb();
    };

    root._snipClick = onClick;
    root._snipInput = onInput;
    root.addEventListener("click", onClick);
    root.addEventListener("input", onInput);
  }

  /* ---------------- 练习页抽屉 ---------------- */

  function openDrawer(onInsert) {
    let el = document.getElementById("snip-drawer");
    if (!el) {
      el = document.createElement("div");
      el.id = "snip-drawer";
      el.className = "snip-drawer";
      document.body.appendChild(el);
    }
    const local = { cat: "全部", kw: "" };

    function body() {
      const list = filtered(local.cat, local.kw);
      return '<div class="snip-dk-head">'
        + "<b>代码片段</b>"
        + '<span class="snip-count">' + list.length + " 个</span>"
        + '<button class="icon-btn" data-snip-close>' + ICONS.x + "</button></div>"
        + '<div class="snip-dk-search">' + ICONS.search
        + '<input id="snip-dk-kw" type="text" placeholder="用中文说你要做什么：去重 / 读文件 / 排序…" value="' + esc(local.kw) + '" autocomplete="off"></div>'
        + '<div class="snip-dk-cats">'
        + cats().map((c) => '<button class="fchip ' + (c === local.cat ? "active" : "") + '" data-dcat="' + esc(c) + '">' + esc(c) + "</button>").join("")
        + "</div>"
        + '<div class="snip-dk-list">'
        + (list.length ? list.map((s) => cardHTML(s, { compact: true, insert: !!onInsert })).join("")
          : '<div class="snip-empty">没有匹配的片段，换个说法试试；想听解释就点右侧的「代码释义」小球。</div>')
        + "</div>";
    }

    el.innerHTML = '<div class="snip-mask" data-snip-close></div><aside class="snip-panel">' + body() + "</aside>";
    el.classList.add("show");

    el.onclick = (e) => {
      if (e.target.closest("[data-snip-close]")) { closeDrawer(); return; }
      const c = e.target.closest("[data-dcat]");
      if (c) {
        local.cat = c.dataset.dcat;
        el.querySelector(".snip-panel").innerHTML = body();
        return;
      }
      const ins = e.target.closest("[data-snip-insert]");
      if (ins) {
        const s = SNIPPETS.find((x) => x.title === ins.dataset.snipInsert);
        if (s && onInsert) {
          onInsert(s.code);
          closeDrawer();
          toast("已插入编辑器", "ok");
        }
      }
    };

    el.oninput = (e) => {
      if (e.target.id !== "snip-dk-kw") return;
      local.kw = e.target.value;
      const panel = el.querySelector(".snip-panel");
      const pos = e.target.selectionStart;
      panel.innerHTML = body();
      const nu = panel.querySelector("#snip-dk-kw");
      if (nu) { nu.focus(); nu.setSelectionRange(pos, pos); }
    };
  }

  function closeDrawer() {
    const el = document.getElementById("snip-drawer");
    if (el) el.classList.remove("show");
  }

  window.Snippets = {
    view, mount, openDrawer, closeDrawer, filtered, cardHTML,
    get state() { return state; },
    total: () => SNIPPETS.length
  };
})();
