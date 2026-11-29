/* ==========================================================
   CSage 后端：账号系统 + 学习数据云端存储 + C 代码编译运行
   零依赖，纯 Node.js 实现；数据落盘 data/db.json
   ========================================================== */
"use strict";

const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn, spawnSync } = require("child_process");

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
     所以自建会话令牌走自定义头 X-CSage-Token。 */
  let token = req.headers["x-csage-token"] || "";
  if (!token) {
    const h = req.headers["authorization"] || "";
    if (h.startsWith("Bearer ")) token = h.slice(7);
  }
  return verifyToken(String(token).trim());
}

/* ==========================================================
   C 代码编译与运行
   - 每次请求一个临时目录，编译一次、按用例各跑一次
   - 运行阶段限制 CPU 时间 / 内存 / 输出长度，防死循环与刷屏
   - 未安装 gcc 时返回 engineError，前端会降级到远程编译服务
   ========================================================== */

const GCC = (() => {
  try {
    const r = spawnSync("gcc", ["--version"], { timeout: 4000 });
    return r.status === 0;
  } catch (e) {
    return false;
  }
})();

const MAX_OUTPUT = 64 * 1024;

function runProc(cmd, args, timeout, stdin) {
  return new Promise((resolve) => {
    let out = "";
    let err = "";
    let killed = false;
    let child;
    try {
      child = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"] });
    } catch (e) {
      return resolve({ code: -1, out: "", err: e.message, timeout: false });
    }
    const timer = setTimeout(() => {
      killed = true;
      try { child.kill("SIGKILL"); } catch (e) { /* ignore */ }
    }, timeout);

    child.stdout.on("data", (d) => {
      if (out.length < MAX_OUTPUT) out += d.toString("utf8");
    });
    child.stderr.on("data", (d) => {
      if (err.length < MAX_OUTPUT) err += d.toString("utf8");
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: -1, out: out, err: err + "\n" + e.message, timeout: false });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code, out: out, err: err, timeout: killed });
    });

    if (stdin) {
      try { child.stdin.write(stdin); } catch (e) { /* ignore */ }
    }
    try { child.stdin.end(); } catch (e) { /* ignore */ }
  });
}

function normOut(s) {
  return String(s == null ? "" : s)
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/, ""))
    .join("\n")
    .replace(/\n+$/, "");
}

function parseGccError(raw) {
  const lines = String(raw || "").split("\n");
  const errors = [];
  for (const line of lines) {
    const m = line.match(/^.*?main\.c:(\d+):(?:(\d+):)?\s*(fatal error|error|warning|note):\s*(.*)$/);
    if (m) {
      errors.push({
        line: Number(m[1]),
        col: m[2] ? Number(m[2]) : 0,
        level: m[3],
        message: m[4].replace(/\s+\[-W[^\]]*\]$/, "")
      });
    }
  }
  const errs = errors.filter((e) => e.level !== "note");
  return {
    errors: errs.slice(0, 12),
    headline: errs.length ? errs[0].message : normOut(raw).split("\n")[0],
    raw: normOut(raw).slice(0, 4000)
  };
}

async function compileAndRun(code, cases) {
  if (!GCC) {
    return { status: "engine-error", cases: [], engineError: "服务器上没有找到 gcc 编译器" };
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "csage-"));
  const src = path.join(dir, "main.c");
  const bin = path.join(dir, "prog");
  const started = Date.now();

  try {
    fs.writeFileSync(src, code, "utf8");

    /* -std=c11 贴近教材；-lm 让 math.h 里的函数可用 */
    const comp = await runProc(
      "gcc",
      ["-std=c11", "-O2", "-w", "-fno-asm", "-o", bin, src, "-lm"],
      15000,
      ""
    );

    if (comp.code !== 0) {
      const info = parseGccError(comp.err);
      return {
        status: "compile-error",
        cases: [],
        compile: info,
        exception: {
          type: "CompileError",
          message: info.headline,
          line: info.errors.length ? info.errors[0].line : null
        },
        stdout: "",
        duration: Date.now() - started
      };
    }

    const list = cases && cases.length ? cases : [{ label: "运行一次", input: "", expect: null }];
    const results = [];
    let totalOut = "";

    for (const c of list) {
      /* 用 bash 套一层 ulimit：CPU 5 秒、地址空间 512MB，避免死循环/吃光内存 */
      const r = await runProc(
        "/bin/bash",
        ["-c", "ulimit -t 5 -v 524288 2>/dev/null; exec \"$0\"", bin],
        6000,
        (c.input || "") + ((c.input || "").endsWith("\n") || !c.input ? "" : "\n")
      );

      const actual = normOut(r.out);
      const expected = c.expect == null ? null : normOut(c.expect);
      const pass = r.timeout
        ? false
        : expected == null
          ? r.code === 0
          : r.code === 0 && actual === expected;

      if (!totalOut) totalOut = actual;

      results.push({
        label: c.label || "用例",
        pass: pass,
        expected: expected == null ? "程序正常退出" : expected,
        actual: r.timeout
          ? "运行超时（超过 5 秒，可能存在死循环）"
          : actual.length > 600 ? actual.slice(0, 600) + "…" : actual,
        stderr: normOut(r.err).slice(0, 600),
        exitCode: r.code
      });
    }

    const allPass = results.every((r) => r.pass);
    const runtimeErr = results.find((r) => r.exitCode !== 0 && r.stderr);

    return {
      status: allPass ? "pass" : "fail",
      cases: results,
      stdout: totalOut.slice(0, 4000),
      stderr: runtimeErr ? runtimeErr.stderr : "",
      exitCode: runtimeErr ? runtimeErr.exitCode : 0,
      duration: Date.now() - started
    };
  } catch (e) {
    return { status: "engine-error", cases: [], engineError: e.message };
  } finally {
    /* 延迟清理，避免杀进程时文件仍被占用 */
    setTimeout(() => {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
    }, 800);
  }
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

  /* 编译器健康检查（公开） */
  if (pathname === "/api/health") {
    let ver = "";
    if (GCC) {
      const r = spawnSync("gcc", ["-dumpversion"], { timeout: 4000 });
      ver = String(r.stdout || "").trim();
    }
    return json(res, 200, { ok: true, gcc: GCC, version: ver, runtime: "gcc -std=c11" });
  }

  /* 运行 C 代码（公开，做题不需要登录） */
  if (pathname === "/api/run") {
    const code = String((body && body.code) || "");
    if (!code.trim()) return json(res, 400, { status: "engine-error", engineError: "代码为空" });
    if (code.length > 30000) return json(res, 400, { status: "engine-error", engineError: "代码过长（上限 30000 字符）" });
    const cases = Array.isArray(body.cases) ? body.cases.slice(0, 12) : [];
    const result = await compileAndRun(code, cases);
    return json(res, 200, result);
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
  console.log("[csage] server listening on :" + PORT);
});
