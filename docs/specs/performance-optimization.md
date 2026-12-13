# Spec · MineDesign 全链路性能优化方案（v2 审计修订版）

记录日期：2026-12-13。状态：已通过独立代码审计修订，待确认实施。
基线分支：`dev`（HEAD `df3133e5`）。审计记录：经独立架构审计逐项核对 `dev` 源码、测试与实测基线后，已撤销初稿中 3 处误判、高危数据/协作项及虚高倍数，补齐真实主链路瓶颈与安全红线。

前置约束：**保持交互、UI 视觉、功能表现、文件格式、外部契约与安全边界等价**；不新增用户可见功能，不合并入 `main`。

---

## 1. 架构主链路真相与现实性能目标

### 1.1 关键架构事实（避免优化跑偏）

MineDesign 的**浏览器模式与 Codex / Antigravity MCP 沙箱模式当前共用同一条 `srcdoc + virtual.mjs bridge` 加载链路**，区别仅在 `service-client` 的底层 transport（本地 HTTP API vs MCP `callServerTool`）。因此：

- 单纯在本地 HTTP 静态路由上堆 `br/gzip` 或 `ETag`，对经过 `editor-relay` 的主路径几乎零收益（回环 `fetch` 自动解压反而净增 CPU）；
- **真正决定用户体感的两大头只有两个**：
  1. **传输链路**：MCP 模式下全量 Base64 膨胀（1.33×）+ 无压缩 + 启动时每个 `project/*` 文件一次独立 IPC 往返 + 首次打开新作品时按 `<grant>` 重复传输 6.8 MB 编辑器主包；浏览器模式也白白走了这套 Base64 中继。
  2. **首屏寄生依赖**：两套编辑器各自因顶层静态导入 `beautiful-mermaid`，同步打入了 **1.45 MB 的 `elkjs`**；设计稿编辑器另因 35 行 `device-chrome.ts` 打入 **447 KB `zod`**；外壳与两个编辑器各自重复携带 **443 KB 全端双语文案**。

### 1.2 现实量化目标（基于 `dev` 复核基线）

| 指标 | 当前 `dev` 实测基线 | v2 优化目标（现实可达） | 说明 |
| --- | --- | --- | --- |
| **首次打开新作品静态传输量（MCP）** | 约 **9.1 MB Base64 JSON**（设计稿）/ **5.5 MB**（设计系统） | 传输量下降 **70%–90%**（压缩协商 + 跨 grant 缓存 + 拆包） | 首次打开同类第二份作品可实现静态主包 **0 B** 重传 |
| **浏览器模式资源加载** | 经 `/api/<token>/http` Base64 序列化中继 | 不可变 GET 资源直连同源 HTTP，**0 Base64 编码 + 原生缓存** | 符合 `ARCHITECTURE.md`“浏览器模式仅更换 transport”约定 |
| **启动期 `project/*` IPC 往返次数** | N 个作品文件 = N 次独立 MCP 工具调用 + N 次回环 fetch | 可选批量读取路由压至 **1 次往返** | 大作品（50–200 文件）显著降低宿主 IPC 延迟 |
| **设计稿编辑器首屏 JS** | **6,834 KB** raw（已 minify；含 1.45 MB `elkjs`、447 KB `zod`、未压缩 `?raw`） | 约 **3.3–3.5 MB** raw（拆出 `elkjs`/`export`、去 `zod`、按端拆文案、压缩 `?raw`） | 首次可见画板出图从 2–5s 降至约 **1–1.5s** |
| **设计系统编辑器首屏 JS** | **4,112 KB** raw（含 1.45 MB `elkjs`、`lottie-web` 177 KB 被强制内联） | 约 **2.3 MB** raw（先建 chunk 加载器，再拆 `elkjs`/`lottie`、按端拆文案） | 解除 `inlineDynamicImports` 必须以 chunk 加载器为前置 |
| **外壳 `dist/app.html` 体积** | **1,603 KB** raw（JS 1,531 KB + 非 JS 73 KB；br 224 KB） | 按端拆 `ui-text` + 开启 minify 后约 **650 KB raw / 140 KB br**（保留官方 MCP SDK，不自研替代） | 注：非 JS（CSS/SVG/骨架屏）本身占 73 KB；若未来 SDK 提供无 zod 轻量子入口可进一步降至 ~200 KB raw |
| **画板直连运行时 `dc-runtime.js`** | **1,148 KB**（误打入 React 18 **开发版**且未压缩） | 切回 **React 18 生产版** + minify，降至 **~280 KB raw** | 直接打开 `editorUrl` 模式消除开发态开销与警告 |
| **后端 `listing()` / 保存 / 监听 I/O** | 热态 2.1ms（15 文件）/ 8.0ms（53 文件）；单次保存实际触发 **~6 次**全量读盘（含自触发 `fs.watch` flush） | 消除自触发与重复读盘 + 安全增量缓存，提速 **10×–40×**（绝对节省 10–50ms/次，大项目更明显） | 严格保留 `ownWrites` 过滤与目标文件 `ifMatch` 实读校验 |
| **外壳 2s 轮询后端开销** | 每次 `shell` 请求先扫 `recent()` 再读 1.6 MB HTML 算 SHA-256（~3.6–6 ms + 目录扫描） | 先比 `build`（stat 缓存）再按需算配置，空闲命中 **< 0.1 ms** | 保留生产版轮询以保障应用内更新热替换 |
| **长会话切文档内存占用** | `virtual.mjs` 的 `cache` 永久持有每个 grant 的 **7 MB+ 原始字节**，且 `objectUrls` 不回收 | 去 grant 缓存 + 双 Map 联动回收，多作品切换内存增长趋近于 0 | 消除长会话内存泄漏 |

