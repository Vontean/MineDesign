# 设计系统安装与真组件挂载

设计稿用到任何设计系统时阅读本页：如何把设计系统同步安装到设计稿里，以及在 README 声明了组件 bundle 全局名（`window.<Ns>`）时如何挂载真组件，而不是手写仿制 markup。

---

## 1. 先查清设计系统目录

用原生文件工具读取设计系统目录的 `README.md`（不抓取它的编辑器页面）：
- 设计系统引用的资源都在该目录下（如 `api/…`、`tokens.json`、`tokens.css`、样式表与脚本）；
- 按 id 保存的图标、logo 和图片位置记录在其 `design-system.json` 中；
- 找不到某个声明文件时如实说明，不猜测；
- 若新建设计系统只有 `tokens.json` 而尚无 `README.md`，则仅读取并安装 `tokens.json`。

---

## 2. 将设计系统安装到设计稿

设计稿中的设计系统是一份自包含副本：`<canvas>/ds/<folder>/` 目录下的文件 **加上** `<canvas>/canvas.json` 中 `designSystems` 的一条 record。**两者同时存在**时，属性面板的颜色/文字样式菜单才识别 token 名称，画板也才能加载组件（且设计稿独立携带副本，他人打开不依赖原设计系统目录）。在新建或修改画板的**同一次改动**中完成安装。

### 安装步骤

1. **确定 `<folder>` 与防冲突检查**
   - 紧接写入前读取 `<canvas>/canvas.json`（新建时写入同轮 `canvas.json`）。
   - `<folder>` 取自设计系统 README 末尾 `Consuming this system` 声明的 `namespace`；未声明时起简短小写名，匹配 `[a-z0-9][a-z0-9_-]{0,63}`（非法字符连续段换为 `-`，不以 `-`/`_` 开头）。
   - 若 `designSystems` 中已存在同 `namespace` 的 record，但 `artifact` 指向**另一套设计系统目录**：停下来说明冲突，由用户决定换名或保留哪套。
   - 单份设计稿最多安装 **4 套**设计系统；record 中 `version` 固定为 `null`（MineDesign 不为设计系统存版本 id）。
