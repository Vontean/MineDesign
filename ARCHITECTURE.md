# MineDesign 架构与文件路由

本文维护模块职责、依赖与运行契约。功能用途见 [CONTEXT.md](CONTEXT.md)，视觉约定见 [DESIGN.md](DESIGN.md)，开发流程见 [docs/development.md](docs/development.md)。MineDesign 自行维护所有工作区模块；分叉版本和许可只在 [FORK.md](FORK.md) 记录。

## 领域与依赖

| 概念 | 职责 |
| --- | --- |
| 作品 Document | 目录与类型构成稳定身份；打开取得当前进程 grant |
| 设计稿 Design | canvas.json v3、.dc.html、DCLogic 与多画板交互 |
| 设计系统 Design system | 规范、tokens、组件、素材与文档 |
| 素材 Asset | 内容寻址资源；文件模块返回可引用地址 |
| 批注 Annotation | 作品、锚点、来源版本、用户文字与状态（草稿、已发送、已解决）组成的持久记录；状态与转换只在 `contracts/annotations.mjs` |
| 反馈 Feedback | 用户显式发送的一轮草稿批注与补充说明 |
| grant | 进程内临时访问凭据，不能代替作品稳定身份 |

```mermaid
flowchart TB
  UI[前端：外壳与编辑器] --> Client[接口客户端 service-client]
  Client --> HTTP[HTTP 接口]
  Client --> MCP[MCP 接口]
  Agent[Codex Agent 与技能] --> MCP
  HTTP --> Operations[后端作品操作]
  MCP --> Operations
  Operations --> Files[文件布局与 document-store]
  Files --> Disk[授权工作区与本地草稿]
  UI --> Contracts[共享契约 contracts]
  HTTP --> Contracts
  MCP --> Contracts
  UI --> Visual[插画与语义 token]
```

编辑器的文件发布、素材、SSE 请求由 `editor-host` 经既有 HTTP 文件协议传输；Codex 沙箱中由 `virtual/frame-shim` 改写为接口客户端的代理操作。协议相同，浏览器与 Codex 的传输适配不同。

依赖规则：前端引用 contracts、editor-host、浏览器 runtime 和资源；接口层引用 contracts 并接收后端操作；后端引用 contracts 与 Node 文件模块。前端不导入 Node 文件模块，后端不导入浏览器 runtime。`tests/architecture.test.mjs` 构建真实依赖图检查这两条规则。`src/backend/service.mjs` 是 HTTP/文件服务组合根，负责把操作、文件模块和 HTTP 接口接起来；接口层不自行创建领域对象。

## 文件地图

### 外壳前端 `src/frontend/`

| 文件 | 用途 |
| --- | --- |
| `app.html` | 顶栏、作品视窗、中央状态、反馈侧栏和批注对话框的语义结构 |
| `app.mjs` | 项目菜单与文件标签、用户可见加载状态、主题、批注与显式反馈交互；设计稿的评论列表、面板开关、顶栏缩放、撤销重做与播放经编辑器消息驱动 |
| `tooltip.mjs` | 顶栏控件的提示气泡（与编辑器 Tooltip 同一样式与时机），读取触发元素的 `data-tip` / `data-tip-key` |
| `start.mjs` | 开始页：最近项目（按项目归组取 3 个）、「浏览」的系统选择器轮询、发送给 Agent 的输入框与起点；由 `app.mjs` 在视窗空状态时显示 |
| `about.mjs` | About 弹窗：版本与更新状态、语言切换、联系方式；更新期间轮询任务进度 |
| `service-client.mjs` | 统一 open、annotations、prepareFeedback、http、events；处理 MCP 结果封装与 HTTP 请求差异 |
| `virtual.mjs` | 虚拟 URL、blob 资源、HTML/CSS 改写、请求分块与事件传输 |
| `frame-shim.js` | 注入 srcdoc，接管 fetch、SSE、嵌套 frame 和存储命名空间，并在本文档内遍历和监听资源引用（改写交给 `virtual.mjs`）；构建时作为文本嵌入 |
| `AGENTS.md` | 修改这一层时的局部约束，按目录自动披露 |

### 后端与接口