---

## 2. 经核实的架构瓶颈清单

### 2.1 构建产物与依赖寄生
1. **`beautiful-mermaid` 静态导入拖入 1.45 MB `elkjs` × 2**：
   - `packages/design-runtime/src/editor/notes/design-note-markdown.tsx` 与 `packages/design-system-runtime/src/editor/markdown-media.tsx` 顶层静态导入 `renderMermaidSVG`，让两个编辑器首屏各自承担 1.54 MB（`elkjs` 1,450 KB + `beautiful-mermaid` 86 KB）。
2. **`dc-runtime.js` 误打入 React 18 开发版且未压缩**：
   - `apps/design-editor/build.mjs` 调用 `esbuild` 时 `minify: false` 且未定义 `process.env.NODE_ENV = "production"`，导致 `generated/dc-runtime.js` 直接打进了 `react.development.js` 与 `react-dom.development.js`（1.15 MB）。
3. **`device-chrome.ts`（35 行）拖入 447 KB `zod`**：
   - `packages/contracts/src/device-chrome.ts` 仅校验 5 个字段，却让设计稿编辑器主包引入 447 KB 压缩后的 `zod`。
4. **三端重复携带全量双语文案（443 KB × 3）**：
   - `packages/contracts/src/ui-messages.ts` 合并导出了 `canvas`、`inspector`、`design-system`、`feedback`、`errors`、`start` 全部 6 组双语文案，外壳、设计稿、设计系统各自全量打包。
5. **未压缩的 `?raw` 注入脚本与闲置 Worker**：
   - `apps/design-editor/build.mjs` 中 `editor-picker.js`（600 KB）、`svg-capture.js`（254 KB）、`support.js`（116 KB）等均以 `minify: false` 打进主包；快速编辑功能关闭但仍每次构建 2.63 MB 未压缩的 `fast-edit-worker.js`。
6. **外壳 `dist/app.js` 未压缩**：
   - `scripts/build.mjs` 未启用 `minify: true`（同时需注意外壳目前无独立的第三方许可文件，压缩时必须保留合法许可声明）。

### 2.2 传输、虚拟沙箱与内存管理
1. **浏览器模式也走 Base64 中继**：外壳与本地服务同属回环源，浏览器模式下不可变 GET 资源原本可以直接同源 `fetch`，无需经过 `/api/<token>/http` 的 Base64 编码与 JSON 封装。
2. **启动期逐文件 IPC 往返**：`boot-reader.ts` 对 `_files.json` 中的每个作品文件并发 `readText`，N 个文件即产生 N 次宿主 MCP 工具调用、N 次 `editor-relay` 回环 `fetch` 与 N 次 `diskPath` `realpath`。
3. **跨 `<grant>` 缓存未共享 + 双 Map 内存泄漏**：
   - `virtual.mjs` 中 `cache` 与 `objectUrls` 以含 `<grant>` 的 `servicePath` 为键。虽然同一 `(kind, 目录)` 会复用 grant，但首次打开同类型的另一份作品仍会 100% 重传静态资源；
   - 更严重的是 `cache` Map 会永久持有每个已打开 grant 的 **7 MB+ 原始字节数组**（与 `objectUrls` 一并永不释放）。
