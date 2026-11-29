/* ==========================================================
   Runner：C 代码的编译与执行
   - 优先走本站后端 /api/run（服务器上的 gcc，速度快、头文件齐全）
   - 后端没有 gcc 时，自动降级到公共编译服务（Piston，浏览器直连）
   - 对上层暴露统一结果结构，视图层不关心代码到底在哪编译
   ========================================================== */
(function () {
  "use strict";

  const RUN_TIMEOUT = 30000;
  const API = "api/run";
  const HEALTH = "api/health";
  const PISTON = "https://emkc.org/api/v2/piston/execute";

  class CRunner {
    constructor() {
      this.state = "idle"; // idle | loading | ready | error
      this.onStateChange = null;
      this.lastError = null;
      this.gcc = null;      // 后端是否有 gcc
      this.engine = "";     // "gcc 13.3.0" / "远程编译"
      this.healthPromise = null;
    }

    _setState(s, err) {
      this.state = s;
      if (err !== undefined) this.lastError = err;
      if (typeof this.onStateChange === "function") this.onStateChange(s, this.lastError);
    }

    async checkHealth() {
      if (this.healthPromise) return this.healthPromise;
      this._setState("loading", null);
      this.healthPromise = (async () => {
        try {
          const r = await fetch(HEALTH, { cache: "no-store" });
          const j = await r.json();
          this.gcc = !!j.gcc;
          this.engine = j.gcc ? "gcc " + (j.version || "") : "远程编译服务";
          this._setState("ready");
          return true;
        } catch (e) {
          /* 后端不可用（比如直接双击打开 html）也允许继续，运行时再降级 */
          this.gcc = false;
          this.engine = "远程编译服务";
          this._setState("ready");
          return true;
        }
      })();
      return this.healthPromise;
    }

    warmup() {
      if (this.state === "ready" || this.state === "loading") return;
      this.checkHealth().catch(() => {});
    }

    async ensureReady() {
      if (this.state === "ready") return true;
      return this.checkHealth();
    }

    /* ---------------- 后端编译 ---------------- */
    async runLocal(code, cases) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), RUN_TIMEOUT);
      try {
        const r = await fetch(API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: code, cases: cases }),
          signal: ctrl.signal
        });
        return await r.json();
      } finally {
        clearTimeout(timer);
      }
    }

    /* ---------------- 远程编译（降级） ---------------- */
    async runPiston(code, cases) {
      const list = cases && cases.length ? cases : [{ label: "运行一次", input: "" }];
      const results = [];
      const started = Date.now();

      for (const c of list) {
        const r = await fetch(PISTON, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            language: "c",
            version: "*",
            files: [{ name: "main.c", content: code }],
            stdin: c.input || "",
            compile_timeout: 10000,
            run_timeout: 5000
          })
        });
        const j = await r.json();
        const compileErr = j.compile && j.compile.stderr;
        if (compileErr && j.compile.code !== 0) {
          return {
            status: "compile-error",
            cases: [],
            compile: { errors: [], headline: String(compileErr).split("\n")[0], raw: String(compileErr).slice(0, 3000) },
            exception: { type: "CompileError", message: String(compileErr).split("\n")[0], line: null },
            stdout: "",
            duration: Date.now() - started
          };
        }
        const actual = normOut(j.run && j.run.stdout);
        const expected = c.expect == null ? null : normOut(c.expect);
        results.push({
          label: c.label || "用例",
          pass: expected == null ? (j.run && j.run.code) === 0 : actual === expected && j.run.code === 0,
          expected: expected == null ? "程序正常退出" : expected,
          actual: actual.length > 600 ? actual.slice(0, 600) + "…" : actual,
          stderr: normOut(j.run && j.run.stderr).slice(0, 600),
          exitCode: j.run ? j.run.code : -1
        });
      }

      return {
        status: results.every((x) => x.pass) ? "pass" : "fail",
        cases: results,
        stdout: results[0] ? results[0].actual : "",
        duration: Date.now() - started
      };
    }

    async run(code, exercise) {
      await this.ensureReady();
      const cases = (exercise && exercise.cases) || [];
      try {
        if (this.gcc !== false) {
          const res = await this.runLocal(code, cases);
          if (res && res.status && res.status !== "engine-error") return res;
          if (res && res.engineError) this.lastError = res.engineError;
        }
        return await this.runPiston(code, cases);
      } catch (e) {
        try {
          return await this.runPiston(code, cases);
        } catch (e2) {
          return {
            status: "engine-error",
            cases: [],
            engineError: "编译服务不可用：" + (e.message || "网络异常"),
            stdout: "",
            duration: 0
          };
        }
      }
    }
  }

  function normOut(s) {
    return String(s == null ? "" : s)
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((l) => l.replace(/[ \t]+$/, ""))
      .join("\n")
      .replace(/\n+$/, "");
  }

  window.Runner = new CRunner();
})();
