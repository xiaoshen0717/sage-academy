/* ==========================================================
   Views 4：命令词典
   每个常用命令的用途、参数、要点，支持搜索与分类。
   ========================================================== */
(function () {
  "use strict";

  const { esc, ICONS } = window.U;
  const S = { cat: "全部", kw: "" };

  function cats() {
    return ["全部"].concat(Array.from(new Set(window.COMMANDS.map((c) => c.cat))));
  }

  function view() {
    const cws = cats();
    return '<div class="page">'
      + '<h1 class="page-title">命令词典</h1>'
      + '<p class="page-sub">SolidWorks 常用命令逐个拆开：它是干什么的、关键参数怎么填、老手都知道的坑在哪。</p>'
      + '<div class="cmd-search"><input id="cmd-kw" type="search" placeholder="搜命令，比如：抽壳 / 配合 / 基体法兰" value="' + esc(S.kw) + '">'
      + '<span class="cmd-search-ico">' + ICONS.search + "</span></div>"
      + '<div id="cmd-body">' + body() + "</div></div>";
  }

  function filtered() {
    const kw = S.kw.trim().toLowerCase();
    let list = window.COMMANDS;
    if (S.cat !== "全部") list = list.filter((c) => c.cat === S.cat);
    if (kw) {
      list = list.filter((c) =>
        (c.name + c.what + c.where + c.cat + c.params.map((p) => p[0] + p[1]).join("") + c.notes.join("")).toLowerCase().includes(kw));
    }
    return list;
  }

  function body() {
    const list = filtered();
    if (!list.length) {
      return '<div class="empty"><div class="ico">' + ICONS.search + "</div>"
        + "<h3>没有找到这个命令</h3><p>换个更短的关键词，比如「阵列」「法兰」。</p></div>";
    }
    return '<div class="filter-row">' + cats().map((c) =>
      '<button class="fchip' + (c === S.cat ? " active" : "") + '" data-cmdcat="' + esc(c) + '">' + esc(c) + "</button>").join("") + "</div>"
      + list.map((c) =>
        '<div class="cmd-card">'
        + '<div class="cmd-main">'
        + '<div class="cmd-head"><h3>' + esc(c.name) + "</h3>"
        + '<span class="chip">' + esc(c.cat) + "</span></div>"
        + '<div class="cmd-where">' + esc(c.where) + "</div>"
        + '<p class="cmd-what">' + esc(c.what) + "</p>"
        + '<div class="cmd-params">'
        + c.params.map((p) =>
          '<div class="cmd-param"><b>' + esc(p[0]) + "</b><span>" + esc(p[1]) + "</span></div>").join("")
        + "</div>"
        + (c.notes.length ? '<div class="cmd-notes">' + c.notes.map((n) => "<p>" + ICONS.bulb + esc(n) + "</p>").join("") + "</div>" : "")
        + "</div>"
        + '<div class="cmd-demo" data-cd="' + esc(c.name) + '"></div>'
        + "</div>").join("");
  }

  function bootDemos() {
    if (!window.CmdDemo) return;
    Array.prototype.forEach.call(document.querySelectorAll("#cmd-body .cmd-demo"), (h) => {
      window.CmdDemo.mount(h, h.dataset.cd);
    });
  }

  function rerender() {
    if (window.CmdDemo && window.CmdDemo.stopAll) window.CmdDemo.stopAll();
    document.getElementById("cmd-body").innerHTML = body();
    bootDemos();
  }

  function mount(root) {
    if (root._cmdClick) root.removeEventListener("click", root._cmdClick);
    root._cmdClick = (e) => {
      const chip = e.target.closest("[data-cmdcat]");
      if (chip) {
        S.cat = chip.dataset.cmdcat;
        rerender();
      }
    };
    root.addEventListener("click", root._cmdClick);

    const input = document.getElementById("cmd-kw");
    if (input) {
      input.addEventListener("input", () => {
        S.kw = input.value;
        rerender();
      });
    }
    bootDemos();
  }

  window.Commands = { view: view, mount: mount };
})();
