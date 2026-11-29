/* ==========================================================
   Diagnose：C 语言的本地批改引擎
   - 先看编译器怎么说（把 gcc 的英文报错翻译成「人话 + 怎么改」）
   - 再看运行结果（用例比对、段错误、超时）
   - 最后做一层静态体检（教材里最高频的十几类错误）
   ========================================================== */
(function () {
  "use strict";

  const esc = (s) => window.U.esc(s);

  /* ---------------- gcc 报错 → 中文解释 ---------------- */

  const HINTS = [
    { re: /expected ['‘]?[;；]['’]? (before|at end)/i, cn: "少了一个分号", fix: "C 的每条语句都要以英文分号结尾，看看报错行的上一行或本行末尾。" },
    { re: /expected ['‘]?[)]['’]?/i, cn: "括号没有配对", fix: "数一下这一行的左括号和右括号，函数调用、if/while 条件都要成对。" },
    { re: /expected declaration or statement at end of input/i, cn: "代码块没有闭合", fix: "通常是少了一个 }，把缩进对齐后逐层检查大括号。" },
    { re: /undeclared (identifier|variable)|‘(\w+)’ undeclared/i, cn: "变量或函数没有声明", fix: "先定义再使用；拼写错误也常报这个；C99 之后变量可以在用时才定义。" },
    { re: /implicit declaration of function/i, cn: "函数没有声明就用了", fix: "忘了 #include 对应的头文件，比如 printf/scanf 需要 <stdio.h>，strlen 需要 <string.h>，sqrt 需要 <math.h>。" },
    { re: /format ['‘]%[^'’]*['’] expects argument of type/i, cn: "printf/scanf 的格式符和参数类型对不上", fix: "%d 配 int，%f 配 float/double，%c 配 char，%s 配字符串，%lf 才是 scanf 读 double。" },
    { re: /too few arguments to function|too many arguments/i, cn: "函数调用的参数个数不对", fix: "对照函数定义数一数参数，逗号别漏。" },
    { re: /stray ['‘]\\\d+['’]/i, cn: "代码里混进了中文标点或全角空格", fix: "把中文的 ，；：（） 换成英文 , ; : ( )，中文空格也要删掉。" },
    { re: /lvalue required as left operand of assignment/i, cn: "等号左边不是可以赋值的变量", fix: "常见于把 == 写成了 =，或者给数组名、常量赋值。" },
    { re: /invalid operands to binary|incompatible types/i, cn: "两个操作数的类型不兼容", fix: "比如把字符串和整数相加、把结构体直接比较，需要转换或逐成员处理。" },
    { re: /assignment makes (pointer|integer) from (integer|pointer) without a cast/i, cn: "指针和整数混用了", fix: "检查是不是忘了 & 或 *，或者把数组名当成了普通变量。" },
    { re: /control reaches end of non-void function/i, cn: "有返回值的函数没有 return", fix: "每条执行路径都要 return；main 函数建议结尾写 return 0。" },
    { re: /array subscript is not an integer/i, cn: "数组下标不是整数", fix: "下标只能用整型，float 需要先转成 int。" },
    { re: /redefinition of|conflicting types for/i, cn: "重复定义或函数声明与定义不一致", fix: "同一个名字只能定义一次；函数原型和实现的参数类型要完全一样。" },
    { re: /undefined reference to/i, cn: "链接失败：函数只有声明没有实现", fix: "自己写的函数是不是忘了写函数体？数学函数要加 -lm（本站已自动加）。" },
    { re: /multi-character character constant/i, cn: "字符常量里放了多个字符", fix: "单引号只能放一个字符，字符串要用双引号。" },
    { re: /empty character constant/i, cn: "空的字符常量 ''", fix: "单引号里必须有一个字符；想表示空字符写 '\\0'。" }
  ];

  function translate(msg) {
    for (const h of HINTS) {
      if (h.re.test(msg)) return h;
    }
    return null;
  }

  /* ---------------- 静态体检 ---------------- */

  function stripNoise(code) {
    /* 去掉注释与字符串内容，避免误报；用等长空格替换，保持行列位置 */
    let out = "";
    let i = 0;
    let state = 0; // 0 code, 1 line comment, 2 block comment, 3 string, 4 char
    while (i < code.length) {
      const c = code[i];
      const n = code[i + 1];
      if (state === 0) {
        if (c === "/" && n === "/") { state = 1; out += "  "; i += 2; continue; }
        if (c === "/" && n === "*") { state = 2; out += "  "; i += 2; continue; }
        if (c === '"') { state = 3; out += " "; i++; continue; }
        if (c === "'") { state = 4; out += " "; i++; continue; }
        out += c; i++; continue;
      }
      if (state === 1) {
        if (c === "\n") { state = 0; out += "\n"; } else out += " ";
        i++; continue;
      }
      if (state === 2) {
        if (c === "*" && n === "/") { state = 0; out += "  "; i += 2; continue; }
        out += c === "\n" ? "\n" : " ";
        i++; continue;
      }
      if (state === 3 || state === 4) {
        if (c === "\\") { out += "  "; i += 2; continue; }
        if ((state === 3 && c === '"') || (state === 4 && c === "'")) { state = 0; out += " "; i++; continue; }
        out += c === "\n" ? "\n" : " ";
        i++; continue;
      }
    }
    return out;
  }

  function lineOfIndex(text, idx) {
    return text.slice(0, idx).split("\n").length;
  }

  function staticChecks(code) {
    const items = [];
    const clean = stripNoise(code);
    const lines = clean.split("\n");
    const rawLines = code.split("\n");

    /* 1. 中文标点 */
    const cnPunct = [];
    rawLines.forEach((l, i) => {
      if (/[，；：（）【】“”‘’]/.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l)) cnPunct.push(i + 1);
    });
    if (cnPunct.length) {
      items.push({
        kind: "error", line: cnPunct[0],
        title: "代码里出现了中文标点",
        detail: "第 " + cnPunct.slice(0, 5).join("、") + " 行含有中文的逗号/分号/括号。C 编译器只认英文标点，这是最隐蔽的报错来源（会提示 stray '\\357'）。"
      });
    }

    /* 2. 缺分号（只挑最像的：以标识符/右括号结尾，且下一行不是 { 或 else） */
    const noSemi = [];
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (!t) continue;
      if (/^(#|\/\/|\/\*|\*|\})/.test(t)) continue;
      if (/[;,{}]$/.test(t)) continue;
      if (/^[{}]$/.test(t)) continue;
      if (/(if|for|while|switch)\s*\(.*\)\s*$/.test(t)) continue;
      if (/^(else|do)\s*$/.test(t)) continue;
      if (/\)\s*$/.test(t) && (lines[i + 1] || "").trim().startsWith("{")) continue;
      if (/^(struct|union|enum|typedef)\b/.test(t) && !/;$/.test(t)) continue;
      if (/\b(int|char|float|double|void|long|short|unsigned|struct\s+\w+)\b.*\)\s*$/.test(t) && (lines[i + 1] || "").trim().startsWith("{")) continue;
      if (/^[A-Za-z_]\w*(\s+[A-Za-z_]\w*)*$/.test(t)) continue; // 单独的标识符（函数头跨行）
      if (/[+\-*/%=<>!&|^]$/.test(t)) continue; // 续行
      noSemi.push(i + 1);
    }
    if (noSemi.length >= 1 && noSemi.length <= 6) {
      items.push({
        kind: "error", line: noSemi[0],
        title: "疑似漏写分号",
        detail: "第 " + noSemi.slice(0, 5).join("、") + " 行结尾看起来少了一个 <code>;</code>。C 要求语句以分号结束，漏写时编译器往往报在下一行，容易看错位置。"
      });
    }

    /* 3. if / while 条件里写 = */
    lines.forEach((l, i) => {
      const m = l.match(/\b(if|while)\s*\(\s*([A-Za-z_]\w*)\s*=\s*[^=]/);
      if (m) {
        items.push({
          kind: "error", line: i + 1,
          title: "条件判断写成了赋值",
          detail: "<code>" + esc(m[1]) + " (" + esc(m[2]) + " = ...)</code> 是赋值，不是比较。判断相等要用 <code>==</code>；gcc 会警告但照样编译，运行时行为却完全不对。"
        });
      }
    });

    /* 4. scanf 漏 & */
    lines.forEach((l, i) => {
      const m = l.match(/scanf\s*\(([^;]*)\)/);
      if (!m) return;
      const parts = m[1].split(",").slice(1);
      parts.forEach((p) => {
        const v = p.trim();
        if (!v) return;
        if (/^&/.test(v)) return;
        if (/^[A-Za-z_]\w*\s*(\[|$)/.test(v) && !/^\w+$/.test(v)) return; // 数组名
        if (/^\w+$/.test(v)) {
          items.push({
            kind: "error", line: i + 1,
            title: "scanf 的参数少了取地址符 &",
            detail: "读入普通变量要传地址：<code>scanf(\"%d\", &amp;" + esc(v) + ")</code>。只有字符数组（字符串）本身已经是地址，才不加 &。"
          });
        }
      });
    });

    /* 5. gets */
    lines.forEach((l, i) => {
      if (/\bgets\s*\(/.test(l)) {
        items.push({
          kind: "warn", line: i + 1,
          title: "不要用 gets()",
          detail: "gets 不检查缓冲区长度，输入过长会直接踩坏内存，C11 已经把它从标准里删除。改用 <code>fgets(buf, sizeof(buf), stdin)</code>。"
        });
      }
    });

    /* 6. 用了 printf/scanf 却漏 include */
    if (/\b(printf|scanf|puts|fgets|fopen)\s*\(/.test(clean) && !/#\s*include\s*<\s*stdio\.h\s*>/.test(clean)) {
      items.push({
        kind: "error", line: 1,
        title: "缺少 #include <stdio.h>",
        detail: "printf / scanf / puts / fopen 都在标准输入输出头文件里，开头写上 <code>#include &lt;stdio.h&gt;</code>。"
      });
    }
    if (/\b(strlen|strcpy|strcmp|strcat|memset|memcpy)\s*\(/.test(clean) && !/#\s*include\s*<\s*string\.h\s*>/.test(clean)) {
      items.push({
        kind: "warn", line: 1,
        title: "缺少 #include <string.h>",
        detail: "strlen / strcpy / strcmp / memset 这些字符串与内存函数需要 <code>#include &lt;string.h&gt;</code>。"
      });
    }
    if (/\b(sqrt|pow|fabs|sin|cos)\s*\(/.test(clean) && !/#\s*include\s*<\s*math\.h\s*>/.test(clean)) {
      items.push({
        kind: "warn", line: 1,
        title: "缺少 #include <math.h>",
        detail: "数学函数需要 <code>#include &lt;math.h&gt;</code>，链接时还要 -lm（本站已自动加）。"
      });
    }

    /* 7. 字符串用 == 比较 */
    lines.forEach((l, i) => {
      if (/\b(strcmp|strncmp)\s*\(/.test(l)) return;
      if (/"[^"]*"\s*==\s*"|"\s*!=\s*"/.test(l)) {
        items.push({
          kind: "error", line: i + 1,
          title: "字符串不能用 == 比较内容",
          detail: "== 比较的是两个地址。判断内容是否相同用 <code>strcmp(a, b) == 0</code>，需要 <string.h>。"
        });
      }
    });

    /* 8. 数组越界：int a[N] 且循环 i <= N */
    const arrSizes = {};
    lines.forEach((l) => {
      const m = l.match(/\b(?:int|char|float|double|long)\s+([A-Za-z_]\w*)\s*\[\s*(\d+)\s*\]/);
      if (m) arrSizes[m[1]] = Number(m[2]);
    });
    Object.keys(arrSizes).forEach((name) => {
      const n = arrSizes[name];
      lines.forEach((l, i) => {
        const m = l.match(/for\s*\(\s*(?:int\s+)?([A-Za-z_]\w*)\s*=\s*0\s*;\s*\1\s*<=\s*(\d+)\s*;/);
        if (!m) return;
        const lim = Number(m[2]);
        const idx = m[1];
        if (lim >= n && new RegExp("\\b" + name + "\\s*\\[\\s*" + idx + "\\s*\\]").test(clean)) {
          items.push({
            kind: "error", line: i + 1,
            title: "数组越界：" + name + " 只有 " + n + " 个元素",
            detail: "下标范围是 0 ~ " + (n - 1) + "，而循环条件写的是 <code>" + esc(idx) + " &lt;= " + lim + "</code>，会访问到 <code>" + esc(name) + "[" + n + "]</code>。把 &lt;= 改成 &lt;。"
          });
        }
      });
    });

    /* 9. 死循环：while(1) 里没有 break，或 while 条件变量没变 */
    lines.forEach((l, i) => {
      const m = l.match(/while\s*\(\s*([A-Za-z_]\w*)\s*(<|>|!=|==)\s*([^)]*)\)/);
      if (!m) return;
      const v = m[1];
      let body = "";
      for (let j = i + 1; j < Math.min(lines.length, i + 25); j++) {
        body += lines[j];
        if (/^\s*\}\s*$/.test(lines[j])) break;
      }
      if (!new RegExp("\\b" + v + "\\s*(\\+\\+|--|\\+=|-=|=)").test(body)) {
        items.push({
          kind: "warn", line: i + 1,
          title: "循环变量可能不会改变",
          detail: "<code>" + esc(v) + "</code> 在循环体里没有更新，条件永远成立会变成死循环。检查是不是忘了 <code>" + esc(v) + "++</code>。"
        });
      }
    });

    /* 10. main 没有 return */
    if (/\bint\s+main\s*\(/.test(clean) && !/return\s+[\w\d]+\s*;/.test(clean)) {
      items.push({
        kind: "suggest", line: null,
        title: "main 函数建议 return 0",
        detail: "标准写法是 <code>int main(void)</code> 结尾 <code>return 0;</code>，表示程序正常结束。虽然 C99 允许省略，但显式写出来更规范。"
      });
    }

    /* 11. 未初始化的局部变量被直接使用（只查最简单的一类） */
    const decl = {};
    lines.forEach((l, i) => {
      const m = l.match(/^\s*(?:int|float|double|char|long)\s+([A-Za-z_]\w*)\s*;/);
      if (m) decl[m[1]] = i + 1;
    });
    Object.keys(decl).forEach((v) => {
      const used = new RegExp("(printf|=\\s*[^=]|\\+=|\\+\\+)[^;]*\\b" + v + "\\b");
      const assigned = new RegExp("\\b" + v + "\\s*=(?!=)");
      let flagged = false;
      lines.forEach((l, i) => {
        if (i + 1 <= decl[v]) return;
        if (used.test(l) && !assigned.test(l) && !flagged) {
          items.push({
            kind: "warn", line: decl[v],
            title: "变量 " + v + " 声明后没有初始化",
            detail: "局部变量的初值是内存里的随机残留，不赋值就直接参与运算会得到莫名其妙的结果。声明时顺手写 <code>= 0</code>。"
          });
          flagged = true;
        }
      });
    });

    /* 12. malloc 未判空 / 未释放 */
    if (/\bmalloc\s*\(/.test(clean)) {
      if (!/\bfree\s*\(/.test(clean)) {
        items.push({
          kind: "suggest", line: null,
          title: "malloc 之后没有 free",
          detail: "动态申请的内存要配对释放，否则就是内存泄漏。长期运行的程序尤其要注意。"
        });
      }
      if (!/if\s*\(\s*!?\s*\w+\s*(==\s*NULL|!=\s*NULL)?\s*\)|==\s*NULL|!=\s*NULL/.test(clean)) {
        items.push({
          kind: "suggest", line: null,
          title: "malloc 的返回值没有判空",
          detail: "内存不足时 malloc 返回 NULL，直接使用会段错误。规范写法：<code>p = malloc(n); if (!p) { /* 处理 */ }</code>。"
        });
      }
    }

    return items;
  }

  /* ---------------- 主入口 ---------------- */

  function analyze(code, ex, result) {
    const items = [];
    const staticItems = staticChecks(code);

    /* 1. 编译失败 */
    if (result && result.status === "compile-error") {
      const ce = result.compile || {};
      const errs = ce.errors || [];
      if (errs.length) {
        errs.slice(0, 6).forEach((e) => {
          const h = translate(e.message);
          items.push({
            kind: e.level === "warning" ? "warn" : "error",
            line: e.line,
            title: h ? h.cn : "编译错误",
            detail: "<code>" + esc(e.message) + "</code>"
              + (h ? "<br>" + h.fix : "<br>对照报错行附近的语法：分号、括号、类型、头文件。")
          });
        });
      } else {
        items.push({
          kind: "error", line: result.exception ? result.exception.line : null,
          title: "编译没有通过",
          detail: "<code>" + esc((result.exception && result.exception.message) || ce.headline || "未知编译错误") + "</code>"
            + (ce.raw ? '<details style="margin-top:6px"><summary style="cursor:pointer;color:var(--muted)">查看完整编译输出</summary><pre style="white-space:pre-wrap;font-size:11.5px;margin-top:6px;color:var(--muted)">' + esc(ce.raw) + "</pre></details>" : "")
        });
      }
      items.push.apply(items, staticItems.filter((x) => x.kind === "error").slice(0, 3));
      return {
        score: 20,
        headline: "编译没通过",
        items: items,
        tip: "先把编译错误清零：C 是强类型语言，一个分号、一个类型不匹配都过不去。改一个错重新运行，别一次改十处。"
      };
    }

    /* 2. 运行引擎问题 */
    if (result && (result.status === "engine-error" || result.status === "timeout")) {
      items.push({
        kind: "error",
        title: result.status === "timeout" ? "运行超时" : "编译服务不可用",
        detail: esc(result.engineError || "代码执行超过时间限制，可能存在死循环。")
      });
      return {
        score: 0,
        headline: result.status === "timeout" ? "运行超时" : "引擎异常",
        items: items,
        tip: result.status === "timeout" ? "检查 while/for 的结束条件，确认循环变量在变。" : "检查网络后重试；本地做题不受影响，诊断仍会给出静态分析。"
      };
    }

    /* 3. 用例结果 */
    const cases = (result && result.cases) || [];
    const failed = cases.filter((c) => !c.pass);

    if (result && result.status === "pass") {
      items.push({
        kind: "ok",
        title: "全部用例通过",
        detail: "编译、运行、输出三项都对上了。看看下面的静态体检建议，把代码写得更稳一点。"
      });
    } else {
      /* 运行时崩溃 */
      const crash = failed.find((c) => c.exitCode === 139 || c.exitCode === 134 || /Segmentation|Aborted/i.test(c.stderr || ""));
      if (crash) {
        items.push({
          kind: "error",
          title: "程序运行时崩溃（" + (crash.exitCode === 139 ? "段错误" : "异常终止") + "）",
          detail: "最常见的原因是数组越界、用了空指针、或 scanf 漏了 &。"
            + (crash.stderr ? "<br><code>" + esc(crash.stderr.split("\n")[0]) + "</code>" : "")
        });
      }

      failed.slice(0, 3).forEach((c) => {
        items.push({
          kind: "error",
          title: "用例「" + c.label + "」输出不对",
          detail: "期望 <code>" + esc(c.expected) + "</code>，实际 <code>" + esc(c.actual || "(无输出)") + "</code>"
            + diffHint(c.expected, c.actual)
        });
      });

      if (result && result.stderr && !crash) {
        items.push({
          kind: "warn",
          title: "程序向 stderr 输出了内容",
          detail: "<code>" + esc(result.stderr.split("\n")[0]) + "</code>"
        });
      }
    }

    /* 4. 静态体检（通过时也给建议，但降级为 suggest） */
    const extra = staticItems.filter((s) => {
      if (result && result.status === "pass" && s.kind === "error") return false;
      return true;
    });
    items.push.apply(items, extra.slice(0, 4));

    /* 5. 评分 */
    let score = 100;
    items.forEach((it) => {
      if (it.kind === "error") score -= 22;
      else if (it.kind === "warn") score -= 8;
      else if (it.kind === "suggest") score -= 2;
    });
    if (result && result.status === "pass") score = 100;   /* 通过就是满分，静态建议不扣分 */
    score = Math.max(0, Math.min(100, score));

    let headline = "全部通过";
    if (result && result.status !== "pass") {
      headline = failed.length ? failed.length + " 条用例没有通过" : "还没有通过";
    }

    return {
      score: score,
      headline: headline,
      items: items,
      tip: result && result.status === "pass"
        ? "试试把这段代码改写成函数，或者换一种循环写法——同一道题写两遍，比看十遍答案有用。"
        : "先看第一条红色错误，改完立刻重新运行。C 的报错常常是「一处错、十处报」，从最上面那条开始修。"
    };
  }

  function diffHint(expected, actual) {
    const e = String(expected || "").split("\n");
    const a = String(actual || "").split("\n");
    for (let i = 0; i < Math.max(e.length, a.length); i++) {
      if ((e[i] || "") !== (a[i] || "")) {
        return "<br>第 " + (i + 1) + " 行开始不同：期望 <code>" + esc(e[i] == null ? "(没有这一行)" : e[i])
          + "</code>，实际 <code>" + esc(a[i] == null ? "(没有这一行)" : a[i]) + "</code>";
      }
    }
    return "";
  }

  window.Diagnose = { analyze: analyze };
})();
