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
    ["排序", "sort sorted key reverse 排序"],
    ["去重", "set 集合 unique 去重"],
    ["随机", "random choice shuffle randint sample 随机"],
    ["读取文件", "open read 文件 读取"],
    ["写文件", "open write 文件 写入"],
    ["追加", "open a 追加 write"],
    ["文件", "open 文件 path os 读取 写入"],
    ["目录", "os listdir glob 目录 文件夹 遍历"],
    ["路径", "path os.path Path 路径 后缀"],
    ["时间", "datetime time 时间 日期 格式化"],
    ["日期", "datetime date 日期 时间"],
    ["时间戳", "time timestamp 时间戳 datetime"],
    ["计时", "time perf_counter 计时 耗时"],
    ["正则", "re regex 正则 匹配 替换"],
    ["json", "json dumps loads 序列化"],
    ["字典", "dict 字典 键值 items get"],
    ["列表", "list 列表 append 元素"],
    ["元组", "tuple 元组"],
    ["集合", "set 集合 交并差"],
    ["字符串", "str 字符串"],
    ["拼接", "join 拼接 合并"],
    ["拆分", "split 拆分 分割"],
    ["替换", "replace 替换"],
    ["大小写", "lower upper title capitalize 大小写"],
    ["格式化", "f-string format 格式化 保留小数 对齐"],
    ["取整", "round int 四舍五入 取整"],
    ["循环", "for while 循环 遍历"],
    ["遍历", "for enumerate 遍历 迭代"],
    ["计数", "count Counter 计数 统计 频率"],
    ["求和", "sum 求和 合计"],
    ["平均", "sum len 平均 均值"],
    ["最大最小", "max min 最大 最小"],
    ["分组", "groupby defaultdict 分组"],
    ["异常", "try except raise 异常 错误 捕获"],
    ["断言", "assert 断言"],
    ["类", "class self 类 对象 属性"],
    ["继承", "class super 继承"],
    ["装饰器", "decorator wraps 装饰器"],
    ["生成器", "yield generator 生成器"],
    ["迭代器", "iter next 迭代器"],
    ["推导式", "comprehension 推导式 列表推导"],
    ["lambda", "lambda 匿名函数 一行函数"],
    ["map", "map filter zip 映射 过滤"],
    ["输入", "input 输入 键盘"],
    ["输出", "print 输出 打印"],
    ["打印", "print 打印 输出"],
    ["类型", "type isinstance 类型 判断"],
    ["拷贝", "copy deepcopy 拷贝 复制 深浅"],
    ["闭包", "closure nonlocal 闭包"],
    ["上下文", "with context 上下文 自动关闭"],
    ["并发", "threading asyncio 并发 线程 协程"],
    ["线程", "threading 线程 Lock"],
    ["异步", "async await asyncio 异步 协程"],
    ["性能", "timeit perf_counter 性能 耗时"],
    ["缓存", "lru_cache cache 缓存"],
    ["命令行", "argparse sys.argv 命令行 参数"],
    ["编码", "encode decode utf-8 编码"],
    ["网络", "requests urllib http 网络 请求"],
    ["爬", "requests http 网页 爬虫"],
    ["csv", "csv 表格 读写"],
    ["excel", "openpyxl pandas excel 表格"],
    ["日志", "logging 日志 记录"],
    ["调试", "breakpoint pdb 调试"],
    ["环境变量", "environ 环境变量 os"],
    ["解包", "unpack * ** 解包"],
    ["切片", "slice 切片 步长"],
    ["枚举", "enumerate 枚举 序号"],
    ["索引", "index 索引 下标"],
    ["合并字典", "update 合并 字典 |"],
    ["合并", "update merge 合并 join 拼接"],
    ["转换", "int str float 转换 类型转换"],
    ["反转", "reversed [::-1] 反转 倒序"],
    ["进度条", "tqdm 进度条"],
    ["文件夹", "os glob 目录 遍历"],
    ["清空", "clear 清空 删除"],
    ["删除", "del remove pop 删除"],
    ["复制", "copy 复制 拷贝"],
    ["交换", "swap 交换 变量"],
    ["保留小数", "round format 小数 位数"],
    ["千分位", "format , 千分位 逗号"],
    ["百分比", "format % 百分比"]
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
      + window.U.codeBlock(s.code, { name: "snippet.py" })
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
      + "「把列表去重」「读取文件」「格式化时间」都能直接搜到，搜不到还可以让 AI 按意思再找一遍。</p>"
      + '<div class="snip-search">' + ICONS.search
      + '<input id="snip-kw" type="text" value="' + esc(state.kw) + '" autocomplete="off" spellcheck="false" '
      + 'placeholder="用中文说你要做什么：把列表去重 / 读取文件 / 格式化时间 / 保留两位小数"></div>'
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
      aiBox = '<div class="snip-aibox err">AI 也没找到合适的片段，换个说法再试试，比如「字典取值」「列表排序」。</div>';
    }

    const grid = list.length
      ? '<div class="snip-grid">' + list.map((s) => cardHTML(s, { explain: true })).join("") + "</div>"
      : '<div class="empty"><div class="ico">' + ICONS.search + "</div><h3>没找到匹配的片段</h3>"
      + "<p>换个更短的说法试试，比如「去重」「读文件」；或者让 AI 按你的描述找。</p>"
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