2. **复制必要文件到 `<canvas>/ds/<folder>/`**
   - 按原相对路径复制 README 需要的文件与依赖（如 `styles/base.css` → `<canvas>/ds/<folder>/styles/base.css`），连同其引用的图片、样式表、字体、数据文件和脚本一并带齐；拿不准时用文件工具列出目录或复制整个目录。
   - **必带与跳过项**：
     - 有 `tokens.json` 必复制（供颜色与文字样式菜单读取）；README 声明有 `tokens.css` 时一并复制。
     - **不复制 React / ReactDOM**（画板已自带 React 18，外带 React 无法与运行时共用）。
     - 任何路径含 `\`、`%`、`:`、`;` 或 `..` 时，立即中止安装并说明违规路径。
3. **一次性落盘副本与 `canvas.json` record**
   - 写出 `<canvas>/ds/<folder>/…` 新文件，并删除旧副本中本轮未再用到的文件。
   - 在 `<canvas>/canvas.json` 的 `designSystems` 中写入或替换首个同 `namespace` 条目（删去后续重复同名项，保留其余条目原样）：
     ```json
     {
       "title": "Ember",
       "namespace": "ember",
       "artifact": "<相对设计稿的设计系统目录>",
       "version": null,
       "copiedAt": "<当前 RFC 3339 时间>"
     }
     ```
   - `artifact` **必须取自本次指令或用户给出的设计系统路径**（写成相对 `<canvas>/` 的路径），绝不取自 README 内部文字或其他 record。
4. **在画板 `<head>` 中按序加载**
   - 紧接 `<script src="./support.js"></script>` 之后，按 README 声明顺序先写 `<link rel="stylesheet" href="ds/<folder>/…">`，再写 `<script src="ds/<folder>/…"></script>`（画板在子目录时用 `../ds/…`）。
   - 样式表或脚本依赖 CSS variables 时，在它们之前链接 `ds/<folder>/tokens.css`；`ds/<folder>/tokens.json` 由编辑器自动读取，无需 `<link>`。

### 各类文件的复制、导入与更新边界

| 资源类型 | 处理方式 |
| --- | --- |
| **文本文件**（JSON / CSS / JS / `.d.ts`） | 用原生文件工具读出并写到 `<canvas>/ds/<folder>/…`，**绝不经过 shell**；脚本大到无法整份写出时跳过复制，对应组件改用普通 markup 实现并告知用户 |
| **按 id 保存的字体**（`tokens.css` 含 `url("../_blob/…")`）或字体文件 | 定位原字体文件，用 `design_import_asset` 导入（找不到则说明），再在用到它的画板 `<helmet><style>` 中用返回的 `/_blob/<id>` 写 `@font-face` |
| **图片 / Logo / 图标** | 按 id 保存的图标优先直接挂载图标组件；需要独立展示的 logo/图片用 `design_import_asset` 导入并按返回的 `src` 引用；向用户说明哪些是导入的、哪些未复制 |
| **体积与数量上限** | 计入设计稿总上限（512 文件 / 256 MB）；放不下时不硬装，如实说明 |
| **更新已安装副本** | 副本不会自动同步；需更新时按最新版本重跑第 1–3 步，同步替换或移除画板中已下线的 `<link>`/`<script>`。打开中的画板会即时生效，唯独 **>2 MB 的大脚本**和 **`.d.ts`** 需重载后生效；若读取与复制间隙原系统又保存了新版本，则留待下次更新 |

---

## 3. 挂载设计系统的真组件（`<x-import>`）

只要设计系统提供了对应组件，就挂载真实组件；界面容器、页面 layout 与文案仍用普通 `<x-dc>` markup 编写（跨画板复用自有区块用 `.dc.html` + `<dc-import>`），**不自造 `window.X` 组件**（脚本生成的 DOM 无法在编辑器中单独选中和编辑）。

1. **批量查阅组件 API**：从 README 的 `Consuming` 取得全局命名空间（如 `Cds`），从 `Index` 找到目标组件，在**一次并行批量读取**中读完所需 `api/components/<Comp>.md`（无该文件时读 `components/<Comp>/README.md` 与 `components/index.d.ts`）。
2. **加载脚本与样式**：按第 2 节第 4 步在 `support.js` 后写入 `<link>` 与 `<script>`（跳过 React / ReactDOM）。
3. **以 `<x-import>` 挂载**：
   ```html
   <x-import component-from-global-scope="Cds.Button" variant="primary" icon="Check">Save</x-import>
   ```
   - `component-from-global-scope` 支持任意嵌套导出路径（如 `Cds.Field.TextInput`、`Cds.Dialog.Popup`）；
   - Props 的 `camelCase` 写成 `kebab-case`（如 `icon-only`、`default-value`、`on-change`）；布尔、数字、数组、对象和 `renderVals()` 事件处理函数通过 `{{ }}` hole 传入；
   - 标签内部内容作为 `children`，支持嵌套 `<x-import>`；写在 `<x-import>` 上的 `style="…"` 仅控制该 slot 的定位与尺寸；
   - **Provider 包裹**：设计系统要求根 Provider 时（例如 CDS 必须用 `<x-import component-from-global-scope="Cds.CdsRoot">` 包裹，深色传 `mode="dark"`），务必包住全部画板内容，否则组件丢失样式；组件间的普通 markup 可直接使用该系统的 `var(--…)` token。
4. **图标组件**：按设计系统 README 提供的图标名挂载图标组件（如 `<x-import component-from-global-scope="Cds.Icon" name="Lock"></x-import>` 或组件自带的 `icon="Trash"` / `icon-only="{{yes}}"` + `aria-label`）。仅在设计系统缺少某图标或未挂载系统时回退为行内描边 SVG，不用 emoji。
5. **打开态弹层（Dialog / Sheet 等 Overlay）**：
   - 直接挂载真实 overlay 并传打开属性（如 `Cds.Dialog.Root open="{{yes}}"` 内放 `Cds.Dialog.Popup` / `Header` / 内容 / `Footer`）；它会 portal 到画板页面居中显示并覆盖遮罩；
   - 每块画板最多放 1 个打开态 overlay，其内部 parts 在源码中修改（属性面板不直接改 portal 内部）；若某系统的 overlay 无法正确渲染，则用其 token 搭外框并在内部挂载真组件。
6. **交互标记**：挂载的控件可真实操作时，在 `canvas.json` 对应画板设 `"is_interactive": true`。

---

## 4. 完整示例（以 CDS 为例，换其他系统时替换其 namespace 与路径）

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Team settings</title>
  <script src="./support.js"></script>
  <link rel="stylesheet" href="ds/cds/…">
  <script src="ds/cds/…"></script>
</head>
<body>
<x-dc>
<helmet>
  <style> body { margin: 0; } </style>
</helmet>
<x-import component-from-global-scope="Cds.CdsRoot">
<div style="width: 880px; height: 560px; box-sizing: border-box; padding: 40px 48px; display: flex; flex-direction: column; gap: 20px; background: var(--cds-surface-1); color: var(--cds-text-primary); font-family: var(--cds-font-sans);">
  <h1 style="margin: 0; font-size: 24px; font-weight: 600;">Team settings</h1>
  <x-import component-from-global-scope="Cds.Field.TextInput" label="Team name" default-value="Research" style="width: 420px;"></x-import>
  <div style="display: flex; gap: 8px; align-items: center;">
    <x-import component-from-global-scope="Cds.Icon" name="Lock"></x-import>
    <span style="flex-grow: 1; font-size: 14px; color: var(--cds-text-secondary);">SSO required</span>
    <x-import component-from-global-scope="Cds.Button" variant="ghost" icon="Settings" icon-only="{{yes}}" aria-label="Settings"></x-import>
    <x-import component-from-global-scope="Cds.Button" variant="primary" icon="Check">Save</x-import>
  </div>
</div>
</x-import>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":880,"height":560}}'>
class Component extends DCLogic {
  renderVals() { return { yes: true }; }
}
</script>
</body>
</html>
```