4. **`editor-relay.mjs` 回环 TCP + 无压缩 + 分块重读**：
   - `proxy()` 在同进程内走 `fetch('http://127.0.0.1:port/...')`；
   - 响应未压缩即 Base64 编码，且超过 4 MB `CHUNK` 时客户端串行拉块、后端每次重新拉取整文件再切片。
5. **外壳 `select()` 串行等待**：`await client.open()` 之后，串行等待 `await drafts()` 再去调用 `await bridge.html()`。

### 2.3 后端存储、监听与轮询
1. **单次保存触发约 6 次全量读盘**：
   - `publishNow()` 写前、写后各调一次 `listing()`（2 次）；
   - `document-routes.ts:509` 广播前再调一次 `listing()`（第 3 次）；
   - 编辑器自己写盘触发 `fs.watch`，去抖后进入 `watchExternalEdits.flush()`：执行 `store.listing()`（第 4 次）→ `externalChanges()` 对所有文件再读盘算 SHA-256（第 5 次）→ 若有外部改动再调 `store.listing()`（第 6 次）。
   - 此外 `open()`、`saveAnnotations()`、`prepareFeedback()` 各自也会触发一次完整 `listing()`。
2. **Blob 查找 O(N) `readdir` + 重复解析 `index.json`**：每次 `/_blob/<id>` 请求都扫描 `_blobs/` 目录并重读 JSON。
3. **`shellUpdate` 顺序颠倒**：`http.mjs` / `mcp.mjs` 在调用 `shellUpdate` 前就先无条件执行 `recent()`（遍历最近作品）并在 `readShell()` 中每次全量读盘 1.6 MB HTML + SHA-256 + 字符串拼接，比对 `build` 一致后直接丢弃。

### 2.4 局部交互微热点
1. **`view-toolbar.tsx` + `app.mjs` 缩放重建菜单 DOM**：缩放手势改变 `scale` 时，每帧发送 `editor:view`，外壳 `renderView()` 重建未展开的 `zoom-menu` 与 `play-menu`。
2. **`frame-shim.js` 热路径重复 `.matches()`**：`style` 属性变化时先调用包含 18 项的 `node.matches(bridge.selector)`（但 selector 本身已含 `[style]`，完全冗余）。
3. **`comments/element-rects.ts` 无变更触发新 `Map` 重渲染**：1 秒重测结果与上次完全一致时，仍执行 `new Map([...previous, ...measuredRects])` 触发 React 重渲染。

---

## 3. 分阶段实施方案（P0 – P4）

实施顺序遵循**“先度量 → 先低风险速赢 → 再打通最大头的传输与缓存 → 再建 chunk 加载器后安全拆包 → 最后带完备回归做后端安全缓存”**。

| 阶段 | 代号 | 核心内容 | 风险 | 依赖 |
| --- | --- | --- | --- | --- |
| **P0** | 基准与守卫 | 建可重复基准脚本（含模拟 Codex 延迟/带宽 transport）与现实阈值体积守卫 | 极低 | 无 |
| **P1** | 低风险速赢 PR 组 | `NODE_ENV=production` + minify；`device-chrome` 去 `zod`；停产/stub `fast-edit-worker`；`shellUpdate` 先比 build；`drafts`/`html` 并行；去多余 `listing()`；3 处安全交互微优 | 低 | P0 |
| **P2** | 传输与缓存架构升级 | 浏览器模式 GET 直连同源 HTTP；压缩协商 + `DecompressionStream` + 并行分块；去 grant 安全缓存键 + 双 Map 回收；批量 `project/*` 读取；`relay` 进程内直调 | 中 | P0 |
| **P3** | Chunk 加载器 + 安全拆包 | 先实现并双模式验证 `srcdoc` chunk 加载器；随后拆出 `elkjs`/mermaid、`export`、解除 `inlineDynamicImports` 恢复 `lottie-web` 懒加载；按端拆分 `ui-text` | 中 | P0、P2 |
| **P4** | `DocumentStore` 安全缓存 | 消除自己保存触发 watcher 完整 flush 与 `externalChanges` 重复读盘；带 `ownWrites` 保护与目标文件实读 `ifMatch` 的安全增量缓存；Blob 内存索引 | 中 | P0 |

---

### 3.1 P0 · 性能基准与体积守卫

