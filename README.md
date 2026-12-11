# Sage 学习工作台（sage-academy）

> 一个门户 + 四门课：**Python / C 语言 / 单片机 / SolidWorks**。
> 纯静态前端，零构建、零框架；一个零依赖的 Node 网关负责账号与学习数据同步。
> 打开浏览器就能学、能写、能跑、能判分。

---

## 这是什么

`sage-academy` 把「看知识点 → 读代码 → 改错 → 写代码 → 做题 → 错题本 → AI 讲」串成一条闭环，
每一门语言/工具各有一个独立学习站，四个站共享同一套交互与判题引擎，最后由 `sage-center/`
统一成入口门户。

它的核心主张是**"能跑起来"**：

| 站点 | 代码怎么跑 | 判分怎么判 |
|---|---|---|
| **PySage**（Python） | Pyodide（WebAssembly）在浏览器里直接跑，无需装 Python | 对照测试用例逐条执行，通过/失败逐项列出 |
| **CSage**（C 语言） | 优先走本站后端 `gcc` 真编译真运行；后端没有编译器时自动降级到公共编译服务 | `error` / `warning` 翻译成人话，再看输出是否匹配 |
| **McuSage**（单片机） | 寄存器/外设代码按关键步骤做静态体检 | 缺哪一步（时钟未开、引脚未配、中断未使能…）就指出来 |
| **SwSage**（SolidWorks） | 草图/特征/装配/工程图按目标拆解成步骤 | 按步骤检查建模顺序与约束 |

---

## 四个学习站

### PySage · Python 学习站
从语法基础到面向对象与标准库。浏览器内 Pyodide 运行时，改完代码点运行就出结果；
测试用例驱动判题，答错自动进错题本。

### CSage · C 语言学习站
指针、内存、结构体、文件操作。真正的 `gcc` 编译（后端 `/api/run`），
编译错误与警告会被翻译成中文解释，而不是丢一段英文给初学者。

### McuSage · 单片机学习站
GPIO、时钟、中断、定时器、串口与总线。除常规练习外，多一个**在线组装**模块：
左边开发板、右边装配区，拖元件、点引脚连线，再写代码——

- 一级「照着接」：接线和代码都给，把电路拼出来
- 二级「写代码」：接线已给好，只写程序
- 三级「全自主」：只给需求，接线与代码全自己做

### SwSage · SolidWorks 学习站
草图、特征、装配、工程图与钣金曲面。按目标定制学习路线，错在哪一步就推哪一步，笔记随手记。

---

## 每个站都有的十四个模块

```
开始    首页
学习    知识点全景 · 术语与易错点 · 代码片段 · 代码释义
练习    代码改错 · 动手编程 · 代码补全 · 判断题 · 选择题
复习    我的错题本（自动收集，按知识点回溯）
AI      AI 生成学习模块 · AI 教学 · AI 问题收集
扩展    在线组装（单片机专有）· 草图/装配（SolidWorks 专有）
```

**AI 相关能力**（可选，不填 Key 也能用其它功能）：

- 兼容 OpenAI 协议，内置 DeepSeek / OpenAI / Moonshot 等预设，Key 由使用者自己在「设置」里填，不写进代码
- 支持流式输出；支持截图提问（模型不支持 vision 时自动降级为纯文本）
- 「AI 生成学习模块」：输入想学的内容，AI 按目标拆成循序渐进的多个子模块，逐模块学

---

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 前端 | 原生 HTML + ES5+ JavaScript（IIFE 模块）+ 单个 `style.css` | **不用框架、不用构建工具**，改完刷新即可 |
| 路由 | 原生 hash 路由 `#/route?query` | 单个 `#view` 容器复用，`render()` + `mount()`，事件幂等绑定 |
| 存储 | `localStorage`，前缀 `pysage.` / `csage.` / `mcusage.` / `swsage.` | 统一封装 `Store { get / set / remove }` |
| Python 运行时 | Pyodide 0.26（WASM，多 CDN 兜底） | 跑在 Web Worker 里，不卡界面 |
| C 运行时 | 后端 `gcc` → 公共编译服务（Piston）自动降级 | 统一结果结构，视图层不关心在哪编译 |
| 后端 | 纯 Node `http` 模块，**零 npm 依赖** | 静态路由 + 账号 + 数据同步 + 编译接口 |
| 数据落盘 | `data/db.json`，原子写（先写 `.tmp` 再 rename） | `data/` 已在 `.gitignore`，运行时自动创建 |
| 主题 | CSS 变量 + `data-theme` | 亮/暗两套，跟随系统或手动切换 |

