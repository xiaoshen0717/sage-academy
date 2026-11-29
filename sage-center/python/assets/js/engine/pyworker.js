"use strict";

importScripts(new URL("py-helper.js", self.location.href).href);

const PY_HELPER = (typeof self !== "undefined" ? self : this).PY_HELPER_SRC;
let pyodide = null;
let booting = false;

const CDNS = [
  "https://cdn.jsdelivr.net/pyodide/v0.26.2/full/",
  "https://unpkg.com/pyodide@0.26.2/",
  "https://cdn.jsdelivr.net/npm/pyodide@0.26.2/"
];


async function boot() {
  if (pyodide) return;
  if (booting) return;
  booting = true;

  let lastErr = null;
  for (const base of CDNS) {
    try {
      importScripts(base + "pyodide.js");
      pyodide = await loadPyodide({ indexURL: base });
      pyodide.runPython(PY_HELPER);
      self.postMessage({ type: "ready", cdn: base });
      booting = false;
      return;
    } catch (err) {
      lastErr = err;
      pyodide = null;
    }
  }
  booting = false;
  self.postMessage({
    type: "boot-error",
    message: (lastErr && lastErr.message) || "无法加载 Python 运行时"
  });
}

self.onmessage = async (ev) => {
  const msg = ev.data || {};

  if (msg.type === "boot") {
    boot();
    return;
  }

  if (msg.type === "run") {
    if (!pyodide) {
      self.postMessage({ type: "result", id: msg.id, error: "Python 运行时尚未就绪" });
      return;
    }
    try {
      const fn = pyodide.globals.get("_run");
      const raw = fn(msg.payload);
      if (fn && fn.destroy) fn.destroy();
      self.postMessage({ type: "result", id: msg.id, data: raw });
    } catch (err) {
      self.postMessage({
        type: "result", id: msg.id,
        error: (err && err.message) || String(err)
      });
    }
  }
};
