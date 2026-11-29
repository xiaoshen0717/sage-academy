/* ==========================================================
   Cloud：账号登录 + 学习数据云端同步
   登录后自动双向同步：本地改动 → 云端；登录时 → 拉取合并
   未登录时一切照旧（localStorage）
   ========================================================== */
(function () {
  "use strict";

  const SESSION_KEY = "swsage.session.v1";

  /* 同步清单：key = 云端字段名，ls = localStorage 实际键名 */
  const SYNC = [
    { key: "done",      ls: "swsage.done",        type: "tsmap" },
    { key: "wrong",     ls: "swsage.wrong",       type: "objmap" },
    { key: "quiz",      ls: "swsage.quiz",        type: "objmap" },
    { key: "read",      ls: "swsage.read",        type: "tsmap" },
    { key: "profile",   ls: "swsage.profile",     type: "objmap" },
    { key: "pathDone",  ls: "swsage.pathDone",    type: "tsmap" },
    { key: "notes",     ls: "swsage.notes",       type: "objmap" },
    { key: "aiq",       ls: "swsage.aiq.v1",      type: "idlist" },
    { key: "aichat",    ls: "swsage.ai.chat.v1",  type: "array" },
    { key: "teachchat", ls: "swsage.ai.teach.v1", type: "array" }
  ];
  const LS_SET = {};
  SYNC.forEach((s) => { LS_SET[s.ls] = s; });

  let session = null;
  let applying = false;
  let pushTimer = null;
  let lastSyncAt = 0;
  let syncing = false;

  /* ---------------- 会话 ---------------- */

  function loadSession() {
    try { session = JSON.parse(localStorage.getItem(SESSION_KEY)) || null; }
    catch (e) { session = null; }
    return session;
  }
  function saveSession() {
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) { /* */ }
  }

  function user() { return session ? session.u : null; }
  function token() { return session ? session.token : null; }
  function loggedIn() { return !!session; }

  async function api(path, opts) {
    opts = opts || {};
    const headers = { "Content-Type": "application/json" };
    if (token()) headers["X-SwSage-Token"] = token();
    const resp = await fetch(path, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    let data = {};
    try { data = await resp.json(); } catch (e) { /* */ }
    if (!resp.ok) {
      if (resp.status === 404 || resp.status === 501) {
        throw new Error("当前环境没有后端服务（纯静态模式），登录功能不可用");
      }
      const err = new Error(data.error || ("请求失败 (" + resp.status + ")"));
      err.status = resp.status;
      throw err;
    }
    return data;
  }

  async function login(u, p) {
    const r = await api("api/login", { method: "POST", body: { u: u, p: p } });
    session = { u: r.user, token: r.token };
    saveSession();
    return r;
  }

  async function register(u, p) {
    const r = await api("api/register", { method: "POST", body: { u: u, p: p } });
    session = { u: r.user, token: r.token };
    saveSession();
    return r;
  }

  function logout() {
    session = null;
    saveSession();
    lastSyncAt = 0;
    notify("logout");
  }

  /* ---------------- 读写同步数据 ---------------- */

  function readLocal(item) {
    try {
      const raw = localStorage.getItem(item.ls);
      return raw == null ? null : JSON.parse(raw);
    } catch (e) { return null; }
  }

  function writeLocal(item, value) {
    try {
      if (value == null) localStorage.removeItem(item.ls);
      else localStorage.setItem(item.ls, JSON.stringify(value));
    } catch (e) { /* */ }
  }

  function collect() {
    const out = {};
    SYNC.forEach((s) => { out[s.key] = readLocal(s); });
    return out;
  }

  /* 合并策略：时间戳新的赢；列表取并集/较长者 */
  function itemTs(v) {
    if (v == null) return 0;
    if (typeof v === "number") return v;
    if (typeof v === "object" && v.ts != null) return v.ts;
    return 0;
  }

  function mergeItem(type, a, b) {
    if (a == null) return b;
    if (b == null) return a;
    if (type === "tsmap" || type === "objmap") {
      const out = Object.assign({}, a);
      Object.keys(b).forEach((k) => {
        if (out[k] == null || itemTs(b[k]) >= itemTs(out[k])) out[k] = b[k];
      });
      return out;
    }
    if (type === "idlist") {
      const map = {};
      (a || []).concat(b || []).forEach((x) => {
        if (!x || !x.id) return;
        if (!map[x.id] || (x.ts || 0) >= (map[x.id].ts || 0)) map[x.id] = x;
      });
      return Object.keys(map).sort((x, y) => map[x].ts - map[y].ts).map((k) => map[k]);
    }
    if (type === "array") {
      return (a.length || 0) >= (b.length || 0) ? a : b;
    }
    return b != null ? b : a;
  }

  function mergeAll(serverData) {
    const local = collect();
    const out = {};
    SYNC.forEach((s) => {
      out[s.key] = mergeItem(s.type, local[s.key], serverData[s.key]);
    });
    return out;
  }

  function applyTo(merged) {
    applying = true;
    try {
      SYNC.forEach((s) => {
        const cur = readLocal(s);
        const target = merged[s.key];
        if (JSON.stringify(cur) !== JSON.stringify(target)) writeLocal(s, target);
      });
      lastSyncAt = Date.now();
    } finally {
      applying = false;
    }
  }

  /* ---------------- 拉取 / 推送 ---------------- */

  async function pull() {
    if (!loggedIn()) return null;
    syncing = true;
    try {
      const r = await api("api/data");
      const merged = mergeAll(r.data || {});
      applyTo(merged);
      await push(true); /* 合并结果立即写回云端 */
      return merged;
    } finally {
      syncing = false;
    }
  }

  async function push(immediate) {
    if (!loggedIn() || applying) return;
    if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
    const doPush = async () => {
      if (!loggedIn()) return;
      syncing = true;
      try {
        await api("api/data", { method: "POST", body: { data: collect() } });
        lastSyncAt = Date.now();
        notify("ok");
      } catch (e) {
        if (e.status === 401) { session = null; saveSession(); notify("expired"); }
        else notify("error");
      } finally {
        syncing = false;
      }
    };
    if (immediate) return doPush();
    pushTimer = setTimeout(doPush, 1500);
  }

  /* ---------------- 自动触发 ---------------- */

  function schedulePush() {
    if (applying || !loggedIn()) return;
    push(false);
  }

  /* 拦截 localStorage 写入：任何同步键被写都触发推送 */
  const rawSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = function (k, v) {
    rawSetItem(k, v);
    if (LS_SET[k]) schedulePush();
  };
  const rawRemoveItem = localStorage.removeItem.bind(localStorage);
  localStorage.removeItem = function (k) {
    rawRemoveItem(k);
    if (LS_SET[k]) schedulePush();
  };

  /* 状态广播（给顶栏按钮刷新用） */
  let listeners = [];
  function notify(kind) {
    listeners.forEach((fn) => { try { fn(kind, { user: user(), lastSyncAt: lastSyncAt }); } catch (e) { /* */ } });
  }
  function onState(fn) { listeners.push(fn); }

  /* ---------------- 状态文本 ---------------- */

  function statusText() {
    if (!loggedIn()) return "";
    if (syncing) return "同步中…";
    if (lastSyncAt) return "已同步 " + new Date(lastSyncAt).toTimeString().slice(0, 5);
    return "已登录";
  }

  loadSession();

  window.Cloud = {
    user, loggedIn, login, register, logout,
    pushSoon: () => { try { schedulePush(); } catch (e) { /* */ } },
    pull, push, collect, applyTo, mergeAll,
    onState, statusText, SYNC,
    _session: () => session
  };
})();
