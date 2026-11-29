/* ==========================================================
   Snippets：操作技巧（独立模块 #/snippets）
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
    ["阵列", "线性阵列 圆周阵列 实例 间距 均布"],
    ["圆周阵列", "圆周 阵列 轴 法兰孔 等间距"],
    ["镜向", "镜像 对称 镜向实体 融合"],
    ["对称", "对称 镜向 中心线 动态镜向"],
    ["拉伸", "拉伸凸台 拉伸切除 深度 终止条件"],
    ["切除", "拉伸切除 打孔 贯穿 开槽"],
    ["打孔", "孔 拉伸切除 贯穿 异型孔向导"],
    ["沉头孔", "异型孔向导 柱形沉头 螺纹孔 标准"],
    ["螺纹孔", "异型孔向导 螺纹 底孔"],
    ["旋转", "旋转凸台 回转体 轴 中心线"],
    ["轴类", "旋转 轴 法兰 盘类"],
    ["扫描", "扫描 轮廓 路径 弹簧 弯管"],
    ["弹簧", "螺旋线 扫描 螺距 圈数"],
    ["弯管", "扫描 管路 路径 3D草图"],
    ["放样", "放样 截面 引导线 过渡 漏斗"],
    ["漏斗", "放样 截面 过渡"],
    ["抽壳", "抽壳 壁厚 移除面 空壳"],
    ["薄壁", "抽壳 薄壁特征 壁厚"],
    ["筋", "加强肋 筋 厚度 方向"],
    ["圆角", "圆角 半径 过渡 边线"],
    ["倒角", "倒角 C1 斜面"],
    ["拔模", "拔模 中性面 斜度 脱模"],
    ["基准面", "参考几何体 偏移 夹角 草图平面"],
    ["基准轴", "轴线 圆柱面 阵列轴"],
    ["完全定义", "欠定义 过定义 几何关系 尺寸"],
    ["欠定义", "蓝色 自由度 完全定义"],
    ["过定义", "红色 冲突 删除约束"],
    ["几何关系", "水平 竖直 相切 同心 对称 相等"],
    ["相切", "相切 关系 圆弧"],
    ["对称关系", "对称 中心线 关系"],
    ["中心线", "旋转轴 构造线 点划线"],
    ["转换实体", "转换实体引用 借边 投影"],
    ["等距", "等距实体 偏移轮廓"],
    ["装配", "配合 插入零部件 固定 自底向上"],
    ["配合", "重合 同轴心 距离 角度 自由度"],
    ["螺栓", "同轴心 重合 装配"],
    ["滑块", "宽度配合 槽 居中"],
    ["干涉", "干涉检查 穿模 碰撞"],
    ["爆炸", "爆炸视图 步骤 装配示意图"],
    ["工程图", "三视图 模型视图 投影视图 出图"],
    ["剖视图", "剖面 剖切线 内部结构"],
    ["局部视图", "局部放大 比例"],
    ["标注", "模型项目 智能尺寸 尺寸导入"],
    ["尺寸标注", "智能尺寸 直径 半径 公差"],
    ["BOM", "材料明细表 零件序号 自定义属性"],
    ["明细表", "BOM 表格 装配图"],
    ["钣金", "基体法兰 边线法兰 折弯 展开"],
    ["法兰", "基体法兰 边线法兰 钣金"],
    ["折弯", "绘制折弯 折弯半径 K因子"],
    ["展开", "展开图 下料 K因子 中性层"],
    ["曲面", "缝合 剪裁 加厚 放样曲面"],
    ["缝合", "缝合曲面 加厚 曲面成体"],
    ["配置", "配置 设计表 系列 规格"],
    ["系列零件", "设计表 配置 Excel 批量"],
    ["方程式", "全局变量 联动 参数化"],
    ["全局变量", "方程式 联动 引用"],
    ["质量", "质量属性 体积 重心 材料"],
    ["质量属性", "体积 质量 重心 惯性"],
    ["材料", "密度 质量属性 指定材料"],
    ["快捷键", "Ctrl+8 正视于 S键 视图"],
    ["单位", "MMGS 英寸 模板 文档属性"],
    ["单位错了", "MMGS IPS 模板 英制"],
    ["备份", "自动恢复 崩溃 保存"],
    ["发文件", "Pack and Go 打包 引用"],
    ["考证", "CSWA CSWP 考试 时间分配"],
    ["考试", "CSWA 单位 质量属性"],
    ["回退", "回退棒 设计树 历史"],
    ["设计树", "FeatureManager 父子关系 顺序"],
    ["图片", "草图图片 描图 透明度"]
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
      + (window.Illus
        ? '<div class="snip-fig">' + window.Illus.svg(window.Illus.pick(s, "snippet")) + "</div>"
        : "")
      + window.U.codeBlock(s.code, { name: "操作要点" })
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
      + '<h1 class="page-title">操作技巧</h1>'
      + '<p class="page-sub">' + SNIPPETS.length + " 段常用代码，拿来就能用。支持用中文说你要做什么——"
      + "「点灯」「按键消抖」「串口打印」「PWM 呼吸灯」都能直接搜到，搜不到还可以让 AI 按意思再找一遍。</p>"
      + '<div class="snip-search">' + ICONS.search
      + '<input id="snip-kw" type="text" value="' + esc(state.kw) + '" autocomplete="off" spellcheck="false" '
      + 'placeholder="用中文说你要做什么：点灯 / 按键消抖 / 串口打印 / PWM 呼吸灯"></div>'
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
      aiBox = '<div class="snip-aibox err">AI 也没找到合适的片段，换个说法再试试，比如「定时中断」「ADC 采样」。</div>';
    }

    const grid = list.length
      ? '<div class="snip-grid">' + list.map((s) => cardHTML(s, { explain: true })).join("") + "</div>"
      : '<div class="empty"><div class="ico">' + ICONS.search + "</div><h3>没找到匹配的片段</h3>"
      + "<p>换个更短的说法试试，比如「中断」「串口」；或者让 AI 按你的描述找。</p>"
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
          content: "你是操作技巧检索助手。用户用中文描述想做的事，你要从给定目录中挑出最匹配的 3-5 条，"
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
        location.hash = "#/commands";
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
        + "<b>操作技巧</b>"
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