- 新增 `scripts/perf-bench.mjs`（过程产物输出到 `output/perf/`，不入库）：
  1. **体积账单**：记录 `dist/app.html`、`dist/backend.mjs`、两套编辑器入口 JS/CSS、异步 chunk 与 `dc-runtime.js` 的 raw / gzip / brotli 字节数。
  2. **后端微基准**：在 15 / 53 / 200 文件夹具上测量 `readShell`、`listing`、`publish` 与外部变更检测延迟。
  3. **真实加载与切换基准（Playwright）**：
     - 浏览器模式（本地 HTTP）；
     - **模拟 Codex/MCP 沙箱模式**：在 transport 层注入真实的 IPC 往返延迟与带宽模型（禁止用零延迟 HTTP 直连冒充 Codex 沙箱），测算首屏就绪、首个画板出图、首次切新作品与切回旧作品耗时，以及连续切 10 次作品后的内存占用。
  4. **直连 `editorUrl` 冒烟验证**：覆盖 `npm run baseline` 测不到的 `dc-runtime.js` 加载路径。
- 在 `tests/` 新增体积预算测试，使用 §1.2 中的现实上限，防止大依赖回流首屏。

---

### 3.2 P1 · 低风险速赢 PR 组（按独立原子 commit 拆分）

1. **`esbuild` 显式生产模式与产物压缩**
   - `apps/design-editor/build.mjs`：为 `bundle()` 增加 `define: { 'process.env.NODE_ENV': '"production"' }` 与 `minify: true`（保留 `MDN_NO_MINIFY=1` 供调试）。
   - 修复 `dc-runtime.js` 打入 React 18 开发版的问题，与 `srcdoc` 模式使用的生产版 React 18 UMD 保持行为一致；同步压缩 `editor-picker.js`、`svg-capture.js`、`support.js` 等 `?raw` 注入脚本。
   - **明确记录的预期变化**：`dc-runtime` 从 React 开发版切为生产版（开发态警告移除）；独立 HTML 导出 zip 内嵌的运行时文本转为压缩版（行为完全等价，但导出字节与旧版不同）。
   - `scripts/build.mjs`：为 `dist/app.js` 开启 `minify: true`；**第三方许可保留策略**：外壳与导出 HTML 必须保留 `legalComments: 'linked'` 或将精简版权头保留在产物中（不可用 `legalComments: 'none'` 导致外壳丢失 MIT 许可声明）。
2. **`device-chrome.ts` 移除 `zod` 依赖**
   - 将 `packages/contracts/src/device-chrome.ts` 的 5 字段校验改写为纯 TypeScript 运行时守卫。
   - 1:1 保持原有 `zod.strictObject` 语义：拒绝未知键、允许可选字段显式传 `undefined`、返回规范化新对象。
   - 补齐覆盖 `packages/design-files/src/canvas-check.ts` 与所有非法输入形态的单元测试。
3. **清理闲置的 `fast-edit-worker.js`（2.63 MB）**
   - 确认源码中仅在 `design_fast_edit` flag 为 true 时才拉取该 Worker（MineDesign 恒关闭），将构建产物改为极简 stub 或条件构建，移除 2.63 MB 无用包体积与构建耗时。
4. **`shellUpdate` 先比较 `build` 再计算配置**
   - `src/interfaces/shell.mjs`：缓存 `dist/app.html` 与两份编辑器 `index.html` 的 `(mtimeMs, size) → { build, rawHtml }`；`shellUpdate(getConfig, clientBuild)` 改为接收惰性工厂 `getConfig`，**先检查 `build` 是否一致**——一致时立即返回 `{ build }`，不读盘、不算 SHA-256、不调 `recent()`、不拼接整页 HTML。
   - **保留生产版 2 秒轮询**（npm 生产版应用内更新 `updates.mjs` 依赖该轮询触发外壳原地换新）。
5. **外壳 `select()` 内部并行化**
   - `src/frontend/app.mjs`：`client.open()` 返回后，将 `drafts()` 与 `bridge.html(current.editorPath, current.path)` 改为 `Promise.all` 并行执行。
   - **绝不修改 `minedesign_open_document`（模型可见 MCP 工具）的返回结构**。
6. **删除 `document-routes.ts:509` 的多余 `listing()`**
   - `publish` 成功后的多页面广播直接使用 `outcome.body.version`，不再重新调用 `await deck.store.listing()`。
