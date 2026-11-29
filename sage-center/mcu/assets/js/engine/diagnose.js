/* ==========================================================
   Diagnose：单片机代码的本地批改引擎
   - 编译级问题（结构体检）直接给出行号与改法
   - 关键点检查失败时，逐条说明缺了哪一步、为什么需要它
   - 再补一层单片机特有的静态提醒（中断、volatile、位运算…）
   ========================================================== */
(function () {
  "use strict";

  const esc = (s) => window.U.esc(s);

  function staticChecks(code) {
    const items = [];
    const lines = code.split("\n");
    const clean = code.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");

    /* 1. 中断服务函数里阻塞 */
    let inISR = false;
    lines.forEach((l, i) => {
      if (/(IRQHandler|_Callback)\s*\(\s*(void)?\s*\)/.test(l)) inISR = true;
      if (/^\s*\}\s*;?\s*$/.test(l) && inISR) inISR = false;
      if (inISR && /\b(HAL_Delay\s*\(|_delay_ms|Delay_ms\s*\(|while\s*\(\s*1\s*\))/.test(l)) {
        items.push({
          kind: "error", line: i + 1,
          title: "不要在中断里死等",
          detail: "中断服务函数应该「快进快出」。在这里阻塞会拖死所有更低优先级的中断，系统表现为卡死或丢事件。只置标志位，把耗时工作放到主循环里做。"
        });
      }
    });

    /* 2. 中断共享变量缺 volatile */
    const shared = new Set();
    lines.forEach((l) => {
      const m = l.match(/(?:IRQHandler|_Callback)\b[\s\S]{0,400}?\b([A-Za-z_]\w*)\s*(\+\+|--|\+=|-=|=(?!=))/);
      if (m && !/^(GPIO|HAL|htim|huart|hadc)/.test(m[1])) shared.add(m[1]);
    });
    shared.forEach((v) => {
      const decl = new RegExp("(int|uint8_t|uint16_t|uint32_t|char|bool)\\s+" + v + "\\b").exec(clean);
      if (decl && decl.index !== -1) {
        const before = clean.slice(Math.max(0, decl.index - 10), decl.index);
        if (!/volatile\s*$/.test(before)) {
          items.push({
            kind: "warn", line: null,
            title: "变量 " + v + " 建议加 volatile",
            detail: "它在中断里被修改、在主循环里被读取。不加 volatile 时，编译器可能把主循环里的读取优化成寄存器缓存，永远读不到新值。"
          });
        }
      }
    });

    /* 3. 位运算优先级 */
    lines.forEach((l, i) => {
      if (/\bif\s*\(\s*\w+\s*&\s*\(?1\s*<<[^)]*==/.test(l) || (/&/.test(l) && /==|!=/.test(l) && !/\(/.test(l.split("==")[0].split("!=")[0]) && /\w\s*&\s*1/.test(l))) {
        items.push({
          kind: "warn", line: i + 1,
          title: "位运算记得加括号",
          detail: "<code>&amp;</code> 的优先级低于 <code>==</code>，<code>if (port &amp; 0x01 == 1)</code> 实际是 <code>port &amp; (0x01 == 1)</code>。写成 <code>if ((port &amp; 0x01) == 1)</code> 才是想要的意思。"
        });
      }
    });

    /* 4. HAL_GPIO_WritePin 参数顺序 */
    lines.forEach((l, i) => {
      if (/HAL_GPIO_WritePin\s*\(\s*GPIO_PIN_\d+\s*,/.test(l)) {
        items.push({
          kind: "error", line: i + 1,
          title: "WritePin 的参数顺序反了",
          detail: "正确的顺序是 <code>HAL_GPIO_WritePin(GPIOA, GPIO_PIN_5, GPIO_PIN_SET)</code>：先端口，再引脚，再电平。"
        });
      }
    });

    /* 5. 主循环为空 */
    if (/while\s*\(\s*1\s*\)\s*\{\s*\}/.test(clean)) {
      items.push({
        kind: "suggest", line: null,
        title: "主循环是空的",
        detail: "while(1) 里什么都不做，通常意味着逻辑还没写完，或者应该考虑进入低功耗模式。"
      });
    }

    /* 6. 直接给整个寄存器赋值 */
    lines.forEach((l, i) => {
      if (/->(ODR|BSRR|IDR|CRH|CRL)\s*=\s*0x/.test(l) && !/\|=|&=|\^=/.test(l)) {
        items.push({
          kind: "warn", line: i + 1,
          title: "寄存器整字赋值会冲掉其他位",
          detail: "<code>GPIOA-&gt;ODR = 0x20</code> 会把其他引脚的状态一起改掉。只改一位应该用 <code>|=</code>、<code>&amp;= ~</code> 这样的位操作。"
        });
      }
    });

    /* 7. 未配置时钟就初始化外设（STM32 标准库风格） */
    if (/RCC_APB2PeriphClockCmd|__HAL_RCC_GPIO\w+_CLK_ENABLE/.test(clean) === false && /GPIO_Init\s*\(/.test(clean) && /stm32|STM32/i.test(code + " STM32") && !/RCC/.test(clean) && /GPIO_InitTypeDef/.test(clean)) {
      items.push({
        kind: "error", line: null,
        title: "使用 GPIO 前要先使能时钟",
        detail: "STM32 的外设默认不给时钟，直接配置寄存器是不生效的。先写 <code>RCC_APB2PeriphClockCmd(RCC_APB2Periph_GPIOA, ENABLE)</code> 或 <code>__HAL_RCC_GPIOA_CLK_ENABLE()</code>。"
      });
    }

    /* 8. while 等待标志位但没有超时 */
    lines.forEach((l, i) => {
      if (/while\s*\(\s*!?\s*\w*(Flag|flag|SR|STATUS|status)\w*\s*\)\s*;/.test(l)) {
        items.push({
          kind: "warn", line: i + 1,
          title: "等待标志位建议加超时",
          detail: "外设异常时这个 while 会永远转下去。常见做法是计数一定次数后跳出并报错。"
        });
      }
    });

    return items;
  }

  function analyze(code, ex, result) {
    const items = [];
    const checks = (ex && ex.checks) || [];

    /* 1. 结构体检未通过 */
    if (result && result.status === "compile-error") {
      const errs = (result.compile && result.compile.errors) || [];
      errs.slice(0, 6).forEach((e) => {
        items.push({
          kind: e.level === "warning" ? "warn" : "error",
          line: e.line,
          title: "结构问题",
          detail: "<code>" + esc(e.message) + "</code>——这类问题会让编译器直接报错，先修好它。"
        });
      });
      return {
        score: 20,
        headline: "代码结构有问题",
        items: items,
        tip: "单片机代码同样要过编译关。先把大括号、分号、标点这些硬错误清零，再看功能点。"
      };
    }

    /* 2. 关键点检查 */
    const cases = (result && result.cases) || [];
    const failed = cases.filter((c) => !c.pass);

    if (result && result.status === "pass") {
      items.push({
        kind: "ok",
        title: "所有关键步骤都齐了",
        detail: "时钟、初始化、功能实现的顺序和要素都对。看看下面的建议，把代码写得再稳一点。"
      });
    } else {
      failed.slice(0, 4).forEach((c) => {
        const src = checks.find((k) => k.label === c.label) || {};
        items.push({
          kind: "error",
          title: "缺少关键步骤：" + c.label,
          detail: (src.hint || "对照题目要求，检查这一步是否实现、名字是否写对。")
        });
      });
    }

    /* 3. 静态提醒 */
    const extra = staticChecks(code).filter((s) => result && result.status === "pass" ? s.kind !== "error" : true);
    items.push.apply(items, extra.slice(0, 4));

    /* 4. 评分 */
    let score = 100;
    items.forEach((it) => {
      if (it.kind === "error") score -= 25;
      else if (it.kind === "warn") score -= 8;
      else if (it.kind === "suggest") score -= 2;
    });
    if (result && result.status === "pass") score = 100;
    score = Math.max(0, Math.min(100, score));

    let headline = "全部通过";
    if (result && result.status !== "pass") {
      headline = failed.length ? "有 " + failed.length + " 个关键点没对上" : "还没有通过";
    }

    return {
      score: score,
      headline: headline,
      items: items,
      tip: result && result.status === "pass"
        ? "试着把这题换一种芯片的写法（比如标准库 ↔ HAL 库），理解比背代码更重要。"
        : "单片机题的关键是「步骤完整」：时钟 → 初始化 → 功能。按报错的关键点逐个补齐。"
    };
  }

  window.Diagnose = { analyze: analyze };
})();
