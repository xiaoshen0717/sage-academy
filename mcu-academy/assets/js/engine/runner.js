/* ==========================================================
   Runner：单片机代码的静态批改引擎
   单片机程序依赖具体芯片与寄存器，无法在浏览器/服务器上真实运行，
   所以改用「结构体检 + 关键点检查」：
   - 结构体检：括号配对、分号、中文标点、HAL 函数名拼写等
   - 关键点检查：每道题给出必须出现 / 必须不出现的代码模式
   ========================================================== */
(function () {
  "use strict";

  const esc = (s) => window.U.esc(s);

  /* 常见 HAL 函数名单，用于拼写体检 */
  const HAL_NAMES = [
    "HAL_Init", "HAL_InitTick", "HAL_Delay", "HAL_GetTick",
    "HAL_GPIO_WritePin", "HAL_GPIO_ReadPin", "HAL_GPIO_TogglePin",
    "HAL_GPIO_EXTI_IRQHandler", "HAL_GPIO_EXTI_Callback",
    "HAL_TIM_Base_Init", "HAL_TIM_Base_Start", "HAL_TIM_Base_Start_IT",
    "HAL_TIM_PWM_Start", "HAL_TIM_PeriodElapsedCallback",
    "HAL_UART_Init", "HAL_UART_Transmit", "HAL_UART_Receive",
    "HAL_UART_Transmit_IT", "HAL_UART_Receive_IT", "HAL_UART_RxCpltCallback",
    "HAL_ADC_Start", "HAL_ADC_Start_IT", "HAL_ADC_PollForConversion",
    "HAL_ADC_GetValue", "HAL_I2C_Mem_Write", "HAL_I2C_Mem_Read",
    "HAL_I2C_Master_Transmit", "HAL_I2C_Master_Receive", "HAL_SPI_Transmit",
    "HAL_SPI_Receive", "HAL_NVIC_SetPriority", "HAL_NVIC_EnableIRQ",
    "HAL_RCC_ClockConfig", "HAL_RCC_GetHCLKFreq", "HAL_ResumeTick"
  ];

  function lint(code) {
    const items = [];

    /* 中文标点（先把注释剥掉，避免误报） */
    const lines = code.split("\n");
    const noComment = lines.map((l) => l.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/, ""));
    noComment.forEach((l, i) => {
      if (/[，；：（）【】“”‘’]/.test(l)) {
        items.push({ line: i + 1, message: "第 " + (i + 1) + " 行出现了中文标点，编译器无法识别", level: "error" });
      }
    });

    /* 括号配对 */
    let bal = 0, par = 0, minBrace = 0;
    const clean = code.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/'(?:[^'\\]|\\.)'/g, "''");
    for (const ch of clean) {
      if (ch === "{") bal++;
      else if (ch === "}") { bal--; if (bal < minBrace) minBrace = bal; }
      else if (ch === "(") par++;
      else if (ch === ")") par--;
    }
    if (minBrace < 0) items.push({ line: 1, message: "出现了多余的右大括号 }", level: "error" });
    else if (bal > 0) items.push({ line: 1, message: "大括号没有配对：还有 " + bal + " 个 { 没有闭合", level: "error" });
    else if (bal < 0) items.push({ line: 1, message: "大括号没有配对：多了 " + (-bal) + " 个 }", level: "error" });
    if (par !== 0) items.push({ line: 1, message: "圆括号没有配对（差 " + Math.abs(par) + " 个）", level: "error" });

    /* 疑似漏分号 */
    const noSemi = [];
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (!t || /^(#|\/\/|\/\*|\*|\})/.test(t)) continue;
      if (/[;,{}]$/.test(t)) continue;
      if (/(if|for|while|switch)\s*\(.*\)\s*$/.test(t)) continue;
      if (/^(else|do)\s*$/.test(t)) continue;
      if (/\)\s*$/.test(t) && (lines[i + 1] || "").trim().startsWith("{")) continue;
      if (/[+\-*/%=<>!&|^,]$/.test(t)) continue;
      if (/^[A-Za-z_]\w*(\s+[A-Za-z_]\w*)*$/.test(t)) continue;
      if (/^\w+\s*\(.*\)\s*$/.test(t) && (lines[i + 1] || "").trim().startsWith("{")) continue;
      if (/:$/.test(t)) continue;   /* case / 标签 */
      if (/^case\b|^default\b/.test(t)) continue;
      noSemi.push(i + 1);
    }
    if (noSemi.length >= 1 && noSemi.length <= 6) {
      items.push({ line: noSemi[0], message: "第 " + noSemi.slice(0, 5).join("、") + " 行疑似漏写分号", level: "error" });
    }

    /* HAL 函数名拼写 */
    const idents = clean.match(/\bHAL_[A-Za-z_]\w*/g) || [];
    const seen = {};
    idents.forEach((id) => {
      if (seen[id]) return;
      seen[id] = 1;
      if (HAL_NAMES.indexOf(id) < 0) {
        /* 允许用户自定义 HAL_ 开头的回调，只提示不判死 */
        const close = HAL_NAMES.find((n) => n.replace(/_/g, "").toLowerCase() === id.replace(/_/g, "").toLowerCase());
        if (close) {
          const line = lines.findIndex((l) => l.indexOf(id) >= 0) + 1;
          items.push({ line: line, message: "疑似函数名拼写错误：" + id + "（正确写法是 " + close + "）", level: "error" });
        }
      }
    });

    /* 条件里的赋值 */
    lines.forEach((l, i) => {
      const m = l.match(/\b(if|while)\s*\(\s*([A-Za-z_]\w*)\s*=\s*[^=]/);
      if (m) items.push({ line: i + 1, message: "第 " + (i + 1) + " 行条件判断写成了赋值（= 应为 ==）", level: "error" });
    });

    return items;
  }

  function runChecks(code, checks) {
    const cases = (checks || []).map((c) => {
      const found = new RegExp(c.re, "im").test(code);
      const pass = c.anti ? !found : found;
      return {
        label: c.label,
        pass: pass,
        expected: c.anti ? "不应出现：" + (c.expect || c.re.slice(0, 40)) : "应包含：" + (c.expect || c.label),
        actual: c.anti
          ? (pass ? "未出现，正确" : "出现了不该有的写法")
          : (pass ? "已找到" : "没有找到对应的关键代码")
      };
    });
    return cases;
  }

  const Runner = {
    state: "ready",
    onStateChange: null,

    warmup() {
      if (typeof this.onStateChange === "function") this.onStateChange("ready");
    },

    async ensureReady() { return true; },

    async run(code, exercise) {
      const started = Date.now();
      const problems = lint(code);

      if (problems.length) {
        return {
          status: "compile-error",
          cases: [],
          compile: {
            errors: problems.slice(0, 10).map((p) => ({ line: p.line, level: p.level, message: p.message })),
            headline: problems[0].message,
            raw: problems.map((p) => "main.c:" + p.line + ": " + p.message).join("\n")
          },
          exception: { type: "CompileError", message: problems[0].message, line: problems[0].line },
          stdout: "",
          duration: Date.now() - started
        };
      }

      const checks = (exercise && exercise.checks) || [];
      const cases = runChecks(code, checks);
      const pass = cases.length === 0 || cases.every((c) => c.pass);

      return {
        status: pass ? "pass" : "fail",
        cases: cases,
        stdout: "",
        duration: Date.now() - started
      };
    }
  };

  window.Runner = Runner;
  window.McuLint = { lint: lint, runChecks: runChecks };
})();
