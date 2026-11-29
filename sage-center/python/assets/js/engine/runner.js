/* ==========================================================
   Runner：主线程侧的 Python 运行时管理
   - 首选 Web Worker（隔离执行 + 超时保护 + 自动重建）
   - Worker 不可用（如 file:// 直开）时回退主线程模式
   - CDN 偶发失败自动重试
   ========================================================== */
(function () {
  "use strict";

  let scriptSrc = document.currentScript && document.currentScript.src;
  if (!scriptSrc) {
    scriptSrc = new URL("assets/js/engine/runner.js", location.href).href;
  }
  const WORKER_URL = new URL("./pyworker.js", scriptSrc).href;
  const HELPER_URL = new URL("./py-helper.js", scriptSrc).href;

  const CDNS = [
    "https://cdn.jsdelivr.net/pyodide/v0.26.2/full/",
    "https://unpkg.com/pyodide@0.26.2/",
    "https://cdn.jsdelivr.net/npm/pyodide@0.26.2/"
  ];

  const BOOT_TIMEOUT = 90000;
  const RUN_TIMEOUT = 7000;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("加载失败：" + src));
      document.head.appendChild(s);
    });
  }

  class PyRunner {
    constructor() {
      this.worker = null;
      this.state = "idle"; // idle | loading | ready | error
      this.seq = 0;
      this.pending = new Map();
      this.readyPromise = null;
      this.readyResolve = null;
      this.bootTimer = null;
      this.onStateChange = null;
      this.lastError = null;
      this.spawnAttempts = 0;

      /* 主线程回退模式 */
      this.useMain = false;
      this.mainPyodide = null;
      this.mainReady = null;
    }

    _setState(s, err) {
      this.state = s;
      if (err !== undefined) this.lastError = err;
      if (typeof this.onStateChange === "function") {
        this.onStateChange(s, this.lastError);
      }
    }

    /* ---------------- Worker 模式 ---------------- */
    _spawn() {
      if (this.worker) return this.readyPromise;

      this._setState("loading", null);
      try {
        this.worker = new Worker(WORKER_URL);
      } catch (e) {
        // file:// 或严格 CSP 下常见，转主线程模式
        this.worker = null;
        this.useMain = true;
        return this._bootMain();
      }

      this.readyPromise = new Promise((resolve, reject) => {
        this.readyResolve = resolve;
        this.readyReject = reject;
      });

      this.worker.onmessage = (ev) => this._onMessage(ev.data);
      this.worker.onerror = (err) => {
        this._failAll("执行线程异常：" + ((err && err.message) || "未知错误"));
      };

      this.bootTimer = setTimeout(() => {
        this._failAll("Python 运行时加载超时（可能是网络问题）");
      }, BOOT_TIMEOUT);

      this.worker.postMessage({ type: "boot" });
      return this.readyPromise;
    }

    _onMessage(msg) {
      if (!msg) return;

      if (msg.type === "ready") {
        clearTimeout(this.bootTimer);
        this.spawnAttempts = 0;
        this._setState("ready");
        if (this.readyResolve) this.readyResolve();
        return;
      }

      if (msg.type === "boot-error") {
        clearTimeout(this.bootTimer);
        this._failAll(msg.message || "Python 运行时加载失败");
        return;
      }

      if (msg.type === "result") {
        const item = this.pending.get(msg.id);
        if (!item) return;
        clearTimeout(item.timer);
        this.pending.delete(msg.id);
        if (msg.error) {
          item.reject(new Error(msg.error));
        } else {
          try {
            item.resolve(JSON.parse(msg.data));
          } catch (e) {
            item.reject(new Error("结果解析失败"));
          }
        }
      }
    }

    _failAll(message) {
      clearTimeout(this.bootTimer);
      this.spawnAttempts += 1;
      this._setState("error", message);
      if (this.readyReject) this.readyReject(new Error(message));
      for (const [, item] of this.pending) {
        clearTimeout(item.timer);
        item.reject(new Error(message));
      }
      this.pending.clear();
      this._kill();

      if (this.spawnAttempts <= 2) {
        setTimeout(() => {
          this._spawn();
          if (this.readyPromise) this.readyPromise.catch(() => {});
        }, 1500);
      } else if (!this.useMain) {
        // Worker 反复失败，切换主线程模式
        this.useMain = true;
        this._bootMain().catch(() => {});
      }
    }

    _kill() {
      if (this.worker) {
        try { this.worker.terminate(); } catch (e) { /* ignore */ }
      }
      this.worker = null;
      this.readyPromise = null;
      this.readyResolve = null;
      this.readyReject = null;
    }

    /* ---------------- 主线程回退模式 ---------------- */
    async _bootMain() {
      if (this.mainReady) return this.mainReady;
      this._setState("loading", null);
      this.mainReady = (async () => {
        let lastErr = null;
        for (const base of CDNS) {
          try {
            await loadScript(HELPER_URL);
            await loadScript(base + "pyodide.js");
            this.mainPyodide = await loadPyodide({ indexURL: base });
            this.mainPyodide.runPython(window.PY_HELPER_SRC);
            this.spawnAttempts = 0;
            this._setState("ready");
            return true;
          } catch (e) {
            lastErr = e;
          }
        }
        this._setState("error", (lastErr && lastErr.message) || "无法加载 Python 运行时");
        this.mainReady = null;
        throw lastErr || new Error("boot failed");
      })();
      return this.mainReady;
    }

    /* ---------------- 对外接口 ---------------- */
    async ensureReady() {
      if (this.state === "ready" && (this.worker || this.mainPyodide)) return true;
      if (this.useMain) {
        try {
          await this._bootMain();
          return true;
        } catch (e) {
          return false;
        }
      }
      if (!this.worker) this._spawn();
      try {
        await this.readyPromise;
        return true;
      } catch (e) {
        return false;
      }
    }

    async warmup() {
      if (this.state === "ready" || this.state === "loading") return;
      this.ensureReady().catch(() => {});
    }

    _runMainSync(payload) {
      const fn = this.mainPyodide.globals.get("_run");
      const raw = fn(payload);
      if (fn && fn.destroy) fn.destroy();
      return JSON.parse(raw);
    }

    /**
     * 执行一次评测
     */
    async run(code, exercise, timeout) {
      const ready = await this.ensureReady();
      if (!ready) {
        return {
          status: "engine-error",
          cases: [],
          exception: null,
          stdout: "",
          warnings: [],
          duration: 0,
          engineError: this.lastError || "Python 运行时不可用"
        };
      }

      const payload = JSON.stringify({
        code: code,
        setup: exercise.setup || "",
        cases: exercise.cases || [],
        io: exercise.io || null
      });

      const limit = timeout || RUN_TIMEOUT;

      /* 主线程模式：同步执行（无超时保护，仅作为 Worker 不可用时的兜底） */
      if (this.useMain) {
        try {
          return this._runMainSync(payload);
        } catch (e) {
          return {
            status: "engine-error",
            cases: [],
            exception: null,
            stdout: "",
            warnings: [],
            duration: 0,
            engineError: e.message
          };
        }
      }

      const id = ++this.seq;
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          this.pending.delete(id);
          this._kill();
          this._setState("idle", "上次执行超时，运行时已重启");
          resolve({
            status: "timeout",
            cases: [],
            exception: {
              type: "TimeoutError",
              message: "代码执行超过 " + Math.round(limit / 1000) + " 秒仍未结束，可能存在死循环。",
              line: null
            },
            stdout: "",
            warnings: [],
            duration: limit
          });
        }, limit);

        this.pending.set(id, {
          resolve: (data) => { clearTimeout(timer); resolve(data); },
          reject: (err) => {
            clearTimeout(timer);
            resolve({
              status: "engine-error",
              cases: [],
              exception: null,
              stdout: "",
              warnings: [],
              duration: 0,
              engineError: err.message
            });
          },
          timer
        });

        this.worker.postMessage({ type: "run", id, payload });
      });
    }
  }

  window.PyRunner = new PyRunner();
})();