---

## 目录结构

仓库里有两类东西：**四个独立学习站**（根目录，各自完整可单跑）和**一个门户**（`sage-center/`）。

```
sage-academy/
├── sage-center/                 # ← 门户 + 网关，推荐从这里启动
│   ├── index.html               #   学习中心首页（四个站的入口卡片）
│   ├── server.js                #   零依赖 Node 服务：静态路由 + 账号 + 同步 + 编译
│   ├── package.json
│   ├── python/                  #   PySage 站（挂载在 /python/）
│   ├── c/                       #   CSage 站（挂载在 /c/）
│   ├── mcu/                     #   McuSage 站（挂载在 /mcu/）
│   └── sw/                      #   SwSage 站（挂载在 /sw/，带自己的 server.js）
│
├── python-academy/              # PySage 独立版：index.html + server.js + assets/
├── c-academy/                   # CSage 独立版（额外带 in.txt 用于编译接口自测）
├── mcu-academy/                 # McuSage 独立版
├── sw-academy/                  # SwSage 独立版
│
├── Qoder-完整提示词.md           # 用 Qoder 1:1 还原/重建本项目的提示词
└── Qoder-更新提示词.md           # 增量开发（AI 学习路线生成器）的提示词
```

**两类目录的关系**

- 四个 `*-academy/` 是**完整独立站**：每个都有 `index.html` + `server.js` + `package.json` + `assets/`，
  `cd` 进去 `node server.js` 就能单独跑，也可以只把 `index.html + assets/` 丢给任意静态托管。
- `sage-center/{python,c,mcu,sw}` 是同一份前端的**站内副本**，由 `sage-center/server.js` 统一挂在子路径下，
  好处是四个站共用一个端口、一个账号体系、一份 `/api/*`。
- 所以改前端时，两侧都要同步（或者只改一边再拷过去）——这是这份仓库目前唯一需要人工同步的地方。

---

## 运行

### 方式一：门户模式（四站同域 + 账号同步 + C 服务端编译）

```bash
cd sage-center
node server.js            # 默认 3000 端口，可用 PORT 环境变量覆盖
# 打开 http://localhost:3000/
```

要求 Node ≥ 18。想启用 C 的服务端编译，机器上需要有 `gcc`；
没有也能用，`/api/health` 探测不到就会自动走公共编译服务。

### 方式二：单站模式

```bash
cd python-academy         # 或 c-academy / mcu-academy / sw-academy
node server.js            # 各站自带的最小服务
```

### 方式三：纯静态（无后端）

把任一 `*-academy/` 目录（或 `sage-center/sw/`）丢给任意静态服务器
（GitHub Pages / Nginx / `python -m http.server`）即可。
此时账号同步与 C 服务端编译自动降级关闭，**本地学习、判题、AI 功能全部照常**。

---

## 数据与隐私

- 账号与本机学习进度都在**你自己的机器上**：前端 `localStorage`，后端 `data/db.json`
- 仓库里不含任何用户数据（`data/` 被 `.gitignore` 排除）
- AI Key 只存在浏览器本地，不写入仓库、不上传
- 仓库内不含任何已泄露的 Key（历史 Key 已在服务商后台吊销）

---

## 仓库现状

- 206 个文件、约 3.4 MB，全部为源码与静态资源，无构建产物
- 无 CI、无测试脚本、暂未附 `LICENSE`
- 默认分支 `main`

---

## 适合谁

- 想把「教材知识点 + 练习 + 判题 + AI 答疑」做成一个能离线跑的小站的人
- 教学场景里需要一个**零部署成本**的演示站（静态托管即可）
- 想读一份「不用框架也能写出完整学习应用」的参考实现

---

## 许可

仓库内未附许可文件时，默认保留所有权利。需要开源许可请补一个 `LICENSE`。
