<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/hero-dark.svg">
    <img src="./assets/readme/hero.svg" width="100%" alt="MineDesign — Co-design, stay in the loop. 面向设计师与产品经理的本地 AI 协同设计画布，支持画板、交互原型、设计系统与批注回传。">
  </picture>
</p>

<p align="center">
  <a href="#怎么配合工作">怎么配合工作</a> ·
  <a href="#你能用它做什么">你能用它做什么</a> ·
  <a href="#开始使用">开始使用</a> ·
  <a href="#支持哪些-ai-工具">支持哪些 AI 工具</a> ·
  <a href="#常见问题">常见问题</a>
</p>

**MineDesign 是一个为设计师和产品经理打造的本地 AI 设计画布。** 用 AI 做设计，最累的往往不是“生不出来”，而是方案出来后只能靠文字来回猜着改。在 MineDesign 里，Agent 负责把想法快速铺成多画板方案、可交互原型或设计系统；你在对话旁的画布里亲手审视、微调间距与动效、指着具体元素写批注，再把整轮修改意见发回对话继续迭代——**由 Agent 提速，始终由你把控方向与品味。**

## 怎么配合工作

一次完整的 Human-in-the-Loop 协同只需要三步：

1. **对话起稿**：把需求、草图或参考图发给 AI 助手，它会在本地生成多块画板、原型页面或整套设计规范。
2. **画布把控**：不用切去重型软件，直接在侧栏画布查看成品——不顺眼的间距和圆角可以顺手调，拿不准的细节直接点选元素写批注，还能用 `@` 点名引用设计系统里的组件、颜色或画板。
3. **一键回传**：整理好这一轮修改意见，点击 **Send to chat** 显式发回给 Agent。它知道你指的究竟是哪一块、要参照哪条规范，直接精准改稿。

## 你能用它做什么

| 工作环节 | 能力 | 解决什么问题 |
| --- | --- | --- |
| 探索与提案 | **多画板并排对比** | 把多个页面、状态、流程图、信息图或海报铺在同一张网点画布上，随时缩放、切换页面、对比方案。 |
| 评审与交付 | **可交互原型与全屏演示** | 给移动端、Web 或桌面稿套上矢量设备外壳全屏演示，边演示边在画板旁维护 Markdown 与流程图形式的设计说明（Design Note）。 |
| 细节把控 | **所见即改的属性与动效** | 选中元素按 `Alt` 测距并原地修改数值；在侧栏直接微调样式与动效时间轴曲线，不用费力用文字描述“再往左 4 像素”。 |
| 精准改稿 | **画布批注与 `@` 引用** | 像在设计工具里一样点选任意区域写评论，输入 `@` 直接引用设计系统里的颜色、字体、组件、素材或画板，一轮意见整理好再统一发出。 |
| 规范沉淀 | **独立设计系统管理** | 集中维护颜色、字阶、间距、圆角、阴影、组件与真实素材，浅深色对照清晰，供多个设计稿作品持续复用。 |
| 质量兜底 | **结构检查与真实素材** | 自动检查作品结构并导入本地真实图片与字体，减少占位图、丢资源或样式跑偏。 |

## 开始使用

