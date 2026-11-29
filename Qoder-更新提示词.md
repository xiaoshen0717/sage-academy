# Qoder 更新提示词：新增「AI 个性化学习路线生成器」

> 用途：网站已新增「输入想学的内容 → AI 按目标拆成循序渐进的多个子模块 → 逐模块学习」功能。
> 本文件提供三种用法，按你的实际情况**只复制其中一段**发给 Qoder。
>
> - **方案 A（最省事、100% 一致）**：Qoder 直接拉取 GitHub 最新代码重新部署。
> - **方案 B（增量开发，推荐给已有站点）**：让 Qoder 在现有四个站的源码上补充这个功能。
> - **方案 C（从零重建时合并）**：把本功能作为新章节补进旧《完整提示词》的方案 B。

---

## 方案 A：重新拉取最新代码并部署

适用于：Qoder 已经按旧提示词生成/部署过网站，现在只想更新到最新版。

```
请把我之前部署的 Sage 学习工作台更新到最新版本并重新部署到 Qoder Sites。

仓库地址：https://github.com/xiaoshen0717/sage-academy

要求：
1. 丢弃当前工作区里对源码的本地修改（我自己没有需要保留的改动），
   从上面的仓库重新拉取最新提交（当前最新提交为 fb2203a）。
2. 不要重写、不要"优化"、不要改任何视觉样式，保持与仓库 1:1 一致。
3. 本次更新包含的新功能：四个学习站均新增「AI 生成学习模块」页面（hash 路由 #/gen），
   支持输入想学的内容 + 选择学习目标（快速上手/系统掌握/应考冲刺），
   由 AI 拆成一条循序渐进的学习路线（多个子模块，每个含目标、难度、学习理由、
   知识点、术语、随堂小测），可逐模块学习、标记学完、导出 Markdown。
4. 保持原有部署方式不变：node sage-center/server.js，PORT 用平台分配端口；
   若只支持静态托管，则四个 academy 目录分别作为静态站部署。
5. 更新后请逐一验证：
   - /python/ /c/ /mcu/ /sw/ 四个入口都能打开；
   - 每个站的侧边栏都有「AI 生成学习模块」入口，点开是 #/gen 页面；
   - 页面控制台 0 报错；
   - 在「设置」里填入 AI Key 后，输入一个主题能生成学习路线并跳转到路线页。

完成后给出新的部署地址和四个站点的访问 URL。
```

---

## 方案 B：在现有站点上增量添加（推荐）

适用于：Qoder 已经生成了网站，但不想整站替换，只想把新功能补上。
把下面整段复制给 Qoder：

