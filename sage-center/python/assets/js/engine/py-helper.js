/* Pyodide 执行辅助函数：Worker 与主线程回退模式共用 */
(typeof self !== "undefined" ? self : this).PY_HELPER_SRC = String.raw`

import sys, io, json, ast, builtins, traceback, time


def _short(x, limit=140):
    try:
        s = repr(x)
    except Exception:
        s = "<无法显示>"
    return s if len(s) <= limit else s[:limit] + " ..."


def _norm(text):
    lines = [ln.rstrip() for ln in (text or "").strip().splitlines()]
    return "\n".join(lines).strip()


def _compare(actual, expect_text):
    try:
        expected = eval(expect_text, {"__builtins__": builtins})
    except Exception:
        return False
    if isinstance(actual, bool) != isinstance(expected, bool):
        if isinstance(actual, (int, float)) and isinstance(expected, (int, float)):
            return actual == expected
    if isinstance(actual, float) and isinstance(expected, (int, float)):
        return abs(actual - expected) < 1e-9
    try:
        return bool(actual == expected)
    except Exception:
        return False


def _analyze(tree):
    warns = []
    for node in ast.walk(tree):
        if isinstance(node, ast.ExceptHandler) and node.type is None:
            warns.append({"line": node.lineno, "code": "bare-except",
                          "msg": "裸 except 会吞掉所有异常（包括 Ctrl+C），建议写成 except ValueError: 这类具体类型。"})
        if isinstance(node, ast.Compare):
            for op, comp in zip(node.ops, node.comparators):
                if isinstance(op, (ast.Eq, ast.NotEq)) and isinstance(comp, ast.Constant) and comp.value is None:
                    warns.append({"line": node.lineno, "code": "eq-none",
                                  "msg": "判断 None 请用 is / is not，而不是 ==。"})
                if isinstance(op, (ast.Eq, ast.NotEq)) and isinstance(comp, ast.Constant) and isinstance(comp.value, bool):
                    warns.append({"line": node.lineno, "code": "eq-bool",
                                  "msg": "和 True/False 比较可以直接写 if cond:，不必 == True。"})
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            for d in list(node.args.defaults) + [x for x in node.args.kw_defaults if x is not None]:
                if isinstance(d, (ast.List, ast.Dict, ast.Set)):
                    warns.append({"line": node.lineno, "code": "mutable-default",
                                  "msg": "函数 " + node.name + " 用可变对象作默认参数，它会在多次调用间共享，建议用 None 占位。"})
            body = [n for n in node.body
                    if not (isinstance(n, ast.Expr) and isinstance(n.value, ast.Constant))]
            if not body:
                warns.append({"line": node.lineno, "code": "empty-func",
                              "msg": "函数 " + node.name + " 还是空的，把实现补上再运行。"})
            elif isinstance(body[-1], ast.Expr) and isinstance(body[-1].value, ast.Call) \
                    and isinstance(body[-1].value.func, ast.Name) and body[-1].value.func.id == "print":
                warns.append({"line": body[-1].lineno, "code": "print-not-return",
                              "msg": "函数以 print 结尾却没有 return，调用方拿到的是 None。如果结果要被复用，请用 return。"})
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in ("eval", "exec"):
            warns.append({"line": node.lineno, "code": "dangerous",
                          "msg": "eval / exec 有安全风险，绝大多数场景都有更清晰的替代写法。"})
    seen, uniq = set(), []
    for w in warns:
        k = (w["line"], w["code"])
        if k in seen:
            continue
        seen.add(k)
        uniq.append(w)
    return uniq


def _run(payload_json):
    p = json.loads(payload_json)
    code = p.get("code", "")
    setup = p.get("setup") or ""
    cases = p.get("cases") or []
    io_conf = p.get("io")

    res = {"status": "pass", "cases": [], "exception": None,
           "stdout": "", "warnings": [], "duration": 0}

    try:
        tree = ast.parse(code)
    except SyntaxError as e:
        res["status"] = "syntax"
        res["exception"] = {"type": "SyntaxError", "message": e.msg or "语法错误",
                            "line": e.lineno, "offset": e.offset,
                            "text": (e.text or "").strip()}
        return json.dumps(res, ensure_ascii=False)
    except Exception as e:
        res["status"] = "syntax"
        res["exception"] = {"type": type(e).__name__, "message": str(e), "line": None}
        return json.dumps(res, ensure_ascii=False)

    res["warnings"] = _analyze(tree)

    ns = {"__name__": "__main__"}
    buf = io.StringIO()
    old_out, old_in = sys.stdout, sys.stdin
    sys.stdout = buf
    if io_conf:
        sys.stdin = io.StringIO(io_conf.get("stdin", ""))

    t0 = time.time()
    try:
        exec(compile(tree, "<your-code>", "exec"), ns)
        if setup:
            exec(compile(setup, "<setup>", "exec"), ns)

        if io_conf:
            actual = buf.getvalue()
            expected = io_conf.get("expectOut", "")
            ok = _norm(actual) == _norm(expected)
            res["cases"].append({"label": "程序输出", "pass": ok,
                                 "actual": actual.strip(), "expected": expected.strip(),
                                 "error": None})
            res["status"] = "pass" if ok else "fail"
        else:
            failed = 0
            for c in cases:
                item = {"label": c.get("label", ""), "pass": False,
                        "actual": "", "expected": c.get("expect", ""), "error": None}
                try:
                    actual = eval(c.get("expr", "None"), ns)
                    item["actual"] = _short(actual)
                    item["pass"] = _compare(actual, c.get("expect", "None"))
                except BaseException as e:
                    item["error"] = type(e).__name__ + ": " + str(e)
                    item["actual"] = "抛出 " + type(e).__name__
                if not item["pass"]:
                    failed += 1
                res["cases"].append(item)
            res["status"] = "pass" if failed == 0 else "fail"

    except BaseException as e:
        line = None
        for fr in traceback.extract_tb(e.__traceback__):
            if fr.filename == "<your-code>":
                line = fr.lineno
        res["status"] = "error"
        res["exception"] = {"type": type(e).__name__, "message": str(e), "line": line}
    finally:
        sys.stdout = old_out
        sys.stdin = old_in

    res["stdout"] = buf.getvalue()[:4000]
    res["duration"] = round((time.time() - t0) * 1000, 1)
    return json.dumps(res, ensure_ascii=False)

`;