| 文件 | 用途 |
| --- | --- |
| `src/backend/runtime.mjs` | 稳定 MCP 服务门面、构建模块加载、等待在途操作、原子替换后端、更新失败保留旧服务 |
| `src/backend/service.mjs` | 创建编辑器文件服务、注入依赖、监听回环端口与关闭资源；不包含作品操作规则 |
| `src/backend/documents.mjs` | 打开/识别作品、检查、素材导入（类型、上限与索引位置由两个 files 模块决定）、批注的读取 / 保存 / 恢复（`readAnnotations`、`saveAnnotations`、`restoreAnnotation`）、反馈版本检查、解决评论；不决定 HTTP 或 MCP 响应封装 |
| `src/backend/projects.mjs` | 作品所属项目：向上查找列出它的 `project.json`，没有时按设计稿的 `designSystems` 引用自动归组；打开作品时随记录返回 `project` |
| `src/backend/workspace.mjs` | 真实路径授权；工作区和符号链接边界 |
| `src/backend/recent.mjs` | 最近打开的作品（本机数据目录的 `recent.json`，最多 20 条，只记目录、类型与时间；读取时按当前工作区重新解析标题与项目） |
| `src/backend/picker.mjs` | 「浏览」：macOS 上经 JXA 调起 `NSOpenPanel`，初始目录为工作区；把选中的文件、文件夹或 `project.json` 解析为所属作品后打开。选择可能超过宿主单次工具调用时限，因此先启动、再分段等待（每段 ≤25 秒）；其他系统报告不支持 |
| `src/backend/settings.mjs` | 本机界面偏好（本机数据目录的 `settings.json`，目前只有界面语言） |
| `src/backend/updates.mjs` | About 的版本与本机更新。源码检出：对比当前分支上游、拒绝脏工作区、快进合并、按需安装依赖、构建；npm 安装：查 npm latest、全局安装新版本、重新登记插件。两者都经 SIGHUP 入口重新加载后端，任务状态写在本机数据目录的 `update.json` |
| `src/backend/editor-relay.mjs` | 已授权编辑器请求代理、分块、SSE 到长轮询的适配和订阅生命周期 |
| `src/interfaces/shell.mjs` | 读取构建后的外壳、注入配置并计算构建标识；HTTP 与 MCP 共用 |
| `src/interfaces/http.mjs` | HTTP 方法、路径、Host/Origin、请求大小与错误状态；提供外壳 HTML，适配后端操作与编辑器文件路由 |
| `src/interfaces/mcp.mjs` | MCP 工具 schema、可见性、UI resource、工具结果封装与品牌元数据 |
| `src/interfaces/annotations-action.mjs` | HTTP 与 MCP 共用的 annotations 协议：按参数分派到读取、保存、恢复三个具名操作 |
| `src/cli.mjs` | 启动工作区和端口、选择 MCP 模式、默认示例和信号退出 |
| `src/paths.mjs` | 项目根、发行形态与本机位置：有 `.git` 为源码检出（开发版，数据在项目 `.local/`，作品即项目），否则为 npm 安装（生产版，数据在 `~/.minedesign`、可用 `MINEDESIGN_HOME` 改，作品默认 `~/MineDesign`）；不依赖服务 |
| `src/brand.mjs` | 版本、稳定 App URI、主题和选中状态图标；不依赖服务启动 |
| `bin/mdn.mjs` | 用户 CLI 的帮助、版本、安装与构建入口分发 |

### 独立工作区模块

每个模块都有自己的 package.json；入口与依赖以 manifest 的 exports/dependencies 为准。内部名称统一为 `@minedesign/*`。

