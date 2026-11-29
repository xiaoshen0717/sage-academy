/* ==========================================================
   App：路由 / 侧边栏 / 主题 / 搜索 / 设置
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS, Store, toast, $ } = window.U;

  const NAV = [
    { group: "开始" },
    { key: "home", label: "首页", icon: ICONS.home },
    { group: "学习" },
    { key: "knowledge", label: "知识点全景", icon: ICONS.book },
    { key: "terms", label: "术语与易错点", icon: ICONS.terms },
    { key: "snippets", label: "代码片段", icon: ICONS.search, count: () => SNIPPETS.length },
    { key: "explain", label: "代码释义", icon: ICONS.doc },
    { group: "练习" },
    { key: "fix", label: "代码改错", icon: ICONS.bug, count: () => FIX_EXERCISES.length },
    { key: "code", label: "动手编程", icon: ICONS.code, count: () => CODE_EXERCISES.length },
    { key: "fill", label: "代码补全", icon: ICONS.puzzle, count: () => FILL_EXERCISES.length },
    { key: "judge", label: "判断题", icon: ICONS.judge, count: () => JUDGES.length },
    { key: "choice", label: "选择题", icon: ICONS.choice, count: () => CHOICES.length },
    { group: "实训" },
    { key: "assembly", label: "在线组装", icon: ICONS.chip, count: () => ASSEMBLY.TASKS.length },
    { group: "复习" },
    { key: "wrong", label: "我的错题本", icon: ICONS.wrong, badge: true },
    { group: "AI 助手" },
    { key: "gen", label: "AI 生成学习模块", icon: ICONS.spark },
    { key: "ai", label: "AI 教学", icon: ICONS.ai },
    { key: "aiq", label: "AI 问题收集", icon: ICONS.choice }
  ];

  const view = () => document.getElementById("view");

  /* ---------------- 侧边栏 ---------------- */
  function renderSidebar() {
    const nav = document.getElementById("side-nav");
    nav.innerHTML = NAV.map((n) => {
      if (n.group) return '<div class="nav-group-label">' + n.group + "</div>";
      const badge = n.badge ? wrongBadgeHtml() : "";
      const count = n.count ? '<span class="chip" style="height:19px;font-size:10.5px;padding:0 7px;margin-left:auto">' + n.count() + "</span>" : "";
      return '<button class="nav-item" data-go="' + n.key + '">'
        + '<span class="nav-ico">' + n.icon + "</span>"
        + "<span>" + n.label + "</span>"
        + (n.badge ? badge : count)
        + "</button>";
    }).join("");
  }

  function wrongBadgeHtml() {
    const wrong = Store.get("wrong", {});
    const n = Object.keys(wrong).filter((k) => !wrong[k].mastered).length;
    return n ? '<span class="nav-badge">' + n + "</span>" : "";
  }

  function setActiveNav(route) {
    document.querySelectorAll(".nav-item").forEach((b) => {
      b.classList.toggle("active", b.dataset.go === route);
    });
  }

  function updateBadge() {
    const item = document.querySelector('.nav-item[data-go="wrong"]');
    if (!item) return;
    const old = item.querySelector(".nav-badge");
    if (old) old.remove();
    const wrong = Store.get("wrong", {});
    const n = Object.keys(wrong).filter((k) => !wrong[k].mastered).length;
    if (n) {
      const span = document.createElement("span");
      span.className = "nav-badge";
      span.textContent = n;
      item.appendChild(span);
    }
    updateFooter();
  }

  function updateFooter() {
    const done = Store.get("done", {});
    const all = FIX_EXERCISES.length + CODE_EXERCISES.length + FILL_EXERCISES.length
      + JUDGES.length + CHOICES.length;
    const n = Object.keys(done).length;
    const pct = all ? Math.round((n / all) * 100) : 0;
    const bar = document.querySelector(".mini-bar > i");
    const label = document.querySelector(".mini-label");
    if (bar) bar.style.width = pct + "%";
    if (label) label.textContent = "练习完成 " + n + "/" + all;
  }

  /* ---------------- 路由 ---------------- */
  let currentRoute = "";

  function parseHash() {
    let h = location.hash.replace(/^#\/?/, "");
    const [path, query] = h.split("?");
    const segs = path.split("/").filter(Boolean);
    return { segs, query: query || "" };
  }

  /* 输入法保护：
     ① 中文组词期间绝不重建视图（重建会让候选框消失、手机键盘收起）；
     ② 后台数据刷新（云同步等）用 softRender，输入框有焦点时推迟到失焦，保证边打字边同步不被打断；
     ③ 用户主动跳转（点导航 / 改 hash）仍是硬渲染，立即生效。 */
  let imeBusy = false;
  let pendingRender = "";   /* "" | "hard" | "soft" */

  document.addEventListener("compositionstart", () => { imeBusy = true; }, true);
  document.addEventListener("compositionend", () => {
    imeBusy = false;
    const mode = pendingRender;
    pendingRender = "";
    /* 让浏览器先把上屏文本写进输入框、触发 input，再决定是否渲染 */
    if (mode === "hard") setTimeout(() => render(), 0);
    else if (mode === "soft") setTimeout(() => softRender(), 0);
  }, true);
  document.addEventListener("focusout", () => {
    if (pendingRender === "soft") {
      pendingRender = "";
      setTimeout(() => { if (!isEditing()) render(); }, 0);
    }
  }, true);

  function isEditing() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    if (tag !== "INPUT" && tag !== "TEXTAREA") return false;
    return !["checkbox", "radio", "button", "submit", "range", "color", "file"].includes(el.type);
  }

  /* 软刷新：不打断正在输入的用户 */
  function softRender() {
    if (imeBusy) { pendingRender = "soft"; return; }
    if (isEditing()) { pendingRender = "soft"; return; }
    render();
  }

  function render() {
    if (imeBusy) { pendingRender = "hard"; return; }
    const { segs, query } = parseHash();
    const route = segs[0] || "home";
    const viewEl = view();

    let html = "";
    let mount = null;

    if (route === "home" || route === "") {
      html = window.Views.home();
      setActiveNav("home");
      setCrumb("首页");
    } else if (route === "knowledge") {
      html = window.Views.knowledge(segs[1]);
      mount = () => window.Views.mountKnowledge(viewEl, segs[1]);
      setActiveNav("knowledge");
      setCrumb("知识点全景" + (segs[1] ? " · " + segs[1].toUpperCase() : ""));
    } else if (route === "terms") {
      const tab = (query.match(/tab=([^&]*)/) || [])[1] || "";
      html = window.Views.terms(tab);
      mount = () => window.Views.mountTerms(viewEl);
      setActiveNav("terms");
      setCrumb("术语与易错点");
    } else if (route === "snippets") {
      html = window.Snippets.view();
      mount = () => window.Snippets.mount(viewEl);
      setActiveNav("snippets");
      setCrumb("代码片段");
    } else if (route === "explain") {
      html = window.Explain.view();
      mount = () => window.Explain.mount(viewEl);
      setActiveNav("explain");
      setCrumb("代码释义");
    } else if (route === "assembly") {
      html = window.Assembly.view();
      mount = () => window.Assembly.mount(viewEl);
      setActiveNav("assembly");
      setCrumb("在线组装");
    } else if (route === "fix" || route === "code" || route === "fill") {
      html = window.Practice.practice(route, segs[1]);
      mount = () => window.Practice.mountPractice(viewEl, route, segs[1]);
      setActiveNav(route);
      setCrumb({ fix: "代码改错", code: "动手编程", fill: "代码补全" }[route]);
    } else if (route === "judge" || route === "choice") {
      const focus = (query.match(/focus=([^&]*)/) || [])[1] || "";
      html = window.Quiz.quiz(route, focus);
      mount = () => window.Quiz.mountQuiz(viewEl, route, focus);
      setActiveNav(route);
      setCrumb(route === "judge" ? "判断题" : "选择题");
    } else if (route === "wrong") {
      html = window.Practice.wrongBook();
      mount = () => window.Practice.mountWrong(viewEl);
      setActiveNav("wrong");
      setCrumb("我的错题本");
    } else if (route === "gen") {
      html = window.Gen.view();
      mount = () => window.Gen.mount(viewEl);
      setActiveNav("gen");
      setCrumb("AI 生成学习模块");
    } else if (route === "ai") {
      html = window.AIViews.teaching();
      mount = () => window.AIViews.mountTeaching(viewEl);
      setActiveNav("ai");
      setCrumb("AI 教学");
    } else if (route === "aiq") {
      html = window.AIViews.aiq();
      mount = () => window.AIViews.mountAiq(viewEl);
      setActiveNav("aiq");
      setCrumb("AI 问题收集");
    } else if (route === "search") {
      const q = decodeURIComponent((query.match(/q=([^&]*)/) || [])[1] || "");
      html = window.Practice.search(q);
      setActiveNav("");
      setCrumb("搜索" + (q ? " · " + q : ""));
    } else {
      html = window.Views.home();
      setActiveNav("home");
    }

    viewEl.innerHTML = html;
    viewEl.scrollTop = 0;
    if (mount) mount();
    updateFooter();
    document.body.classList.remove("nav-open");

    // 处理 #/knowledge/ch03 这类同页跳转
    const key = route + "|" + (segs[1] || "");
    if (key === currentRoute && route === "knowledge" && segs[1]) {
      const el = document.getElementById(segs[1]);
      if (el) el.scrollIntoView({ block: "start" });
    }
    currentRoute = key;
  }

  function setCrumb(text) {
    const el = document.getElementById("crumb");
    if (!el) return;
    if (text === "首页") { el.innerHTML = "<b>首页</b>"; return; }
    el.innerHTML = '<a class="crumb-home" href="#/">首页</a><span class="sep hide-sm">/</span><b>' + esc(text) + "</b>";
  }

  function go(target) {
    if (!target) return;
    location.hash = "#/" + target;
  }

  /* ---------------- 主题 ---------------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    Store.set("theme", theme);
    const btn = document.getElementById("btn-theme");
    if (btn) btn.innerHTML = theme === "dark" ? ICONS.sun : ICONS.moon;
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute("data-theme");
    applyTheme(cur === "dark" ? "light" : "dark");
  }

  /* ---------------- 设置 ---------------- */
  function openSettings() {
    const cfg = window.AI.loadConfig();
    const presets = Object.entries(window.AI.PRESETS)
      .map(([k, v]) => '<option value="' + k + '"' + (cfg.provider === k ? " selected" : "") + ">" + v.label + "</option>")
      .join("");

    window.U.openModal(
      '<div class="modal-head"><h3>设置</h3><button class="icon-btn" data-close>' + ICONS.x + "</button></div>"
      + '<div class="modal-body">'
      + '<div class="field"><label>AI 服务（可选）</label>'
      + '<select id="ai-provider">' + presets + "</select>"
      + '<div class="hint">用于「让 AI 再讲讲」的自然语言解析。不配置也能正常使用——本地诊断引擎会分析报错、对比测试结果并给出行号级批注。</div></div>'
      + '<div class="field"><label>接口地址</label><input type="text" id="ai-endpoint" value="' + esc(cfg.endpoint || "") + '" placeholder="https://api.deepseek.com/v1/chat/completions"></div>'
      + '<div class="field"><label>模型名称</label><input type="text" id="ai-model" value="' + esc(cfg.model || "") + '" placeholder="deepseek-chat"></div>'
      + '<div class="field"><label>API Key</label><input type="password" id="ai-key" value="' + esc(cfg.key || "") + '" placeholder="sk-..."></div>'
      + '<div class="field"><div class="hint" style="padding:10px 12px;background:var(--bg-soft);border-radius:8px">Key 只保存在这台设备浏览器的 localStorage 里，不会上传到本网站的任何服务器（本站是纯静态页面，没有后端）。已预置 DeepSeek 配置，保存后可点「测试连接」验证；浏览器直连第三方接口可能被 CORS 拦截，若失败请换用支持浏览器调用的服务。</div></div>'
      + "</div>"
      + '<div class="modal-foot"><button class="btn btn-ghost" data-close>取消</button>'
      + '<button class="btn" id="ai-test">测试连接</button>'
      + '<button class="btn btn-primary" id="ai-save">保存配置</button></div>',
      (ov) => {
        ov.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", window.U.closeModal));
        const prov = ov.querySelector("#ai-provider");
        const ep = ov.querySelector("#ai-endpoint");
        const md = ov.querySelector("#ai-model");

        prov.addEventListener("change", () => {
          const p = window.AI.PRESETS[prov.value];
          if (p && prov.value !== "custom") {
            ep.value = p.endpoint;
            md.value = p.model;
          }
        });
        if (!cfg.endpoint && prov.value !== "custom") {
          const p = window.AI.PRESETS[prov.value];
          if (p) { ep.value = p.endpoint; md.value = p.model; }
        }

        const testBtn = ov.querySelector("#ai-test");
        testBtn.addEventListener("click", async () => {
          /* 先用当前表单值测试 */
          const temp = { provider: prov.value, endpoint: ep.value.trim(), model: md.value.trim(), key: ov.querySelector("#ai-key").value.trim() };
          testBtn.disabled = true;
          testBtn.textContent = "测试中…";
          window.AI.saveConfig(temp);
          try {
            const r = await window.AI.testConnection();
            toast("连接成功（" + r.ms + "ms）：" + r.reply, "ok");
          } catch (err) {
            toast("连接失败：" + (err.message || "").slice(0, 120), "bad");
          } finally {
            testBtn.disabled = false;
            testBtn.textContent = "测试连接";
          }
        });

        ov.querySelector("#ai-save").addEventListener("click", () => {
          window.AI.saveConfig({
            provider: prov.value,
            endpoint: ep.value.trim(),
            model: md.value.trim(),
            key: ov.querySelector("#ai-key").value.trim()
          });
          window.U.closeModal();
          toast(window.AI.available() ? "已保存，AI 讲解已启用" : "已保存", "ok");
        });
      }
    );
  }

  /* ---------------- 账号：登录 / 云端同步 ---------------- */

  function updateAccountBtn() {
    const btn = document.getElementById("btn-account");
    if (!btn) return;
    const name = document.getElementById("account-name");
    const u = window.Cloud.user();
    if (name) name.textContent = u || "登录";
    btn.title = window.Cloud.statusText();
    btn.classList.toggle("logged", !!u);
  }

  function openAccount() {
    const u = window.Cloud.user();

    /* 未登录：登录 / 注册 表单 */
    if (!u) {
      window.U.openModal(
        '<div class="modal-head"><h3>登录 · 云端同步</h3><button class="icon-btn" data-close>' + ICONS.x + "</button></div>"
        + '<div class="modal-body">'
        + '<p style="font-size:13px;color:var(--muted);margin-bottom:14px">注册一个账号，学习进度、错题本、AI 提问记录都会自动存到云端——换设备登录同一个账号，数据跟着走。不登录也不影响使用，数据仍然保存在本机。</p>'
        + '<div class="field"><label>用户名</label><input type="text" id="ac-user" maxlength="20" placeholder="2-20 位，中文/字母/数字"></div>'
        + '<div class="field"><label>密码</label><input type="password" id="ac-pass" placeholder="至少 6 位"></div>'
        + '<div class="tabs" style="margin-top:6px">'
        + '<button class="tab active" id="tab-login">已有账号，登录</button>'
        + '<button class="tab" id="tab-reg">注册新账号</button>'
        + "</div>"
        + "</div>"
        + '<div class="modal-foot"><button class="btn btn-ghost" data-close>取消</button>'
        + '<button class="btn btn-primary" id="ac-go">登录</button></div>',
        (ov) => {
          ov.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", window.U.closeModal));
          let mode = "login";
          const tabL = ov.querySelector("#tab-login");
          const tabR = ov.querySelector("#tab-reg");
          const goBtn = ov.querySelector("#ac-go");
          tabL.addEventListener("click", () => {
            mode = "login"; tabL.classList.add("active"); tabR.classList.remove("active");
            goBtn.textContent = "登录";
          });
          tabR.addEventListener("click", () => {
            mode = "reg"; tabR.classList.add("active"); tabL.classList.remove("active");
            goBtn.textContent = "注册并登录";
          });
          goBtn.addEventListener("click", async () => {
            const un = ov.querySelector("#ac-user").value.trim();
            const pw = ov.querySelector("#ac-pass").value;
            if (!un || !pw) { toast("请填写用户名和密码", "bad"); return; }
            goBtn.disabled = true;
            goBtn.textContent = "请稍候…";
            try {
              if (mode === "login") await window.Cloud.login(un, pw);
              else await window.Cloud.register(un, pw);
              window.U.closeModal();
              toast("欢迎，" + un + "！正在同步云端数据…", "ok");
              try { await window.Cloud.pull(); } catch (e) { /* 网络问题不阻塞 */ }
              window.App.render();
            } catch (err) {
              toast((err.message || "操作失败").slice(0, 100), "bad");
              goBtn.disabled = false;
              goBtn.textContent = mode === "login" ? "登录" : "注册并登录";
            }
          });
          ov.querySelector("#ac-pass").addEventListener("keydown", (e) => {
            if (e.key === "Enter") goBtn.click();
          });
        }
      );
      return;
    }

    /* 已登录：账号面板 */
    window.U.openModal(
      '<div class="modal-head"><h3>账号 · ' + esc(u) + "</h3><button class=\"icon-btn\" data-close>" + ICONS.x + "</button></div>"
      + '<div class="modal-body">'
      + '<div style="display:flex;flex-direction:column;gap:10px;font-size:13.5px">'
      + '<div style="display:flex;justify-content:space-between;padding:11px 14px;background:var(--bg-soft);border-radius:10px"><span>同步状态</span><b>' + esc(window.Cloud.statusText()) + "</b></div>"
      + '<div style="padding:11px 14px;background:var(--bg-soft);border-radius:10px;line-height:1.8">云端自动保存：<b>练习通过记录、错题本、判断/选择题作答、知识点已读标记、AI 提问记录、AI 对话</b>。在本机做的任何改动约 1.5 秒后自动上传。</div>'
      + '<div style="padding:11px 14px;background:var(--warn-soft);border-radius:10px;color:var(--warn);line-height:1.8">换设备时登录同一账号即可接续进度；退出登录后，本机数据保留但不再上传。</div>'
      + "</div></div>"
      + '<div class="modal-foot"><button class="btn btn-ghost" data-close>关闭</button>'
      + '<button class="btn" id="ac-sync">立即同步</button>'
      + '<button class="btn" id="ac-out" style="color:var(--bad)">退出登录</button></div>',
      (ov) => {
        ov.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", window.U.closeModal));
        ov.querySelector("#ac-sync").addEventListener("click", async (e) => {
          const b = e.currentTarget;
          b.disabled = true;
          b.textContent = "同步中…";
          try {
            await window.Cloud.pull();
            window.U.closeModal();
            toast("已与云端同步", "ok");
            window.App.render();
          } catch (err) {
            toast((err.message || "同步失败").slice(0, 100), "bad");
            b.disabled = false;
            b.textContent = "立即同步";
          }
        });
        ov.querySelector("#ac-out").addEventListener("click", () => {
          window.Cloud.logout();
          window.U.closeModal();
          toast("已退出登录（本机数据仍保留）");
          window.App.render();
        });
      }
    );
  }

  /* ---------------- 全局事件 ---------------- */
  function bindEvents() {
    document.addEventListener("click", (e) => {
      const goEl = e.target.closest("[data-go]");
      if (goEl) { go(goEl.dataset.go); return; }

      const hashEl = e.target.closest("[data-hash]");
      if (hashEl) { location.hash = hashEl.dataset.hash; return; }

      const copyEl = e.target.closest("[data-copy]");
      if (copyEl) {
        const codeEl = document.getElementById(copyEl.dataset.copy);
        if (codeEl) {
          window.U.copyText(codeEl.textContent).then(() => {
            copyEl.textContent = "已复制";
            setTimeout(() => { copyEl.textContent = "复制"; }, 1600);
          });
        }
        return;
      }
    });

    document.getElementById("btn-theme").addEventListener("click", toggleTheme);
    document.getElementById("btn-settings").addEventListener("click", openSettings);
    document.getElementById("btn-account").addEventListener("click", openAccount);
    window.Cloud.onState(updateAccountBtn);
    document.getElementById("btn-menu").addEventListener("click", () => {
      document.body.classList.toggle("nav-open");
    });

    /* 移动端：点遮罩或按 Esc 关闭侧边栏 */
    document.getElementById("nav-backdrop").addEventListener("click", () => {
      document.body.classList.remove("nav-open");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && document.body.classList.contains("nav-open")) {
        document.body.classList.remove("nav-open");
      }
    });

    const searchInput = document.getElementById("search-input");
    const doSearch = window.U.debounce(() => {
      const q = searchInput.value.trim();
      if (!q) {
        if (parseHash().segs[0] === "search") location.hash = "#/";
        return;
      }
      location.hash = "#/search?q=" + encodeURIComponent(q);
    }, 380);

    searchInput.addEventListener("input", doSearch);
    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const q = searchInput.value.trim();
        if (q) location.hash = "#/search?q=" + encodeURIComponent(q);
      }
      if (e.key === "Escape") {
        searchInput.value = "";
        searchInput.blur();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") window.U.closeModal();
      if (e.key === "/" && document.activeElement.tagName !== "TEXTAREA" && document.activeElement.tagName !== "INPUT") {
        e.preventDefault();
        searchInput.focus();
      }
    });

    window.addEventListener("hashchange", () => {
      // 知识点内部锚点跳转时不重建整页
      const { segs } = parseHash();
      const key = (segs[0] || "home") + "|" + (segs[1] || "");
      if (key === currentRoute && location.hash.indexOf("?") === -1) return;
      render();
    });
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    applyTheme(Store.get("theme", "light"));
    renderSidebar();
    bindEvents();
    render();
    window.AIViews.initWidget();
    window.Explain.initBall();
    updateAccountBtn();

    /* 已登录则静默拉取云端数据 */
    if (window.Cloud.loggedIn()) {
      window.Cloud.pull().then(() => {
        updateAccountBtn();
        /* 用户可能正在输入（如代码释义），软刷新会把重建推迟到失焦 */
        softRender();
      }).catch(() => {});
    }

    // 预热：空闲时预热批改引擎
    if ("requestIdleCallback" in window) {
      requestIdleCallback(() => window.Runner.warmup(), { timeout: 5000 });
    } else {
      setTimeout(() => window.Runner.warmup(), 4000);
    }
  }

  window.App = {
    render, rerender: render, softRender, go, updateBadge,
    refreshProgress: updateFooter,
    pageTitle() {
      const el = document.querySelector(".page-title, .hero h1");
      return el ? el.textContent.trim() : "";
    },
    get route() { return parseHash().segs[0] || "home"; }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
