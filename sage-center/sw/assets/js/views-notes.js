/* ==========================================================
   Views 8：我的笔记（自定义内容）
   用户自己的建模心得、易忘操作，本地保存 + 云同步。
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS, Store, toast } = window.U;
  const S = { kw: "", editId: null };

  function uid() { return "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function view() {
    const notes = Store.get("notes", {});
    const kw = S.kw.trim().toLowerCase();
    let ids = Object.keys(notes).sort((a, b) => notes[b].ts - notes[a].ts);
    if (kw) {
      ids = ids.filter((id) => (notes[id].t + " " + notes[id].tag + " " + notes[id].body).toLowerCase().includes(kw));
    }

    return '<div class="page">'
      + '<h1 class="page-title">我的笔记</h1>'
      + '<p class="page-sub">这是你自己的内容区：建模心得、易忘的操作、老师随口说的要点。登录后自动云同步，换设备不丢。</p>'
      + '<div class="note-form">'
      + '<div class="note-form-row">'
      + '<input id="note-title" type="text" placeholder="标题，比如：圆周阵列找轴的偷懒法" maxlength="60">'
      + '<input id="note-tag" type="text" placeholder="标签（草图/特征/装配…）" maxlength="12">'
      + "</div>"
      + '<textarea id="note-body" rows="4" placeholder="写点给自己看的内容…"></textarea>'
      + '<div class="note-form-actions">'
      + (S.editId ? '<span class="note-editing">正在编辑一条笔记</span>' : "")
      + '<span style="flex:1"></span>'
      + (S.editId ? '<button class="btn" id="note-cancel">取消编辑</button>' : "")
      + '<button class="btn btn-primary" id="note-save">' + (S.editId ? "保存修改" : ICONS.insert + " 记下来") + "</button>"
      + "</div></div>"
      + '<div class="cmd-search"><input id="note-kw" type="search" placeholder="搜自己的笔记…" value="' + esc(S.kw) + '">'
      + '<span class="cmd-search-ico">' + ICONS.search + "</span></div>"
      + '<div id="note-list">'
      + (ids.length ? ids.map((id) => card(id, notes[id])).join("") : empty(kw))
      + "</div></div>";
  }

  function empty(kw) {
    return '<div class="empty"><div class="ico">' + ICONS.insert + "</div>"
      + (kw ? "<h3>没有匹配的笔记</h3><p>换个关键词试试。</p>"
        : "<h3>还没有笔记</h3><p>上面写一条？比如「圆周阵列的轴直接点圆柱面」「抽壳前想清楚开口面」。</p>")
      + "</div>";
  }

  function card(id, n) {
    const editing = S.editId === id;
    return '<div class="note-card' + (editing ? " editing" : "") + '" data-nid="' + esc(id) + '">'
      + '<div class="note-head">'
      + (n.tag ? '<span class="chip">' + esc(n.tag) + "</span>" : '<span class="chip" style="opacity:.5">未分类</span>')
      + "<h4>" + esc(n.t || "（无标题）") + "</h4>"
      + '<span class="note-date">' + window.U.fmtDate(n.ts) + "</span>"
      + "</div>"
      + '<div class="note-text">' + esc(n.body).replace(/\n/g, "<br>") + "</div>"
      + '<div class="note-actions">'
      + '<button class="btn btn-sm" data-nedit="' + esc(id) + '">编辑</button>'
      + '<button class="btn btn-sm btn-ghost" data-ndel="' + esc(id) + '">删除</button>'
      + "</div></div>";
  }

  function mount(root) {
    if (root._noteClick) root.removeEventListener("click", root._noteClick);
    root._noteClick = (e) => {
      const edit = e.target.closest("[data-nedit]");
      if (edit) {
        const n = Store.get("notes", {})[edit.dataset.nedit];
        if (!n) return;
        S.editId = edit.dataset.nedit;
        document.getElementById("note-title").value = n.t;
        document.getElementById("note-tag").value = n.tag || "";
        document.getElementById("note-body").value = n.body;
        window.App.rerender();
        return;
      }
      const del = e.target.closest("[data-ndel]");
      if (del) {
        const notes = Store.get("notes", {});
        delete notes[del.dataset.ndel];
        Store.set("notes", notes);
        if (S.editId === del.dataset.ndel) S.editId = null;
        toast("已删除");
        window.App.rerender();
        window.Cloud && window.Cloud.pushSoon && window.Cloud.pushSoon();
        return;
      }
      if (e.target.closest("#note-cancel")) {
        S.editId = null;
        window.App.rerender();
        return;
      }
      if (e.target.closest("#note-save")) {
        const t = document.getElementById("note-title").value.trim();
        const tag = document.getElementById("note-tag").value.trim();
        const body = document.getElementById("note-body").value.trim();
        if (!t && !body) { toast("标题和内容至少写一个", "bad"); return; }
        const notes = Store.get("notes", {});
        if (S.editId && notes[S.editId]) {
          notes[S.editId] = { t: t, tag: tag, body: body, ts: Date.now() };
          S.editId = null;
          toast("已保存修改", "ok");
        } else {
          const id = uid();
          notes[id] = { t: t, tag: tag, body: body, ts: Date.now() };
          toast("已记下来", "ok");
        }
        Store.set("notes", notes);
        window.Cloud && window.Cloud.pushSoon && window.Cloud.pushSoon();
        window.App.rerender();
        return;
      }
    };
    root.addEventListener("click", root._noteClick);

    const kw = document.getElementById("note-kw");
    if (kw) {
      kw.addEventListener("input", () => {
        S.kw = kw.value;
        const notes = Store.get("notes", {});
        const q = S.kw.trim().toLowerCase();
        let ids = Object.keys(notes).sort((a, b) => notes[b].ts - notes[a].ts);
        if (q) ids = ids.filter((id) => (notes[id].t + " " + notes[id].tag + " " + notes[id].body).toLowerCase().includes(q));
        document.getElementById("note-list").innerHTML =
          ids.length ? ids.map((id) => card(id, notes[id])).join("") : empty(q);
      });
    }
  }

  window.Notes = { view: view, mount: mount };
})();