7. **三处安全交互微优**
   - **`renderView` 拆分**：`app.mjs` 中缩放变化仅更新 `$('zoom-readout').textContent`；`zoom-menu` 与 `play-menu` 改为展开时惰性重建（菜单已展开时随数据更新）。若在 `view-toolbar.tsx` 中按整数百分比去重减少 `editor:view` 推送频率，需在对应 PR 中**有意识地重新录制 `tests/baseline` 消息基线并说明原因**。
   - **`frame-shim.js` 局部短路**：`visitAttribute` 中仅对 `name === 'style'` 跳过多余的 `node.matches(bridge.selector)`，直接检查是否含 `url(`；**完整保留 `characterData` 监听**（避免漏掉 helmet 流式写入 `<style>` 的字体与背景图改写）。
   - **`comments/element-rects.ts` 深度去重**：更新 `elementRects` 前用 `commentRectsEqual` 对比新旧坐标，完全一致时返回原 `Map` 引用避免空重渲染；**保留 1 秒重测周期**以兼容画板内部动画与滚动。

---

### 3.3 P2 · 传输与缓存架构升级（头号体感收益）

1. **浏览器模式 GET 不可变资源直连同源 HTTP**
   - 在浏览器模式下（`app == null`），外壳运行于 `localhost:<port>`，与本地服务同源且通过 `http.mjs` host 校验。
   - `virtual.mjs` / `service-client.mjs` 对不可变静态 GET 资源（`assets/*`、`artifact-type/*`、`/_blob/*`）直接走原生同源 `fetch`，完全跳过 `/api/<token>/http` 的 Base64 编解码与 JSON 包装，同时天然享受浏览器原生 HTTP 缓存与流式解码。
2. **MCP 沙箱传输压缩协商 + 并发分块**
   - 在 `minedesign_http` 请求/响应中新增向后兼容的可选字段 `encoding`（默认关闭，客户端显式声明支持 `'gzip'` 时启用）：
     - 后端对 > 1 KB 的文本/JS/CSS/JSON/SVG 响应返回 `gzip` 压缩字节（可对静态资产做内存预压缩缓存）；
     - 前端使用浏览器原生 `DecompressionStream('gzip')` 在后台解压（零 JS 逐字节循环阻塞）。
   - 对超过 `CHUNK` 的大二进制（如视频素材），客户端在拿到首块 `size` 后按 2–4 并发拉取剩余分块，后端短周期缓存切片文件句柄避免重复全量读取。
3. **跨 `<grant>` 安全缓存键 + 双 Map 内存回收**
   - 规范化不可变资源的缓存键：
     - `/(design|design-system)/<grant>/assets/<file>`（Vite 内容哈希文件名）→ 键为 `asset:<kind>:<file>`；
     - `/(design|design-system)/<grant>/artifact-type/<file>`（**文件名不带哈希**）→ **严禁只用 `config.build`**，必须由服务端随打开/响应提供该文件的真实内容哈希作为缓存键（防止运行时升级后读到过期缓存）；
     - `/_blob/<32位hex>` → 键为 `blob:<id>`（内容寻址，跨作品永久复用）。
   - **安全红线**：绝不跨文档缓存任何 `project/*` 作品私有文件。
   - **双 Map 同步回收**：建立 LRU 容量上限，淘汰或回收 `blob:` URL 时**必须同时从 `objectUrls` 与 `cache` 两个 Map 中删除对应条目并调用 `URL.revokeObjectURL`**，根治每个 grant 永久滞留 7 MB+ 原始字节的内存泄漏。
4. **可选的 `project/*` 批量读取路由**
   - 在 `DocumentServer` 中新增可选只读路由（如 `__deck/files-batch` 或 `_files.json?include=text` 范围受限于文本文件与总大小上限），供 `boot-reader.ts` 在首屏启动时单次拉回当前作品文本文件（支持压缩传输），将启动期 N 次 MCP 往返压缩为 **1 次往返**；旧后端返回 404 时自动无感回退至原有的逐文件 `readText`。
5. **`editor-relay.mjs` 进程内直调**
   - 为 `DocumentServer` 增加进程内分发入口，替代 `editor-relay.mjs` 内部的回环 `fetch(origin() + target)`。
   - **安全与兼容约束**：必须复用同一套路由、grant、host、origin、`canEdit` 与 `blobScope: 'isolated'` 校验逻辑，并确保 `verify-equivalence.mjs` 中 `results.relay` 的响应结构 100% 一致。

---

### 3.4 P3 · `srcdoc` Chunk 加载器前置 + 安全拆包

