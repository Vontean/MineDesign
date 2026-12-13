# 设计系统格式协议：目录结构、`design-system.json`、`tokens.json` 与组件预览

本页是设计系统文件协议的完整参考。新建设计系统、写入 `tokens.json`、添加组件预览与文档、或处理素材索引时阅读本页。完整示例可对照同目录的 `demo.json` 与 `sample-seazar-tokens.json`。

---

## 1. 目录结构与文件上限

一份设计系统是授权工作区内的一个目录 `<system>/`，编辑器按磁盘文件直接读取。

| 路径 | 用途 | 关键约定 |
| --- | --- | --- |
| `design-system.json` | 索引文件（index） | `title` 即设计系统名称；每次改动**最后**写，写前当场重读 |
| `tokens.json` | tokens 本体 | 整份写入，≤512 KB |
| `README.md` 及其他 `*.md` | 品牌手册与扩展章节 | 根目录等（`components/` 与 `archived/` 外）其他 `*.md` 成为额外章节（最多 24 个），≤200 KB |
| `components/Cover/preview.html` | 品牌手册顶部封面 | 每个设计系统标配，最后写（见 `cover.md`） |
| `components/<Comp>/README.md` | 组件使用指南 | 第 1 句作为卡片摘要，随后写适用条件与注意事项，支持完整 Markdown 与站内相对链接；≤64 KB |
| `components/<Comp>/preview.html` | 组件实时预览 | 首行保留 `@dsCard` marker，展示代表性变体/尺寸/状态；≤256 KB |
| `components/bundle.js` | 组件打包脚本 | 单份 classic script，赋值 `window.<namespace> = {…}`，无 `import`/联网/字面 `</script`；≤6 MB |
| `components/bundle.css` | 组件样式表 | 在 `tokens.css` 之后加载；≤2 MB |
| `components/index.d.ts` | 类型即文档 | 详情页「属性」表与「试玩」面板由 `<Comp>Props` 及 JSDoc 推导；≤1.5 MB |
| `components/lib/*.js` | 打包的运行时依赖 | classic script，按 `libraries` 顺序在 `bundle.js` 前加载；每个 ≤2 MB |
| `fonts/<file>` | 字体二进制文件 | `woff2`/`woff`/`ttf`/`otf`（每个 ≤1 MB），须列在 `tokens.json` 的 `type.fonts[].file` |
| `assets/<Group>/<file>` | 品牌素材 | 图片（含 SVG）、视频、PDF 须通过 `design_system_import_asset` 上传并在 index 登记；文本文件（如素材组 `README.md`）普通写入；SVG 仅通过 `<img>` 展示 |
| `archived/<old path>` | 清理迁移归档 | 仅用于存放清理时挪开的旧文件（见 `craft.md`），仅在 Files 视图可见 |
| `api/…`、`tokens.css`、`manifest.json` | 编辑器生成物 | 平时不手写（仅迁移清理时首份 `tokens.css` 例外，见 `craft.md`） |

**路径与体积限制**：
- 上限：单个设计系统最多 1,008 个文件、256 MiB；单文件 ≤15 MiB；单次上传 ≤20 MiB（SVG ≤2 MiB）。
- 路径须为相对路径，不以 `/` 开头、不含 `..`；拒收点开头目录（`.git`/`.env`）、`node_modules`、工具链或 agent manifest（`package.json`、`tsconfig.json`、`CLAUDE.md`、`AGENTS.md` 等）；`components/<Comp>` 须为合法 ASCII JS 标识符。
- 绝不直接往 `<system>/_blobs/` 写入文件（由 `design_system_import_asset` 独占管理）。

---

## 2. `<system>/design-system.json` 索引规范

```json
{
  "v": 3,
  "layout": "files",
  "createdOnFiles": { "v": 1, "at": "2026-09-14T18:20:00Z" },
  "title": "Acme",
  "namespace": "Acme",
  "libraries": [
    { "name": "react", "version": "18" },
    { "name": "react-dom", "version": "18" }
  ],
  "sections": {},
  "groups": ["Logos", "Icons"],
  "assetGroups": {
    "Logos": { "name": "Logos", "tile": "l", "order": [], "files": {} }
  },
  "blobs": {},
  "docs": { "readme": "README.md", "sections": [] },
  "lastChange": {
    "by": "Designer",
    "at": "2026-09-14T18:20:00Z",
    "via": "MineDesign",
    "note": "Initial design system"
  }
}
```

