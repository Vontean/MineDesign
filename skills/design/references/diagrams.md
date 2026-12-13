# 图示规范：流程图、架构图、泳道图、时序图与时间线

**核心原则：用分开的独立元素搭建图示，不把整张图画成单个 `<svg>`。**

编辑器会把单个 `<svg>` 当作一整块来选中和拖动，合并成一张大 SVG 后，设计师无法单独移动节点或修改文字（普通网页把图示放进 `<figure>` 内联 `<svg>` 的习惯不适用于 MineDesign 设计稿）。

- **适合单个 `<svg>` 的场景**：不需要拆开拖动改字的部件——图标、logo、插画、数据图表的绘图区（但可编辑标签与 callout 仍须作为独立元素叠在上方）。
- **单行步骤条**：页面里横向排列、仅用 chevron 连接的步骤，继续使用常规 `flex` 行。

---

## 1. 宿主容器与叠放顺序

图示是设计稿里**唯一不使用 `flex`/`grid`** 的布局例外（箭头坐标依赖卡片的绝对 px 位置）。

- **统一容器**：所有元素放在**一个**带 `position: relative` 和明确 px `width`/`height` 的 `<div>` 内；内部每个元素均用行内 `position: absolute; left; top`（整数 px）定位。
- **占满画板时**：该宿主容器就是画板根元素，标题也作为独立定位元素；所有元素距根边缘向内留 `64px`（`padding` 不会偏移绝对定位子元素）。
- **字面静态 markup**：每个节点直接写成字面 HTML，不用 `<sc-for>` 或 `{{hole}}` 生成 `left`/`top`（否则选中与拖动会联动全部副本）。
- **源码顺序 = 绘制与点击顺序**（后写者盖住先写者，接收点击）：
  1. 背景带（泳道、分区底色）
  2. 所有箭头与连线
  3. 卡片节点
  4. 标题与箭头标签

---

## 2. 各类元素写法

### 卡片节点
- 结构：单个 `<div>`，行内显式写 `width`、`height` 与 `box-sizing: border-box`（外框尺寸直接参与箭头公式计算）。
- 内部标签：仅放纯文本与行内标签（`<b>`、`<span>`、`<br>`），**不嵌套子 `<div>`**，确保单击选中整卡、拖动时图文同步移动。
- 多段/富文本标签：卡片本身为 `flex` 盒子，含行内标签的文字须包进**一个** `<span>`（否则各段会并排断开并丢掉空格）；带图标时图标放该 `<span>` 之前，卡片设 `gap: 8px`（文字可单选，拖卡片抓图标或 padding）。
- 尺寸估算：同类卡片按换行后最长的标签统一取偶数尺寸——`16px` 字号下普通字符约 `9px`、大写字母约 `11px`、每行 `24px`，再加内边距。放不下时**扩大画板**，不缩小字号。

### 判断菱形
- 宽高均约为其标签尺寸的两倍，使用 `clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%)` 加背景填充色。
- **不加边框**（会被 `clip-path` 裁掉），也**不用旋转正方形**；其四个顶点恰好落在卡片四条边的中点。

### 箭头与普通直线
- **一段直线 = 一个独立 `<svg>`**：完整沿用文末示例的属性结构（与编辑器 Arrow 工具生成结构一致，支持单独选中、拖动和两端手柄）。
- **框与路径**：`<svg>` 覆盖从箭尾到箭尖的整段；`<path>` 在距离箭尖 `2 × stroke-width` 处停止（位于箭头头部下方）。
- **样式与 Safari 兼容**：颜色、线宽与虚线写在 `<svg>` 的 `style` 中（`stroke`、`stroke-width`、`stroke-dasharray: 6 6`）；箭头头部自动沿用颜色与线宽且不为虚线；为兼容 Safari，在头部 `<path>` 上同时写 `fill` 属性和 `style` 的首个 `fill`。
- **尊重编辑器修改**：属性面板可能将用户改动写成 `<path>` 上的 `stroke`/`stroke-width` 属性（优先级高于 `<svg>` 样式），修改时以 `<path>` 属性为准；调整线宽后同步微调实心头部端点，保持箭尖位置不变。
- **独立 `<defs>` 编号**：每个箭头自带 `<defs>`，其 `<marker id>` 在当前文件内唯一递增（`dc-arrow-head-filled-1`、`-2`…），确保隐藏或删除某箭头不影响其他箭头；用户已修改的 `none`/`open`/`filled` 端头保持原样。
- **普通直线**：使用同款 `<svg>`，去掉 `<defs>` 与 `marker-end`。

### 折线、分支与背景带
- **折线箭头**：拆成首尾精准相接的多段直线 `<svg>`，仅最后一段带箭头头部（不用多点折线或曲线 path，避免被当成单框整体拉伸）。
- **一对多 / 多对一**：父节点引线到间隙中点 → 画一条横跨首子节点中心 `x` 至末子节点中心 `x` 的横线 → 分别引箭头进入各子节点（组织架构图用普通直线落到边上）；多对一为其镜像。
- **箭头标签（如 `"yes"`、`"retry"`）**：独立小 `<div>`，`font-size: 13px; line-height: 16px`，与所有线段和卡片均保持 `≥8px` 间距；`"yes"`/`"no"` 靠近所属判断节点一端。
  - 横线（坐标 `y`）上方：`top = y − 28`；下方：`top = y + 12`。
  - 竖线（坐标 `x`）右侧：`left = x + 12`，`top = 线段中点 − 8`。
  - 宽度紧贴文字（每字符约 `8px`），`text-align: center`，`left = 间隙中点 − width / 2`，防止过宽抢占点击。