> **强依赖顺序**：因为编辑器主脚本在 `srcdoc` 中以 `blob:` URL 加载，浏览器无法解析相对路径的 ES dynamic `import('./chunk.js')`，且 `virtual.mjs:88` 对运行时动态插入的 `<script>` 默认不改写。**必须先完成步骤 1 并在浏览器 + MCP 双模式验证通过，才能执行步骤 2–4**。

1. **构建 `srcdoc` 通用异步 Chunk 加载器（绝对前置）**
   - 方案：利用 Vite 的 `experimental.renderBuiltUrl` 或自定义 chunk loader，将异步 chunk 路径路由到 `__mdnBridge.objectUrl(servicePath)`，再以返回的 `blob:` URL 执行 `import(blobUrl)`（浏览器同源直连模式则直接 `import(httpUrl)`）。
   - 验证：先用一个最小动态模块在浏览器模式与模拟 MCP 沙箱模式下完整验证加载、缓存命中、错误重试与 CSP 兼容性。
2. **懒加载 `beautiful-mermaid` + `elkjs`（两个编辑器各自立减 1.54 MB）**
   - 改造 `design-note-markdown.tsx` 与 `markdown-media.tsx`，仅当 Markdown 内容包含 Mermaid 代码块时才按需加载并缓存模块 Promise。
   - **关键防回归约束**：导出（HTML / 图片 / PDF）与复制图片前，必须等待所有进行中的异步 Mermaid SVG 渲染完成，防止导出缺图；逐项核对 `design-25/26`、`ds-13` 截图基线。
3. **解除设计系统 `inlineDynamicImports: true` 并拆出低频重型模块**
   - 移除 `apps/design-system-editor/vite.config.ts:65` 的 `inlineDynamicImports: true`，恢复 `lottie-web`（177 KB）的按需加载；
   - 在设计稿编辑器中，将 `packages/design-runtime/src/export/*`（140 KB）与 `svg-capture.js`（压缩后 ~90 KB）拆为点击导出/复制图片时按需加载的异步 chunk。
   - **保留**：`react.js` + `react-dom.js` + `support.js` 三段继续留在设计稿预览加载路径中（它们是 `srcdoc` 模式下所有画板正常渲染共享的运行时）。
4. **按端（不按语言）拆分 `ui-text`**
   - 将 `packages/contracts/src/ui-messages.ts` 拆分为 `shell`、`design`、`design-system` 三个领域入口，外壳不再打包设计稿/设计系统文案，两个编辑器不再互相携带对方文案。
   - **不按语言异步拆分**：保持 `applyLocale()` 完全同步，确保中英文热切换与单文件 MCP 外壳资源零闪烁、零异步竞态；保留 `npm run check:i18n` 的全量键一致性校验。

---

### 3.5 P4 · `DocumentStore` 安全增量缓存与防自触发风暴

1. **消除“编辑器自己保存触发 `fs.watch` 完整 flush”的放大效应**
   - 在 `watchExternalEdits` 中，若收到带文件名的变更事件且磁盘内容哈希与 `store.ownWrites.get(p)` 一致（且无其他未登记目录变动），直接跳过全量 `listing()` 与全量 `externalChanges()` 扫描。
   - 在 `watchExternalEdits.flush()` 中复用同一轮读取到的文件哈希，彻底消除“先 `listing()` 全读一遍、再 `externalChanges()` 全读一遍、最后 `onChange` 又 `listing()` 全读一遍”的三重读盘。
2. **严格保障数据完整性的增量 `listing()` 缓存**
   - 缓存 `realRoot` 与按 `(mtimeMs, size, ino)` 索引的文件哈希表，仅在 `lstat` 元数据变化时重读文件，并发度控制在 16–32。
   - **两条不可逾越的数据安全规则**：
     - **`publish()` 写前 `ifMatch` 校验必须对 `batch` 中的目标文件重新读盘算 SHA-256**（绝不依赖 `mtime/size` 跳过目标文件校验，防止 exFAT/SMB 等粗粒度时间戳文件系统下静默覆盖外部 Agent 修改）；
     - **严禁绕过 `ownWrites` 过滤**，且当平台 `fs.watch` 未返回具体文件名或目录结构变动时，必须安全退回全量 stat 核对。
   - `publish()` 写入完成后，用本次实际写入并计算出的 `shas` 增量更新缓存，但保证返回的 `version` 与完整磁盘清单完全一致。
