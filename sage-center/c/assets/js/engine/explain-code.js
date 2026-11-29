/* ==========================================================
   CodeExplain：C 代码的本地释义引擎
   输出：{ features[], rows[], stat{} }
   - features：识别到的语法/库函数，附一句它解决什么问题 + 一条坑
   - rows：逐行中文说明
   - 全部在浏览器本地完成，不上传代码
   ========================================================== */
(function () {
  "use strict";

  /* ---------------- 语法特性库 ---------------- */
  const FEATURES = [
    { name: "预处理指令 #include", re: /^\s*#\s*include\s*[<"]([^>"]+)[>"]/m,
      desc: "把标准库或自定义头文件的声明「抄」到这一行位置，编译器才知道 printf、malloc 这些名字怎么用。",
      tip: "自己写的头文件用双引号 \"my.h\"，标准库用尖括号 <stdio.h>。" },
    { name: "宏定义 #define", re: /^\s*#\s*define\s+(\w+)(\([^)]*\))?/m,
      desc: "预处理器做纯文本替换，常用于常量和带参宏，不占用运行时开销。",
      tip: "带参宏的每个参数都要加括号，否则 a*b 展开后会因为优先级出错；能用 const/inline 就别用宏。" },
    { name: "条件编译 #ifdef", re: /^\s*#\s*(if|ifdef|ifndef|elif|else|endif)\b/m,
      desc: "按条件决定哪段代码参与编译，常用于调试开关和多平台适配。",
      tip: "头文件守卫 #ifndef X_H / #define X_H / #endif 就是它最常见的用法。" },
    { name: "主函数 main", re: /\bint\s+main\s*\(/,
      desc: "程序的入口，操作系统从这里开始执行，返回值交给系统（0 表示正常）。",
      tip: "标准写法是 int main(void) 或 int main(int argc, char *argv[])，结尾 return 0。" },
    { name: "变量声明", re: /\b(int|char|float|double|long|short|unsigned|signed|size_t)\s+\w+/,
      desc: "在内存里划一块空间并规定如何解释这段字节：整数、字符还是浮点。",
      tip: "局部变量不初始化就是随机值；声明时顺手赋值，能省掉一半诡异 bug。" },
    { name: "for 循环", re: /\bfor\s*\(/,
      desc: "把「初始化 → 判断 → 执行 → 更新」压缩在一行，最适合次数已知的遍历。",
      tip: "注意边界：i < n 是 0~n-1；写成 i <= n 就会多跑一次并可能越界。" },
    { name: "while 循环", re: /\bwhile\s*\(/,
      desc: "条件为真就反复执行，适合次数未知、靠条件退出的场景。",
      tip: "循环体里一定要有让条件变化的语句，否则就是死循环。" },
    { name: "do-while 循环", re: /\bdo\s*\{/,
      desc: "先执行一次再判断，保证循环体至少跑一次，常用于输入校验。",
      tip: "while(...) 后面别忘了分号，这是 C 里少数必须以分号结尾的复合语句。" },
    { name: "分支 if / else", re: /\bif\s*\(/,
      desc: "按条件选择执行路径，是程序做判断的基本手段。",
      tip: "判断相等是 ==，不是 =；把常量写左边（0 == x）可以让漏写等号直接编译报错。" },
    { name: "多分支 switch", re: /\bswitch\s*\(/,
      desc: "对一个整型/字符表达式做多路分支，比一长串 else if 更清晰。",
      tip: "每个 case 结尾记得 break，否则会「穿透」继续执行下一个分支。" },
    { name: "printf 格式化输出", re: /\bprintf\s*\(/,
      desc: "按格式串把数据写到标准输出，%d 整数、%f 浮点、%s 字符串、%c 字符。",
      tip: "格式符和参数类型必须一一对应，%d 传 double 会输出垃圾值；想输出百分号写 %%。" },
    { name: "scanf 格式化输入", re: /\bscanf\s*\(/,
      desc: "按格式从标准输入读数据，普通变量要传地址（加 &）。",
      tip: "读 double 必须用 %lf；%s 读字符串遇空格就停，且不检查长度。" },
    { name: "数组", re: /\b\w+\s*\[\s*\d*\s*\]/,
      desc: "一段连续内存，用下标访问；名字在表达式里会退化成首元素地址。",
      tip: "C 不检查越界，a[10] 越界也可能「正常」运行，然后在别处炸掉。" },
    { name: "字符串与 string.h", re: /\b(strlen|strcpy|strncpy|strcmp|strcat|strstr|memset|memcpy|sprintf)\s*\(/,
      desc: "C 没有字符串类型，用 char 数组 + '\\0' 结尾表示，这些函数负责长度、复制、比较、拼接。",
      tip: "strcpy 不检查目标容量，优先用 strncpy/snprintf；strcmp 返回 0 才表示相等。" },
    { name: "指针", re: /\*\s*\w+|\b\w+\s*=\s*&\w+/,
      desc: "指针保存的是地址，* 解引用取内容，& 取变量地址。它是 C 的灵魂，也是段错误的头号来源。",
      tip: "指针必须先指向有效内存再解引用；释放后立刻置 NULL，避免野指针。" },
    { name: "动态内存 malloc / free", re: /\b(malloc|calloc|realloc|free)\s*\(/,
      desc: "在堆上按字节申请内存，生命周期由你控制，可以跨函数存活。",
      tip: "malloc 可能返回 NULL 要判空；申请与释放必须一一对应；free 后不要再访问。" },
    { name: "结构体 struct", re: /\bstruct\s+\w+\s*\{/,
      desc: "把多个不同类型的字段打包成一个整体，用来描述「一个学生」「一条记录」。",
      tip: "结构体变量用 . 访问成员，指针用 ->；比较大小时不能直接 ==，要逐字段比较。" },
    { name: "typedef 类型别名", re: /\btypedef\b/,
      desc: "给已有类型起个短名字，让 struct node 这种写法变成 Node。",
      tip: "typedef struct {...} Node; 是最常见的组合，注意结尾的分号。" },
    { name: "枚举 enum", re: /\benum\s+\w*/,
      desc: "给一组整型常量起名字，让状态码可读，本质还是 int。",
      tip: "枚举值默认从 0 开始递增；不要依赖它做输入输出的字符串。" },
    { name: "联合体 union", re: /\bunion\s+\w+/,
      desc: "所有成员共用同一块内存，同一时刻只有一个成员有效，用来节省空间或做类型双关。",
      tip: "写一个成员会覆盖另一个，读之前必须清楚当前存的是哪个。" },
    { name: "函数定义 / 调用", re: /^[A-Za-z_][\w \*]*\s+([A-Za-z_]\w*)\s*\([^;]*\)\s*\{/m,
      desc: "把一段逻辑封装成可复用的单元，参数传值、数组传地址。",
      tip: "C 的函数参数默认是值传递，想修改调用方的变量必须传指针。" },
    { name: "递归", re: /\b(\w+)\s*\([^)]*\)\s*\{[\s\S]*?\b\1\s*\(/,
      desc: "函数直接或间接调用自己，把大问题拆成同构的小问题。",
      tip: "必须写终止条件，否则栈会溢出；递归深度大时改用循环。" },
    { name: "文件操作 FILE*", re: /\b(fopen|fclose|fgets|fprintf|fscanf|fread|fwrite)\s*\(/,
      desc: "用 FILE 指针读写磁盘文件，模式 \"r\" 读、\"w\" 覆盖写、\"a\" 追加。",
      tip: "fopen 可能返回 NULL 要判断；打开后必须 fclose，否则数据可能没落盘。" },
    { name: "位运算", re: /<<|>>|&|\||\^|~/,
      desc: "直接操作二进制位，单片机里配置寄存器、做标志位几乎全靠它。",
      tip: "置位用 |= (1<<n)，清零用 &= ~(1<<n)，取反用 ^= (1<<n)；优先级低于比较，记得加括号。" },
    { name: "三目运算符", re: /\?[^:;]+:/,
      desc: "a ? b : c，条件成立取 b，否则取 c，适合简单的二选一。",
      tip: "嵌套三目可读性很差，超过一层就改用 if。" },
    { name: "const 常量", re: /\bconst\b/,
      desc: "告诉编译器这个值不该被改，属于「只读」约束，能在编译期挡掉误写。",
      tip: "const char *p 是内容不可改，char * const p 是指针本身不可改，位置不同含义不同。" },
    { name: "static 静态存储", re: /\bstatic\b/,
      desc: "修饰局部变量时让它只初始化一次、跨调用保留值；修饰全局变量/函数时限制在本文件内可见。",
      tip: "函数内的 static 变量不在栈上，递归时要特别小心共享状态。" },
    { name: "自增自减", re: /\+\+|--/,
      desc: "i++ 先用后加，++i 先加后用，循环里两者结果一样但语义不同。",
      tip: "不要在同一个表达式里对同一变量多次 ++，C 标准说这是未定义行为。" }
  ];

  /* ---------------- 逐行说明 ---------------- */

  function noteFor(raw, ctx) {
    const t = raw.trim();
    if (!t) return "";
    if (/^\/\//.test(t)) return "注释，编译器会忽略";
    if (/^\/\*/.test(t)) return "块注释开始";
    if (/^\*/.test(t) && ctx.inBlock) return "块注释内容";
    if (/^\*\/$/.test(t)) return "块注释结束";
    if (/^#\s*include/.test(t)) {
      const m = t.match(/[<"]([^>"]+)[>"]/);
      return "引入头文件 " + (m ? m[1] : "") + "，后面的函数才能被识别";
    }
    if (/^#\s*define/.test(t)) {
      const m = t.match(/#\s*define\s+(\w+)/);
      return "定义宏 " + (m ? m[1] : "") + "，编译前做文本替换";
    }
    if (/^#\s*(if|ifdef|ifndef)/.test(t)) return "条件编译开始，按宏决定是否编译这段";
    if (/^#\s*endif/.test(t)) return "条件编译结束";
    if (/^\}\s*;?$/.test(t)) return "代码块结束";
    if (/^\{$/.test(t) || /\{\s*$/.test(t)) return "代码块开始";
    if (/\bint\s+main\s*\(/.test(t)) return "程序入口 main，从这里的第一个语句开始执行";
    if (/^(void|int|char|float|double|long|short|unsigned|signed|struct\s+\w+|size_t)\b[^;]*\([^;]*\)\s*\{?$/.test(t) && !/\b(if|for|while|switch|return)\b/.test(t)) {
      const m = t.match(/([A-Za-z_]\w*)\s*\(/);
      return "定义函数 " + (m ? m[1] : "") + "()";
    }
    if (/^return\b/.test(t)) {
      const v = t.replace(/^return\s*/, "").replace(/;$/, "").trim();
      return v ? "返回 " + v + " 给调用方" : "提前结束函数";
    }
    if (/^for\s*\(/.test(t)) {
      const m = t.match(/for\s*\(\s*(?:int\s+)?(\w+)\s*=\s*([^;]+);\s*\1\s*(<=?|>=?|!=)\s*([^;]+);/);
      if (m) return "循环：" + m[1] + " 从 " + m[2].trim() + " 开始，条件 " + m[3] + " " + m[4].trim() + "，每轮更新";
      return "循环开始，按括号里的条件重复执行";
    }
    if (/^while\s*\(/.test(t)) return "条件成立就重复执行循环体";
    if (/^do\b/.test(t)) return "先执行一轮循环体，再判断条件";
    if (/^if\s*\(/.test(t)) {
      const m = t.match(/if\s*\(([^)]*)\)/);
      return "判断 " + (m ? m[1].trim() : "条件") + "，成立才进入";
    }
    if (/^else\s+if/.test(t)) return "上面条件不成立时，再判断这一条";
    if (/^else\b/.test(t)) return "以上条件都不成立时走这里";
    if (/^switch\s*\(/.test(t)) return "按表达式的值跳到对应 case";
    if (/^case\b/.test(t)) return "匹配到这个值时执行";
    if (/^break\s*;/.test(t)) return "跳出当前 switch 或循环";
    if (/^continue\s*;/.test(t)) return "跳过本轮剩下的语句，直接进入下一轮";
    if (/^printf\s*\(/.test(t)) {
      const m = t.match(/"((?:[^"\\]|\\.)*)"/);
      return "格式化输出" + (m ? "：" + m[1].replace(/\\n/g, "⏎").slice(0, 30) : "");
    }
    if (/^scanf\s*\(/.test(t)) return "从键盘按格式读入，注意普通变量要加 &";
    if (/^puts\s*\(/.test(t)) return "输出一行字符串并自动换行";
    if (/^fgets\s*\(/.test(t)) return "安全地读一行（可限制长度），比 gets 可靠";
    if (/^strcpy\s*\(/.test(t)) return "复制字符串，目标空间必须足够大";
    if (/^strcmp\s*\(/.test(t)) return "比较两个字符串，返回 0 表示完全相同";
    if (/^strlen\s*\(/.test(t)) return "求字符串长度，不含结尾的 '\\0'";
    if (/^memset\s*\(/.test(t)) return "把一段内存按字节填充，常用于整体清零";
    if (/^malloc\s*\(/.test(t)) return "在堆上申请内存，返回首地址，失败返回 NULL";
    if (/^free\s*\(/.test(t)) return "释放之前 malloc 的内存，避免泄漏";
    if (/^fopen\s*\(/.test(t)) return "打开文件，得到 FILE*，失败返回 NULL";
    if (/^fclose\s*\(/.test(t)) return "关闭文件，刷新缓冲区";
    if (/\bstruct\b/.test(t) && /\{/.test(t)) return "定义结构体类型，把多个字段打包在一起";
    if (/^typedef\b/.test(t)) return "给类型起别名";
    if (/\b\w+\s*\[\s*\w*\s*\]\s*=/.test(t)) {
      const m = t.match(/(\w+)\s*\[/);
      return "定义并初始化数组 " + (m ? m[1] : "");
    }
    if (/\b\w+\s*\[\s*\w+\s*\]\s*=/.test(t)) {
      const m = t.match(/(\w+)\s*\[\s*([^\]]+)\]/);
      return "给数组元素 " + (m ? m[1] + "[" + m[2] + "]" : "") + " 赋值";
    }
    if (/^\w+\s*(\+\+|--)\s*;/.test(t)) return "变量自增/自减，常用来推进循环";
    if (/^(\w+)\s*(\+=|-=|\*=|\/=|%=)\s*(.+);/.test(t)) {
      const m = t.match(/^(\w+)\s*(\+=|-=|\*=|\/=|%=)\s*(.+);/);
      return m[1] + " 在自身基础上做 " + m[2][0] + " 运算，等价于 " + m[1] + " = " + m[1] + " " + m[2][0] + " " + m[3];
    }
    if (/^\w+\s*=\s*.+;$/.test(t)) {
      const m = t.match(/^(\w+)\s*=\s*(.+);$/);
      return "把 " + (m ? m[2] : "右边表达式") + " 的值赋给 " + (m ? m[1] : "");
    }
    if (/^\w+\s*\(.*\)\s*;$/.test(t)) {
      const m = t.match(/^(\w+)\s*\(/);
      return "调用函数 " + (m ? m[1] : "") + "()";
    }
    if (/\breturn\b/.test(t)) return "返回结果并结束函数";
    if (/^\w+\s*;$/.test(t)) return "声明变量 " + t.replace(";", "");
    return "";
  }

  function rowsOf(code) {
    const lines = code.split("\n");
    const rows = [];
    let inBlock = false;
    lines.forEach((raw, i) => {
      const t = raw.trim();
      if (!t) return;
      const note = noteFor(raw, { inBlock: inBlock });
      if (/^\/\*/.test(t) && !/\*\//.test(t)) inBlock = true;
      if (/\*\//.test(t)) inBlock = false;
      if (rows.length < 200) {
        rows.push({ n: i + 1, code: raw.replace(/\t/g, "    ").slice(0, 120), note: note });
      }
    });
    return rows;
  }

  function analyze(code) {
    const src = String(code || "");
    const features = [];
    const seen = {};

    FEATURES.forEach((f) => {
      const m = src.match(f.re);
      if (!m) return;
      if (seen[f.name]) return;
      seen[f.name] = true;
      features.push({
        name: f.name,
        hit: (m[0] || "").trim().replace(/\s+/g, " ").slice(0, 46),
        desc: f.desc,
        tip: f.tip
      });
    });

    /* 指针只保留一次，避免位运算 & 之外的误判堆叠 */
    const rows = rowsOf(src);
    const lines = src.split("\n");
    const stat = {
      lines: lines.filter((l) => l.trim() && !/^\s*\/\//.test(l)).length,
      comment: lines.filter((l) => /^\s*(\/\/|\/\*|\*)/.test(l)).length
    };

    return { features: features, rows: rows, stat: stat };
  }

  window.CodeExplain = { analyze: analyze };
})();
