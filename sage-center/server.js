/* ==========================================================
   Sage 学习中心：一个服务同时托管三个学习站点
   /python/  → PySage   · Python 学习工作台
   /c/       → CSage    · C 语言学习工作台（含 gcc 编译运行）
   /mcu/     → McuSage  · 单片机学习工作台
   每个站点独立的账号体系与云端数据（各自的 db.json）
   ========================================================== */
"use strict";

const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn, spawnSync } = require("child_process");

const PORT = Number(process.env.PORT || 3000);
const CENTER = __dirname;

const DATA = path.join(CENTER, "data");

const SITES = {
  python: { root: path.join(CENTER, "python"), dbFile: path.join(DATA, "python.json") },
  c:      { root: path.join(CENTER, "c"),      dbFile: path.join(DATA, "c.json") },
  mcu:    { root: path.join(CENTER, "mcu"),    dbFile: path.join(DATA, "mcu.json") },
  sw:     { root: path.join(CENTER, "sw"),     dbFile: path.join(DATA, "sw.json") }
};

/* ---------------- 站点数据库 ---------------- */

const dbs = {};

function loadDb(site) {
  const dbFile = SITES[site].dbFile;
  let db = { users: {}, data: {}, sessions: {} };
  try {
    fs.mkdirSync(path.dirname(dbFile), { recursive: true });
    if (fs.existsSync(dbFile)) db = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  } catch (e) { /* 用空库 */ }
  db.users = db.users || {};
  db.data = db.data || {};
  db.sessions = db.sessions || {};
  dbs[site] = db;
  return db;
}

function saveDb(site) {
  const dbFile = SITES[site].dbFile;
  const tmp = dbFile + ".tmp";
  try {
    fs.writeFileSync(tmp, JSON.stringify(dbs[site]));
    fs.renameSync(tmp, dbFile);
  } catch (e) { console.error("[db]", e.message); }
}

function hashPassword(pw, salt) {
  return crypto.scryptSync(String(pw), salt, 32).toString("hex");
}

function makeToken(site, username) {
  const db = dbs[site];
  const token = crypto.randomBytes(24).toString("hex");
  const exp = Date.now() + 30 * 86400000;
  const now = Date.now();
  for (const k of Object.keys(db.sessions)) {
    const rec = db.sessions[k];
    if (!rec || !rec.exp || rec.exp < now) delete db.sessions[k];
  }
  db.sessions[token] = { u: username, exp: exp };
  saveDb(site);
  return token;
}

function verifyToken(site, token) {
  const db = dbs[site];
  const rec = db.sessions[token];
  if (!rec) return null;
  if (!rec.exp || rec.exp < Date.now()) { delete db.sessions[token]; return null; }
  if (!db.users[rec.u]) return null;
  return rec.u;
}

/* ---------------- HTTP 工具 ---------------- */

function json(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = "";
    let over = false;
    req.on("data", (c) => { raw += c; if (raw.length > 2 * 1024 * 1024) { over = true; req.destroy(); } });
    req.on("end", () => {
      if (over) return resolve(null);
      try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { resolve(null); }
    });
    req.on("error", () => resolve(null));
  });
}

/* ---------------- C 代码编译运行 ---------------- */

const GCC = (() => {
  try { return spawnSync("gcc", ["--version"], { timeout: 4000 }).status === 0; }
  catch (e) { return false; }
})();

const MAX_OUTPUT = 64 * 1024;

function runProc(cmd, args, timeout, stdin) {
  return new Promise((resolve) => {
    let out = "", err = "", killed = false, child;
    try { child = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"] }); }
    catch (e) { return resolve({ code: -1, out: "", err: e.message, timeout: false }); }
    const timer = setTimeout(() => { killed = true; try { child.kill("SIGKILL"); } catch (e) {} }, timeout);
    child.stdout.on("data", (d) => { if (out.length < MAX_OUTPUT) out += d.toString("utf8"); });
    child.stderr.on("data", (d) => { if (err.length < MAX_OUTPUT) err += d.toString("utf8"); });
    child.on("error", (e) => { clearTimeout(timer); resolve({ code: -1, out: out, err: err + "\n" + e.message, timeout: false }); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ code: code, out: out, err: err, timeout: killed }); });
    if (stdin) { try { child.stdin.write(stdin); } catch (e) {} }
    try { child.stdin.end(); } catch (e) {}
  });
}