3. **Blob 内存索引**
   - 在 `DocumentStore` 内缓存 `Map<blobId, { file, contentType }>`，通过 `putBlob` / `deleteBlob` 实时维护；若检测到 `blobDir` 的目录 `mtimeMs` 发生外部变化则自动重建索引。
   - 索引只服务高频的存在性与路径查询（`hasBlob` / `blobFile`）；低频的素材列表每次重新读取文件大小与时间，单个文件在编辑器外被改动不会让清理入口失真。
4. **专项回归补强**
   - 针对本阶段，在浏览器基线与模块测试中补齐并验证 3 条关键场景：外部 Agent 修改热更新、双向同时修改触发三选一冲突弹窗、同一作品多窗口保存同步。

---

## 4. 明确排除与推迟项（Out of Scope，防踩坑记录）

以下项目经独立代码审计确认存在高回归风险、物理不可行或收益远低于成本，**本方案明确不做**：

| 排除项 | 原因与源码证据 |
| --- | --- |
| **生产版停止 2 秒 `shell` 轮询** | npm 生产版应用内更新（`updates.mjs:123-135`）原地覆盖包并热重载，外壳靠轮询发现新构建并原地换新；停掉会破坏应用内更新。 |
| **外壳自写 MCP 客户端 / 构建期替换 `zod`** | `@modelcontextprotocol/ext-apps` 依赖 `sdk/types.js` 校验与完整握手/能力协商/尺寸通知协议；自研长期承担 Codex/Antigravity 协议兼容成本，等官方 SDK 提供轻量子入口后再评估。 |
| **`ui-text` 按语言异步加载** | 外壳是单个内联 MCP 资源无法异步拉语言包，且 `applyLocale` 为同步逻辑（`app.mjs:65-77`）。 |
| **移除 `react`/`react-dom`/`support` 或改用 `dc-runtime` blob URL** | `srcdoc` 模式下 `prepareHtml` 移除了 `dc-runtime-file`，正常预览正是用这三段生成单个共享 blob URL；移除会导致所有画板无法渲染。 |
| **HTTP 层强加 `br/gzip`、`ETag`、`#serveEditor` 元数据缓存** | 主路径经过 `editor-relay`（Node `fetch` 自动解压），加压缩净增 CPU；`project/*` 为 `no-store`，收益约等于 0。 |
| **`readArtboardProjectFiles` 改内存快照** | `getKvClient().get()` 底层已是内存 `document.content().files` 外包 `Promise.resolve`（`file-content.ts:3165-3170`），耗时微秒级，几乎无收益。 |
| **跳过 `probeBlobScriptSupport`** | 探测与初始化在 `Promise.all` 中并行（`bootstrap.tsx:505-507`），正常仅数毫秒；跳过会失去沙箱拦截 blob 脚本时的兜底降级能力。 |
| **画板启动并发 2–3 / 忙碌窗口缩到 250ms** | 同源 `srcdoc` iframe 共用主线程，并发反而推迟首个可见画板出图；`busySince` 手势结束即清空，缩窗会让拖动过程中启动画板导致掉帧。 |
| **`editor-picker` 延迟注入 / 去掉 400ms 定时器** | `picker` 在静态画板上同时承担滚轮/手势转发、悬停圈与首次点选；400ms 定时器保障 CSS/transform 动效时间线（`design-23`/`design-27`）期间选区框不跟丢。 |
| **评论 `element-rects` 去掉 1s 轮询 / `frame-shim` 停听 `characterData`** | 外层 `ResizeObserver` 观测不到画板内部动画与滚动，停轮询会导致评论钉漂移；停听 `characterData` 会漏改 helmet 流式写入 `<style>` 的字体与背景图 URL。 |
| **启动按当前页部分加载文件** | `FilesDesignDocument` 全链路依赖完整文件集（依赖图、搜索、图层、跨页评论、导出、三方合并），缺文件可能被误判为删除，存在数据丢失风险。 |
| **同 iframe 内切换文档 / 位图快照 / CSS 静态清理 / 预览池** | runtime 含大量模块级单例且 `frame-shim` storage 命名空间初始化时固定，同 iframe 热切极易串撤销栈与崩溃暂存；位图快照比保留 iframe 更贵；动态拼接类名易误删样式；预览池在上游长期默认关闭。若未来确有极速切换诉求，可另行立项评估“**保活最近一个作品的独立 iframe，切换时仅切换可见性**”。 |

---

## 5. 不可逾越的工程红线与验收标准