**准备：** 电脑已安装 [Node.js](https://nodejs.org/)（22.18 或更高版本）和任意受支持的 AI 工具（当前生产版 **0.1.5**）。

### 方式一：直接让你的 AI 助手帮你装（推荐）

不用自己记命令，把下面这段话直接发给本机的 Codex Agent 即可：

```text
请为本机 Codex 安装 MineDesign 的 npm 生产版。
1. 检查 Node.js >= 22.18、npm 和 Codex CLI。
2. 执行 npm install --global @vontean/minedesign@latest。
3. 执行 mdn plugin install。已有作品目录应沿用，不覆盖作品与设置。
4. 用 mdn --version 和 codex plugin list --json 核对版本与插件启用状态；
   确认 MCP 启动文件来自 npm 安装目录，而不是源码仓库。
5. 若存在指向源码的旧 MineDesign 注册，仅移除对应插件注册并保留用户数据。
   不要移除独立的 MineDesign dev，不要重启 Codex。
6. 报告安装版本、作品目录、注册结果，以及是否还需要刷新当前聊天连接。
请安装 npm 发布包，不要用 git clone 的源码替代生产版。
```

首次安装完成后，在 Codex 插件设置中确认 **MineDesign** 已开启；如果当前聊天窗口还没识别到插件，刷新连接或新开一个聊天即可，不用重启整个应用。

<details>
<summary><b>方式二：自己在终端安装与常用命令</b></summary>

<br>

```bash
npm install -g @vontean/minedesign@latest
mdn plugin install
```

默认作品目录为 `~/MineDesign`（新安装为空工作区，批注与设置在 `~/.minedesign`）。如果想把作品放在指定文件夹，后续更新会自动沿用：

```bash
mdn plugin install --workspace /path/to/design-workspace
```

常用命令：

| 命令 | 作用 |
| --- | --- |
| `mdn plugin install` | 安装或修复 Codex 插件入口（可加 `--workspace <目录>`） |
| `mdn --workspace <目录>` | 在本地浏览器直接预览作品（把批注发回对话需在 AI 宿主插件中完成） |
| `mdn --version` | 查看当前已安装版本 |
| `codex plugin list --json` | 检查插件是否已启用 |

</details>

## 支持哪些 AI 工具

安装好 MineDesign 本体后，你可以在以下 AI 桌面工具的侧栏或分屏里直接使用完整画布与批注回传：

| AI 工具 | 在哪看画布 | 接入说明 |
| --- | --- | --- |
| **Codex** | 对话侧栏原生面板 | 随 MineDesign 本体自带，安装后直接可用 |
| **Orca** | 内置浏览器右侧分屏 + 控制面板 | 见 [`hosts/orca/`](hosts/orca/)（[`Vontean/OrcaMDN`](https://github.com/Vontean/OrcaMDN)） |
| **Antigravity** | 右侧辅助面板 / 左侧全局边栏 | 见 [`hosts/antigravity/`](hosts/antigravity/)（[`Vontean/Agy-MineDesign`](https://github.com/Vontean/Agy-MineDesign)） |
| **DeepSeek Harness** | 右侧栏 MineDesign 面板 | 见 [`hosts/dsh/plugins/vt-minedesign/`](hosts/dsh/plugins/vt-minedesign/)（[`Vontean/vt-dsh-plugin`](https://github.com/Vontean/vt-dsh-plugin)） |

更多多宿主安装细节与同步方式见 [多宿主插件索引](hosts/README.md)。

## 隐私与作品安全

- **所有作品留在本机。** 设计稿、设计系统、图片和字体都直接保存在你的本地目录里，不依赖云端账号，适合未公开的产品方案与内部评审。
- **不篡改你的设计品味。** 编辑器界面会自动跟随宿主切换浅色 / 深色外观，但你的画板配色、字体与设计系统规范始终独立，不受外壳主题影响。
- **更新不覆盖作品。** 升级版本或重新安装都会沿用原有作品目录与批注记录。

## 常见问题

**不会写代码也能用吗？**
可以。日常使用完全在对话和可视化画布里完成：你在聊天里说需求，在画布里看效果、调属性、写批注。安装也可以直接复制上面的提示词交给 AI 助手代劳。

**作品存在哪里，能发给同事看吗？**
默认保存在 `~/MineDesign`（或你指定的目录），每个作品都是标准本地文件夹，可以直接打包发给同事，也可以用 Git 管理版本。

**怎么更新到最新版本？**
点击编辑器顶栏左上角的 MineDesign 图标打开 **About** 检查更新，或者重新运行 `npm install -g @vontean/minedesign@latest && mdn plugin install`。

**装完后在聊天里看不到插件？**
先在宿主插件设置中确认 **MineDesign** 已开启，然后刷新当前聊天的插件连接或新开一个对话，通常不需要重启整个软件。

## 开发者与维护文档

<details>
<summary><b>展开：架构文档、生产/开发版隔离、本地构建与子模块说明</b></summary>

<br>

### 文档导航

| 想了解什么 | 从这里开始 |
| --- | --- |
| 功能用途与当前限制 | [CONTEXT.md](CONTEXT.md) |
| Agent 开发规则与读取路径 | [AGENTS.md](AGENTS.md) |
| 模块职责与运行时契约 | [ARCHITECTURE.md](ARCHITECTURE.md) |
| 产品目标与路线图 | [PRD.md](PRD.md)、[ROADMAP.md](ROADMAP.md) |
| 编辑器主题与资源规范 | [DESIGN.md](DESIGN.md) |
| 构建、测试与验收边界 | [开发工作流](docs/development.md) |
| 中英文案维护 | [i18n](docs/i18n.md) |
| npm 与 GitHub Release | [发布](docs/releasing.md)、[版本说明](docs/releases/) |
| 多宿主插件索引（submodule） | [hosts/README.md](hosts/README.md) |

### 生产版与开发版

| | 生产版 | 开发版 |
| --- | --- | --- |
| Codex 名称 | MineDesign | MineDesign dev |
| 来源 | npm 的 `latest` 发布包 | 本地源码与构建 |
| Git 分支 | `main`（版本标签 `vX.Y.Z`） | `dev` |
| 本机数据 | `~/.minedesign` | 源码目录的 `.local/dev` |
| 作品目录 | `~/MineDesign` 或安装时指定 | 开发安装时指定，默认源码工作区 |

两版可同时安装，日常开发使用独立的 `MineDesign dev`，不会覆盖生产版：

```bash
git clone --recursive --branch dev https://github.com/Vontean/MineDesign.git
cd MineDesign
npm ci --ignore-scripts
npm run build
npm run install:dev
```

</details>

## 来源与许可

来源、修改说明、原始许可及第三方声明统一见 [FORK.md](FORK.md)。npm 包按该许可免费、非商业分发，不据此宣称已取得商业分发权利。品牌为 MineDesign，缩写 MDN；图标来源及生成方式见 [品牌说明](assets/brand/README.md)。