### 关键字段与守则

- **Marker 检查**：合法索引须含 `createdOnFiles` 或 `convertedFrom`。缺少 marker 的文件会被编辑器以只读打开，遇此情况停下来向用户说明，不写入。
- **`namespace` 与 `libraries`**：`namespace` 为 `bundle.js` 挂载的全局名（`window.<namespace>`）；无组件 bundle 时 `libraries` 设为 `[]`。React 18 未自备在 `components/lib/` 时会按版本从 jsDelivr 加载；自备时两个文件同放或同不放（可参考 `demo.json`）。其他任何运行时库必须放在 `components/lib/` 并列出 `{"name","version","global","file"}`。
- **素材登记（`assetGroups` 与 `groups`）**：
  - `groups` 决定素材组排序（未列出的按名称排后）；每组 `tile`（`"l"` 到 `"xs"`）控制缩略图尺寸；`order` 决定组内素材排序。
  - 每条上传 record 写在 `assetGroups.<Group>.files.<key>`：`{"name", "blob": "<id>", "size", "type"}`，直接使用 `design_system_import_asset` 返回的 `record` 与 `indexPath`（`key` 将 `[A-Za-z0-9_./-]` 以外字节编码为 `~XX`）。
- **`lastChange`**：每次修改都更新：`by`（用户名称或 `"Agent"`）、`at`（当前 ISO-8601）、`via`（当前工具/来源；若发现已有 `via` 以 `"CI"` 开头，先提醒用户存在流水线覆盖风险再编辑）、`note`（简短改动说明）。
- **页面管理字段**：`sections`、`blobs`、`docs` 交由编辑器维护，新建时按上例留空，修改时原样保留。
- **迁移清理态**：若索引带 `"editing": "off"` 或未完成升级的 `source`，仅在用户明确要求清理迁移时处理——先向用户确认，整理路径与 `archived/` 并通过检查后，在最后一步移除 `editing` 和 `source`；普通修改原样保留两者。
- **索引写入铁律**：整轮修改只在**最后**写一次 `design-system.json`，且写前当场重读最新版本，仅更新本轮改动字段，避免覆盖用户刚在编辑器里做的重命名或素材上传。

---

## 3. `tokens.json` 结构与校验规则

```json
{
  "name": "Acme",
  "version": 1,
  "color": {
    "themes": [
      { "id": "light", "name": "Light" },
      { "id": "dark", "name": "Dark" }
    ],
    "tokens": [
      { "name": "surface-100", "value": { "light": "#fbf7f1", "dark": "#1d1a17" }, "usage": "Page background." },
      { "name": "ink", "value": { "light": "#2b2118", "dark": "#f3ece3" }, "usage": "Primary text on surface-100." }
    ]
  },
  "type": {
    "fonts": [{ "family": "Acme Sans", "file": "fonts/AcmeSans-Regular.woff2", "weight": "400" }],
    "families": { "sans": "\"Acme Sans\", system-ui, sans-serif" },
    "groups": [
      {
        "name": "Text",
        "family": "sans",
        "styles": [{ "name": "body", "fontSize": "15px", "lineHeight": "22px", "fontWeight": 400 }]
      }
    ]
  },
  "spacing": { "tokens": [{ "name": "space-4", "value": "16px", "usage": "Card padding." }] },
  "radius": { "tokens": [{ "name": "radius-md", "value": "8px", "usage": "Buttons and cards." }] }
}
```

### 容易导致值被丢弃的格式要点