| 目录 | 所属层与职责 |
| --- | --- |
| `apps/design-editor/` | 设计稿编辑器浏览器入口；先安装 host，再启动 runtime。含 Vite 配置、构建和第三方许可收集 |
| `apps/design-system-editor/` | 设计系统编辑器浏览器入口；同时提供组件预览 runner 与 React 18 静态资源 |
| `packages/design-runtime/` | 设计稿浏览器实现：画布、属性、预览、DCLogic、导出、worker；`src/generated/` 由构建生成。文件之间用 import 表达依赖，领域归属与分层见下文领域地图，画布、画板与 iframe 内编辑器的模块职责见 [runtime 模块职责](docs/runtime-modules.md)。画布评论标记与悬停预览由 `comments/canvas-controller.tsx` 挂载 `comments/comment-markers.tsx`。设计说明：`src/platform/design-notes.ts`（`spec.boards` 的读入、按画板筛选、去掉已删除画板）是唯一的数据规则，`parseAnnotation`、写出 canvas.json 前的 `serializeCanvasMetadata` 与 files 模式索引（`design-index.ts` 的 `INDEX_ANNOTATION_PROPERTIES`）都经它；画布连线 `canvas/design-note-links.tsx`，属性面板 `editor/inspector/design-note-links.tsx`，全屏底部面板 `canvas/design-canvas/design-notes-panel.tsx`（直接编辑文字，经 `setAnnotationText` 写回；本地有未保存输入时遇到外部修改在卡片内三选一，其余沿用 canvas.json 的三方合并）；评论落在说明上时 `comments/labels.ts` 在描述里带 `canvas.json notes["<id>"]`；便签工具的类型（便签 / 设计说明）在 `editor/note-variant.ts`，画布与聚焦画板的两处工具栏共用 |
| `packages/cds/` | 两个编辑器共用的唯一一套基础控件：菜单、下拉、弹层、对话框、提示、表单控件、图标、Sheet 与根节点 `CdsRoot`；`src/contracts/ui.ts` 存放共用界面类型。两个编辑器 runtime 都经 `@minedesign/cds/*` 子路径引用。默认值即设计稿编辑器的行为，设计系统编辑器的有意差异作为控件参数传入，取值集中在 `src/editor-variants/`；`src/` 不反向依赖任一编辑器 runtime |
| `packages/design-system-runtime/` | 设计系统浏览器实现：章节、token、排版、组件、素材、预览与文档 |
| `packages/editor-host/src/shared/` | 浏览器 HTTP 文件客户端、发布/上传/flush、SSE、批注、chat 桥、语言标签、宿主能力类型，以及评论 @ 引用输入（`mention-input.ts`：可放 @chip 的评论框与引用面板，外壳与设计稿评论面板共用） |
| `packages/editor-host/src/design/` | 设计稿宿主安装、下载桥与 MineDesign 反馈桥（feedback-bridge：评论草稿、面板开关、视图状态与操作）；不包含 Node 文件服务 |
| `packages/editor-host/src/design-system/` | 设计系统宿主安装、当前用户名、批注目标读取与定位 |
| `packages/contracts/` | 平台无关的 file-protocol、editor-messages、service 操作名称、批注状态与转换（`annotations.mjs`）、画板动效声明 `$motion` 的校验、生效值、缓动计算与写回（`motion.ts`，design_check、画板运行时与 Tweaks 共用）、作品概要类型、评论 @ 引用目录与面板导航（`mentions.ts`）、i18n，以及平台无关的语言状态、按功能拆分的中英文案与错误码；前后端共享 |
| `packages/document-store/` | Node 的 document-store、document-routes：文件清单、内容版本、原子发布、素材、目录监听、grant、HTTP/CSP；不依赖浏览器宿主 |
| `packages/design-files/` | Node 的 canvas-layout、canvas-check 与编辑器产物定位；设计稿格式规则 |
| `packages/design-system-files/` | Node 的 layout、check、tokens-check、可引用对象读取（`references.ts`）与产物定位；设计系统格式规则 |
| `packages/preview-react18/` | 独立 React 18 预览依赖；编辑器使用根 React 19 |

### 编辑器 runtime 的领域地图

两个编辑器 runtime 的终局结构（决策见 [代码终局规范化 spec](docs/specs/codebase-endgame.md)）。改一个功能先按下表找到它的领域；领域对外只提供少量具名操作，状态由领域自己保管。依赖只从上往下：应用层 → 领域层 → 共享底座。