function normOut(s) {
  return String(s == null ? "" : s).replace(/\r\n/g, "\n")
    .split("\n").map((l) => l.replace(/[ \t]+$/, "")).join("\n").replace(/\n+$/, "");
}

function parseGccError(raw) {
  const errors = [];
  for (const line of String(raw || "").split("\n")) {
    const m = line.match(/^.*?main\.c:(\d+):(?:(\d+):)?\s*(fatal error|error|warning|note):\s*(.*)$/);
    if (m) errors.push({ line: Number(m[1]), col: m[2] ? Number(m[2]) : 0, level: m[3], message: m[4].replace(/\s+\[-W[^\]]*\]$/, "") });
  }
  const errs = errors.filter((e) => e.level !== "note");
  return { errors: errs.slice(0, 12), headline: errs.length ? errs[0].message : normOut(raw).split("\n")[0], raw: normOut(raw).slice(0, 4000) };
}

async function compileAndRun(code, cases) {
  if (!GCC) return { status: "engine-error", cases: [], engineError: "服务器上没有找到 gcc 编译器" };

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "csage-"));
  const started = Date.now();
  try {
    fs.writeFileSync(path.join(dir, "main.c"), code, "utf8");
    const comp = await runProc("gcc", ["-std=c11", "-O2", "-w", "-fno-asm", "-o", path.join(dir, "prog"), path.join(dir, "main.c"), "-lm"], 15000, "");
    if (comp.code !== 0) {
      const info = parseGccError(comp.err);
      return {
        status: "compile-error", cases: [], compile: info,
        exception: { type: "CompileError", message: info.headline, line: info.errors.length ? info.errors[0].line : null },
        stdout: "", duration: Date.now() - started
      };
    }
    const list = cases && cases.length ? cases : [{ label: "运行一次", input: "" }];
    const results = [];
    let totalOut = "";
    for (const c of list) {
      const r = await runProc("/bin/bash",
        ["-c", "ulimit -t 5 -v 524288 2>/dev/null; exec \"$0\"", path.join(dir, "prog")],
        6000,
        (c.input || "") + ((c.input || "").endsWith("\n") || !c.input ? "" : "\n"));
      const actual = normOut(r.out);
      const expected = c.expect == null ? null : normOut(c.expect);
      const pass = r.timeout ? false : expected == null ? r.code === 0 : r.code === 0 && actual === expected;
      if (!totalOut) totalOut = actual;
      results.push({
        label: c.label || "用例", pass: pass,
        expected: expected == null ? "程序正常退出" : expected,
        actual: r.timeout ? "运行超时（超过 5 秒，可能存在死循环）" : actual.length > 600 ? actual.slice(0, 600) + "…" : actual,
        stderr: normOut(r.err).slice(0, 600), exitCode: r.code
      });
    }
    const allPass = results.every((r) => r.pass);
    const runtimeErr = results.find((r) => r.exitCode !== 0 && r.stderr);
    return {
      status: allPass ? "pass" : "fail", cases: results,
      stdout: totalOut.slice(0, 4000),
      stderr: runtimeErr ? runtimeErr.stderr : "",
      exitCode: runtimeErr ? runtimeErr.exitCode : 0,
      duration: Date.now() - started
    };
  } catch (e) {
    return { status: "engine-error", cases: [], engineError: e.message };
  } finally {
    setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }, 800);
  }
}

/* ---------------- API ---------------- */

const USERNAME_RE = /^[\u4e00-\u9fa5A-Za-z0-9_.-]{2,20}$/;

