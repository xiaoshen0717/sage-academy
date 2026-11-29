/* ==========================================================
   McuSage 后端：账号系统 + 学习数据云端存储
   零依赖，纯 Node.js 实现；数据落盘 data/db.json
   ========================================================== */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

/* ---------------- 存储 ---------------- */

let db = { users: {}, data: {}, sessions: {} };

function loadDb() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
      db.users = db.users || {};
      db.data = db.data || {};
    }
  } catch (e) {
    console.error("[db] load failed, start fresh:", e.message);
  }
}

/* ---------------- 落盘 ---------------- */
function saveDb() {
  /* 立即落盘：进程随时可能被回收，延迟写会丢注册与学习数据 */
  const tmp = DB_FILE + ".tmp";
  try {
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);
  } catch (e) {
    console.error("[db] save failed:", e.message);
  }
}

/* ---------------- 密码 ---------------- */

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 32).toString("hex");
}

/* ---------------- 会话令牌 ----------------
   令牌直接登记在数据库中（db.sessions），而不是用密钥签名。
   这样即使运行环境多进程/频繁重启、磁盘上的密钥文件读不到，
   只要 db.json 是同一份，登录态就能稳定校验。 */

function makeToken(username) {
  const token = crypto.randomBytes(24).toString("hex");
  const exp = Date.now() + 30 * 86400000; // 30 天
  db.sessions = db.sessions || {};
  /* 顺手清理过期会话，避免无限增长 */
  const now = Date.now();
  for (const k of Object.keys(db.sessions)) {
    const rec = db.sessions[k];
    if (!rec || !rec.exp || rec.exp < now) delete db.sessions[k];
  }
  db.sessions[token] = { u: username, exp: exp };
  saveDb();
  return token;
}

function verifyToken(token) {
  if (!token || typeof token !== "string") return null;
  db.sessions = db.sessions || {};
  const rec = db.sessions[token];
  if (!rec) return null;
  if (!rec.exp || rec.exp < Date.now()) { delete db.sessions[token]; return null; }
  if (!db.users[rec.u]) return null;
  return rec.u;
}

/* ---------------- HTTP 工具 ---------------- */

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = "";
    let over = false;
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 2 * 1024 * 1024) { over = true; req.destroy(); }
    });
    req.on("end", () => {
      if (over) return resolve(null);
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch (e) { resolve(null); }
    });
    req.on("error", () => resolve(null));
  });
}

function authUser(req) {
  /* 注意：托管平台的网关会用自家 JWT 覆盖 Authorization 头，
     所以自建会话令牌走自定义头 X-McuSage-Token。 */
  let token = req.headers["x-pysage-token"] || "";
  if (!token) {
    const h = req.headers["authorization"] || "";
    if (h.startsWith("Bearer ")) token = h.slice(7);
  }
  return verifyToken(String(token).trim());
}

/* ---------------- API 处理 ---------------- */

const USERNAME_RE = /^[\u4e00-\u9fa5A-Za-z0-9_.-]{2,20}$/;

async function handleApi(req, res, pathname) {
  /* 多进程/多实例环境下，内存可能落后于磁盘：每次请求先同步一次最新数据 */
  loadDb();
  const body = await readBody(req);
  if (body === null) return json(res, 400, { error: "请求体不是合法 JSON" });

  /* 注册 */
  if (pathname === "/api/register") {
    const u = String((body && body.u) || "").trim();
    const p = String((body && body.p) || "");
    if (!USERNAME_RE.test(u)) return json(res, 400, { error: "用户名需 2-20 位，可用中文、字母、数字、_ . -" });
    if (p.length < 6) return json(res, 400, { error: "密码至少 6 位" });
    if (db.users[u]) return json(res, 409, { error: "用户名已存在，换一个或直接登录" });
    const salt = crypto.randomBytes(16).toString("hex");
    db.users[u] = { salt: salt, hash: hashPassword(p, salt), created: Date.now() };
    db.data[u] = db.data[u] || {};
    saveDb();
    return json(res, 200, { ok: true, user: u, token: makeToken(u) });
  }

  /* 登录 */
  if (pathname === "/api/login") {
    const u = String((body && body.u) || "").trim();
    const p = String((body && body.p) || "");
    const rec = db.users[u];
    if (!rec) return json(res, 401, { error: "用户不存在，先注册一个" });
    if (hashPassword(p, rec.salt) !== rec.hash) return json(res, 401, { error: "密码不正确" });
    return json(res, 200, { ok: true, user: u, token: makeToken(u) });
  }

  /* 以下接口需要登录 */
  const user = authUser(req);
  if (!user) return json(res, 401, { error: "登录已过期，请重新登录" });

  if (pathname === "/api/me") {
    return json(res, 200, { ok: true, user: user, created: db.users[user].created });
  }

  if (pathname === "/api/data" && req.method === "GET") {
    return json(res, 200, { ok: true, data: db.data[user] || {} });
  }

  if (pathname === "/api/data" && req.method === "POST") {
    const data = body && body.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return json(res, 400, { error: "data 字段缺失" });
    }
    db.data[user] = data;
    saveDb();
    return json(res, 200, { ok: true, syncedAt: Date.now() });
  }

  return json(res, 404, { error: "接口不存在" });
}

/* ---------------- 静态文件 ---------------- */

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8"
};

function serveStatic(req, res, pathname) {
  if (pathname === "/" || pathname === "") pathname = "/index.html";
  /* 敏感路径拦截：数据库、密钥、服务端源码不可通过静态服务访问 */
  if (/^\/(data|server\.js|package\.json|node_modules)(\/|$)/i.test(pathname)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Not Found");
  }
  const file = path.normalize(path.join(ROOT, pathname));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) {
      /* SPA：未知路径回退到 index.html */
      return fs.readFile(path.join(ROOT, "index.html"), (e2, idx) => {
        if (e2) { res.writeHead(404); return res.end("Not Found"); }
        res.writeHead(200, { "Content-Type": MIME[".html"] });
        res.end(idx);
      });
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
    });
    res.end(buf);
  });
}

/* ---------------- 服务器 ---------------- */

loadDb();

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://x").pathname);
  } catch (e) {
    pathname = "/";
  }
  if (pathname.startsWith("/api/")) {
    handleApi(req, res, pathname).catch((e) => { console.error("[api]", e && e.stack || e); json(res, 500, { error: "服务器内部错误" }); });
  } else {
    serveStatic(req, res, pathname);
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("[mcusage] server listening on :" + PORT);
});