| 层 | 模块 | 归属目录（design-runtime 下，另注明的除外） |
| --- | --- | --- |
| 应用层 | 启动与组装：创建宿主连接、装配各领域、挂载界面；不含领域规则 | `application/`、`app-runtime.ts`；三个画布入口 `canvas/design-canvas.tsx`、`editor/session.tsx`、`canvas/interaction-layer.tsx` 收尾后只剩组装与跨领域编排；设计系统 `runtime.ts`、`files/bootstrap.tsx`、`files/ui/design-system-app.tsx` |
| 领域层 | 画布镜头：平移、缩放、适应页面与视口记忆 | `canvas/pan-zoom.tsx`、`canvas/viewport-*`、`canvas/design-canvas/viewport.tsx` |
| | 选择与几何：选区、命中测试、选择框、测距、吸附与变形 | `editor/selection/`、`editor/geometry/`、`geometry/spacing-source.ts`、`canvas/frame-payloads.ts`、`canvas/spacing-edit.ts` |
| | 拖放粘贴：拖动、跨画板投放、外部粘贴、文件上传 | `canvas/design-canvas/drag-*`、`drop.tsx`、`paste-boards.ts`、`external-paste*`、`canvas/file-uploads.ts`、`editor/clipboard/` |
| | 属性与 Tweaks：属性面板、组件属性、Tweaks | `editor/properties/`、`editor/inspector/`、`editor/components/`（动效除外）、`properties/`、`canvas/artboard-tweak*` |
| | 文字编辑：文字、链接与脚本字符串的编辑与写回 | `editor/text/`、`editor/session/text-edit*`、`link-edit.ts` |
| | 评论批注：锚点、标记、卡片排布、评论模式 | `comments/` |
| | 动效：`$motion` 声明、时间线与动效面板 | `editor/components/motion-*`、`canvas/motion-timeline-dock.ts`、`runtime/motion.ts`；规则在 `contracts/motion.ts` |
| | 预览播放：画板预览文档、iframe 生命周期、聚焦、画布与全屏播放 | `preview/`、`runtime/`、`canvas/preview-*`、`canvas/focus.ts`、`canvas/design-canvas/playback*` |
| | 撤销历史：元素与清单级撤销栈 | `editor/undo/`、`canvas/manifest-history.ts`、`canvas/design-canvas/*history*` |
| | 导出：图片、PDF、独立 HTML | `export/`（PDF、独立 HTML、导出选择）、`editor/capture/`（画板捕获与图片导出，编辑器复制图片也用）、`platform/host-downloads.ts`（宿主保存）、`canvas/design-canvas/export*` |
| | Token（设计系统） | design-system-runtime `model/tokens.ts`、`editor/colors.tsx` 等 token 章节、`files/token-merge.ts` |
| | 组件走查（设计系统） | design-system-runtime `editor/component*`、`preview-*` |
| | 素材（设计系统） | design-system-runtime `editor/asset-*`、`model/asset-*`、`media/` |
| | 规范文档（设计系统） | design-system-runtime `editor/markdown-*`、`model/documentation.ts` |
| 共享底座 | 基础控件：菜单、下拉、弹层、对话框、提示、图标、根节点等 | `packages/cds/`（两个编辑器共用一份）；design-system-runtime `ui/` 只保留设计系统专用组件与少量适配 |
| | 字体目录：可用字体与 Google Fonts 请求解析，预览与属性面板共用 | `fonts/` |
| | 宿主访问：文件读写、发布、事件 | `platform/`、design-system-runtime `host/`、`platform/`；跨 runtime 的部分在 `editor-host` |
| | 文件协议与核心类型：作品、页面、画板、元素、选区、批注锚点、文件清单 | `contracts/canvas.ts`（作品 `CanvasDocument`、页面、画板、选区 `SessionSelection`）、`contracts/comment-anchor.ts`（批注锚点）；元素用 DOM `Element` 与 tid；文件清单 `FileListing` 在 `@minedesign/contracts/file-protocol` |

