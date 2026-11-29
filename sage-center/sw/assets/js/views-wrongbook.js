/* ==========================================================
   Views 9：错题本 + 全站搜索
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS, Store, toast } = window.U;
  let wrongFilter = "todo";

  const ALL_EX = () => window.STEPS.length + window.JUDGES.length + window.CHOICES.length;

  function wrongBook() {
    const wrong = Store.get("wrong", {});
    const ids = Object.keys(wrong);
    const todo = ids.filter((id) => !wrong[id].mastered);
    const mastered = ids.filter((id) => wrong[id].mastered);
    const totalErr = ids.reduce((n, id) => n + wrong[id].count, 0);
    const done = Store.get("done", {});
    const rate = ALL_EX() ? Math.round((Object.keys(done).length / ALL_EX()) * 100) : 0;

    const stats = '<div class="stat-row">'
      + stat(todo.length, "待复习", todo.length ? "var(--warn)" : "var(--ok)")
      + stat(mastered.length, "已掌握", "var(--ok)")
      + stat(totalErr, "累计出错", "var(--bad)")
      + stat(rate + "%", "练习完成率", "var(--brand)")
      + "</div>";

    if (!ids.length) {
      return '<div class="page">'
        + '<h1 class="page-title">我的错题本</h1>'
        + '<p class="page-sub">做错的题会自动收进这里，记录你当时的错误原因。复习一次、真正弄懂，就标记为掌握。</p>'
        + stats
        + '<div class="empty"><div class="ico">' + ICONS.wrong + "</div>"
        + "<h3>还没有错题</h3>"
        + "<p>去练习里做几道题吧。做错的题会自动出现在这里，方便你回头复习。</p>"
        + '<button class="btn btn-primary" data-go="steps">去做流程排序</button>'
        + "</div></div>";
    }

    let list = ids;
    if (wrongFilter === "todo") list = todo;
    else if (wrongFilter === "done") list = mastered;

    list.sort((a, b) => {
      if (wrong[a].mastered !== wrong[b].mastered) return wrong[a].mastered ? 1 : -1;
      return wrong[b].count - wrong[a].count || wrong[b].ts - wrong[a].ts;
    });

    const filters = '<div class="filter-row">'
      + fchip("todo", "待复习 " + todo.length, wrongFilter)
      + fchip("done", "已掌握 " + mastered.length, wrongFilter)
      + fchip("all", "全部 " + ids.length, wrongFilter)
      + "</div>";

    const items = list.map((id) => wrongItem(id, wrong[id])).join("");

    return '<div class="page">'
      + '<div style="display:flex;align-items:flex-start;gap:16px;flex-wrap:wrap;margin-bottom:6px">'
      + '<div style="flex:1;min-width:240px"><h1 class="page-title">我的错题本</h1>'
      + '<p class="page-sub" style="margin-bottom:18px">按错误次数排序，错得最多的排最前面。同一道题通过后再标记为掌握，它才算真正翻篇。</p></div>'
      + '<button class="btn btn-sm" id="btn-export" style="margin-top:6px">导出错题</button>'
      + "</div>"
      + stats
      + filters
      + '<div id="wrong-list">' + (items || '<div class="empty"><p>这个分类下暂时没有题目。</p></div>') + "</div>"
      + "</div>";
  }

  function stat(v, label, color) {
    return '<div class="stat"><b style="color:' + color + '">' + v + '</b><span>' + label + "</span></div>";
  }

  function fchip(key, label, active) {
    return '<button class="fchip ' + (key === active ? "active" : "") + '" data-wf="' + key + '">' + esc(label) + "</button>";
  }

  function wrongItem(id, w) {
    const mastery = Math.max(8, 100 - w.count * 22);
    const color = w.mastered ? "var(--ok)" : w.count >= 3 ? "var(--bad)" : "var(--warn)";
    const label = { sketch: "草图", steps: "流程", judge: "判断", choice: "选择" }[w.kind] || "练习";
    const tint = { sketch: "blue", steps: "amber", judge: "green", choice: "green" }[w.kind] || "";
    return '<div class="wrong-item" data-wid="' + esc(id) + '">'
      + '<div class="wrong-top">'
      + '<span class="chip ' + tint + '">' + label + "</span>"
      + "<h4>" + esc(w.title || id) + "</h4>"
      + (w.mastered ? '<span class="chip green">已掌握</span>' : '<span class="chip red">错 ' + w.count + " 次</span>")
      + "</div>"
      + '<div class="wrong-reason">' + esc(w.reason || "（未记录原因）") + "</div>"
      + '<div class="mastery"><i style="width:' + mastery + "%;background:" + color + '"></i></div>'
      + '<div class="wrong-meta">'
      + "<span>最近 " + window.U.fmtDate(w.ts) + "</span>"
      + '<span class="sep">·</span><span>掌握度 ' + mastery + "%</span>"
      + '<span style="flex:1"></span>'
      + '<button class="btn btn-sm" data-redo="' + esc(id) + '">重做</button>'
      + '<button class="btn btn-sm btn-ghost" data-toggle="' + esc(id) + '">' + (w.mastered ? "标为待复习" : "标记掌握") + "</button>"
      + '<button class="icon-btn" style="width:31px;height:31px" data-del="' + esc(id) + '" title="删除">' + ICONS.trash + "</button>"
      + "</div></div>";
  }

  function mountWrong(root) {
    if (root._wrongClick) root.removeEventListener("click", root._wrongClick);
    const onWrongClick = (e) => {
      const f = e.target.closest("[data-wf]");
      if (f) {
        wrongFilter = f.dataset.wf;
        window.App.rerender();
        return;
      }

      const redo = e.target.closest("[data-redo]");
      if (redo) {
        const id = redo.dataset.redo;
        const w = Store.get("wrong", {})[id] || {};
        const kind = w.kind || "steps";
        location.hash = "#/" + kind + "?focus=" + id;
        return;
      }

      const tog = e.target.closest("[data-toggle]");
      if (tog) {
        const wrong = Store.get("wrong", {});
        const id = tog.dataset.toggle;
        if (wrong[id]) {
          wrong[id].mastered = !wrong[id].mastered;
          Store.set("wrong", wrong);
          window.App.updateBadge();
          toast(wrong[id].mastered ? "已标记为掌握" : "已放回待复习", "ok");
          window.App.rerender();
        }
        return;
      }

      const del = e.target.closest("[data-del]");
      if (del) {
        const wrong = Store.get("wrong", {});
        const id = del.dataset.del;
        delete wrong[id];
        Store.set("wrong", wrong);
        window.App.updateBadge();
        toast("已从错题本移除");
        window.App.rerender();
      }
    };

    root._wrongClick = onWrongClick;
    root.addEventListener("click", onWrongClick);

    const exp = document.getElementById("btn-export");
    if (exp) {
      exp.addEventListener("click", () => {
        const wrong = Store.get("wrong", {});
        const lines = ["# 我的 SolidWorks 错题本", "", "导出时间：" + new Date().toLocaleString(), ""];
        Object.entries(wrong).forEach(([id, w]) => {
          lines.push("## " + (w.title || id) + "（错 " + w.count + " 次，" + (w.mastered ? "已掌握" : "待复习") + "）");
          lines.push("");
          lines.push("原因：" + (w.reason || "-"));
          lines.push("");
        });
        const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "solidworks-错题本.md";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
        toast("已导出为 Markdown 文件", "ok");
      });
    }
  }

  /* ---------------- 全站搜索 ---------------- */
  function stripHtml(s) {
    return String(s || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  }

  function search(q) {
    const kw = (q || "").trim();
    if (!kw) {
      return '<div class="page"><h1 class="page-title">搜索</h1><p class="page-sub">输入关键词，在知识点、术语、技巧、命令和题目里同时查找。</p></div>';
    }
    const lower = kw.toLowerCase();

    const kp = [];
    KNOWLEDGE.forEach((c) => {
      if (c.title.toLowerCase().includes(lower)) {
        kp.push({ title: c.title, sub: c.desc, hash: "#/knowledge/" + c.id });
      }
      c.items.forEach((it) => {
        const plain = stripHtml(it.body) + " " + it.title;
        if (plain.toLowerCase().includes(lower)) {
          kp.push({ title: it.title, sub: stripHtml(it.body).slice(0, 90), hash: "#/knowledge/" + c.id });
        }
      });
    });

    const tm = TERMS.filter((t) =>
      (t.en + t.cn + t.desc).toLowerCase().includes(lower)
    ).map((t) => ({ title: t.en + " · " + t.cn, sub: t.desc, hash: "#/terms" }));

    const pf = PITFALLS.filter((p) =>
      (p.title + stripHtml(p.why)).toLowerCase().includes(lower)
    ).map((p) => ({ title: p.title, sub: stripHtml(p.why).slice(0, 90), hash: "#/terms" }));

    const tips = window.SNIPPETS.filter((s) =>
      (s.title + s.desc + s.code + s.cat + (s.tip || "")).toLowerCase().includes(lower)
    ).map((s) => ({ title: s.title, sub: s.cat + " · " + s.desc, hash: "#/snippets" }));

    const cmds = window.COMMANDS.filter((c) =>
      (c.name + c.what + c.where + c.cat + c.params.map((p) => p[0] + p[1]).join("")).toLowerCase().includes(lower)
    ).map((c) => ({ title: c.name, sub: c.cat + " · " + c.what, hash: "#/commands" }));

    const st = window.STEPS.filter((s) =>
      (s.title + s.goal + s.brief + s.items.join("") + s.tags.join("")).toLowerCase().includes(lower)
    ).map((s) => ({
      title: s.title,
      sub: "流程排序 · " + s.tags.join(" / "),
      hash: "#/steps?focus=" + s.id
    }));

    const qz = window.JUDGES.filter((q) =>
      (q.q + q.tags.join("") + stripHtml(q.why)).toLowerCase().includes(lower)
    ).map((q) => ({
      title: stripHtml(q.q).slice(0, 52),
      sub: "判断题 · " + q.tags.join(" / "),
      hash: "#/judge?focus=" + q.id
    })).concat(
      window.CHOICES.filter((q) =>
        (q.q + q.options.join("") + q.tags.join("") + (q.code || "")).toLowerCase().includes(lower)
      ).map((q) => ({
        title: stripHtml(q.q).slice(0, 52),
        sub: "选择题 · " + q.tags.join(" / "),
        hash: "#/choice?focus=" + q.id
      }))
    );

    const groups = [
      { name: "知识点", items: kp.slice(0, 8), total: kp.length },
      { name: "术语", items: tm.slice(0, 8), total: tm.length },
      { name: "易错点", items: pf.slice(0, 8), total: pf.length },
      { name: "操作技巧", items: tips.slice(0, 8), total: tips.length },
      { name: "命令词典", items: cmds.slice(0, 8), total: cmds.length },
      { name: "流程排序", items: st.slice(0, 8), total: st.length },
      { name: "判断与选择", items: qz.slice(0, 8), total: qz.length }
    ].filter((g) => g.items.length);

    if (!groups.length) {
      return '<div class="page"><h1 class="page-title">搜索「' + esc(kw) + '」</h1>'
        + '<div class="empty"><div class="ico">' + ICONS.search + "</div><h3>没有找到相关内容</h3>"
        + "<p>换个更短的关键词试试，比如「阵列」「配合」「抽壳」。</p></div></div>";
    }

    return '<div class="page">'
      + '<h1 class="page-title">搜索「' + esc(kw) + "」</h1>"
      + '<p class="page-sub">共找到 ' + groups.reduce((n, g) => n + g.total, 0) + " 条相关内容。</p>"
      + groups.map((g) =>
        '<div class="sr-group"><h4>' + g.name + "（" + g.total + "）</h4>"
        + g.items.map((it) =>
          '<button class="sr-item" data-hash="' + it.hash + '">'
          + "<b>" + mark(it.title, kw) + "</b>"
          + "<span>" + mark(it.sub, kw) + "</span>"
          + "</button>").join("")
        + "</div>").join("")
      + "</div>";
  }

  function mark(text, kw) {
    const safe = esc(text || "");
    const k = esc(kw).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    try {
      return safe.replace(new RegExp("(" + k + ")", "gi"), "<mark>$1</mark>");
    } catch (e) {
      return safe;
    }
  }

  window.WrongBook = { wrongBook: wrongBook, mountWrong: mountWrong, search: search };
})();