- **必须用列表形状**：除 `type` 外，每个 family 都是 `{"tokens": [{"name", "value", "usage"}, ...]}`（`color` 另带 `themes`，`color.tokens` 为扁平列表）。DTCG/W3C 的嵌套键值映射（`{"color":{"brand":{"$value":"#f00"}}}`）会被编辑器视为空并在首次保存时丢失，写入前务必转换为列表。
- **命名规则**：匹配 `^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$`（不含空格与 `/`）。除 `type` 外的全部 family 共用同一个 `--name` 命名空间，重复名称会被丢弃。
- **颜色值**：允许 hex（`#rgb`/`#rgba`/`#rrggbb`/`#rrggbbaa`）、纯数字参数的 `rgb()`/`rgba()`/`hsl()`/`hsla()`/`oklch()`/`oklab()`/`lab()`/`lch()`/`color()`，或指向已存在颜色 token 的别名 `"{other-token}"`（不可循环或超过 16 层）。不接受颜色名（`red`/`transparent`/`currentColor`）、`var()`、`color-mix()`。
- **主题回退**：普通字符串值视作第一个 theme 的值；缺失的 theme 继承第一个 theme，因此主 theme 放第一位。所有 theme 均无合法值的 token 会被丢弃。
- **排版与长度**：
  - 长度：`px`|`rem`|`em`|`%`|`0` 或纯数字（px）；`lineHeight` 可用 `<10` 的无单位数字；`fontWeight` 为 `1–1000` 或 `"300 800"`；`fontStyle` 为 `normal`|`italic`；`opticalSize` 为数字。
  - `type.families` 值 ≤200 字符，不含函数与分号，引号成对；`type.fonts[].file` 为 `fonts/<file>` 相对路径（Google Fonts 等托管字体不在 `fonts` 列表声明文件，只写进 `type.families`）。
- **可选 family**：`shadow`（box-shadow 字符串，≤400 字符，支持分 theme，不用 `var()`/`url()`）及其他自定义 `{tokens:[…]}` 键（如 `opacity`、`zIndex`，最多 12 个，单值 CSS，不用 `var()`/`url()`；不含 `motion`）。
- **上限**：≤8 个 theme、≤600 个颜色、≤12 个文字组 / ≤80 个文字样式、其他每个 family ≤60 个 token；`note` ≤400、`usage` ≤1000、`sample` ≤200 字符。
- **编译出的 `tokens.css` 形状**：`:root, [data-theme="<first>"] { --<color>; --<shadow> }`、后续 `[data-theme="<id>"]` 覆盖块、`:root { --<space>; --<radius>; --<other>; --font-<key> }`、文字样式 `.style` 类及 `@font-face`。

---

## 4. 组件预览、属性与试玩约定

- **`components/<Comp>/preview.html`**：
  - 独立 HTML 文档，运行环境已预加载 `tokens.css`、`bundle.css`、`libraries`、`bundle.js`（`window.<namespace>`）和 `<html data-theme="<first>">`，只需写根元素与挂载脚本。
  - **第 1 行必须为 marker**：`<!-- @dsCard group="<分组名>" height=88 subtitle="<可选副标题>" -->`（`height` 范围 40–4000，默认 120；可选 `width`）。编辑器按 `group` 对组件目录分组；内部展示代表性变体、尺寸与状态。
  - 仅渲染当前单个组件；禁止 `<iframe>`/`<object>`/`<embed>`/`<portal>`；图片用相对路径（`../../<path>`）或上传后的 `/_blob/<id>`；外部脚本仅限可靠 CDN 与 Google Fonts，且 CDN URL 必须钉死确切版本号（如 `d3@7.9.0`，不用 `@latest` 或范围版本，选用已稳定发布至少两周的版本）。
- **`components/index.d.ts`（驱动属性表与交互试玩）**：
  - 详情页的「属性」表和交互「试玩」面板由 `<Comp>Props` 自动推导。
  - 为公开 prop 写简短 JSDoc 与 `@default`（如 `/** 按钮视觉层级 @default 'secondary' */`）。
  - 仅包含明确联合/布尔/数字/字符串 props 的组件会自动开启交互试玩；含必填复杂对象/数组、`ReactNode` 插槽或受控弹窗的组件自动隐藏试玩，仅展示变体与属性表。
- **`components/<Comp>/README.md`**：
  - 第 1 句作为卡片摘要，随后写清适用场景（何时用 / 何时不用）、调用方需提供的容器或数据以及注意事项。
- **bundle 头部声明**：`components/bundle.js` 第 1 行可加 `/* @ds-bundle: {"format":4,"namespace":"…","components":[{"name":"…"}]} */` 显式声明命名空间与组件顺序。