类型约定：跨模块共用的类型放在 design-runtime 的 `src/contracts/`，这里只放类型声明，不放运行时代码。各领域按名称取用，例如拖拽手势 `source-drag.ts`、文本编辑会话 `text-edit.ts`、元素变形几何 `element-transform.ts`、画板交互层 `interaction-layer.ts`；同一个运行时形状只保留一份类型。`Dynamic`（`runtime-types.ts` 中的 `any` 别名）和 `installXxx` 延迟赋值只在已确认的例外中保留，包括 fast-edit 整体、缺陷导致的位置和四类 install。每处在模块内用一行注释注明原因，完整清单见 [类型补全 spec 的「例外」](docs/specs/typing-completion.md#例外)。新代码不再使用这两种写法。

迁移期间的分层由 `tests/runtime-layers.test.mjs` 断言，反向 import 只能减少；质量数字（`Dynamic`、显式 `any`、tsc 错误、超过 800 行的文件、`installXxx` 导出）由 `tests/quality-metrics.test.mjs` 断言必须等于记录值（下降时同一提交下调），当前值用 `node scripts/quality-metrics.mjs` 查看。

`__deck/*` 路由、`slidesHost` 等既有宿主能力名属于兼容协议，保留其线上值；不代表新增幻灯片产品功能。未使用的幻灯片编译器、整个应用协议目录和重复技能副本已从源码树移除。源文件中的原始版权声明继续保留。

### 资源、构建与配置

| 文件或目录 | 用途 |
| --- | --- |
| `assets/tokens.css` | 基础与语义 token，以及宿主变量缺失时的回退 |
| `assets/app.css` | 外壳布局与组件；插画构图由独立资源模块管理 |
| `assets/mention.css` | 评论 @chip 与引用面板样式；构建时注入外壳和两个编辑器页面 |
| `assets/editor-theme.css` | 编辑器 chrome 的主题适配；作品品牌不在此覆盖 |
| `assets/skeleton/` | 设计稿与设计系统的加载骨架屏结构与样式；构建时注入外壳和两个编辑器页面 |
| `assets/illustrations/` | 插画注册入口、实现和样式；读取其中 README 了解用途与替换契约 |
| `assets/brand/` | Logo、favicon、明暗/选中状态、许可与版本缓存资源 |
| `scripts/build-brand-icons.mjs` | 从品牌来源生成状态和主题资源 |
| `scripts/build.mjs` | 分别打包前端外壳、稳定 Node CLI 与可重载 backend、内嵌插画/样式、注入编辑器主题 |
| `scripts/install-local.mjs` | 本机 marketplace、绝对启动配置、覆盖三类构建产物的指纹与官方插件注册；按 `src/paths.mjs` 同一规则定位数据与作品目录，记住 `--workspace`，npm 安装首次带上示例作品 |
| `scripts/verify-equivalence.mjs` | 对重构前后 service 运行同组文件/接口场景，比较实际响应 |
| `scripts/perf-bench.mjs` | 全链路性能基准脚本（体积账单、后端微基准、浏览器与模拟 MCP 沙箱加载/切文档/内存、直连 `editorUrl` 冒烟），产物输出到 `output/perf/` |
| `scripts/vite-srcdoc-chunks.mjs` | Vite 异步 Chunk 加载器插件，使 `srcdoc` 下 `blob:` 主模块的动态导入经 `frame-shim` / `virtual.mjs` 按需拉取与缓存 |
| `package.json` / `package-lock.json` | scripts、工作区、依赖版本与包的交付清单 |
| `tsconfig.json` | 工作区 TypeScript/JSX 编译约定；编译配置不是验证通过声明 |
| `.codex-plugin/plugin.json` | 插件版本、技能、能力与资源元数据 |
| `.gitignore` / `codegraph.json` | 生成物入库边界与图谱索引范围 |

### 技能、作品、验证与文档

| 文件或目录 | 用途 |
| --- | --- |
| `skills/design/`、`skills/design-system/` | 两类作品的方法与格式；references 按任务读取 |
| `examples/showcase/`、`examples/showcase-system/` | Pine 设计稿与规范；可被用户编辑的作品内容 |
| `examples/studio/`、`examples/design-system/` | Mine Studio 作品；测试不用它们作写入夹具 |
| `tests/fixtures/` | 可复制的独立可写夹具 |
| `tests/baseline/` | 浏览器行为基线：场景脚本、公共启动/取证/比较逻辑与专用夹具；产物写入 `output/baseline/` |
| `tests/app-loading.test.mjs` | 旧 grant、切换/重试中央状态与反馈保留 |
| `tests/mcp.test.mjs` | 构建后的真实 stdio MCP 工具、资源和同一连接内后端热更新 |
| `tests/runtime.test.mjs` | 更新模块加载失败时，原服务仍可响应 |
| `tests/service.test.mjs` | 文件响应、ifMatch、工作区、批注版本与 token 来源 |
| `tests/preview-origin.test.mjs` | Codex/HTTP/opaque origin 与窗口来源 |
| `tests/architecture.test.mjs` | 前后端依赖图和两种服务客户端适配结果 |
| `tests/runtime-layers.test.mjs` | 两个 runtime 内部的分层：反向 import 的数量不得超过记录值 |
| `tests/quality-metrics.test.mjs`、`scripts/quality-metrics.mjs` | 终局规范化的质量数字必须等于记录值；脚本打印当前值 |
| `tests/runtime-deps.test.mjs`、`scripts/runtime-deps.mjs` | 依赖地图脚本的行为 / 按入口打印模块依赖地图 |
| `tests/operator-precedence.test.mjs` | 源码中不得出现批量改写丢括号的两种写法 |
| `tests/bundle-budget.test.mjs` | 产物体积预算守卫，防止大依赖回流外壳与编辑器首屏 |
| `tests/virtual-cache.test.mjs` | 虚拟桥浏览器直连、跨 grant 安全缓存键、双 Map LRU 回收与 MCP gzip/并发分块回归 |
| `tests/srcdoc-chunks.test.mjs` | 真实构建产物的 chunk 导入改写与主入口 URL 稳定（纯 Node，CI 必跑）；双模式加载、缓存复用与失败重试用真实 Chromium，未安装浏览器时跳过 |
| `packages/**/src/*.test.ts`、`packages/editor-host/src/**/*.test.ts` | 自行维护的文件模块与浏览器宿主协议回归；独立 test:modules 命令 |
| `AGENTS.md` | 每轮入口、完成标准和条件路由；各层局部 AGENTS 按路径披露 |
| `ARCHITECTURE.md` | 本文：唯一当前模块地图与依赖契约 |
| `CONTEXT.md` / `PRD.md` | 当前功能用途 / 首版目标；实现边界以本文为准 |
| `DESIGN.md` / `README.md` | 视觉约定 / 产品与快速启动入口 |
| `FORK.md` | 唯一分叉记录、固定提交、接管映射、完整许可与来源限制；按需阅读 |
| `docs/development.md` / `docs/development.md#验收边界` | 工作流、恢复方式 / 验证证据及能力限制 |

`.mcp.json` 是本机绝对路径启动配置；`.local/`（源码检出）或 `~/.minedesign/`（npm 安装）保存批注、设置、更新状态和本机插件登记；`.claude/` 是本地工具状态；`.codegraph/` 是本地索引；`output/` 是验证交付物；`dist/`、`apps/*/dist/`、`packages/*/src/generated/` 和 `node_modules/` 是生成或安装产物。上述本机数据不入库；保留 `.codegraph/.gitignore`。安装包按 package files 收集构建产物和 FORK 许可，运行不依赖源码工作区链接。

## 运行时契约

### 打开与恢复

作品的目录与类型是稳定身份。App 每次初始化、切换和重试都调用 open 取得当前进程 grant，再恢复批注并加载编辑器；异步结果只应用到当前选择。global/thread 共用稳定 `ui://minedesign/editor.html`，与插件安装版本分离。旧外壳缓存和 MCP 连接是两种缓存，恢复步骤见开发文档。

打开结果带 `project: {id, name, files:[{kind, path, title}]}`。项目文件 `project.json` 放在项目目录：`{"name":"Pine","files":[{"kind":"design","path":"app"},{"kind":"design-system","path":"system"}]}`，`path` 相对项目目录；只认工作区内、当前有编辑器的类型，其他类型和失效路径跳过，留给以后的组件库、动效编辑器。没有项目文件时，设计稿带上 `designSystems[].artifact` 指向的设计系统；设计系统只在恰好被一份同级设计稿引用时归入该稿的项目，否则单独成项目。外壳按 `project.id` 归组，切换标签时按目录调用 open。

外壳配置带构建标识，由外壳页面与两套编辑器入口共同计算，重建任一编辑器也会触发更新。已打开的外壳在可见且空闲时每 2 秒经 `shell` 操作比较标识；标识不同才返回整页，外壳关闭旧 App 连接后原地写入新文档，并经 sessionStorage 携带当前作品、侧栏开合和未发送说明。新文档重新完成 App 握手；批注本身已持久化，不随页面携带。

### 可寻址引用

复制操作通过 `@minedesign/contracts/minedesign-ref` 的 `formatMineDesignRef` 生成纯文本 URI。外壳从现有 open 结果把作品的真实目录传给对应编辑器页面，引用使用该目录及作品内的文件路径、组件名或设计变量名。协议独立于监听端口、会话及 grant。引用会随剪贴板分享本机作品路径，只有有权访问该路径的 Agent 才能读写对应文件。复制引用无需新增接口；评论 @ 引用见下文。

- 画板 `minedesign://design/<doc>/artboard/<file>`
- 元素 `minedesign://design/<doc>/artboard/<file>?el=<selector>[&tid=<id>[&fp=<fingerprint>]]`
- 组件 `minedesign://design-system/<doc>/component/<name>`
- 设计变量 `minedesign://design-system/<doc>/token/<category>/<name>`（`category` 是 tokens.json 的分类键，如 `color`、`spacing`、`type`）
- 素材 `minedesign://design-system/<doc>/asset/<path>`（作品内路径，如 `assets/icons/flag.svg`）
- 规范文档 `minedesign://design-system/<doc>/file/<path>`（作品内 Markdown 路径）

评论 @ 引用：`references` 操作（HTTP `references`，app-only 只读 MCP 工具 `minedesign_references`，参数 `{id}`）由 `src/backend/references.mjs` 汇总当前作品的画板与所关联设计系统的组件、设计变量、素材和文档；设计系统部分经 `design-system-files` 的 `readDesignSystemReferences` 读取，没有关联设计系统时只返回画板。外壳拿到目录后自用，并经 `editor:mention-catalog` 推给设计稿评论面板。评论保存 `text`（保留 `@name`）与 `refs`（名称、种类、URI、关键值）；`feedbackContent` 在每条草稿里列出 `references:['@name']`，并在末尾附上去重的 `references` 表（`mention`、`kind`、`group`、`value`、`uri`），Agent 用 URI 精确定位。

路径、名称与选择器按字段分别用 `encodeURIComponent` 编码，`parseMineDesignRef` 校验路径、目标种类与查询字段。元素复用评论的选择器生成方式。有唯一 ID 时从该 ID 开始，其余情况从 `body:nth-of-type(1)` 开始并保留完整层级。重复渲染的节点共享同一模板 ID，引用取第一个渲染实例作为定位线索。模板 ID 和可选文字指纹辅助比对，编辑前仍需用当前画板的 DOM 和源码确认。移动文件、改名或改变 DOM 层级后，已有引用可能需要重新复制。两套编辑器复用各自的菜单和剪贴板能力。复制提示通过 `editor:toast` 交给外壳的全局浮层，覆盖编辑器及评论侧栏。独立打开的编辑器继续使用本地 Toast。

### 接口层

`packages/contracts/src/service.mjs` 集中定义作品操作的 HTTP action、MCP tool 和结果字段。`service-client` 将 MCP 的 structuredContent 包装还原为领域结果，浏览器使用同样的结果。MCP schema 保留工具参数与 app-only 可见性，HTTP 保留原有状态、大小限制与认证规则。文件发布由 file-protocol 与 document-routes 管理；批注、保存、上传和事件没有新增第二套实现。

### 沙箱、文件与反馈

Codex 中通过接口工具把编辑器装为 srcdoc，图片、字体、脚本和 CSS 改为 blob 资源；浏览器模式仅更换 transport，且对不可变静态 GET 资源（`assets/*`、`artifact-type/*`、`/_blob/*`）直连同源 HTTP 跳过 Base64 中继。MCP 代理中继经 `DocumentServer.dispatch` 进程内直调复用同一套校验，支持可选 `encoding: 'gzip'` 压缩协商与并发分块；启动读取优先调用可选只读路由 `__deck/files-batch`（旧后端 404 时回退逐文件读取）；按引用应答的素材不经网络，先于批量结果进入启动文件表，保持与逐文件读取相同的插入顺序。素材分组与组内顺序不依赖读取先后：声明过的分组按声明顺序在前，其余按名称排列；组内未列入 `order` 的素材按路径排列。路径授权检查 realpath；写入检查 grant、origin、ifMatch（目标文件始终实读磁盘算哈希）。Codex 消息保留精确 scheme/origin、source 和 MessagePort 检查。

外部改动（Agent 或其他工具写了作品文件）经 `__deck/events` 通知编辑器。`editor-host` 的 `hot` 能力把改动交给运行时就地应用：运行时对比 `_files.json`，不同位置的改动自动合并；同一处被双方改动、或正在编辑的文件被删除时，弹出采用对方、保留我的、另存副本三选一，不静默选边；外部改动不进入撤销栈，本地撤销历史保留。运行时判断只能重启时，宿主先发布未保存的改动再重新载入；没有登记 `hot` 的运行时（幻灯片）保持重新载入。同一作品在多个页面打开时，每个编辑器页面带自己的 id 订阅事件（`?client=`）和发布（`X-MineDesign-Client`），服务把一个页面的保存推给其他页面，不回推给发布者；插件页的事件中继按同一路径各开一条上游连接。

设计系统的「清理未使用的文件」经 `__deck/assets`：`GET` 列出当前作品 `_blobs/` 里的素材（id、类型、大小、修改时间），`POST __deck/assets/<id>/delete` 删除一个素材（插件页的请求代理只放行 GET、HEAD、POST）的文件与索引记录。id 必须是 32 位 hex，路径由 `_blobs/` 下的目录项决定，符号链接不算；作品文件仍写着这个 id 时返回 409，只读会话与跨源请求被拒。哪些素材未被引用由运行时判断（先保存、再确认、删除后清空撤销历史），服务只做安全兜底。

设计稿的评论列表显示在编辑器右侧面板的「评论」标签里，外壳经 `editor:feedback` 推送当前评论（`draft` 或 `sent`）、已解决评论与发送状态，面板里的定位、删除、编辑、标为已解决、恢复、复制、发送以 `editor:feedback-action` 交回外壳执行；面板开关用 `editor:set-panel`/`editor:panel`，与评论工具的 `editor:set-mode`/`editor:mode` 分开。打开评论标签时画布展示编号与悬停预览，评论工具负责接收画布点选与框选。顶栏缩放与播放用 `editor:view`/`editor:view-action`。界面语言由外壳解析（About 偏好 → 宿主 locale → 浏览器 → 英文）并经 `editor:locale` 推送；`editor-host/shared/ui-locale.ts` 将结果交给 contracts 的页面级语言状态。两套 runtime 的 React 组件独立订阅，语言不再依附反馈能力。静态标签在渲染或 getter 取值时解析；切换不重建作品，不更改用户内容。目录、术语和完成标准统一见 [i18n 维护](docs/i18n.md)。设计系统仍用外壳反馈侧栏。

设计稿的编号标记与悬停预览由 `comments/comment-markers.tsx` 渲染，复用 `feedback` 列表的文字、编号与状态，锚点坐标来自画布评论图层。双击标记发出侧栏编辑请求，评论列表处理筛选、滚动和聚焦，仍走外壳既有保存流程。设计稿宿主关闭通用的静态编号层。

全屏设备外观使用共享的 `deviceChrome` 文件契约，作品默认和画板覆盖随 `canvas.json` 现有发布流程保存。显示开关用本机偏好。演示相机以整个外壳取景，设备向现有画板 iframe 提供视口和安全区 CSS 变量。机身作为独立矢量图层出现，批注坐标仍取画板内容框。全屏单画板导出可以合成同一机身图层，安全区参考线只在演示中显示。写作规则见 [设备外观与安全区](skills/design/references/format.md#设备外观与安全区)。

批注按稳定作品 id 保存在本机数据目录的 `annotations/`。状态与转换集中在 `packages/contracts/src/annotations.mjs`（纯函数，不改入参，时间由调用方传入）：后端保存与读取时补默认状态；外壳整组保存经 `mergeSavedAnnotations` 与已存储内容合并：已解决是粘性的，传入的旧副本不能把它改回去，没传入的已解决评论保留，没传入的未解决评论按删除处理；条数上限只算未解决的评论。`prepareFeedback` 只返回草稿并只按草稿判定过期。`resolveFeedback`（HTTP `resolve-feedback`，模型可见的 MCP 工具 `minedesign_resolve_feedback`）按目录与类型走打开流程取得记录，把列出的评论标为已解决，时间由后端取，返回 `{resolved, remaining}`；外壳用它决定列表与编号（草稿与已发送）、发送内容（只含草稿）和能否发送，编辑器面板用它判断发送按钮。编辑已发送的评论回到草稿并清掉来源版本，保存时按当前版本重新记录。发送先 flush 编辑器，再检查来源版本，经宿主显式提交；成功后把本次草稿标为已发送并保存，失败保留草稿。手动标为已解决在外壳本地转换后整组保存。恢复时先发布编辑器改动，读取当前作品版本，再用 `editor:check-comment-anchor` / `editor:comment-anchor-checked` 核对目标。找不到目标时复用 `feedback_stale`；找到时用批注操作的 `restore` 参数显式恢复。服务核对当前版本与该条的解决时间后调用 `restoreAnnotation`，清除上一轮发送和解决时间并更新来源版本。外壳在构建标识轮询的同一节拍里，有已发送评论且没有编辑、发送或评论输入进行中时重新读取批注，内容变化才重绘；读取期间有本地保存时丢弃这次结果。补充说明文本框尚无持久化保证。发送成功与 Agent 修改完成分别判断。

### 资源与等价重构

页面用语义名引用插画，资源模块不引用服务。编辑器主题只影响 chrome，作品 token/品牌独立。目录和内部包名迁移不改变文件格式、用户文案、CSS、消息值与外部文件路径。

跨层重构先保存旧构建和状态基线，再比较实际响应、真实页面截图与交互。自动化、浏览器预览、Codex 宿主和用户验收分别记录；不能用测试数量或目录完成代替交互等价证据。当前证据与边界见 docs/development.md#验收边界。

### 不断连的后端更新

CLI 和 MCP 注册保持运行；后端单独构建到 `dist/backend.mjs`，runtime 按构建内容摘要加载。`minedesign_reload` 等待在途操作、创建新后端、重新打开原作品后再替换旧服务，失败时继续使用旧服务。返回的 documents 让外壳按稳定身份重开，批注继续来自原持久化目录。MCP 模式的 SIGHUP 走同一入口；信号更新后已打开外壳可点重新载入取得新 grant。

这条路径更新后端实现，不更新已注册的 MCP schema；外壳脚本由上节的构建标识轮询更新。改变接口、manifest 或稳定 CLI 时，由宿主重新建立连接；禁止把结束 stdio 进程当作宿主重连。桌面当前连接已经关闭时，插件代码无法在同一条已关闭的通道内执行修复。


### 本机生产与 Dev 身份

生产插件 `minedesign@minedesign-local` 使用 npm 包；开发插件 `minedesign-dev@minedesign-dev-local` 由源码安装，显示 MineDesign dev。源码安装必须显式 `--dev`，不能占用生产身份。两版分别使用 `minedesign` / `minedesign-dev` MCP 标识和对应的 `ui://…/editor.html` 资源，数据默认在 `~/.minedesign` / `.local/dev`；显式 `MINEDESIGN_HOME` 可供隔离验证使用。源码默认作品目录仍为仓库，生产默认 `~/MineDesign`。

开发分支版本使用 `-dev.N` 且 package 标为 private，防止误发 npm；只有用户明确要求合入生产时，才经 PR 升级稳定版本、解除 private 并运行生产发布流程。
