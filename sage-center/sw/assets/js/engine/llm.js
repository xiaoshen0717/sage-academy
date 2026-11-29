/* ==========================================================
   AI：大模型接入（OpenAI 兼容协议，默认 DeepSeek）
   支持流式输出、图片（截图）提问、vision 不支持时自动降级
   ========================================================== */
(function () {
  "use strict";

  const KEY = "swsage.ai.config.v1";

  /* 预置配置（用户可在设置里覆盖） */
  const SEED = {
    provider: "deepseek",
    endpoint: "https://api.deepseek.com/v1/chat/completions",
    model: "deepseek-chat",
    key: ""   /* 不预置真实 Key：由用户在「设置」面板自行填写 */
  };

  /* 不保存任何历史 Key 明文；旧 Key 已在服务商后台吊销，用户请在设置中重新填写 */
  const LEGACY_KEYS = [];

  const PRESETS = {
    deepseek: { label: "DeepSeek", endpoint: "https://api.deepseek.com/v1/chat/completions", model: "deepseek-chat" },
    openai: { label: "OpenAI", endpoint: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini" },
    moonshot: { label: "Moonshot", endpoint: "https://api.moonshot.cn/v1/chat/completions", model: "moonshot-v1-8k" },
    custom: { label: "自定义", endpoint: "", model: "" }
  };

  function loadConfig() {
    let cfg = null;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) cfg = JSON.parse(raw);
    } catch (e) { /* ignore */ }
    const out = Object.assign({}, SEED, cfg || {});
    if (LEGACY_KEYS.indexOf(out.key) >= 0) out.key = SEED.key;
    return out;
  }

  function saveConfig(cfg) {
    try {
      localStorage.setItem(KEY, JSON.stringify(cfg));
    } catch (e) { /* ignore */ }
  }

  function available() {
    const cfg = loadConfig();
    return !!(cfg.key && resolveEndpoint(cfg));
  }

  function resolveEndpoint(cfg) {
    if (cfg.provider === "custom") return cfg.endpoint || "";
    if (cfg.endpoint) return cfg.endpoint;
    return PRESETS[cfg.provider] ? PRESETS[cfg.provider].endpoint : "";
  }

  function resolveModel(cfg) {
    if (cfg.model) return cfg.model;
    return PRESETS[cfg.provider] ? PRESETS[cfg.provider].model : "";
  }

  /* ---------- 消息构造 ---------- */

  function textMsg(role, text) {
    return { role: role, content: text };
  }

  /* 带截图的消息：OpenAI vision 格式；不支持时由请求层降级 */
  function imageMsg(role, text, dataUrls) {
    const parts = [];
    if (text) parts.push({ type: "text", text: text });
    (dataUrls || []).forEach((u) => parts.push({ type: "image_url", image_url: { url: u } }));
    if (!parts.length) parts.push({ type: "text", text: "（无内容）" });
    return { role: role, content: parts };
  }

  function hasImages(messages) {
    return messages.some((m) => Array.isArray(m.content) && m.content.some((p) => p.type === "image_url"));
  }

  function stripImages(messages) {
    return messages.map((m) => {
      if (!Array.isArray(m.content)) return m;
      const text = m.content.filter((p) => p.type === "text").map((p) => p.text).join("\n");
      return { role: m.role, content: text || "（截图内容不可用）" };
    });
  }

  /* ---------- 请求层（流式） ---------- */

  async function requestStream(endpoint, apiKey, body, onChunk, signal) {
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + apiKey },
      body: JSON.stringify(Object.assign({ stream: true }, body)),
      signal: signal || null
    });

    if (!resp.ok) {
      let detail = "";
      try {
        const j = await resp.json();
        detail = (j.error && (j.error.message || j.error.msg)) || JSON.stringify(j).slice(0, 300);
      } catch (e) {
        detail = await resp.text().catch(() => "");
      }
      const err = new Error("请求失败 (" + resp.status + ")" + (detail ? "：" + detail.slice(0, 300) : ""));
      err.status = resp.status;
      err.raw = detail;
      throw err;
    }

    const ct = resp.headers.get("content-type") || "";
    /* 非流式响应（有些网关忽略 stream 参数） */
    if (!ct.includes("text/event-stream")) {
      const data = await resp.json();
      const text = data.choices && data.choices[0] && data.choices[0].message
        ? (data.choices[0].message.content || "")
        : "";
      if (text && onChunk) onChunk(text);
      return text;
    }

    const reader = resp.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    let full = "";

    for (;;) {
      const r = await reader.read();
      if (r.done) break;
      buf += dec.decode(r.value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop();
      for (const line of lines) {
        const s = line.trim();
        if (!s.startsWith("data:")) continue;
        const payload = s.slice(5).trim();
        if (payload === "[DONE]") continue;
        try {
          const j = JSON.parse(payload);
          const delta = j.choices && j.choices[0] && j.choices[0].delta;
          const piece = delta && (typeof delta.content === "string" ? delta.content
            : Array.isArray(delta.content)
              ? delta.content.filter((p) => p.type === "text").map((p) => p.text).join("")
              : "");
          if (piece) { full += piece; if (onChunk) onChunk(piece); }
        } catch (e) { /* 跳过不完整片段 */ }
      }
    }
    return full;
  }

  /* ---------- 对外：流式对话 ---------- */

  async function chat(messages, onChunk, opts) {
    opts = opts || {};
    const cfg = loadConfig();
    const endpoint = resolveEndpoint(cfg);
    if (!cfg.key || !endpoint) {
      throw new Error("尚未配置 AI 服务，请在右上角设置中填写接口与 Key");
    }

    const body = {
      model: resolveModel(cfg),
      messages: messages,
      temperature: opts.temperature != null ? opts.temperature : 0.5,
      max_tokens: opts.maxTokens || 2400
    };

    try {
      return await requestStream(endpoint, cfg.key, body, onChunk, opts.signal);
    } catch (err) {
      /* 模型不支持图片时自动降级为纯文本重试 */
      const em = String(err.message || "") + String(err.raw || "");
      if (hasImages(messages) && err.status && err.status !== 401 && err.status !== 403
        && /image|vision|multimodal|picture|visual|不支持.*图|图片/i.test(em)) {
        const fb = Object.assign({}, body, { messages: stripImages(messages) });
        return await requestStream(endpoint, cfg.key, fb, onChunk, opts.signal);
      }
      throw err;
    }
  }

  /* ---------- 连接测试 ---------- */

  async function testConnection() {
    const t0 = Date.now();
    const text = await chat([{ role: "user", content: "请只回复两个字：连接" }],
      null, { maxTokens: 12, temperature: 0 });
    return { ok: true, ms: Date.now() - t0, reply: text.trim().slice(0, 40) };
  }

  /* ---------- 保留：练习页 AI 批改讲解 ---------- */

  function buildPrompt(exercise, code, result, diagnosis) {
    const kindName = { fix: "改错题", code: "编程题", fill: "代码补全" }[exercise.kind] || "练习题";
    const caseLines = (result.cases || [])
      .map((c) => "- " + (c.pass ? "通过" : "失败") + "：" + c.label +
        (c.pass ? "" : "｜期望 " + c.expected + "｜实际 " + c.actual + (c.error ? "｜" + c.error : "")))
      .join("\n");
    const exc = result.exception
      ? "抛出 " + result.exception.type + ": " + result.exception.message + "（第 " + result.exception.line + " 行）"
      : "无异常";

    return [
      "你是一位耐心、专业的 SolidWorks 导师，正在批改一位初学者的建模流程。请特别关注：草图是否完全定义、特征顺序是否合理、配合是否消除自由度、单位与材料是否正确、参考是否悬空。",
      "",
      "【题型】" + kindName + "：" + exercise.title,
      "【题目要求】" + stripHtml(exercise.require || exercise.prompt || ""),
      "",
      "【学生的代码】",
      "```python",
      code,
      "```",
      "",
      "【运行结果】" + exc,
      caseLines ? "【测试用例】\n" + caseLines : "",
      diagnosis ? "【系统诊断头部】" + diagnosis.headline : "",
      "",
      "请完成三件事：",
      "1. 用一句话指出最关键的 1 个问题（要具体到哪一行、哪个变量/操作）。",
      "2. 解释为什么会这样（背后的硬件机制，比如时钟树、中断优先级、寄存器位定义、上下拉、时序要求等）。",
      "3. 给出修改思路（可以给 1-3 行关键代码片段），但不要输出完整答案。",
      "",
      "要求：中文回答；总长度 180 字以内；不要客套话；不要重复题目描述。"
    ].filter(Boolean).join("\n");
  }

  function stripHtml(s) {
    return String(s || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  }

  async function explain(exercise, code, result, diagnosis, onChunk) {
    const cfg = loadConfig();
    if (!cfg.key || !resolveEndpoint(cfg)) {
      throw new Error("尚未配置 AI 服务，请在设置中填写 API Key");
    }
    return chat([
      textMsg("system", "你是一位严谨而温和的 SolidWorks 教学助手，擅长用最少的字指出建模流程的问题根因。"),
      textMsg("user", buildPrompt(exercise, code, result, diagnosis))
    ], onChunk, { temperature: 0.4, maxTokens: 600 });
  }

  /* ---------- 极简 markdown 渲染 ---------- */

  function renderText(text) {
    let html = escapeHtml(text);
    html = html.replace(/```(?:\w+)?\n?([\s\S]*?)```/g, (m, code) =>
      "<pre class=\"mini\">" + code.replace(/\n$/, "") + "</pre>");
    html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
    html = html.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
    html = html.replace(/^\s*[-*]\s+(.+)$/gm, "• $1<br>");
    html = html.replace(/^\s*(\d+)\.\s+(.+)$/gm, "$1. $2<br>");
    html = html.replace(/^#{1,4}\s+(.+)$/gm, "<b>$1</b><br>");
    html = html.replace(/\n{2,}/g, "<br><br>").replace(/\n/g, "<br>");
    return html;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  window.AI = {
    PRESETS,
    SEED,
    loadConfig,
    saveConfig,
    available,
    chat,
    explain,
    testConnection,
    imageMsg,
    textMsg,
    hasImages,
    stripImages,
    renderText,
    resolveEndpoint
  };
})();