### 5.1 工程红线
1. **数据完整性红线**：
   - `DocumentStore` 严禁绕过 `ownWrites` 过滤；
   - `publish()` 对本次写入目标文件的 `ifMatch` 校验**必须实读磁盘内容算哈希**，不得凭 `mtime/size` 跳过。
2. **公开契约红线**：
   - 模型可见的 MCP 工具（如 `minedesign_open_document`、`design_check` 等）schema 与返回结构保持不变，不向 Agent 上下文塞入多余字段；
   - 新增传输协议字段（`encoding`、批量读取路由）必须可选协商、默认关闭，自动兼容旧版本。
3. **安全与许可红线**：
   - 跨 `<grant>` 缓存严格限于构建静态资产与内容寻址素材（`/_blob/<32位hex>`），`artifact-type/*` 必须绑定服务端内容哈希；绝不跨文档缓存 `project/*`；
   - 压缩产物时完整保留外壳、编辑器与独立导出 HTML 的第三方开源许可声明。
4. **质量门禁红线**：
   - `tests/quality-metrics.test.mjs` 是**双向棘轮**（上升失败、下降也必须在同一提交同步下调记录值）；
   - `tests/architecture.test.mjs`、`tests/runtime-layers.test.mjs`、`tests/operator-precedence.test.mjs` 全绿，新代码不引入 `Dynamic`、`any`、`installXxx`。

### 5.2 分层验收口径（每阶段 PR 必查，分别报告）
1. **自动化单元测试**：`npm run build`、`npm test`、`npm run test:modules`、`npm run check:i18n`。
2. **后端等价验证**：涉及后端改动时，先打包重构前基线 service，执行 `node scripts/verify-equivalence.mjs <baseline-service.mjs>` 确认外部响应逐项等价。
3. **浏览器行为基线**：`npm run baseline` 全场景核对。除明确声明需重录的项（如 P1-7 缩放消息节流、P3-2 异步 Mermaid 时序）外保持零差异；重录必须在 PR 中逐项说明原因。
4. **覆盖盲区补测**：单独验证直接打开 `editorUrl` 模式（覆盖 `dc-runtime.js`），以及在真实 Codex / Antigravity 侧边栏与本地浏览器双模式下实测加载、切换、保存、外部修改热更新、导出与长会话内存。
5. **量化基准对比**：运行 `scripts/perf-bench.mjs` 附上前后对比数据，验证达成当期目标且无其他维度回归。

---

## 附录：实测基线数据快照（2026-12-13 `dev`）

- **构建产物（raw / gzip / brotli）**：
  - `dist/app.html`：1,603 KB（其中非 JS 的 CSS/SVG/骨架屏约 73 KB）/ 306 KB / 299 KB
  - `dist/app.js`：1,531 KB（未压缩：zod 803 KB、ui-text 465 KB、ext-apps/sdk 126 KB、外壳自有代码 71 KB；minify 后 1,055 KB，br 224 KB → 192 KB）
  - `dist/backend.mjs`：939 KB / 171 KB / 176 KB
  - `apps/design-editor/dist/assets/index-*.js`：6,834 KB / 2,110 KB / 2,056 KB（含 `elkjs` 1,451 KB、`zod` 447 KB、`ui-text` 443 KB、未压缩 `?raw` ~1.2 MB）
  - `apps/design-editor/dist/assets/index-*.css`：483 KB / 154 KB / 152 KB
  - `apps/design-editor/dist/artifact-type/dc-runtime.js`：1,148 KB / 186 KB / 182 KB（含 React 18 开发版且未压缩）
  - `apps/design-editor/dist/artifact-type/babel.min.js`：3,064 KB / 645 KB / 534 KB
  - `apps/design-editor/dist/artifact-type/fast-edit-worker.js`：2,633 KB / 453 KB / 429 KB（未压缩且功能关闭）
  - `apps/design-system-editor/dist/assets/index-*.js`：4,112 KB / 1,295 KB / 1,263 KB（含 `elkjs` 1,445 KB、`ui-text` 443 KB、`lottie-web` 177 KB）
  - `apps/design-system-editor/dist/assets/index-*.css`：442 KB / 82 KB / 79 KB
- **后端微基准（Apple Silicon 本机实测）**：
  - `readShell()` 单次：3.6–5.9 ms
  - `DocumentStore.listing()`：`examples/showcase`（15 文件）热态 2.1 ms / 冷态 8.6 ms；`examples/showcase-system`（53 文件）热态 8.0 ms / 冷态 15.6 ms；并行纯 `lstat` 0.10 / 0.19 ms
