/* ==========================================================
   Diagnose：把「运行结果」翻译成「人能看懂的教学式批注」
   纯本地规则引擎，不依赖网络
   ========================================================== */
(function () {
  "use strict";

  /* ---------- 异常知识库 ---------- */
  const EXC_INFO = {
    SyntaxError: {
      what: "语法错误：解释器读不懂这段代码",
      how: "最常见的原因：行尾漏了冒号、括号/引号没闭合、用了中文标点（， ： （ ） “”）、关键字拼错（如 elif 写成 else if）。"
    },
    IndentationError: {
      what: "缩进错误：代码块的层次不一致",
      how: "同一层的语句必须缩进相同。检查是否混用了 Tab 和空格，或 if / for / def 下面的代码没有缩进。"
    },
    TabError: {
      what: "Tab 与空格混用",
      how: "把整个文件的缩进统一改成 4 个空格，编辑器里可以开启「将 Tab 转为空格」。"
    },
    NameError: {
      what: "用了一个还没定义的名字",
      how: "检查拼写（大小写敏感）、变量是否在赋值之前使用、函数名是否写错。如果这个名字是题目要求的函数，说明你还没定义它。"
    },
    UnboundLocalError: {
      what: "局部变量还没赋值就被使用了",
      how: "函数内部一旦对某个变量赋值，它就被当作局部变量。想在函数里修改外部变量，需要声明 global 或 nonlocal。"
    },
    TypeError: {
      what: "类型不匹配：对某种类型的对象做了它不支持的操作",
      how: "典型场景：字符串和数字直接相加、对 None 做下标或属性访问、调用函数时参数个数不对、把内置名（list/str/id）当变量名覆盖掉了。"
    },
    ValueError: {
      what: "值的类型对，但内容不合法",
      how: "例如 int(\"abc\")、解包时元素个数不匹配。转换前先用 try/except 或做校验。"
    },
    KeyError: {
      what: "字典里没有这个键",
      how: "用 d[key] 访问不存在的键会抛 KeyError。可以先用 key in d 判断，或改用 d.get(key, 默认值)；做计数时用 d[k] = d.get(k, 0) + 1。"
    },
    IndexError: {
      what: "索引越界",
      how: "索引必须在 0 到 len(x)-1 之间。注意切片越界不会报错，但单个索引会。"
    },
    AttributeError: {
      what: "对象没有这个属性或方法",
      how: "常见原因：把函数名写错、变量当前是 None（说明前面某步没返回预期结果）、把 dict 当对象用点号访问。"
    },
    ZeroDivisionError: {
      what: "除数为 0",
      how: "在除法前判断除数是否为 0，尤其是求平均值时列表可能为空。"
    },
    RecursionError: {
      what: "递归太深，超出最大递归层数",
      how: "检查递归函数是否有终止条件，以及每次递归是否真的在向终止条件靠近。"
    },
    StopIteration: {
      what: "迭代器已经取完了",
      how: "迭代器只能消费一次。需要反复使用时，请先用 list() 物化，或重新创建迭代器。"
    },
    NotImplementedError: {
      what: "函数还是空的，只写了 raise NotImplementedError",
      how: "把函数的实现补上再运行。"
    },
    TimeoutError: {
      what: "执行超时",
      how: "代码可能陷入了死循环。检查 while 的条件是否永远为真、循环变量有没有更新。"
    },
    ImportError: {
      what: "模块导入失败",
      how: "检查模块名拼写，或该模块是否已安装。注意不要让自己的文件名和标准库重名。"
    },
    ModuleNotFoundError: {
      what: "找不到这个模块",
      how: "本练习环境只提供标准库，没有第三方包（如 numpy、pandas）。请只用内置模块。"
    },
    AssertionError: {
      what: "断言失败",
      how: "assert 后面的条件为假。检查你的实现是否满足题目要求。"
    }
  };

  /* ---------- 从报错信息里提取更精确的线索 ---------- */
  function refineException(exc, exercise) {
    const msg = (exc.message || "").toString();
    const hints = [];

    if (exc.type === "SyntaxError" || exc.type === "IndentationError") {
      if (/expected ':'/i.test(msg)) hints.push("这一行末尾缺少冒号 <code>:</code>（if / for / while / def / class 后面都要有）。");
      if (/invalid character/i.test(msg) || /[，：（）“”]/.test(msg)) hints.push("代码里可能混入了中文标点，请切换成英文输入法重写这一行。");
      if (/unexpected indent/i.test(msg)) hints.push("这一行多缩进了，它应该和上一行保持同样的缩进层级。");
      if (/unindent does not match/i.test(msg)) hints.push("缩进量对不齐，同一层的语句必须使用完全相同的空格数。");
      if (/was never closed|unexpected EOF/i.test(msg)) hints.push("括号或引号没有闭合，检查是否漏写了 <code>)</code>、<code>]</code>、<code>}</code> 或引号。");
      if (/EOL while scanning/i.test(msg)) hints.push("字符串的引号没有成对闭合。");
      if (/cannot assign to|assignment/i.test(msg) && /comparison/i.test(msg)) hints.push("是不是把 <code>==</code> 写成了 <code>=</code>？");
    }

    if (exc.type === "NameError") {
      const m = msg.match(/name '([^']+)' is not defined/);
      if (m) {
        const name = m[1];
        hints.push("未定义的名称：<code>" + escapeHtml(name) + "</code>。");
        if (exercise && (exercise.id || "").startsWith("code") && /^[a-z_]+$/.test(name)) {
          hints.push("如果这是题目要求实现的函数，请确认你用 <code>def " + escapeHtml(name) + "(...)</code> 定义了它，并且没有缩进到别的函数内部。");
        }
        if (name === "self") hints.push("在类的方法里，第一个参数要写成 <code>self</code>，调用时不用手动传。");
      }
    }

    if (exc.type === "TypeError") {
      if (/missing 1 required positional argument: 'self'/i.test(msg)) {
        hints.push("这个方法定义时漏写了 <code>self</code> 参数。实例方法的第一个参数必须是 <code>self</code>。");
      }
      if (/takes 0 positional arguments but 1 was given/i.test(msg)) {
        hints.push("方法定义时不需要 <code>self</code>（比如 @staticmethod），或调用时多传了一个参数。");
      }
      if (/takes \d+ positional arguments? but \d+ (was|were) given/i.test(msg)) {
        hints.push("调用函数时传入的参数个数和定义不一致，数一数括号里的参数。");
      }
      if (/'NoneType' object is not (subscriptable|iterable|callable)/i.test(msg)) {
        hints.push("某个变量当前是 <code>None</code>。往前追：很可能是某个函数忘记 <code>return</code>，或用了 <code>list.sort()</code> 这种返回 None 的方法。");
      }
      if (/'NoneType' object has no attribute/i.test(msg)) {
        hints.push("对 <code>None</code> 取属性了。检查上一步的返回值，函数没有 return 时默认返回 None。");
      }
      if (/unsupported operand type\(s\)/i.test(msg)) {
        const m = msg.match(/'([^']+)' and '([^']+)'/);
        if (m) hints.push("不能把 <code>" + escapeHtml(m[1]) + "</code> 和 <code>" + escapeHtml(m[2]) + "</code> 直接运算，需要先做类型转换。");
        hints.push("如果是数字相加，别忘了 <code>int(input())</code> —— input() 返回的是字符串。");
      }
      if (/'(\w+)' object is not callable/i.test(msg)) {
        const m = msg.match(/'(\w+)' object is not callable/i);
        hints.push("这个对象不能像函数一样调用。常见原因是用变量名覆盖了内置函数，比如写了 <code>list = [...]</code> 之后又调用 <code>list()</code>。");
      }
      if (/object is not subscriptable/i.test(msg) && !/NoneType/.test(msg)) {
        hints.push("对一个不支持下标的对象用了 <code>[]</code>，比如对整数或 None 取值。");
      }
    }

    if (exc.type === "KeyError") {
      const m = msg.match(/^(?:KeyError:\s*)?['"]?(.+?)['"]?$/);
      hints.push("字典里没有这个键。做累加计数时，键第一次出现时并不存在，必须用 <code>d.get(k, 0) + 1</code> 或 <code>defaultdict(int)</code>。");
    }

    if (exc.type === "IndexError") {
      hints.push("索引超出了范围。记住合法索引是 <code>0 ~ len(x)-1</code>，<code>lst[-1]</code> 表示最后一个元素。");
      if (/list index out of range/i.test(msg)) hints.push("如果是在循环里访问 <code>lst[i+1]</code>，循环终点要减 1。");
    }

    if (exc.type === "ValueError") {
      if (/invalid literal for int\(\)/i.test(msg)) hints.push("这个字符串不能直接转成整数，可能含有空格外的小数点、字母或空字符串。");
      if (/too many values to unpack|not enough values to unpack/i.test(msg)) hints.push("解包时变量个数和元素个数不匹配。");
    }

    if (exc.type === "UnboundLocalError") {
      hints.push("在函数里给变量赋值会让它变成局部变量。如果要修改全局变量，先写 <code>global 变量名</code>。");
    }

    if (exc.type === "RecursionError") {
      hints.push("递归函数缺少终止条件（base case），或者递归参数没有向终止条件收敛。");
    }

    return hints;
  }

  /* ---------- 期望 vs 实际的差异推断 ---------- */
  function inferMismatch(c) {
    if (c.error) {
      const t = c.error.split(":")[0];
      const info = EXC_INFO[t];
      return "这条测试在调用时抛出 <code>" + escapeHtml(t) + "</code>" +
        (info ? "：" + info.how : "，请检查该输入下的分支逻辑。");
    }

    const a = (c.actual || "").trim();
    const e = (c.expected || "").trim();

    if (a === "None" && e !== "None") {
      return "函数返回了 <code>None</code>。最常见的原因是<b>忘记写 return</b>，或者 return 写在了 if 分支里而当前输入没有命中该分支。另一种可能是你调用了 <code>list.sort()</code> 这类原地方法并把它赋值给了变量。";
    }

    const na = Number(a), ne = Number(e);
    if (!isNaN(na) && !isNaN(ne)) {
      const d = ne - na;
      if (Math.abs(d - 1) < 1e-9) return "结果恰好差 1，几乎可以肯定是 <b>range 的边界</b>问题：range 左闭右开，要包含 n 得写 <code>range(1, n + 1)</code>，或检查循环的终止条件。";
      if (Math.abs(d + 1) < 1e-9) return "结果恰好多了 1，检查循环是不是多跑了一轮。";
      if (ne !== 0 && Math.abs(na / ne - 2) < 1e-9) return "结果正好是期望值的两倍，可能重复累加了（比如循环体里加了两遍，或初始化值不对）。";
      if (ne !== 0 && Math.abs(na / ne - 0.5) < 1e-9) return "结果正好是期望值的一半，检查是否漏掉了某一部分的累加。";
      return "数值不符合预期。用几个小输入手动推演一遍，逐步打印中间变量看看在哪一步开始偏离。";
    }

    if (a.startsWith("[") && e.startsWith("[")) {
      if (a.replace(/\s/g, "") === e.replace(/\s/g, "")) return "内容一致但表示形式有差异，检查是否返回了元组或者多了嵌套层级。";
      const la = (a.match(/,/g) || []).length;
      const le = (e.match(/,/g) || []).length;
      if (la !== le) return "列表元素个数不对（期望 " + (le + 1) + " 个，实际 " + (la + 1) + " 个），检查循环次数或过滤条件。";
      return "列表内容对不上，可能是<b>顺序</b>问题。如果是去重场景，注意 set 是无序的；如果需要保序，可以用 <code>dict.fromkeys()</code>。";
    }

    if (a.startsWith("{") && e.startsWith("{")) {
      return "字典内容不对。逐个键对照：是少了某个键（首次出现时没初始化），还是值算错了？";
    }

    if (a.startsWith("'") && e.startsWith("'")) {
      return "字符串结果不一致。注意大小写、空格，以及是否漏掉了 <code>join</code>/<code>strip</code> 这类处理。";
    }

    if (a === "False" && e === "True") return "条件判断结果反了，检查比较运算符的方向，或 % 的余数判断（偶数应该是 <code>n % 2 == 0</code>）。";
    if (a === "True" && e === "False") return "条件判断结果反了，或者边界情况（0、空值、负数）没有被正确处理。";

    return "结果和期望不一致，建议先手动算一遍这个输入的正确结果，再对照代码找差异。";
  }

  /* ---------- 评分 ---------- */
  function scoreOf(result) {
    if (result.status === "pass") return 100;
    if (result.status === "timeout") return 15;
    if (result.status === "syntax") return 10;
    if (result.status === "error") return 20;
    if (result.status === "engine-error") return 0;
    const cases = result.cases || [];
    if (!cases.length) return 40;
    const passed = cases.filter((c) => c.pass).length;
    return Math.round((passed / cases.length) * 85);
  }

  /* ---------- 主入口 ---------- */
  function analyze(code, exercise, result) {
    const items = [];
    const ex = result.exception;
    const status = result.status;

    /* 1. 引擎不可用 */
    if (status === "engine-error") {
      return {
        headline: "代码执行引擎暂不可用",
        items: [{
          kind: "error",
          title: "无法运行代码",
          detail: (result.engineError || "Python 运行时加载失败") +
            "。这通常是网络问题（需要从 CDN 下载解释器）。你仍然可以对照题目和参考答案手动检查逻辑。",
          line: null
        }],
        tip: "检查网络后刷新页面重试。",
        score: 0
      };
    }

    /* 2. 完全正确 */
    if (status === "pass") {
      const w = result.warnings || [];
      items.push({
        kind: "ok",
        title: "全部测试通过",
        detail: "你的实现通过了全部 " + (result.cases || []).length + " 条测试用例，逻辑是正确的。",
        line: null
      });
      w.forEach((x) => {
        items.push({
          kind: "suggest",
          title: "代码风格建议",
          detail: x.msg,
          line: x.line
        });
      });
      return {
        headline: "通过！" + (w.length ? "还有 " + w.length + " 条小建议" : "写得不错"),
        items,
        tip: w.length ? "功能正确之后，再花一分钟让代码更优雅——好的代码是给下一个人看的。" : "试着不看答案重写一遍，或者做下一题巩固手感。",
        score: 100
      };
    }

    /* 3. 语法错误 */
    if (status === "syntax" && ex) {
      const hints = refineException(ex, exercise);
      items.push({
        kind: "error",
        title: EXC_INFO[ex.type] ? EXC_INFO[ex.type].what : "语法错误",
        detail: "<b>" + escapeHtml(ex.message || "") + "</b>" +
          (ex.line ? "（第 " + ex.line + " 行）" : ""),
        line: ex.line
      });
      if (ex.text) {
        items.push({
          kind: "suggest",
          title: "出错的这一行",
          detail: "<pre class=\"mini\">" + escapeHtml(ex.text) + "</pre>",
          line: ex.line
        });
      }
      hints.forEach((h) => items.push({ kind: "suggest", title: "可能的原因", detail: h, line: ex.line }));
      if (!hints.length) {
        items.push({
          kind: "suggest",
          title: "怎么排查",
          detail: EXC_INFO[ex.type] ? EXC_INFO[ex.type].how : "逐行检查上面的位置，重点看冒号、括号和引号。",
          line: ex.line
        });
      }
      return {
        headline: "第 " + (ex.line || "?") + " 行有语法错误",
        items,
        tip: "语法错误通常是「一个字符」的问题，盯着报错行和它<b>上一行</b>看——很多漏写的括号是在上一行。",
        score: scoreOf(result)
      };
    }

    /* 4. 运行时报错 */
    if (status === "error" && ex) {
      const info = EXC_INFO[ex.type] || {
        what: "运行时异常",
        how: "检查报错行涉及的变量类型和取值。"
      };
      const hints = refineException(ex, exercise);
      items.push({
        kind: "error",
        title: info.what,
        detail: "<code>" + escapeHtml(ex.type) + "</code>：" + escapeHtml(ex.message || "") +
          (ex.line ? "（第 " + ex.line + " 行）" : ""),
        line: ex.line
      });
      hints.forEach((h) => items.push({ kind: "suggest", title: "原因定位", detail: h, line: ex.line }));
      items.push({
        kind: "suggest",
        title: "解决方向",
        detail: info.how,
        line: ex.line
      });
      if (result.stdout && result.stdout.trim()) {
        items.push({
          kind: "suggest",
          title: "崩溃前打印出的内容",
          detail: "<pre class=\"mini\">" + escapeHtml(result.stdout.trim().slice(0, 600)) + "</pre>",
          line: null
        });
      }
      return {
        headline: "程序在第 " + (ex.line || "?") + " 行崩溃了",
        items,
        tip: "报错信息不是「你错了」，而是解释器在告诉你它卡在哪一步、卡在什么类型的操作上。先读最后一行，再往上找自己的代码。",
        score: scoreOf(result)
      };
    }

    if (status === "timeout") {
      items.push({
        kind: "error",
        title: "执行超时，可能是死循环",
        detail: "代码跑了超过 7 秒还没结束。检查 <code>while</code> 的条件是否永远为真、循环变量有没有更新，或者递归是否缺少终止条件。",
        line: ex && ex.line ? ex.line : null
      });
      return {
        headline: "执行超时",
        items,
        tip: "在循环体里临时加一句 <code>print(i)</code>，看看变量是不是卡在某个值不动了。",
        score: 15
      };
    }

    /* 5. 测试未通过 */
    const cases = result.cases || [];
    const failed = cases.filter((c) => !c.pass);
    const passed = cases.length - failed.length;

    items.push({
      kind: failed.length === cases.length ? "error" : "suggest",
      title: "通过 " + passed + " / " + cases.length + " 条测试",
      detail: failed.length === cases.length
        ? "目前所有用例都没通过，说明主要逻辑还没对上。"
        : "大部分用例通过，只是个别输入下结果不对，重点看边界情况。",
      line: null
    });

    failed.slice(0, 3).forEach((c, idx) => {
      items.push({
        kind: "error",
        title: "用例 " + (c.label || idx + 1),
        detail: "<b>期望</b> <code>" + escapeHtml(c.expected) + "</code> ｜ <b>实际</b> <code>" +
          escapeHtml(c.actual) + "</code><br>" + inferMismatch(c),
        line: null
      });
    });
    if (failed.length > 3) {
      items.push({
        kind: "suggest",
        title: "还有 " + (failed.length - 3) + " 条用例未通过",
        detail: "先把上面这几条修好，很多问题会一起消失。",
        line: null
      });
    }

    (result.warnings || []).forEach((w) => {
      items.push({ kind: "suggest", title: "代码检查", detail: w.msg, line: w.line });
    });

    return {
      headline: passed === 0 ? "逻辑还没对上" : "差一点点",
      items,
      tip: buildTip(failed, exercise),
      score: scoreOf(result)
    };
  }

  function buildTip(failed, exercise) {
    const tags = (exercise && exercise.tags) || [];
    const text = failed.map((c) => c.label + " " + (c.error || "")).join(" ");
    if (/None/.test(failed.map((c) => c.actual).join(" "))) {
      return "先解决返回 None 的问题——它往往是后面一连串错误的根源。";
    }
    if (tags.includes("边界") || tags.includes("range")) {
      return "这类题的重点在边界：0、1、空列表、最后一个元素，逐个手动验算。";
    }
    if (tags.includes("默认参数")) {
      return "默认参数只在函数定义时求值一次，可变对象会被所有调用共享——用 None 作为占位符。";
    }
    if (tags.includes("字典")) {
      return "字典题先想清楚：键是否一定存在？不存在时该初始化为多少？";
    }
    if (/KeyError/.test(text)) {
      return "计数类问题的通用解法：<code>d[k] = d.get(k, 0) + 1</code>。";
    }
    return "把一个最小的输入（比如长度 1 或空）代进去，一步步走一遍代码，比盯着看有效得多。";
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  window.Diagnose = { analyze, escapeHtml };
})();
