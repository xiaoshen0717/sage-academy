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
    ["点灯", "GPIO 点灯 LED WritePin 输出"],
    ["按键", "key 按键 消抖 扫描 轮询"],
    ["消抖", "按键 消抖 debounce 10ms"],
    ["中断", "EXTI NVIC 中断 IRQ 优先级"],
    ["定时器", "TIM timer 定时器 计时 更新"],
    ["定时中断", "定时 中断 TIM_Base_Start_IT 周期"],
    ["PWM", "PWM 占空比 呼吸灯 调速 CCR"],
    ["呼吸灯", "PWM 呼吸灯 占空比 渐变"],
    ["串口", "UART USART 串口 发送 接收 printf"],
    ["printf", "printf 重定向 fputc 串口打印"],
    ["接收", "接收 RX 中断 接收数据 UART"],
    ["ADC", "ADC 采样 电压 模拟 电位器"],
    ["DAC", "DAC 输出 波形 模拟"],
    ["I2C", "I2C EEPROM OLED 传感器 总线"],
    ["OLED", "OLED 显示 屏幕 I2C SPI"],
    ["SPI", "SPI Flash 屏幕 高速"],
    ["传感器", "DHT11 温度 传感器 采集"],
    ["EEPROM", "EEPROM I2C 存储 掉电"],
    ["看门狗", "IWDG WWDG 看门狗 喂狗 复位"],
    ["低功耗", "睡眠 STOP STANDBY 低功耗 省电"],
    ["时钟", "RCC 时钟 使能 HSE PLL 频率"],
    ["延时", "delay 延时 HAL_Delay 软件延时"],
    ["精确延时", "定时器 延时 精确 SysTick"],
    ["GPIO", "GPIO 引脚 输出 输入 模式 推挽"],
    ["上下拉", "上拉 下拉 Pull 模式"],
    ["推挽", "推挽 开漏 输出模式"],
    ["读引脚", "读 输入 电平 IDR ReadPin"],
    ["位操作", "位运算 置位 清零 翻转 掩码 移位"],
    ["寄存器", "寄存器 ODR BSRR 直接操作"],
    ["51", "51 sfr sbit reg52 Keil 传统"],
    ["数码管", "数码管 段码 显示 扫描"],
    ["LED", "LED 灯 闪灯 点灯"],
    ["蜂鸣器", "蜂鸣器 有源 无源 beep"],
    ["继电器", "继电器 驱动 三极管"],
    ["步进电机", "步进 电机 驱动 相序"],
    ["舵机", "舵机 PWM 50Hz 角度"],
    ["状态机", "状态机 switch 状态 菜单"],
    ["菜单", "菜单 状态机 按键 界面"],
    ["宏", "define 宏 宏定义 引脚"],
    ["结构体", "struct 结构体 句柄 初始化"],
    ["volatile", "volatile 共享 中断变量"],
    ["数组", "array 数组 查表 段码表"],
    ["字符串", "字符串 char 格式化"],
    ["工程", "模块化 头文件 编译 Keil 工程"],
    ["bootloader", "IAP bootloader 升级 OTA"],
    ["矩阵键盘", "矩阵 键盘 扫描 行列"],
    ["外部中断", "EXTI 外部中断 按键 触发"],
    ["串口中断", "串口 中断 接收 RXNE"],
    ["输入捕获", "输入捕获 频率 测量 脉宽"],
    ["RTC", "RTC 时钟 日历 时间"],
    ["DMA", "DMA 搬运 高速 ADC"],
    ["复位", "复位 重启 原因 排查"]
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
