/* ==========================================================
   代码释义引擎：把一段 Python 代码拆成「人话」
   - 特性识别：正则匹配常见语法结构，给出名称 / 说明 / 坑点
   - 逐行说明：按行首关键字推断这一行在干什么
   纯本地规则，不联网；需要更深的讲解再交给 AI
   ========================================================== */
(function () {
  "use strict";

  /* ---------------- 语法特性库 ---------------- */
  const FEATURES = [
    {
      key: "listcomp",
      name: "列表推导式",
      re: /\[[^\]\n]*\bfor\b[^\]\n]*\]/,
      desc: "方括号里用 for 一句生成整个列表，等价于「建空表 → 循环 append」。",
      tip: "嵌套超过两层就该改成普通循环，否则可读性掉得很快。"
    },
    {
      key: "dictcomp",
      name: "字典 / 集合推导式",
      re: /\{[^}\n]*\bfor\b[^}\n]*\}/,
      desc: "用 k: v 形式生成字典；写单个值时生成的是集合。",
      tip: "键必须可哈希，列表不能当键。"
    },
    {
      key: "genexp",
      name: "生成器表达式",
      re: /\([^)\n]*\bfor\b[^)\n]*\)/,
      desc: "圆括号形式的推导式，不一次算完，而是边用边算，省内存。",
      tip: "只能迭代一次；要看长度得先 list() 转出来。"
    },
    {
      key: "slice",
      name: "切片 [start:stop:step]",
      re: /\[[^\]\n]*:[^\]\n]*\]/,
      desc: "取值区间是左闭右开；step 为负表示倒着取。",
      tip: "a[::-1] 是反转，a[:] 是浅拷贝。"
    },
    {
      key: "ternary",
      name: "条件表达式（三元）",
      re: /[^=\s]\s+if\s+.+\s+else\s+/,
      desc: "A if 条件 else B：条件真取 A，否则取 B，只能是一个表达式。",
      tip: "嵌套三元可读性差，超过一层建议拆成 if。"
    },
    {
      key: "fstring",
      name: "f-string 格式化",
      re: /\bf["'][^"']*\{/,
      desc: "字符串前缀 f，花括号里可以直接写变量和表达式。",
      tip: "要输出花括号本身写 {{ }}；3.8+ 支持 f\"{x=}\" 调试写法。"
    },
    {
      key: "decorator",
      name: "装饰器 @",
      re: /^\s*@\w+/m,
      desc: "在函数/类定义前加一行 @，把原函数整个交给装饰器加工后返回新函数。",
      tip: "多个装饰器从下往上依次生效。"
    },
    {
      key: "walrus",
      name: "海象运算符 :=",
      re: /:=/,
      desc: "在表达式内部给变量赋值，常用于 while 或推导式里少写一次计算。",
      tip: "3.8+ 才有；为了省一行而降低可读性时要谨慎。"
    },
    {
      key: "unpack",
      name: "解包 * / **",
      re: /([(,]\s*\*\*?\s*[\w\[\]]+|\*\*?\s*(args|kwargs)\b)/,
      desc: "* 收集位置参数或拆列表，** 收集关键字参数或拆字典。",
      tip: "解包是浅层的，嵌套结构不会自动展开。"
    },
    {
      key: "annotation",
      name: "类型注解",
      re: /(->\s*\w+|\w+\s*:\s*(int|str|float|bool|list|dict|set|tuple|None)\b)/,
      desc: "给参数和返回值标注类型，Python 不会强制检查，但编辑器和团队协作受益。",
      tip: "注解只是提示，传错类型照样能跑。"
    },
    {
      key: "lambda",
      name: "lambda 匿名函数",
      re: /\blambda\b/,
      desc: "只能写一个表达式的小函数，常配合 sorted / map / filter 的 key 使用。",
      tip: "有分支逻辑就老老实实写 def。"
    },
    {
      key: "with",
      name: "with 上下文管理",
      re: /^\s*with\s+/m,
      desc: "进入代码块时建立资源，离开时自动关闭——文件、锁、数据库连接都靠它。",
      tip: "自己写的类实现 __enter__ / __exit__ 也能用 with。"
    },
    {
      key: "try",
      name: "异常处理 try / except",
      re: /^\s*try\s*:/m,
      desc: "把可能出错的代码放 try，出错后由 except 接住，程序不会直接崩。",
      tip: "别写裸 except:，会连 KeyboardInterrupt 一起吞掉。"
    },
    {
      key: "enumerate",
      name: "enumerate 带下标遍历",
      re: /\benumerate\s*\(/,
      desc: "同时拿到下标和元素，比 range(len(x)) 更 Pythonic。",
      tip: "要自定义起始编号就传 start=1。"
    },
    {
      key: "zip",
      name: "zip 并行遍历",
      re: /\bzip\s*\(/,
      desc: "把多个可迭代对象按位置配对，长度取最短的那个。",
      tip: "3.10+ 可用 zip(..., strict=True) 检查长度不一致。"
    },
    {
      key: "sortedkey",
      name: "sorted(key=...) 自定义排序",
      re: /sorted\s*\([^)]*key\s*=/,
      desc: "按 key 指定的值排序，不改变原对象，返回新列表。",
      tip: "多级排序让 key 返回元组，如 key=lambda x: (x.age, x.name)。"
    },
    {
      key: "mapfilter",
      name: "map / filter",
      re: /\b(map|filter)\s*\(/,
      desc: "map 逐个转换，filter 逐个筛选，返回的是迭代器。",
      tip: "简单场景用推导式更直观：需要 list 就套 list()。"
    },
    {
      key: "dunder",
      name: "魔术方法 __xxx__",
      re: /__\w+__/,
      desc: "双下划线方法是 Python 的协议钩子，比如 __init__ 构造、__str__ 打印、__len__ 长度。",
      tip: "别自己发明 __xxx__ 名字，会撞上未来的内置协议。"
    },
    {
      key: "chaincmp",
      name: "链式比较",
      re: /\b\w+\s*(<|<=|>|>=)\s*\w+\s*(<|<=|>|>=)\s*\w+/,
      desc: "0 <= x < 10 等价于 0 <= x and x < 10，但只算一次 x。",
      tip: "和 and 混用时要留心优先级。"
    },
    {
      key: "async",
      name: "async / await 协程",
      re: /\basync\s+def\b|\bawait\b/,
      desc: "定义协程函数并等待另一个协程，适合大量 IO 等待的场景。",
      tip: "协程函数不 await 就不会执行，只会得到协程对象。"
    },
    {
      key: "match",
      name: "match / case 模式匹配",
      re: /^\s*match\s+.+:\s*$/m,
      desc: "3.10+ 的结构化模式匹配，比一长串 if/elif 更清晰。",
      tip: "记得写 case _: 兜底，否则可能一个分支都不进。"
    },
    {
      key: "fstringdebug",
      name: "调试用 f-string（x=）",
      re: /f["'][^"']*\{[^}"']+=/,
      desc: "f\"{x=}\" 会同时打印变量名和值，调试时省去手写 \"x=\" 前缀。",
      tip: "3.8+ 支持；后面还能接格式说明符。"
    },
    {
      key: "starred",
      name: "星号参数 *args / **kwargs",
      re: /\*args|\*\*kwargs/,
      desc: "函数接收任意数量参数：*args 收成元组，**kwargs 收成字典。",
      tip: "参数顺序固定：普通参数 → *args → 默认参数 → **kwargs。"
    },
    {
      key: "chained",
      name: "链式调用",
      re: /\)\s*\.\w+\s*\(/,
      desc: "一行里连续调用多个方法，读的时候从左往右、由内向外。",
      tip: "链太长就拆行，方便打断点。"
    },
    {
      key: "matrix",
      name: "@ 运算符（矩阵乘 / 装饰器）",
      re: /^\s*[^@\s].*[^@]\s@\s[^@]/m,
      desc: "在两个数值对象之间表示矩阵乘法；写在 def 上方则是装饰器。",
      tip: "列表直接用 @ 会报错，需要 numpy 这类支持 __matmul__ 的类型。"
    }
  ];

  /* ---------------- 逐行识别 ---------------- */
  const LINE_RULES = [
    { re: /^\s*#/, note: () => "注释，解释下面代码的意图，不会被执行" },
    { re: /^\s*@\w+/, note: (m) => "装饰器 " + m.trim() + "：给下面的函数/类附加行为" },
    { re: /^\s*(async\s+)?def\s+(\w+)/, note: (m, x) => "定义" + (/async/.test(m) ? "协程" : "") + "函数 " + x[2] + "()" },
    { re: /^\s*class\s+(\w+)/, note: (m, x) => "定义类 " + x[1] },
    { re: /^\s*for\s+(.+?)\s+in\s+(.+?)\s*:/, note: (m, x) => "循环：把 " + x[2].trim() + " 里的元素逐个取给 " + x[1].trim() },
    { re: /^\s*while\s+(.+?)\s*:/, note: (m, x) => "条件循环：只要 " + x[1].trim() + " 为真就一直执行" },
    { re: /^\s*if\s+(.+?)\s*:/, note: (m, x) => "条件判断：满足 " + x[1].trim() + " 才执行下面的缩进块" },
    { re: /^\s*elif\s+(.+?)\s*:/, note: (m, x) => "否则如果：" + x[1].trim() + " 成立时走这个分支" },
    { re: /^\s*else\s*:/, note: () => "以上条件都不成立时走这里" },
    { re: /^\s*try\s*:/, note: () => "尝试执行，出错后交给 except 处理" },
    { re: /^\s*except\s*(.*?)\s*:/, note: (m, x) => "捕获异常" + (x[1] ? " " + x[1].trim() : "（不指定类型，会捕获所有异常）") },
    { re: /^\s*finally\s*:/, note: () => "无论成功失败都会执行（常用于清理资源）" },
    { re: /^\s*raise\s+(.+)/, note: (m, x) => "主动抛出异常：" + x[1].trim() },
    { re: /^\s*with\s+(.+?)\s+as\s+(\w+)/, note: (m, x) => "打开 " + x[1].trim() + " 并绑定为 " + x[2] + "，退出代码块自动清理" },
    { re: /^\s*with\s+(.+?)\s*:/, note: (m, x) => "使用上下文管理器 " + x[1].trim() + "，退出代码块自动清理" },
    { re: /^\s*return\b(.*)/, note: (m, x) => "返回" + (x[1].trim() ? " " + x[1].trim() : " None") + "，函数到此结束" },
    { re: /^\s*yield\b(.*)/, note: (m, x) => "产出一个值并暂停在这里，下次从这行继续（生成器）" },
    { re: /^\s*import\s+(\S+)/, note: (m, x) => "导入模块 " + x[1] },
    { re: /^\s*from\s+(\S+)\s+import\s+(.+)/, note: (m, x) => "从 " + x[1] + " 导入 " + x[2].trim() },
    { re: /^\s*print\s*\(/, note: () => "输出到控制台（调试最常用的手段）" },
    { re: /^\s*(break|continue)\b/, note: (m, x) => (x[1] === "break" ? "跳出当前循环" : "跳过本轮剩余部分，直接进入下一轮") },
    { re: /^\s*pass\b/, note: () => "占位语句，什么都不做（为了语法完整）" },
    { re: /^\s*(global|nonlocal)\s+(\w+)/, note: (m, x) => "声明 " + x[2] + " 使用" + (x[1] === "global" ? "全局" : "外层函数") + "作用域的变量" },
    { re: /^\s*assert\s+(.+)/, note: (m, x) => "断言：" + x[1].trim() + " 不成立就抛 AssertionError" },
    { re: /^\s*del\s+(.+)/, note: (m, x) => "删除引用 " + x[1].trim() },
    { re: /^\s*lambda\b/, note: () => "匿名函数，只能包含一个表达式" },
    { re: /^\s*match\s+(.+?)\s*:/, note: (m, x) => "对 " + x[1].trim() + " 做模式匹配" },
    { re: /^\s*case\s+(.+?)\s*:/, note: (m, x) => "匹配分支：" + x[1].trim() },
    { re: /^\s*await\s+(.+)/, note: (m, x) => "等待协程 " + x[1].trim() + " 完成（期间可以让出执行权）" }
  ];

  function clip(s, n) {
    const t = String(s == null ? "" : s).trim();
    return t.length > n ? t.slice(0, n - 1) + "…" : t;
  }

  function lineNote(text) {
    const raw = text;
    for (let i = 0; i < LINE_RULES.length; i++) {
      const r = LINE_RULES[i];
      const m = raw.match(r.re);
      if (m) return r.note(raw, m);
    }
    /* 赋值 */
    const asg = raw.match(/^\s*([\w.\[\]]+(?:\s*,\s*[\w.\[\]]+)*)\s*(=|\+=|-=|\*=|\/=|%=|\/\/=)\s*(.+)$/);
    if (asg && !/[=!<>]=/.test(asg[2])) {
      const op = asg[2] === "=" ? "赋值" : "累" + (asg[2][0] === "+" ? "加" : asg[2][0] === "-" ? "减" : asg[2][0] === "*" ? "乘" : "运算");
      return op + "：" + clip(asg[1], 18) + " ← " + clip(asg[3], 40);
    }
    /* 函数/方法调用 */
    const call = raw.match(/^\s*([\w.]+)\s*\(/);
    if (call) return "调用 " + call[1] + "()";
    if (/^\s*[\w.]+\s*$/.test(raw)) return "取出 " + raw.trim() + " 的值";
    if (/^\s*["'][\s\S]*["']\s*,?\s*$/.test(raw)) return "一个字符串字面量";
    return "表达式";
  }

  /* ---------------- 主入口 ---------------- */
  function analyze(code) {
    const src = String(code || "").replace(/\r\n?/g, "\n");
    const lines = src.split("\n");

    /* 特性：同一特性只报一次，附带命中的那一小段 */
    const features = [];
    FEATURES.forEach((f) => {
      const re = new RegExp(f.re.source, f.re.flags.includes("m") ? f.re.flags : f.re.flags + "");
      const m = src.match(re);
      if (!m) return;
      let hit = m[0].trim();
      if (f.key === "unpack") hit = hit.replace(/^[(,\s]+/, "");
      if (hit.length > 62) hit = hit.slice(0, 60) + "…";
      features.push({ key: f.key, name: f.name, hit: hit, desc: f.desc, tip: f.tip });
    });

    /* 逐行说明 */
    const rows = [];
    lines.forEach((text, i) => {
      const t = text.trim();
      if (!t) return;
      rows.push({ n: i + 1, code: text, note: lineNote(text) });
    });

    /* 简单统计 */
    const stat = {
      lines: rows.length,
      blank: lines.filter((l) => !l.trim()).length,
      comment: lines.filter((l) => /^\s*#/.test(l)).length,
      indent: (src.match(/\n( +|\t)/g) || []).length
    };

    return { features: features, rows: rows, stat: stat };
  }

  window.CodeExplain = { analyze: analyze, FEATURES: FEATURES };
})();
