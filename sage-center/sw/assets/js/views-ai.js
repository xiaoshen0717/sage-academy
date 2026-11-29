/* ==========================================================
   AI 助手：悬浮聊天窗 / AI 教学 / AI 问题收集 / 整页截图
   ========================================================== */
(function () {
  "use strict";

  const { esc, Store, toast, ICONS } = window.U;
  const AIQ_KEY = "swsage.aiq.v1";
  const WCHAT_KEY = "swsage.ai.chat.v1";
  const TCHAT_KEY = "swsage.ai.teach.v1";

  const SYS_PROMPT = "你是 SwSage 学习工作台里的 SolidWorks 助教。用户多为机械/近机类学生，学习草图、特征、装配、工程图、钣金曲面，部分在备考 CSWA。" +
    "回答要求：中文；直接、具体、有耐心；代码示例用 markdown 代码块；" +
    "如果用户附带了页面截图，说明用户正在学习网站上做题或浏览知识点，请结合截图内容回答；" +
    "系统消息里的【当前题目】【用户当前代码】等文字上下文与截图内容对应，若你看不到图片，就以这些文字为准回答；" +
    "回答不要太长，重点突出，初学者能看懂。";

  /* ================= 整页截图 ================= */

  const H2C_CDNS = [
    "https://cdn.jsdelivr.net/npm/html2canvas-pro@1.5.8/dist/html2canvas-pro.min.js",
    "https://unpkg.com/html2canvas-pro@1.5.8/dist/html2canvas-pro.min.js",
    "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"
  ];

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => { s.remove(); reject(new Error("load fail: " + src)); };
      document.head.appendChild(s);
    });
  }

  let h2cPromise = null;
  function loadH2C() {
    if (window.html2canvas) return Promise.resolve();
    if (!h2cPromise) {
      h2cPromise = H2C_CDNS.reduce(
        (p, url) => p.catch(() => loadScript(url)),
        Promise.reject()
      ).catch(() => { h2cPromise = null; throw new Error("截图库加载失败，请检查网络"); });
    }
    return h2cPromise;
  }

  /* 整页截图：临时展开滚动容器，截完还原 */
  /* 当前页面的「题目区域」：练习页是整块题目面板，答题页是单题舞台 */
  function questionTarget() {
    return document.querySelector("#ex-panel") || document.querySelector(".quiz-stage") || null;
  }

  /* 从 DOM 提取当前题目的文字内容（题干/要求/提示/用户代码/运行结果）。
     部分大模型（如 deepseek-chat）不支持图片输入，截图会被降级丢弃，
     所以题目内容必须同时以文本形式随消息发出，AI 才一定看得到。 */
  function questionContext() {
    const panel = document.querySelector("#ex-panel");
    if (panel) {
      const out = [];
      const h = panel.querySelector(".ex-head h2");
      const req = panel.querySelector(".ex-head .req");
      if (h) out.push("【当前题目】" + h.textContent.trim().slice(0, 80));
      if (req) out.push("【题目要求】" + req.textContent.replace(/\s+/g, " ").trim().slice(0, 600));
      const hint = panel.querySelector("#hint-slot div");
      if (hint) out.push("【思路提示】" + hint.textContent.replace(/\s+/g, " ").trim().slice(0, 300));
      const ta = panel.querySelector(".editor-body textarea");
      if (ta && ta.value.trim()) out.push("【用户当前代码】\n" + ta.value.slice(0, 1500));
      const inputs = panel.querySelectorAll(".fill-input");
      if (inputs.length) {
        const blanks = Array.from(inputs).map((i, k) => "第" + (k + 1) + "空: " + (i.value || "（未填）")).join("；");
        out.push(("【用户已填写】" + blanks).slice(0, 400));
      }
      const res = panel.querySelector(".result-panel");
      if (res) out.push("【运行结果】" + res.textContent.replace(/\s+/g, " ").trim().slice(0, 500));
      if (out.length) return out.join("\n");
    }
    const stage = document.querySelector("#quiz-stage");
    if (stage) {
      const out = [];
      const q = stage.querySelector(".quiz-q");
      if (q) out.push("【当前题目】" + q.textContent.replace(/\s+/g, " ").trim().slice(0, 400));
      const code = stage.querySelector(".quiz-code");
      if (code) out.push("【题目代码】\n" + code.textContent.slice(0, 800));
      const opts = stage.querySelectorAll(".qz-opt, .qz-btn");
      if (opts.length) {
        out.push("【选项】" + Array.from(opts).map((o) => o.textContent.replace(/\s+/g, " ").trim()).join(" | ").slice(0, 400));
        const picked = stage.querySelector(".picked");
        if (picked) out.push("【用户已选】" + picked.textContent.replace(/\s+/g, " ").trim().slice(0, 100));
      }
      const exp = stage.querySelector(".quiz-explain.show");
      if (exp) out.push("【解析】" + exp.textContent.replace(/\s+/g, " ").trim().slice(0, 400));
      if (out.length) return out.join("\n");
    }
    return "";
  }

  async function shotPage(targetEl) {
    await loadH2C();
    const shell = document.querySelector(".shell");
    const view = document.querySelector(".view");
    const saved = [];
    const expand = (el, styles) => {
      if (!el) return;
      saved.push([el, el.getAttribute("style") || ""]);
      Object.assign(el.style, styles);
    };
    expand(document.body, { overflow: "visible" });
    expand(document.documentElement, { overflow: "visible" });
    expand(shell, { height: "auto", overflow: "visible" });
    if (document.querySelector(".main")) expand(document.querySelector(".main"), { height: "auto", overflow: "visible" });
    expand(view, { overflow: "visible", height: "auto", flex: "none" });

    const node = targetEl && targetEl.isConnected ? targetEl : shell;

    let dataUrl = "";
    try {
      const scale = Math.min(window.devicePixelRatio || 1, 1.5);
      let canvas = await window.html2canvas(node, {
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        scale: scale,
        useCORS: true,
        logging: false,
        windowWidth: document.documentElement.clientWidth,
        ignoreElements: (el) => el.classList && (el.classList.contains("ai-widget") || el.classList.contains("ai-panel-wrap"))
      });
      dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      /* 过大则降质重截 */
      if (dataUrl.length > 3800000) {
        canvas = await window.html2canvas(node, {
          backgroundColor: getComputedStyle(document.body).backgroundColor,
          scale: 0.85, useCORS: true, logging: false,
          windowWidth: document.documentElement.clientWidth
        });
        dataUrl = canvas.toDataURL("image/jpeg", 0.75);
      }
    } finally {
      saved.forEach(([el, st]) => {
        if (st) el.setAttribute("style", st); else el.removeAttribute("style");
      });
    }
    return dataUrl;
  }

  /* ================= 提问收集 ================= */

  function recordQ(question, source, hasImg) {
    const list = Store.get(AIQ_KEY, []);
    list.push({
      id: "q" + Date.now() + Math.floor(Math.random() * 100),
      ts: Date.now(),
      source: source || "悬浮窗",
      page: (window.App && window.App.pageTitle) ? window.App.pageTitle() : "",
      question: String(question || "").slice(0, 500),
      hasImg: !!hasImg
    });
    Store.set(AIQ_KEY, list.slice(-300));
  }

  /* ================= 消息数据结构 =================
     msg = { role: "user"|"assistant", text, imgs: [dataUrl] }
  =================================================== */

  function renderMsgHtml(m) {
    if (m.role === "user") {
      return '<div class="ai-msg user"><div class="ai-bubble">'
        + (m.imgs || []).map((u) => '<img class="ai-shot" src="' + u + '" alt="截图">').join("")
        + (m.text ? '<div class="ai-text">' + esc(m.text) + "</div>" : "")
        + "</div></div>";
    }
    return '<div class="ai-msg bot"><div class="ai-avatar">' + ICONS.ai + '</div><div class="ai-bubble md">' + window.AI.renderText(m.text || "") + "</div></div>";
  }

  /* ================= 悬浮聊天窗 ================= */

  const widget = {
    open: false,
    busy: false,
    history: [],
    attach: null,      // 待发送截图 dataUrl
    context: null      // 上下文字符串
  };

  function loadWChat() {
    try { widget.history = JSON.parse(localStorage.getItem(WCHAT_KEY)) || []; }
    catch (e) { widget.history = []; }
  }
  function saveWChat() {
    try { localStorage.setItem(WCHAT_KEY, JSON.stringify(widget.history.slice(-40))); } catch (e) { /* */ }
  }

  /* 当前页面上下文：让 AI 知道用户在哪 */
  function pageContext() {
    const route = (location.hash.replace(/^#\/?/, "") || "home");
    const title = document.querySelector(".page-title, .hero h1");
    const qc = questionContext();
    return "【用户当前页面】" + route + (title ? " · " + title.textContent.trim() : "") + (qc ? "\n" + qc : "");
  }

  function buildWidgetEl() {
    const wrap = document.createElement("div");
    wrap.className = "ai-widget";
    wrap.innerHTML =
      '<div class="ai-panel-wrap" hidden>'
      + '  <div class="ai-panel">'
      + '    <div class="ai-head">'
      + '      <div class="ai-head-title">' + ICONS.ai + "<b>AI 助教</b><span class=\"ai-dot\"></span></div>"
      + '      <div class="ai-head-btns">'
      + '        <button class="icon-btn" data-act="clear" title="清空会话">' + ICONS.trash + "</button>"
      + '        <button class="icon-btn" data-act="close" title="收起">' + ICONS.x + "</button>"
      + "      </div>"
      + "    </div>"
      + '    <div class="ai-body"><div class="ai-empty">有问题随时问我 👋<br>可以点下方 <b>📷 截图</b> 把当前题目拍下来一起发给我。</div></div>'
      + '    <div class="ai-attach" hidden><img alt=""><span data-act="rm-attach">✕</span></div>'
      + '    <div class="ai-inputrow">'
      + '      <button class="icon-btn ai-cam" data-act="shot" title="整页截图并随消息发送">' + ICONS.camera + "</button>"
      + '      <textarea class="ai-input" rows="1" placeholder="输入问题，Enter 发送，Shift+Enter 换行"></textarea>'
      + '      <button class="ai-send" data-act="send">' + ICONS.send + "</button>"
      + "    </div>"
      + "  </div>"
      + "</div>"
      + '<button class="ai-fab" title="AI 助教">' + ICONS.ai + '<span class="ai-fab-badge" hidden>1</span></button>';
    document.body.appendChild(wrap);
    bindWidget(wrap);
    return wrap;
  }

  function widgetEls() {
    const wrap = document.querySelector(".ai-widget");
    return wrap ? {
      wrap,
      panel: wrap.querySelector(".ai-panel-wrap"),
      body: wrap.querySelector(".ai-body"),
      input: wrap.querySelector(".ai-input"),
      attach: wrap.querySelector(".ai-attach"),
      fab: wrap.querySelector(".ai-fab")
    } : null;
  }

  function paintWidgetHistory() {
    const els = widgetEls();
    if (!els) return;
    if (!widget.history.length) {
      els.body.innerHTML = '<div class="ai-empty">有问题随时问我 👋<br>可以点下方 <b>📷 截图</b> 把当前页面拍下来一起发给我。</div>';
      return;
    }
    els.body.innerHTML = widget.history.map(renderMsgHtml).join("");
    els.body.scrollTop = els.body.scrollHeight;
  }

  async function sendWidgetMsg() {
    const els = widgetEls();
    if (!els || widget.busy) return;
    const text = els.input.value.trim();
    if (!text && !widget.attach) return;

    const imgs = widget.attach ? [widget.attach] : [];
    const userMsg = { role: "user", text: text, imgs: imgs };
    widget.history.push(userMsg);
    recordQ(text || "（仅截图提问）", "悬浮窗", !!imgs.length);
    saveWChat();

    els.input.value = "";
    autoGrow(els.input);
    setAttach(null);
    paintWidgetHistory();

    /* 占位回复 */
    const botMsg = { role: "assistant", text: "" };
    widget.history.push(botMsg);
    paintWidgetHistory();

    widget.busy = true;
    els.wrap.querySelector(".ai-panel").classList.add("busy");
    const bubble = els.body.querySelectorAll(".ai-msg.bot .ai-bubble");
    const target = bubble[bubble.length - 1];
    if (target) target.innerHTML = '<span class="ai-typing">思考中…</span>';

    const messages = [{ role: "system", content: SYS_PROMPT + "\n" + pageContext() }];
    widget.history.slice(0, -2).slice(-8).forEach((m) => {
      if (m.role === "user") {
        messages.push(m.imgs && m.imgs.length ? window.AI.imageMsg("user", m.text, m.imgs) : { role: "user", content: m.text });
      } else if (m.text) {
        messages.push({ role: "assistant", content: m.text });
      }
    });
    messages.push(imgs.length ? window.AI.imageMsg("user", text, imgs) : { role: "user", content: text });

    try {
      let acc = "";
      await window.AI.chat(messages, (piece) => {
        acc += piece;
        if (target) target.innerHTML = window.AI.renderText(acc) + '<span class="ai-caret"></span>';
        els.body.scrollTop = els.body.scrollHeight;
      }, { maxTokens: 1800 });
      botMsg.text = acc;
    } catch (err) {
      botMsg.text = "⚠️ " + (err.message || "AI 调用失败") + (/\b(401|403)\b/.test(err.message || "") ? "\n\n请到右上角「设置」里检查 API Key 与接口地址。" : "");
      if (target) target.innerHTML = window.AI.renderText(botMsg.text);
    } finally {
      widget.busy = false;
      els.wrap.querySelector(".ai-panel").classList.remove("busy");
      saveWChat();
      paintWidgetHistory();
    }
  }

  function setAttach(dataUrl) {
    widget.attach = dataUrl;
    const els = widgetEls();
    if (!els) return;
    if (dataUrl) {
      els.attach.hidden = false;
      els.attach.querySelector("img").src = dataUrl;
    } else {
      els.attach.hidden = true;
    }
  }

  function autoGrow(ta) {
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 110) + "px";
  }

  function bindWidget(wrap) {
    wrap.querySelector(".ai-fab").addEventListener("click", () => toggleWidget());
    wrap.addEventListener("click", async (e) => {
      const act = e.target.closest("[data-act]");
      if (!act) return;
      const a = act.dataset.act;
      if (a === "close") toggleWidget(false);
      else if (a === "clear") {
        widget.history = [];
        saveWChat();
        paintWidgetHistory();
        toast("会话已清空");
      } else if (a === "rm-attach") setAttach(null);
      else if (a === "send") sendWidgetMsg();
      else if (a === "shot") {
        if (widget.busy) return;
        act.classList.add("spin");
        try {
          const url = await shotPage(questionTarget());
          setAttach(url);
          widgetEls().input.focus();
          toast("已截取" + (questionTarget() ? "题目区域" : "整页") + "，输入问题后发送", "ok");
        } catch (err) {
          toast(err.message || "截图失败", "bad");
        } finally {
          act.classList.remove("spin");
        }
      }
    });
    const input = wrap.querySelector(".ai-input");
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendWidgetMsg();
      }
    });
    input.addEventListener("input", () => autoGrow(input));
  }

  function toggleWidget(force) {
    widget.open = force != null ? force : !widget.open;
    const els = widgetEls();
    if (!els) return;
    els.panel.hidden = !widget.open;
    els.fab.classList.toggle("open", widget.open);
    if (widget.open) {
      paintWidgetHistory();
      setTimeout(() => els.input.focus(), 60);
      els.fab.querySelector(".ai-fab-badge").hidden = true;
    }
  }

  /* ================= 答案讲解（题目答案旁的「问 AI」） ================= */

  /* 在 host 容器里流式渲染「AI 讲答案」。o: { question, requirements, userAnswer, answer, note } */
  async function explainAnswer(host, o) {
    if (!host) return;
    if (host.dataset.busy === "1") return;
    if (!window.AI.available()) {
      host.innerHTML = '<div class="ans-ai err">还没配置大模型。到右上角「设置」填入 API Key，就能让它逐行讲这个答案。</div>';
      return;
    }

    host.dataset.busy = "1";
    host.innerHTML = '<div class="ans-ai">'
      + '<div class="aa-head">' + ICONS.ai + "<b>AI 讲答案</b>"
      + '<span class="aa-state">正在拆解<span class="thinking"><i></i><i></i><i></i></span></span></div>'
      + '<div class="aa-body"></div></div>';
    const body = host.querySelector(".aa-body");
    const state = host.querySelector(".aa-state");

    const sys = "你是 McuSage 的单片机助教。用户刚查看了这道题的参考答案，请你把这个答案讲明白："
      + "先用一句话点明整体思路；再按顺序讲清关键步骤，代码要说明每一处在做什么、为什么这样写；"
      + "最后给一句最容易踩的坑或可替换写法。中文，简洁具体，代码用 markdown 代码块。"
      + "不要复述题目，不要寒暄。";

    const user = "【题目】" + (o.question || "")
      + (o.requirements ? "\n【要求/选项】\n" + o.requirements : "")
      + (o.userAnswer ? "\n【我的作答】" + o.userAnswer : "")
      + "\n【参考答案】\n" + (o.answer || "")
      + (o.note ? "\n【网站给的解析】" + o.note : "");

    try {
      let acc = "";
      await window.AI.chat(
        [window.AI.textMsg("system", sys), window.AI.textMsg("user", user)],
        (piece) => {
          acc += piece;
          body.innerHTML = window.AI.renderText(acc) + '<span class="ai-caret"></span>';
        },
        { maxTokens: 900, temperature: 0.4 }
      );
      body.innerHTML = window.AI.renderText(acc);
      if (state) state.remove();
    } catch (e) {
      host.innerHTML = '<div class="ans-ai err">讲解失败：' + esc(e.message || "未知错误") + "</div>";
    } finally {
      host.dataset.busy = "";
    }
  }

  /* 答题页「问AI」：自动截图 + 预填问题 */
  async function askAboutPage(prefill) {
    toggleWidget(true);
    const els = widgetEls();
    if (!els) return;
    els.input.value = prefill || "请结合截图帮我看看这一题";
    autoGrow(els.input);
    els.fab.querySelector(".ai-fab-badge").hidden = true;
    els.input.focus();
    /* 后台截图（只截题目区域），完成前先让用户输入 */
    try {
      const url = await shotPage(questionTarget());
      setAttach(url);
      toast(questionTarget() ? "已截取题目区域，直接发送即可" : "已截取整页，直接发送即可", "ok");
    } catch (err) {
      toast(err.message || "截图失败，将仅发送文字", "bad");
    }
  }

  /* ================= AI 教学页 ================= */

  const TOPICS = [
    "零基础第一课：变量与数据类型",
    "列表、元组、字典、集合怎么选",
    "彻底讲透 for 循环与 range",
    "函数参数：位置、默认、*args、**kwargs",
    "切片到底怎么切（负数步长也讲）",
    "字符串格式化：f-string 全语法",
    "推导式：从看懂到会写",
    "类与对象：self、__init__、继承",
    "异常处理：try/except/finally 的执行顺序",
    "文件读写与 with 语句",
    "迭代器与生成器",
    "装饰器是什么、怎么写"
  ];

  let teach = { busy: false, history: [] };

  function loadTChat() {
    try { teach.history = JSON.parse(localStorage.getItem(TCHAT_KEY)) || []; }
    catch (e) { teach.history = []; }
  }
  function saveTChat() {
    try { localStorage.setItem(TCHAT_KEY, JSON.stringify(teach.history.slice(-60))); } catch (e) { /* */ }
  }

  function teaching() {
    loadTChat();
    return '<div class="page">'
      + '<h1 class="page-title">AI 教学</h1>'
      + '<p class="page-sub">让 AI 助教按你的节奏讲解。点一个主题让它开讲，也可以直接提问；讲解过程中的追问都会记住上下文。</p>'
      + '<div class="topic-row">'
      + TOPICS.map((t) => '<button class="chip topic" data-topic="' + esc(t) + '">' + esc(t) + "</button>").join("")
      + "</div>"
      + '<div class="teach-box">'
      + '  <div class="teach-msgs" id="teach-msgs"></div>'
      + '  <div class="ai-inputrow teach-inputrow">'
      + '    <button class="icon-btn ai-cam" id="teach-shot" title="整页截图并随消息发送">' + ICONS.camera + "</button>"
      + '    <textarea class="ai-input" id="teach-input" rows="1" placeholder="向 AI 助教提问…（Enter 发送）"></textarea>'
      + '    <button class="ai-send" id="teach-send">' + ICONS.send + "</button>"
      + "  </div>"
      + "</div>"
      + '<div style="margin-top:12px;display:flex;gap:10px">'
      + '  <button class="btn btn-ghost" id="teach-clear">' + ICONS.trash + " 清空本会话</button>"
      + "</div>"
      + "</div>";
  }

  function paintTeach() {
    const box = document.getElementById("teach-msgs");
    if (!box) return;
    if (!teach.history.length) {
      box.innerHTML = '<div class="ai-empty" style="padding:38px 20px">点上方任意主题开始，或在下面直接提问。<br>发送的消息会自动收录到「AI 问题收集」里，方便日后复盘。</div>';
      return;
    }
    box.innerHTML = teach.history.map(renderMsgHtml).join("");
    box.scrollTop = box.scrollHeight;
  }

  async function sendTeach(text, imgs) {
    const box = document.getElementById("teach-msgs");
    const input = document.getElementById("teach-input");
    if (teach.busy) return;
    text = (text || (input ? input.value.trim() : "")).trim();
    if (!text && !(imgs && imgs.length)) return;

    teach.history.push({ role: "user", text: text, imgs: imgs || [] });
    recordQ(text || "（仅截图提问）", "AI教学", !!(imgs && imgs.length));
    saveTChat();
    if (input) { input.value = ""; input.style.height = "auto"; }
    teach.history.push({ role: "assistant", text: "" });
    paintTeach();

    teach.busy = true;
    const bubble = box.querySelectorAll(".ai-msg.bot .ai-bubble");
    const target = bubble[bubble.length - 1];
    if (target) target.innerHTML = '<span class="ai-typing">备课中…</span>';

    const messages = [{ role: "system", content: SYS_PROMPT }];
    teach.history.slice(0, -2).slice(-8).forEach((m) => {
      if (m.role === "user") {
        messages.push(m.imgs && m.imgs.length ? window.AI.imageMsg("user", m.text, m.imgs) : { role: "user", content: m.text });
      } else if (m.text) {
        messages.push({ role: "assistant", content: m.text });
      }
    });
    const isTopic = TOPICS.indexOf(text) >= 0;
    const finalAsk = isTopic
      ? "请围绕「" + text + "」写一节小课：先讲核心概念（1-2 段），再给 2-3 个由浅入深的代码示例，最后列出 2-4 个初学者最容易踩的坑。中文回答。"
      : text;
    messages.push(imgs && imgs.length ? window.AI.imageMsg("user", finalAsk, imgs) : { role: "user", content: finalAsk });

    const botMsg = teach.history[teach.history.length - 1];
    try {
      let acc = "";
      await window.AI.chat(messages, (piece) => {
        acc += piece;
        if (target) {
          target.innerHTML = window.AI.renderText(acc) + '<span class="ai-caret"></span>';
          box.scrollTop = box.scrollHeight;
        }
      }, { maxTokens: 3000 });
      botMsg.text = acc;
    } catch (err) {
      botMsg.text = "⚠️ " + (err.message || "AI 调用失败") + (/\b(401|403)\b/.test(err.message || "") ? "\n\n请到右上角「设置」里检查 API Key 与接口地址。" : "");
    } finally {
      teach.busy = false;
      saveTChat();
      paintTeach();
    }
  }

  function mountTeaching(root) {
    paintTeach();
    const input = document.getElementById("teach-input");
    const sendBtn = document.getElementById("teach-send");
    const shotBtn = document.getElementById("teach-shot");

    root.addEventListener("click", (e) => {
      const t = e.target.closest("[data-topic]");
      if (t) sendTeach(t.dataset.topic, null);
    });
    if (sendBtn) sendBtn.addEventListener("click", () => sendTeach());
    if (input) {
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendTeach(); }
      });
      input.addEventListener("input", () => autoGrow(input));
    }
    if (shotBtn) shotBtn.addEventListener("click", async () => {
      if (teach.busy) return;
      shotBtn.classList.add("spin");
      try {
        const url = await shotPage();
        sendTeach(input && input.value.trim() ? input.value.trim() : "请结合这张页面截图讲解相关内容", [url]);
        if (input) input.value = "";
      } catch (err) {
        toast(err.message || "截图失败", "bad");
      } finally {
        shotBtn.classList.remove("spin");
      }
    });
    const clear = document.getElementById("teach-clear");
    if (clear) clear.addEventListener("click", () => {
      teach.history = [];
      saveTChat();
      paintTeach();
      toast("教学会话已清空");
    });
  }

  /* ================= AI 问题收集页 ================= */

  const SOURCE_COLORS = { "悬浮窗": "blue", "AI教学": "violet", "答题问AI": "amber" };

  function aiq() {
    const list = Store.get(AIQ_KEY, []);
    const withImg = list.filter((q) => q.hasImg).length;
    const week = list.filter((q) => Date.now() - q.ts < 7 * 86400000).length;

    return '<div class="page">'
      + '<h1 class="page-title">AI 问题收集</h1>'
      + '<p class="page-sub">你在悬浮窗、AI 教学和答题里向 AI 提出的每个问题都会自动收录在这里——问题清单就是你的学习痕迹。攒一段时间后点「AI 汇总分析」，让 AI 指出你的薄弱点。</p>'
      + '<div class="stat-row">'
      + '<div class="stat"><b>' + list.length + "</b><span>累计提问</span></div>"
      + '<div class="stat"><b>' + week + "</b><span>近 7 天</span></div>"
      + '<div class="stat"><b>' + withImg + "</b><span>带截图</span></div>"
      + "</div>"
      + '<div style="display:flex;gap:10px;margin:18px 0;flex-wrap:wrap">'
      + '<button class="btn btn-primary" id="aiq-sum" ' + (list.length ? "" : "disabled") + ">" + ICONS.ai + " AI 汇总分析</button>"
      + '<button class="btn" id="aiq-export">' + ICONS.download + " 导出 Markdown</button>"
      + '<button class="btn btn-ghost" id="aiq-clear">' + ICONS.trash + " 清空记录</button>"
      + "</div>"
      + '<div id="aiq-report"></div>'
      + '<div class="aiq-list">'
      + (list.length
        ? list.slice().reverse().map(qItemHtml).join("")
        : '<div class="empty"><div class="ico">' + ICONS.ai + "</div><h3>还没有提问记录</h3><p>点右下角的 AI 悬浮球，或去「AI 教学」提问，这里就会出现你的问题清单。</p></div>")
      + "</div>"
      + "</div>";
  }

  function qItemHtml(q) {
    return '<div class="aiq-item" data-qid="' + esc(q.id) + '">'
      + '<div class="aiq-top">'
      + '<span class="chip ' + (SOURCE_COLORS[q.source] || "gray") + '">' + esc(q.source) + "</span>"
      + (q.page ? '<span class="aiq-page">' + esc(q.page) + "</span>" : "")
      + (q.hasImg ? '<span class="chip gray">📷 附截图</span>' : "")
      + '<span class="aiq-time">' + window.U.fmtDate(q.ts) + "</span>"
      + '<button class="icon-btn aiq-del" data-aiq-del="' + esc(q.id) + '" title="删除">' + ICONS.trash + "</button>"
      + "</div>"
      + '<div class="aiq-text">' + esc(q.question) + "</div>"
      + "</div>";
  }

  function mountAiq(root) {
    const sum = document.getElementById("aiq-sum");
    const clear = document.getElementById("aiq-clear");
    const exp = document.getElementById("aiq-export");

    root.addEventListener("click", (e) => {
      const del = e.target.closest("[data-aiq-del]");
      if (del) {
        const list = Store.get(AIQ_KEY, []).filter((q) => q.id !== del.dataset.aiqDel);
        Store.set(AIQ_KEY, list);
        window.App.rerender();
        return;
      }
      const thumb = e.target.closest(".aiq-shot");
      if (thumb) {
        window.U.openModal('<div class="modal-body"><img src="' + thumb.dataset.src + '" style="max-width:100%;border-radius:8px"></div>'
          + '<div class="modal-foot"><button class="btn" data-close>关闭</button></div>', (ov) => {
            ov.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", window.U.closeModal));
          });
      }
    });

    if (sum) sum.addEventListener("click", async () => {
      const list = Store.get(AIQ_KEY, []);
      if (!list.length || sum.disabled) return;
      sum.disabled = true;
      sum.innerHTML = ICONS.ai + " 分析中…";
      const report = document.getElementById("aiq-report");
      report.innerHTML = '<div class="card" style="padding:20px 24px"><div class="ai-bubble md"><span class="ai-typing">正在阅读你的 ' + list.length + " 个问题…</span></div></div>";

      const qs = list.slice(-60).map((q, i) => (i + 1) + ". [" + q.source + "] " + q.question).join("\n");
      try {
        let acc = "";
        await window.AI.chat([
          { role: "system", content: "你是一位 SolidWorks 教学分析师。用户会给你一份他向 AI 提过的问题清单，请据此分析他的学习状况。" },
          { role: "user", content: "以下是我学 SolidWorks 期间向 AI 提过的全部问题：\n\n" + qs +
            "\n\n请输出：\n1. **我主要在哪些知识点上徘徊**（把问题归类统计，标注出现次数）；\n2. **学习状态判断**（阶段、节奏，2-3 句）；\n3. **接下来两周的建议**（具体到该刷什么题型、读什么章节，3-5 条）。\n中文回答，控制在 400 字内。" }
        ], (piece) => {
          acc += piece;
          report.innerHTML = '<div class="card" style="padding:20px 24px"><div class="ai-bubble md">' + window.AI.renderText(acc) + '<span class="ai-caret"></span></div></div>';
        }, { maxTokens: 1600 });
        recordQ("（AI 汇总分析我的 " + list.length + " 个问题）", "AI教学", false);
      } catch (err) {
        report.innerHTML = '<div class="card" style="padding:20px 24px;color:var(--bad)">⚠️ ' + esc(err.message || "分析失败") + "</div>";
      } finally {
        sum.disabled = false;
        sum.innerHTML = ICONS.ai + " AI 汇总分析";
      }
    });

    if (clear) clear.addEventListener("click", () => {
      if (!confirm("确定清空全部提问记录？")) return;
      Store.set(AIQ_KEY, []);
      window.App.rerender();
    });

    if (exp) exp.addEventListener("click", () => {
      const list = Store.get(AIQ_KEY, []);
      if (!list.length) { toast("暂无记录可导出"); return; }
      const md = "# McuSage · AI 提问记录\n\n" + list.map((q) =>
        "- **" + window.U.fmtDate(q.ts) + "**（" + q.source + (q.page ? " · " + q.page : "") + "）：" + q.question
      ).join("\n");
      const blob = new Blob([md], { type: "text/markdown" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "swsage-ai-questions.md";
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }

  /* ================= 启动 ================= */

  function initWidget() {
    loadWChat();
    loadTChat();
    buildWidgetEl();
  }

  window.AIViews = {
    initWidget,
    shotPage,
    askAboutPage,
    explainAnswer,
    recordQ,
    teaching,
    mountTeaching,
    aiq,
    mountAiq
  };
})();