```
请在我现有的 Sage 学习工作台（Python / C / 单片机 / SolidWorks 四个静态学习站）上，
增量增加一个「AI 个性化学习路线生成器」功能。要求四类站点的实现完全一致，
只有展示文案和示例主题按学科区分。禁止引入任何前端框架或构建工具，
继续沿用现有的原生 HTML + JavaScript + hash 路由架构。

═══════════════════════════════════════════
一、要改动的文件（四个站各一份，共 4 套）
═══════════════════════════════════════════
每个站目录下：
1. 新增 assets/js/views-gen.js —— 生成器全部逻辑，对外暴露 window.Gen = { view, mount }。
2. assets/js/app.js —— 侧边栏导航加一项：
     { key: "gen", label: "AI 生成学习模块", icon: ICONS.spark }
   路由分支加：
     } else if (route === "gen") {
       html = window.Gen.view();
       mount = () => window.Gen.mount(viewEl);
       setActiveNav("gen");
3. index.html —— 在 views-learn.js 之后引入 <script src="assets/js/views-gen.js"></script>。
4. assets/js/views-learn.js —— 首页入口卡片加一项：
     { icon: ICONS.spark, title: "AI 生成学习模块",
       desc: "想学什么输入什么，AI 现编知识点 + 代码 + 随堂小测", route: "gen", tint: "violet" }
5. assets/css/style.css —— 追加下面第七节的全部 .gen-* 样式（不要覆盖已有样式）。
6. 如果 sage-center/ 下还有四个网关副本（sage-center/python、c、mcu、sw），
   把同样的改动同步过去，保持两份代码一致。

═══════════════════════════════════════════
二、页面结构：三级页面，同一个 #view 容器内切换
═══════════════════════════════════════════
第 1 级 · 路线列表页（默认）
- hero：图标 + 大标题「想学什么，AI 就帮你拆成一条学习路线」+ 说明文案（说明会拆成
  循序渐进的子模块）。
- 表单卡片：
  * textarea#gen-topic（3 行）占位符如「例如：想把 SolidWorks 的装配体配合彻底搞明白」；
  * 示例按钮 .gen-sample（data-sample），点击把示例文字填入 textarea 并聚焦；
  * 三个目标按钮 .gen-goal（data-goal）：quick 快速上手 / system 系统掌握 / exam 应考冲刺，
    每个有 label + desc，选中态加 .active，默认 system；切换目标只切样式，不发请求；
  * 底部提示 .gen-tip：AI 可用时显示「AI 已就绪，可以开始生成」，否则提示去右上角设置填 Key；
  * 主按钮 #gen-go「拆解并生成学习路线」。
- 生成进度区 #gen-progress（默认 hidden）：进度条 #gen-bar + 文案 #gen-ptext，
  随流式返回分阶段更新文案（分析学习内容 → 拆解知识模块与依赖关系 →
  编写各模块的知识点 → 整理术语与小测）。
- 生成结果区 #gen-result：成功后显示「已拆成 N 个学习模块」+「查看路线」按钮；
  失败显示错误原因 +「重试」按钮 #gen-retry。
- 路线库 .gen-lib：标题「我的学习路线」+ 数量角标；空态给引导文案；
  有数据时卡片网格 .gen-grid。

第 2 级 · 学习路线页（点卡片进入）
- 返回按钮 #gen-back「返回路线列表」。
- hero：kicker「AI 拆解的个性化学习路线」+ 路线标题 + 简介；
  四个统计：子模块数 / 知识点数 / 小测题数 / 学习进度百分比；
  总进度条 .gen-pack-progress；
  三个操作按钮：#gen-export 导出 Markdown、#gen-regen 按此主题重新拆解、
  #gen-del2 删除路线（需 confirm）。
- 时间线 .gen-path：按模块顺序渲染 .gen-node（data-mod="序号"），
  节点含圆形序号/完成勾、标题、难度徽章 .gen-lv、学完目标、知识点与小测数量、
  学习理由（灯泡图标）、右侧状态「继续学 / 已学完 / 箭头」。
  状态类：.done 已完成 / .current 当前应学 / .todo 未开始；
  「当前应学」= 第一个未完成的模块。

第 3 级 · 单模块学习页（点时间线节点进入）
- 返回按钮 #gen-mod-back「返回学习路线」。
- hero：kicker「模块 i / 总数 · 路线标题」+ 模块标题；
  .gen-mod-goal 显示「学完目标」，.gen-mod-reason 显示学习理由；
  难度徽章 + 知识点数 + 小测数。
- 知识点讲解区：每个知识点一张 .gen-kp 卡，含两位序号、标题、分类标签 .gen-kp-tag、
  正文（允许 <b> 和 <code>）、可选代码示例（调用现有 codeBlock()）、要点列表 .gen-kp-points。
- 关键术语区 .gen-terms：每条显示英文术语、中文名、一句话解释。
- 随堂小测区 .gen-quiz：判断题，每题两个按钮「正确 / 错误」（data-pick="1"/"0"）；
  作答后立即显示解析与正确答案，已作答的题按钮 disabled 且显示选中态。
- 底部导航 .gen-mod-nav：上一模块 / 标记学完 #gen-mod-done / 下一模块，
  最后一个模块显示「完成路线」#gen-finish。

═══════════════════════════════════════════
三、AI 输出协议（最关键，必须严格实现）
═══════════════════════════════════════════
用现有的 window.AI.chat(messages, onPiece, options)（SSE 流式）调用，
系统消息使用下面这段提示词（逐字保留，不要简化）：

你是一位资深的技术课程设计师，擅长把一个学习主题「拆解」成一条循序渐进的个性化学习路线。

你必须只输出一个 JSON 对象（不要任何解释、不要 markdown 代码围栏），严格遵循以下结构：
{
  "title": "学习路线标题（16 字以内）",
  "desc": "整条路线的简介（60 字以内）",
  "modules": [
    {
      "title": "子模块标题（12 字以内）",
      "goal": "学完这一模块能达到什么（40 字内）",
      "level": "入门 或 进阶 或 挑战",
      "reason": "为什么现在学它、它和整体的关系（40 字内）",
      "items": [
        {"title":"知识点标题","tag":"分类标签","body":"讲解正文，可用 <b> 强调重点，100-180 字","code":"可选：操作步骤或示例代码，没有则空字符串","points":["要点1","要点2"]}
      ],
      "terms": [{"en":"English Term","cn":"中文术语","desc":"一句话解释（30 字内）"}],
      "quiz": [{"q":"判断题陈述","answer":true 或 false,"why":"解析（50 字内）"}]
    }
  ]
}

拆解要求（最重要）：
1. 把主题按知识依赖关系从前往后拆，前一个模块是后一个的基础，形成清晰的进阶路线。
2. 每个模块聚焦一个明确的子目标，内容互不重复；level 依次为 入门 → 进阶 → 挑战。
3. reason 要说清「为什么在这一步学它」，让学习者理解路线逻辑。
4. 严格按用户给出的「学习目标」决定模块数量：快速上手=3 个、系统掌握=5 个、应考冲刺=按考点拆 4-6 个。
5. 每个模块 items 2-3 个、terms 2-4 个、quiz 2-3 题；内容专业准确、有实操价值，不要空话。
6. answer 必须是 JSON 布尔值 true 或 false；body/points 可用 <b>、<code>，不要出现 <script> 等危险标签。
7. 全程使用用户提问的语言；中文提问就全中文回答。

用户消息格式：
  所属领域：<该站学科，如 Python 编程 / C 语言 / 单片机 / SolidWorks 建模>
  学习主题：<用户输入>
  学习目标：<目标 label>（<目标 desc>）
  请按该目标把主题拆解成学习路线。

调用参数：{ temperature: 0.4, maxTokens: 4200, signal: AbortController.signal }。
流式回调把片段累加到 acc，定时器按 acc.length 更新进度条（0→88%）。

═══════════════════════════════════════════
四、数据解析与容错
═══════════════════════════════════════════
1. extractJSON(text)：去掉开头的 ```json 围栏与结尾 ```，取第一个 { 到最后一个 } 做 JSON.parse；
   失败时抛出「AI 未返回有效的 JSON 数据」。
2. normalize(raw, topic, goal)：逐字段做类型规整与长度截断
   （modules≤10、items≤6、terms≤8、quiz≤8）；
   level 必须是「入门/进阶/挑战」之一，否则按序号推断；
   answer 接受 true / "true" / 1；
   给每个 quiz 加 _answered:false、_picked:null，每个 module 加 _done:false；
   生成 id："gp-" + 时间戳 + 随机串；过滤掉完全空的模块；
   若最终模块为空则抛「生成的内容为空，请换个主题重试」。
3. 未配置 AI Key 时不发请求，直接 toast「请先在右上角「设置」中配置 AI 接口与 Key」。
4. 生成期间禁用按钮并显示「拆解中…」；无论成功失败都要恢复按钮、清理定时器、
   隐藏进度条（延迟 900ms）。

═══════════════════════════════════════════
五、本地存储与数据迁移
═══════════════════════════════════════════
- 存储键：Store.get/set("genpacks", [])，使用各站已有的 Store 封装（沿用站点前缀）。
- 兼容迁移：若发现旧键 "genmods" 里有数组数据，把每条旧记录包装成
  { id, topic, title, desc, goal:"system", created, modules:[{ id:"m1", title, goal:"",
    level:"入门", reason:"", items, terms, quiz, _done:false }] }，
  合并进 genpacks 后删除旧键。已有 modules 的记录直接保留。
- 学习进度与作答状态（_done、quiz 的 _answered/_picked）直接写回学习包并 save()。
- 不要新增与现有云同步机制的冲突：学习包先走 localStorage 即可。

═══════════════════════════════════════════
六、事件绑定（重点，避免重复触发）
═══════════════════════════════════════════
因为 #view 容器被复用、每次 rerender 都会再次调用 mount(root)，
必须在 mount(root) 开头先解绑再绑定：
  if (root._genClick) root.removeEventListener("click", root._genClick);
  if (root._genInput) root.removeEventListener("input", root._genInput);
  root._genClick = (e) => { ... };   // 用 e.target.closest(...) 做事件委托
  root.addEventListener("click", root._genClick);
  root._genInput = (e) => { ... };   // 记住 textarea 草稿
  root.addEventListener("input", root._genInput);
否则会出现「标记学完」点一次被取反多次、按钮重复触发等问题。

交互映射：
[data-sample] 填示例；[data-goal] 切目标；#gen-go 生成；#gen-retry 重试；
[data-del] 删除路线（confirm）；[data-open] 打开路线；[data-mod] 打开模块；
[data-modgoto] 上/下一模块；#gen-mod-back / #gen-back 返回；
#gen-export 导出；#gen-regen 回填原主题与目标到表单；
#gen-del2 删除当前路线；#gen-mod-done / #gen-finish 切换完成态；
[data-pick] 小测作答（已作答则忽略）。
页面切换统一用 window.App.rerender()，不要手工拼 DOM。

═══════════════════════════════════════════
七、样式（.gen-* 系列）
═══════════════════════════════════════════
在 style.css 中新增以下类名对应样式，使用现有 CSS 变量（--brand、--surface、--line、
--ok、--bad、--muted 等），支持亮/暗主题与 390px 移动端：
.gen-page .gen-hero .gen-hero-ico .gen-hero-txt .gen-form .gen-field .gen-topic
.gen-samples .gen-sample .gen-goal-field .gen-goals .gen-goal .gen-goal-hint
.gen-form-foot .gen-tip .gen-progress .gen-progress-bar .gen-progress-txt
.gen-done .gen-fail .gen-lib .gen-count .gen-grid .gen-card .gen-card-top
.gen-card-date .gen-del .gen-card-topic .gen-card-meta .gen-card-goal
.gen-card-bar .gen-card-go .gen-empty
.gen-pack .gen-back .gen-detail-hero .gen-detail-kicker .gen-pack-hero
.gen-pack-stats .gen-pack-progress .gen-detail-acts .gen-sec .gen-path
.gen-node .gen-node-dot .gen-node-body .gen-node-top .gen-node-goal
.gen-node-meta .gen-node-reason .gen-node-arrow .gen-lv
.lv-入门 .lv-进阶 .lv-挑战
.gen-detail .gen-mod-hero .gen-mod-goal .gen-mod-reason .gen-mod-badges
.gen-kps .gen-kp .gen-kp-head .gen-kp-num .gen-kp-tag .gen-kp-body .gen-kp-points
.gen-terms .gen-term .gen-quiz .gen-q .gen-q-head .gen-q-num .gen-q-btns
.gen-q-btn .gen-q-why .gen-mod-nav
要点：hero 用渐变强调；目标按钮为可选卡片；时间线用竖线连接节点，
done 绿色 / current 蓝色 / todo 灰色；难度徽章三色；小测答对绿底、答错红底；
所有卡片圆角 12-18px、柔和阴影；移动端单列、无横向溢出。

═══════════════════════════════════════════
八、导出 Markdown
═══════════════════════════════════════════
#gen-export 把整条路线导出为 .md 文件下载：
标题 → 简介 → 原始主题与生成时间 → 学习路线总览（编号列表）→ 分隔线 →
逐模块正文（学完目标、为什么学、知识点正文与代码、要点、关键术语、随堂小测及答案）；
用 stripTags() 把 <br> 换成换行、去掉其余标签、压缩多余空行；
文件名取路线标题并替换非法字符；用 Blob + URL.createObjectURL 下载，随后释放。

═══════════════════════════════════════════
九、四站的差异化配置（只改 views-gen.js 顶部 SITE 常量）
═══════════════════════════════════════════
Python 站：domain "Python 编程"，示例 ["Python 函数与作用域","面向对象编程","列表推导式与生成器","多线程与 GIL"]
C 站：domain "C 语言"，示例按指针、内存管理、结构体、文件 IO 设计
MCU 站：domain "单片机"，示例按 GPIO、定时器中断、串口通信、I2C 传感器设计
SW 站：domain "SolidWorks 建模"，示例按草图约束、特征建模、装配体配合、工程图设计
hero 文案句式四站一致：「想学什么，AI 就帮你拆成一条学习路线」。
GOALS 三个目标四站完全相同。

═══════════════════════════════════════════
十、验收清单（逐项自测并报告结果）
═══════════════════════════════════════════
1. 四个站侧边栏都有「AI 生成学习模块」，点开进入 #/gen，控制台 0 报错。
2. 未配置 Key 时点生成给出友好提示，不会报错。
3. 配置 Key 后输入主题：选「快速上手」生成约 3 个模块，「系统掌握」约 5 个，
   「应考冲刺」4-6 个；每个模块都有 level/reason/items/terms/quiz。
4. 路线列表 → 路线时间线 → 单模块页 → 返回，三级跳转都正常，刷新后数据仍在。
5. 时间线「当前应学」高亮第一个未完成的模块。
6. 小测作答立即显示对错与解析，重复点击不改变结果。
7. 点「标记学完」一次只切换一次状态（幂等绑定生效），路线进度百分比同步更新。
8. 导出 Markdown 能下载且内容完整；删除路线有确认提示。
9. 390px 手机宽度无横向滚动条，暗色主题下文字与卡片对比度正常。
10. 若浏览器里有旧 genmods 数据，刷新后自动迁移到 genpacks 且不丢失。
```

