/* ==========================================================
   Explain：代码释义（独立模块 #/explain + 全局悬浮小球）
   - 本地引擎拆语法特性 / 逐行说明 / 易错点
   - 可选让 AI 再讲一遍（流式）
   - 做题时点右下角小球，可一键读取编辑器里的代码
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS, toast } = window.U;

  const SAMPLE =
    "#include <stdio.h>\n"
    + "#define N 5\n\n"
    + "int main(void) {\n"
    + "    int a[N] = {5, 3, 8, 1, 9};\n"
    + "    int sum = 0, i;\n"
    + "    for (i = 0; i < N; i++) {\n"
    + "        sum += a[i];\n"
    + "    }\n"
    + "    printf(\"sum = %d, avg = %.2f\\n\", sum, (double)sum / N);\n"
    + "    return 0;\n"
    + "}";

  const QUICK = [
    { name: "指针遍历数组", code: "int a[5] = {1, 2, 3, 4, 5};\nint *p = a;\nfor (int i = 0; i < 5; i++) {\n    printf(\"%d \", *(p + i));\n}" },
    { name: "结构体与 typedef", code: "typedef struct {\n    char name[20];\n    int age;\n} Student;\n\nStudent s = {\"小明\", 19};\nprintf(\"%s %d\\n\", s.name, s.age);" },
    { name: "字符串比较与复制", code: "char a[32] = \"hello\";\nchar b[32];\nstrcpy(b, a);\nif (strcmp(a, b) == 0) {\n    printf(\"same, len=%zu\\n\", strlen(a));\n}" },
    { name: "动态内存", code: "int n = 10;\nint *p = (int *)malloc(n * sizeof(int));\nif (p == NULL) return 1;\nfor (int i = 0; i < n; i++) p[i] = i * i;\nfree(p);\np = NULL;" },
    { name: "文件读写", code: "FILE *fp = fopen(\"data.txt\", \"r\");\nif (!fp) { perror(\"open\"); return 1; }\nchar line[128];\nwhile (fgets(line, sizeof(line), fp)) {\n    printf(\"%s\", line);\n}\nfclose(fp);" },
    { name: "位运算控制寄存器", code: "#define LED_PIN 3\nunsigned char port = 0x00;\nport |= (1 << LED_PIN);      // 置 1\nport &= ~(1 << LED_PIN);     // 清 0\nport ^= (1 << LED_PIN);      // 翻转\nif (port & (1 << LED_PIN)) { /* 读到高电平 */ }" },
    { name: "宏与条件编译", code: "#define MAX(a, b) ((a) > (b) ? (a) : (b))\n#define DEBUG 1\n\nint m = MAX(3, 7);\n#if DEBUG\nprintf(\"max=%d\\n\", m);\n#endif" },
    { name: "冒泡排序", code: "void bubble(int a[], int n) {\n    for (int i = 0; i < n - 1; i++)\n        for (int j = 0; j < n - 1 - i; j++)\n            if (a[j] > a[j + 1]) {\n                int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t;\n            }\n}" },
    { name: "递归求阶乘", code: "long fact(int n) {\n    if (n <= 1) return 1;\n    return n * fact(n - 1);\n}" },
    { name: "链表的节点插入", code: "typedef struct Node {\n    int val;\n    struct Node *next;\n} Node;\n\nNode *head = NULL;\nNode *p = (Node *)malloc(sizeof(Node));\np->val = 42;\np->next = head;\nhead = p;" }
  ];

  function newState() {
    return { code: "", result: null, aiText: "", aiBusy: false, aiError: "" };
  }

  const pageState = newState();
  const ballState = newState();
  const ball = { open: false, built: false };

  /* ---------------- 片段渲染 ---------------- */

  function resultHTML(r) {
    const feat = r.features.length
      ? '<div class="ex-feats">'
      + r.features.map((f) =>
        '<div class="ex-feat">'
        + '<div class="ef-top"><b>' + esc(f.name) + '</b><code>' + esc(f.hit) + "</code></div>"
        + "<p>" + esc(f.desc) + "</p>"
        + '<div class="ef-tip">' + ICONS.bulb + esc(f.tip) + "</div>"
        + "</div>").join("")
      + "</div>"
      : '<div class="ex-none">没有识别到特殊语法，这就是一段直白的普通代码。</div>';

    const rows = r.rows.length
      ? '<div class="ex-lines">'
      + '<div class="el-head"><span>行</span><span>代码</span><span>在做什么</span></div>'
      + r.rows.map((x) =>
        '<div class="el-row">'
        + '<span class="el-n">' + x.n + "</span>"
        + "<code>" + esc(x.code) + "</code>"
        + '<span class="el-note">' + esc(x.note) + "</span>"
        + "</div>").join("")
      + "</div>"
      : '<div class="ex-none">没有可分析的代码行。</div>';

    return '<div class="ex-summary">'
      + "<span>" + r.stat.lines + " 行有效代码</span>"
      + "<span>" + r.features.length + " 个语法特性</span>"
      + "<span>" + r.stat.comment + " 行注释</span>"
      + "</div>"
      + '<h3 class="ex-h">识别到的语法特性</h3>' + feat
      + '<h3 class="ex-h">逐行说明</h3>' + rows;
  }

  function hintHTML() {
    return '<div class="explain-hint">'
      + '<div class="eh-ico">' + ICONS.bulb + "</div>"
      + "<h3>它会告诉你什么</h3>"
      + '<div class="eh-grid">'
      + '<div><b>用的是哪些语法</b><span>指针、结构体、宏、位运算、动态内存…… 一眼看出这段代码用了什么</span></div>'
      + '<div><b>每一行在干什么</b><span>按行给出中文说明，不用逐字查文档</span></div>'
      + '<div><b>哪里容易踩坑</b><span>每类语法附一条实战提醒，比如数组越界、scanf 漏 &、野指针</span></div>'
      + "</div></div>";
  }

  function inputHTML(key, st, compact) {
    return '<div class="explain-input' + (compact ? " compact" : "") + '">'
      + '<div class="ei-head">'
      + "<b>贴一段 C 代码</b>"
      + "<span>支持多行，本地分析，不上传</span>"
      + '<button class="btn btn-sm btn-ghost" data-ex-act="grab" title="把练习编辑器里的代码直接拿过来">读取编辑器</button>'
      + '<button class="btn btn-sm btn-ghost" data-ex-act="sample">填入示例</button>'
      + "</div>"
      + '<textarea class="ex-code" id="ex-' + key + '-code" spellcheck="false" '
      + 'autocapitalize="off" autocomplete="off" autocorrect="off" enterkeyhint="enter" '
      + 'placeholder="例如：int sum = 0; for (int i = 0; i < n; i++) sum += a[i];">' + esc(st.code) + "</textarea>"
      + '<div class="ei-actions">'
      + '<button class="btn btn-primary" data-ex-act="run">' + ICONS.bulb + " 解释这段代码</button>"
      + '<button class="btn" data-ex-act="ai">' + ICONS.ai + " 让 AI 详细讲解</button>"
      + '<button class="btn btn-ghost" data-ex-act="clear">清空</button>'
      + '<span class="spacer"></span>'
      + '<span class="ei-hint">Ctrl / ⌘ + Enter 直接解释</span>'
      + "</div></div>";
  }

  function aiHTML(key, st) {
    if (st.aiBusy) {
      return '<div class="ex-ai-box"><div class="ex-ai-head">' + ICONS.ai + " AI 正在讲解"
        + '<span class="thinking"><i></i><i></i><i></i></span></div>'
        + '<div class="ex-ai-body" id="ex-' + key + '-ai-body">' + (st.aiText ? window.AI.renderText(st.aiText) : "") + "</div></div>";
    }
    if (st.aiError) {
      return '<div class="ex-ai-box err"><div class="ex-ai-head">' + ICONS.ai + " AI 讲解失败</div>"
        + '<div class="ex-ai-body">' + esc(st.aiError) + "</div></div>";
    }
    if (st.aiText) {
      return '<div class="ex-ai-box"><div class="ex-ai-head">' + ICONS.ai + " AI 讲解"
        + '<button class="icon-btn" data-ex-act="ai-clear" title="清空">' + ICONS.x + "</button></div>"
        + '<div class="ex-ai-body">' + window.AI.renderText(st.aiText) + "</div></div>";
    }
    return "";
  }

  /* ---------------- 独立页面 ---------------- */

  function view() {
    return '<div class="page">'
      + '<h1 class="page-title">代码释义</h1>'
      + '<p class="page-sub">把任意 C 代码贴进来，本地引擎先拆成「用了哪些语法 / 每行在做什么 / 哪里会踩坑」，'
      + "需要更口语的解释再交给 AI。做题时也能用——右下角那颗绿色的球随时待命，"
      + "还能一键读取编辑器里你正在写的代码。</p>"
      + '<div class="explain-wrap">'
      + inputHTML("page", pageState, false)
      + '<div id="ex-page-result">' + (pageState.result ? resultHTML(pageState.result) : hintHTML()) + "</div>"
      + '<div id="ex-page-ai">' + aiHTML("page", pageState) + "</div>"
      + quickHTML()
      + "</div></div>";
  }

  function quickHTML() {
    return '<div class="ex-quick">'
      + '<div class="eq-head">' + ICONS.bulb + "<b>常见写法，点一下直接看释义</b></div>"
      + '<div class="eq-list">'
      + QUICK.map((q, i) => '<button class="chip" data-ex-quick="' + i + '">' + esc(q.name) + "</button>").join("")
      + "</div></div>";
  }

  /* ---------------- 悬浮小球 ---------------- */

  function buildBall() {
    if (ball.built) return;
    const wrap = document.createElement("div");
    wrap.className = "ex-widget";
    wrap.innerHTML =
      '<div class="ex-ball" hidden>'
      + '  <div class="ex-ball-head">'
      + '    <span class="ex-ball-ico">' + ICONS.doc + "</span>"
      + "    <b>代码释义</b>"
      + '    <span class="ex-ball-tag">本地引擎</span>'
      + '    <span style="flex:1"></span>'
      + '    <button class="icon-btn" data-ex-act="page" title="在完整页面里打开">' + ICONS.arrow + "</button>"
      + '    <button class="icon-btn" data-ex-act="close" title="收起">' + ICONS.x + "</button>"
      + "  </div>"
      + '  <div class="ex-ball-body" id="ex-ball-body"></div>'
      + "</div>"
      + '<button class="ex-fab" id="ex-fab" aria-label="代码释义">' + ICONS.doc + "</button>";
    document.body.appendChild(wrap);

    wrap.addEventListener("click", (e) => {
      if (e.target.closest("#ex-fab")) { toggle(); return; }
      const act = e.target.closest("[data-ex-act]");
      if (!act) return;
      const a = act.dataset.exAct;
      if (a === "close") toggle(false);
      else if (a === "page") { toggle(false); goPage(ballState.code); }
      else handleAct(a, "ball", ballState, act);
    });
    wrap.addEventListener("input", onInput);
    wrap.addEventListener("keydown", onKey);
    wrap.addEventListener("compositionstart", onCompStart, true);
    wrap.addEventListener("compositionend", onCompEnd, true);
    ball.built = true;
  }

  function bodyHTML() {
    return inputHTML("ball", ballState, true)
      + '<div id="ex-ball-result">' + (ballState.result ? resultHTML(ballState.result) : hintHTML()) + "</div>"
      + '<div id="ex-ball-ai">' + aiHTML("ball", ballState) + "</div>";
  }

  function paintBall() {
    buildBall();
    const host = document.getElementById("ex-ball-body");
    if (host) host.innerHTML = bodyHTML();
  }

  function toggle(force) {
    buildBall();
    ball.open = force != null ? force : !ball.open;
    const panel = document.querySelector(".ex-ball");
    const fab = document.getElementById("ex-fab");
    if (!panel) return;
    if (ball.open) {
      if (!document.getElementById("ex-ball-body").dataset.painted) {
        paintBall();
        document.getElementById("ex-ball-body").dataset.painted = "1";
      }
      panel.hidden = false;
      if (fab) fab.classList.add("open");
      const ta = document.getElementById("ex-ball-code");
      if (ta && !ta.value && ballState.code) ta.value = ballState.code;
    } else {
      panel.hidden = true;
      if (fab) fab.classList.remove("open");
    }
  }

  /* 从练习页/任意位置带着代码打开 */
  function openWith(code, title) {
    buildBall();
    if (code != null && String(code).trim()) {
      ballState.code = String(code);
      ballState.result = null;
      ballState.aiText = "";
      ballState.aiError = "";
      paintBall();
      document.getElementById("ex-ball-body").dataset.painted = "1";
      toggle(true);
      run("ball", ballState);
      if (title) toast("已载入「" + title + "」的代码，正在拆解", "ok");
    } else {
      toggle(true);
    }
  }

  function goPage(code) {
    if (code != null && String(code).trim()) {
      pageState.code = String(code);
      pageState.result = null;
      pageState.aiText = "";
      pageState.aiError = "";
    }
    if (location.hash.replace(/^#/, "").replace(/^\//, "") === "explain") {
      if (window.App) window.App.render();
    } else {
      location.hash = "#/explain";
    }
  }

  /* ---------------- 行为 ---------------- */

  function syncCode(key, st) {
    const ta = document.getElementById("ex-" + key + "-code");
    if (ta) st.code = ta.value;
  }

  function run(key, st) {
    if (!window.CodeExplain) { toast("释义引擎未加载", "bad"); return; }
    syncCode(key, st);
    if (!st.code.trim()) { toast("先贴一段代码进来", "bad"); return; }
    st.result = window.CodeExplain.analyze(st.code);
    const host = document.getElementById("ex-" + key + "-result");
    if (host) host.innerHTML = resultHTML(st.result);
    toast("识别到 " + st.result.features.length + " 个语法特性", "ok");
  }

  async function runAI(key, st) {
    if (st.aiBusy) return;
    syncCode(key, st);
    if (!st.code.trim()) { toast("先贴一段代码进来", "bad"); return; }
    if (!window.AI.available()) { toast("还没配置 AI，请在右上角设置里填 Key", "bad"); return; }

    st.aiBusy = true;
    st.aiText = "";
    st.aiError = "";
    const host = document.getElementById("ex-" + key + "-ai");
    if (host) {
      host.innerHTML = aiHTML(key, st);
      host.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    const body = document.getElementById("ex-" + key + "-ai-body");

    try {
      await window.AI.chat([
        { role: "system", content: "你是一位中文 C 语言讲师，擅长把代码讲透。回答要具体、准确、不说客套话。" },
        {
          role: "user",
          content: "请解释下面这段 C 代码：\n\n```c\n" + st.code + "\n```\n\n"
            + "按这个结构回答，用 Markdown：\n"
            + "1. **这段代码在做什么**（两句话概括目标）\n"
            + "2. **关键语法点**（3-5 条，每条说明这个写法为什么这么用）\n"
            + "3. **逐行讲解**（只讲不直白的行，普通赋值跳过）\n"
            + "4. **可改进之处**（比如更安全的写法：数组边界、指针判空、fgets 替代 gets）\n\n"
            + "如果代码有语法错误或明显 bug，直接指出来。总长度控制在 500 字以内。"
        }
      ], (piece) => {
        st.aiText += piece;
        if (body) body.innerHTML = window.AI.renderText(st.aiText);
      }, { temperature: 0.3, maxTokens: 1600 });

      st.aiBusy = false;
      if (host) host.innerHTML = aiHTML(key, st);
    } catch (e) {
      st.aiBusy = false;
      st.aiError = e.message || "调用失败";
      if (host) host.innerHTML = aiHTML(key, st);
      toast("AI 讲解失败：" + st.aiError.slice(0, 40), "bad");
    }
  }

  /* 读取练习页编辑器 / 补全题里的代码 */
  function grabCode() {
    const ta = document.querySelector(".editor-body textarea");
    if (ta && ta.value.trim()) return ta.value;
    const inputs = document.querySelectorAll(".fill-input");
    if (inputs.length) {
      const blanked = Array.from(inputs).map((i) => (i.value || "___")).join(", ");
      return "// 补全题当前填写：" + blanked;
    }
    return "";
  }

  function handleAct(act, key, st, el) {
    if (act === "run") { run(key, st); return; }
    if (act === "ai") { runAI(key, st); return; }
    if (act === "sample") {
      st.code = SAMPLE;
      st.result = null;
      st.aiText = "";
      st.aiError = "";
      const ta = document.getElementById("ex-" + key + "-code");
      if (ta) ta.value = SAMPLE;
      run(key, st);
      return;
    }
    if (act === "grab") {
      const code = grabCode();
      if (!code) { toast("当前页面没有可读取的代码，先去练习页试试", "bad"); return; }
      st.code = code;
      st.result = null;
      const ta = document.getElementById("ex-" + key + "-code");
      if (ta) ta.value = code;
      run(key, st);
      toast("已读取当前代码", "ok");
      return;
    }
    if (act === "clear") {
      st.code = "";
      st.result = null;
      st.aiText = "";
      st.aiError = "";
      const ta = document.getElementById("ex-" + key + "-code");
      if (ta) { ta.value = ""; ta.focus(); }
      const r1 = document.getElementById("ex-" + key + "-result");
      if (r1) r1.innerHTML = hintHTML();
      const r2 = document.getElementById("ex-" + key + "-ai");
      if (r2) r2.innerHTML = "";
      return;
    }
    if (act === "ai-clear") {
      st.aiText = "";
      st.aiError = "";
      const r2 = document.getElementById("ex-" + key + "-ai");
      if (r2) r2.innerHTML = "";
    }
  }

  /* 中文输入法组词期间只让输入法自己管内容，不插手 state（否则部分输入法会取消组词） */
  let composing = false;

  function isCodeBox(el) { return !!el && /^ex-(page|ball)-code$/.test(el.id || ""); }
  function boxState(el) { return (el.id || "").indexOf("page") > 0 ? pageState : ballState; }

  function onInput(e) {
    if (!isCodeBox(e.target)) return;
    if (composing || e.isComposing) return;
    boxState(e.target).code = e.target.value;
  }

  function onCompStart(e) {
    if (isCodeBox(e.target)) composing = true;
  }

  function onCompEnd(e) {
    if (!isCodeBox(e.target)) return;
    composing = false;
    boxState(e.target).code = e.target.value;
  }

  function onKey(e) {
    if (!/^ex-(page|ball)-code$/.test(e.target.id)) return;
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const key = e.target.id.indexOf("page") > 0 ? "page" : "ball";
      run(key, key === "page" ? pageState : ballState);
    }
  }

  /* ---------------- 挂载 ---------------- */

  function mount(root) {
    if (root._exClick) root.removeEventListener("click", root._exClick);
    if (root._exInput) root.removeEventListener("input", root._exInput);
    if (root._exKey) root.removeEventListener("keydown", root._exKey);
    if (root._exCompStart) root.removeEventListener("compositionstart", root._exCompStart, true);
    if (root._exCompEnd) root.removeEventListener("compositionend", root._exCompEnd, true);

    const onClick = (e) => {
      const quick = e.target.closest("[data-ex-quick]");
      if (quick) {
        const q = QUICK[Number(quick.dataset.exQuick)];
        if (!q) return;
        pageState.code = q.code;
        pageState.result = null;
        pageState.aiText = "";
        pageState.aiError = "";
        const ta = document.getElementById("ex-page-code");
        if (ta) ta.value = q.code;
        run("page", pageState);
        return;
      }
      const act = e.target.closest("[data-ex-act]");
      if (act) handleAct(act.dataset.exAct, "page", pageState, act);
    };

    root._exClick = onClick;
    root._exInput = onInput;
    root._exKey = onKey;
    root._exCompStart = onCompStart;
    root._exCompEnd = onCompEnd;
    root.addEventListener("click", onClick);
    root.addEventListener("input", onInput);
    root.addEventListener("keydown", onKey);
    root.addEventListener("compositionstart", onCompStart, true);
    root.addEventListener("compositionend", onCompEnd, true);
  }

  function initBall() {
    buildBall();
  }

  window.Explain = { view, mount, openWith, initBall, toggle };
})();