- **泳道 / 背景带 / 生命线**：背景带用空 `<div>` 最先写，名称作为角落独立标签（与线和卡片留间距）；生命线与时间线轨道用普通直线。

---

## 3. 网格排布与箭头几何公式

写代码前，先按整数 px 在网格上定出每张卡片的 `left`、`top`、`width`、`height`：

- **对齐与间距**：同行卡片共用中心 `y`，同列卡片共用中心 `x`；卡片间隙 `≥48px`（间隙走线时 `≥96px`，间隙放标签时 `≥ 标签宽 + 16px`）。
- **起止锚点**：箭头从源卡片某边中点出发，箭尖停在目标卡片对应边中点外 `1px` 处（右边中点 `(left + width, top + height / 2)`，底边中点 `(left + width / 2, top + height)`）。
- **避让与绕行**：优先让每条箭头独享一条边；相邻卡片必须一去一回共用一边时，分置该边 `1/3` 与 `2/3` 处且保持相同 `y`（或 `x`）。回环无空隙穿过时，从空闲边绕卡片外 `48px` 空白带进入目标空闲边。所有线段横平竖直，不横穿卡片。

### 箭头 `<svg>` 尺寸与路径公式

每段 `<svg>` 厚度固定 `8px`（线居中），`width`/`height` 属性、`viewBox` 与 `style` 宽高三处数值严格一致。设 `(x, y)` 为线段的**左端**（水平）或**上端**（竖直），`n` 为线段长度，`h` 为头部缩进（带头部时 `h = 2 × stroke-width`，下例为 `4`；无头部时 `h = 0`）：

| 方向 | `<svg>` 定位与尺寸 | `<path d="...">` |
| --- | --- | --- |
| 水平向右 | `left: x; top: y − 4`，`width="n" height="8"` | `M 0 4 L (n − h) 4` |
| 水平向左 | `left: x; top: y − 4`，`width="n" height="8"` | `M n 4 L h 4` |
| 竖直向下 | `left: x − 4; top: y`，`width="8" height="n"` | `M 4 0 L 4 (n − h)` |
| 竖直向上 | `left: x − 4; top: y`，`width="8" height="n"` | `M 4 n L 4 h` |

- `1px` 间隙从箭尖端扣掉（因此指向左或上的箭头，其 `<svg>` 框从距目标卡片 `1px` 处开始）。
- **修改卡片须重算箭头**：箭头不会自动吸附跟随卡片；移动或调整卡片尺寸时同步重算所有相连箭头，布局时尽量减少不必要拐弯。

---

## 4. 完整示例

场景：一块画板根元素、两张卡片，在两卡相对边的 `1/3` 与 `2/3` 处一去一回两条箭头。
- 去程箭头：`(264, 160)` → 箭尖 `(423, 160)`（距右卡 `1px`），path 在箭尖前 `4px`（`155`）处停住。
- 回程箭头：指向左，`(424, 184)` → 箭尖 `(265, 184)`，框从箭尖 `x = 265` 起；标签位于下方，以间隙中点 `x = 344` 居中。

```html
<div style="position: relative; width: 688px; height: 276px">
<svg width="159" height="8" viewBox="0 0 159 8" preserveAspectRatio="none" style="position: absolute; left: 264px; top: 156px; width: 159px; height: 8px; overflow: visible; fill: none; stroke: #8a8378; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round"><defs><marker id="dc-arrow-head-filled-1" orient="auto" markerWidth="5" markerHeight="5" refX="2" refY="2" overflow="visible"><path d="M0 0 L4 2 L0 4 Z" fill="#8a8378" stroke="none" style="stroke: none; fill: #8a8378; fill: context-stroke"/></marker></defs><path d="M 0 4 L 155 4" marker-end="url(#dc-arrow-head-filled-1)"></path></svg>
<svg width="159" height="8" viewBox="0 0 159 8" preserveAspectRatio="none" style="position: absolute; left: 265px; top: 180px; width: 159px; height: 8px; overflow: visible; fill: none; stroke: #8a8378; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round"><defs><marker id="dc-arrow-head-filled-2" orient="auto" markerWidth="5" markerHeight="5" refX="2" refY="2" overflow="visible"><path d="M0 0 L4 2 L0 4 Z" fill="#8a8378" stroke="none" style="stroke: none; fill: #8a8378; fill: context-stroke"/></marker></defs><path d="M 159 4 L 4 4" marker-end="url(#dc-arrow-head-filled-2)"></path></svg>
<div style="position: absolute; left: 64px; top: 64px; font-size: 24px; font-weight: 600">Invoices</div>
<div style="position: absolute; left: 64px; top: 136px; width: 200px; height: 72px; box-sizing: border-box; padding: 8px; display: flex; align-items: center; justify-content: center; text-align: center; background: #ffffff; border: 1px solid #d6d2c4; border-radius: 10px">Draft the invoice</div>
<div style="position: absolute; left: 424px; top: 136px; width: 200px; height: 72px; box-sizing: border-box; padding: 8px; display: flex; align-items: center; justify-content: center; text-align: center; background: #ffffff; border: 1px solid #d6d2c4; border-radius: 10px"><span><b>Approve</b><br>Finance signs off</span></div>
<div style="position: absolute; left: 304px; top: 196px; width: 80px; text-align: center; font-size: 13px; line-height: 16px; color: #6b6a65">sent back</div>
</div>
```