---

## 方案 C：从零重建时合并进旧提示词

适用于：你打算让 Qoder 一次性从零重建整个网站。做法：

1. 先把旧文件 `Qoder-完整提示词.md` 的「方案 B」整段发给 Qoder。
2. 紧接着再发下面这段补充说明（不必重复旧规格）：

```
补充规格（请合并进刚才的整体实现，不要遗漏）：

四个学习站都要增加「AI 个性化学习路线生成器」页面（hash 路由 #/gen，
侧边栏入口「AI 生成学习模块」，图标用 ICONS.spark，首页也有入口卡片）。

功能：用户输入想学的内容 + 选择学习目标（快速上手=3 个模块 / 系统掌握=5 个 /
应考冲刺=4-6 个），AI 将其拆成一条按知识依赖从前往后排列的学习路线；
每个模块含：标题、学完目标、难度（入门/进阶/挑战）、为什么现在学它、
知识点（正文/代码/要点）、关键术语、判断题小测。

页面为三级：路线列表 → 路线时间线 → 单模块学习页。
支持：示例主题一键填入、流式生成进度、失败重试、逐模块作答与「标记学完」、
路线总进度、导出 Markdown、重新拆解、删除路线、旧数据自动迁移。

实现细节请严格遵循我另发的《Qoder 更新提示词》方案 B 全文
（含 AI 系统提示词与 JSON 结构、数据协议、事件幂等绑定、.gen-* 样式清单、
四站差异化配置、验收清单）。API Key 仍由用户在设置面板填写，不得硬编码。
```

---

## 附：本次更新对应的源码位置（便于你自己核对）

- `views-gen.js`：四站各一份（`python-academy/`、`c-academy/`、`mcu-academy/`、`sw-academy/`），
  以及 `sage-center/{python,c,mcu,sw}/` 四个同步副本。
- `app.js`：导航项与 `#/gen` 路由分支。
- `index.html`：引入 `views-gen.js`。
- `views-learn.js`：首页入口卡片。
- `assets/css/style.css`：`.gen-*` 样式块。
- Git 提交：当前最新为 `fb2203a`（安全修复后重写历史的干净根提交），此前功能提交为
  `b122c2b`（初版生成器）、`dde0314`（升级为个性化多模块学习路线）。