async function handleApi(site, req, res, pathname) {
  const db = dbs[site] || loadDb(site);
  const body = await readBody(req);
  if (body === null) return json(res, 400, { error: "请求体不是合法 JSON" });

  if (site === "c" && pathname === "api/health") {
    let ver = "";
    if (GCC) { const r = spawnSync("gcc", ["-dumpversion"], { timeout: 4000 }); ver = String(r.stdout || "").trim(); }
    return json(res, 200, { ok: true, gcc: GCC, version: ver, runtime: "gcc -std=c11" });
  }

  if (site === "c" && pathname === "api/run") {
    const code = String((body && body.code) || "");
    if (!code.trim()) return json(res, 400, { status: "engine-error", engineError: "代码为空" });
    if (code.length > 30000) return json(res, 400, { status: "engine-error", engineError: "代码过长（上限 30000 字符）" });
    const cases = Array.isArray(body.cases) ? body.cases.slice(0, 12) : [];
    return json(res, 200, await compileAndRun(code, cases));
  }

  if (pathname === "api/register") {
    const u = String((body && body.u) || "").trim();
    const p = String((body && body.p) || "");
    if (!USERNAME_RE.test(u)) return json(res, 400, { error: "用户名需 2-20 位，可用中文、字母、数字、_ . -" });
    if (p.length < 6) return json(res, 400, { error: "密码至少 6 位" });
    if (db.users[u]) return json(res, 409, { error: "用户名已存在，换一个或直接登录" });
    const salt = crypto.randomBytes(16).toString("hex");
    db.users[u] = { salt: salt, hash: hashPassword(p, salt), created: Date.now() };
    db.data[u] = db.data[u] || {};
    saveDb(site);
    return json(res, 200, { ok: true, user: u, token: makeToken(site, u) });
  }

  if (pathname === "api/login") {
    const u = String((body && body.u) || "").trim();
    const p = String((body && body.p) || "");
    const rec = db.users[u];
    if (!rec) return json(res, 401, { error: "用户不存在，先注册一个" });
    if (hashPassword(p, rec.salt) !== rec.hash) return json(res, 401, { error: "密码不正确" });
    return json(res, 200, { ok: true, user: u, token: makeToken(site, u) });
  }

  /* 需要登录的接口 */
  let token = req.headers["x-sage-token"] || "";
  for (const h of ["x-pysage-token", "x-csage-token", "x-mcusage-token", "x-swsage-token"]) {
    if (!token && req.headers[h]) token = req.headers[h];
  }
  if (!token) {
    const h = req.headers["authorization"] || "";
    if (h.startsWith("Bearer ")) token = h.slice(7);
  }
  const user = verifyToken(site, String(token).trim());
  if (!user) return json(res, 401, { error: "登录已过期，请重新登录" });

  if (pathname === "api/me") return json(res, 200, { ok: true, user: user, created: db.users[user].created });
  if (pathname === "api/data" && req.method === "GET") return json(res, 200, { ok: true, data: db.data[user] || {} });
  if (pathname === "api/data" && req.method === "POST") {
    const data = body && body.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) return json(res, 400, { error: "data 字段缺失" });
    db.data[user] = data;
    saveDb(site);
    return json(res, 200, { ok: true, syncedAt: Date.now() });
  }
  return json(res, 404, { error: "接口不存在" });
}

/* ---------------- 静态文件与门户 ---------------- */

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".gif": "image/gif", ".ico": "image/x-icon", ".webp": "image/webp",
  ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8"
};

function serveFile(res, file, isHtml) {
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("Not Found"); }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
    });
    res.end(buf);
  });
}

function serveSite(req, res, site, sub) {
  const root = SITES[site].root;
  /* 数据库与服务端源码不可访问 */
  if (/^\/?(data|server\.js|package\.json|node_modules)(\/|$)/i.test(sub)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Not Found");
  }
  let file = path.normalize(path.join(root, decodeURIComponent(sub)));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) file = path.join(file, "index.html");
    fs.access(file, fs.constants.F_OK, (e2) => {
      if (e2) {
        /* SPA 回退 */
        return serveFile(res, path.join(root, "index.html"), true);
      }
      serveFile(res, file);
    });
  });
}

function portal(res) {
  serveFile(res, path.join(CENTER, "index.html"), true);
}

/* ---------------- 服务器 ---------------- */

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, "http://x").pathname); }
  catch (e) { pathname = "/"; }

  /* 站点路由 */
  const m = pathname.match(/^\/(python|c|mcu|sw)(\/.*)?$/);
  if (m) {
    const site = m[1];
    let sub = m[2] || "/";
    if (sub.startsWith("/api/")) {
      if (!(site in dbs)) loadDb(site);
      return handleApi(site, req, res, sub.slice(1)).catch((e) => {
        console.error("[api]", e && e.stack || e);
        json(res, 500, { error: "服务器内部错误" });
      });
    }
    if (sub === "" || sub === "/") sub = "/index.html";
    return serveSite(req, res, site, sub);
  }

  /* 根路径：门户 / 站点根跳转 */
  if (pathname === "/" || pathname === "/index.html") return portal(res);
  if (pathname === "/python" || pathname === "/c" || pathname === "/mcu") {
    res.writeHead(302, { Location: pathname + "/" });
    return res.end();
  }
  if (pathname === "/favicon.ico") { res.writeHead(204); return res.end(); }
  portal(res);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("[sage-center] listening on :" + PORT + "  gcc=" + GCC);
});
