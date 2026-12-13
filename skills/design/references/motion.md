# 动效工艺与可调动效协议（`$motion`）

当画板需要设计转场与主动效、声明可供设计师微调的 `$motion` 参数，或用户反馈某段动效“感觉不对”时阅读本页。未声明的细小过渡（普通 CSS `transition`、`@keyframes`）照常可用，不会出现在 Tweaks 面板中。

---

## 1. 动效工艺：气质、时长与编排

动效必须服从产品整体气质，不靠一套默认参数走天下。

### 气质档位、时长标尺与总预算
- **按产品气质选曲线与节奏**：
  - 专业工具 / 金融 / 医疗（克制精确）：干脆利落，首选 `ease-out` 或低弹性 `spring: 0.1–0.2`，少过冲；
  - 电商 / 消费级工具（轻快响应）：响应敏捷，中等 `ease-out` / `spring: 0.25–0.35`；
  - 社交 / 游戏 / 品牌展示（活泼有表现力）：允许更大弹性 `spring: 0.4–0.6` 或 `back-out` 强调反馈。
- **按元素尺度定参考时长**：按钮按压/微反馈 `100–150ms`；Tooltip/下拉 `150–200ms`；面板/抽屉 `220–300ms`；模态框/页面切换 `280–400ms`。
- **编排（Choreography）总预算**：一组连续编排的**总耗时尽量不超过 700ms**，避免让用户等动画演完才能操作。

### 常见转场与编排模式
按界面空间与信息关系选用，不一律硬套错峰淡入：

| 编排模式 | 机制与节奏 | 适用场景 | MineDesign 实现注意 |
| --- | --- | --- | --- |
| **错峰进场（Stagger）** | 同级列表或卡片按顺序错开 `40–80ms` 依次入场，上限 5–6 项 | 首屏载入、卡片流出现 | 直接用 `$motion` 组内不同 `delay` 编排 |
| **共享轴（Shared Axis）** | 退场与进场沿同一轴线同步位移并淡入淡出（X 左右 / Y 上下 / Z 前后缩放） | 有明确顺序或层级的切换：X 引导页/多步表单/顶部 Tab；Y 垂直面板；Z 文件夹/层级钻取 | 直接用 `$motion` 的 `x`/`y`/`scale` + `opacity` |
| **交叉淡变（Fade Through）** | 旧元素先快退（可微缩），新元素后淡入（微放大如 `scale: 0.92 → 1`），无位移重叠 | 彼此独立、无空间先后的切换（如底部一级 Tab，避免误导空间心理模型） | 直接用 `$motion` 的 `opacity` + `scale` 错开 `delay` |
| **非对称退进（Asymmetric Exit & Enter）** | 退场比进场更快更克制（如退场 `150ms` `ease-in` 先让出空间，进场 `250–300ms` `ease-out`） | 抽屉切换、弹窗替换、筛选结果刷新，防新旧元素“撞车” | 直接用 `$motion` 分别设不同 `duration`/`easing`/`delay` |
| **容器变换（Container Transform）** | 触发容器（卡片、FAB、搜索按钮）通过尺寸、圆角与位置连续形变展开为目标界面，内容淡出淡入 | 强父子归属感跳转：列表卡→详情页、缩略图→全屏、图标→完整搜索栏 | `$motion` 仅支持位移/缩放/旋转/透明/模糊，不含宽高圆角；须在同画板内用 `DCLogic` 状态 + CSS 过渡做容器形变，内部内容淡入可配 `$motion` |
| **视觉锚点延续（Shared Element）** | 页面大幅重构时选 1 个核心锚点（主图、头像、封面）持续驻屏飞跃缩放至新位，其余淡入淡出 | 信息架构变化大但关注对象不变（迷你播放条→全屏播放页、头像→个人主页） | 同画板内保持锚点为同一节点并用 `DCLogic` + CSS 过渡位移缩放，其余区块淡变 |

### “感觉不对”体感翻译表
用户用体感词反馈时，直接映射为可调参数：

| 用户反馈 | 典型根因 | 优先调整方向 |
| --- | --- | --- |
| “太慢 / 拖沓 / 黏” | `duration` 或 `delay` 偏长 | 时长缩短 30%–50%，压紧交错延迟 |
| “太机械 / 僵硬” | 使用了 `linear` 或生硬曲线 | 改为 `ease-out` 或温和 `{"spring": 0.25}` |
| “太廉价 / 散乱” | 所有元素同步同一时长 | 拉开主次节奏，补 `40–80ms` 层级 stagger |
| “太晃 / 冲过头” | 弹簧过冲太强 | 降低 `spring` 弹性值或改用 `ease-out` |
| “卡顿 / 掉帧” | 动画触发了重排属性 | 仅用 GPU 友好属性（`opacity`、`x`/`y`、`scale`、`rotate`） |

---

## 2. 声明范围、挂载方式与示例

`$motion` 和其他 tweak 一样是调节杆，不是全量动画清单：

- **需要声明**：页面或界面的主动效（进场编排、关键操作反馈、加载状态），以及用户点名要调的动效。
- **保持普通 CSS**：hover 颜色变化、焦点环等细小状态过渡。
- **改写时不并存**：用户要求“把 X 的动效做成可调”时，改写为 `$motion` 并**删除对应的 CSS 动画**。

### 挂载位置
- **声明位置**：写在 `data-props` 的保留键 `$motion` 中（与 `$preview` 并列），值为动效组数组。
- **目标元素**：在 markup 中加 `data-motion="<动效 id>"`（多个元素可共用同一 id 同步播放；单元素可用空格绑定多个 id）。
- **触发元素**：`click` / `hover` / `press` 类型的组，须给触发元素加 `data-motion-trigger="<组 id>"`。

### 完整示例

```html
<x-dc>
<div style="padding: 24px; display: flex; flex-direction: column; gap: 16px">
  <h1 data-motion="titleIn" style="margin: 0">欢迎回来</h1>
  <div data-motion="cardIn" style="padding: 16px; border-radius: 12px; background: #f4f6fb">…</div>
  <button data-motion-trigger="sendCode" style="…">
    <span data-motion="spin" style="…"></span>发送验证码
  </button>
  <div data-motion="toastIn" style="…">验证码已发送</div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{
  "$preview": {"width": 390, "height": 844},
  "$motion": [
    {"id": "enter", "name": "进场", "trigger": "load", "motions": [
      {"id": "titleIn", "name": "标题淡入", "kind": "transition", "duration": 400, "easing": "ease-out", "from": {"opacity": 0, "y": 8}},
      {"id": "cardIn", "name": "卡片入场", "kind": "transition", "duration": 600, "delay": 120, "easing": {"spring": 0.3}, "from": {"y": 24, "blur": 4}}
    ]},
    {"id": "sendCode", "name": "发送验证码", "trigger": "click", "motions": [
      {"id": "spin", "name": "加载转圈", "kind": "loop", "duration": 800, "easing": "linear", "repeat": "infinite", "to": {"rotate": 360}},
      {"id": "toastIn", "name": "提示弹出", "kind": "transition", "duration": 450, "delay": 900, "easing": {"bezier": [0.42, 0, 0.58, 1]}, "from": {"y": 40, "opacity": 0}}
    ]}
  ]
}'>
class Component extends DCLogic { renderVals() { return {}; } }
</script>
```

---

## 3. `$motion` 数据协议

### 动效组（Group）

| 字段 | 取值 |
| --- | --- |
| `id` | 以字母开头，仅含字母、数字、`-`、`_`；本画板内唯一 |
| `name` | 设计师能理解的场景名（如“进场”“发送验证码”“打开菜单”），不用技术名 |
| `trigger` | 触发时机（见下表）；由 Agent 设定，设计师在面板中不可改 |
| `motions` | 至少 1 段；同组动效按各自 `delay` 依次播放 |

| `trigger` | 触发时机 | 附加要求 |
| --- | --- | --- |
| `load` | 画板载入、元素出现时 | — |
| `view` | 元素滚动进入视口时（只播一次） | — |
| `click` | 点击触发元素时 | 须标 `data-motion-trigger` |
| `hover` | 指针移入播放，移出停止并复原 | 须标 `data-motion-trigger` |
| `press` | 按下播放，松开停止 | 须标 `data-motion-trigger` |
| `manual` | 脚本调用 `this.playMotion('<组 id>')`（如异步完成后，或点击后需先改 state 再播放） | — |

### 单段动效（Motion Item）

| 字段 | 取值 |
| --- | --- |
| `id` | 规则同组 `id`；整块画板内唯一，对应 `data-motion` |
| `name` | 简明描述（如“卡片入场”） |
| `kind` | `"transition"`（从 `from` 过渡到画板原样，播一次）或 `"loop"`（每周期从画板原样变到 `to`，如加载转圈） |
| `duration` | 毫秒，`1–10000`（循环类在面板中显示为“周期”） |
| `delay` | 毫秒，`0–10000`，默认 `0` |
| `easing` | 预设：`linear`、`ease`、`ease-in`、`ease-out`、`ease-in-out`、`back-out`<br>贝塞尔：`{"bezier": [x1, y1, x2, y2]}`（`x1`、`x2` ∈ `0–1`）<br>弹簧：`{"spring": 弹性}`（`0–0.9`，时长沿用 `duration`）<br>默认：过渡类 `ease-out`，循环类 `linear` |
| `from` | 仅用于 `"transition"`：起始效果对象，至少 1 个效果属性 |
| `to` | 仅用于 `"loop"`：周期目标效果对象，至少 1 个效果属性 |
| `repeat` | 仅用于 `"loop"`：`"infinite"`（默认）、`"alternate"`（往返）或 `1–100` 整数 |
| `edited` | 设计师修改记录，由编辑器写入（见第 4 节） |

### 可用效果属性（共 6 个，只写真正变化的属性）

| 效果 | 取值范围 | 含义 |
| --- | --- | --- |
| `opacity` | `0–1` | 透明度 |
| `x`、`y` | px，`-2000` 到 `2000` | 位移 |
| `scale` | `0–5`（`1` 为原大小） | 缩放 |
| `rotate` | deg，`-3600` 到 `3600` | 旋转 |
| `blur` | px，`0–100` | 模糊 |

位移、缩放与旋转使用独立 CSS 属性 `translate`、`scale`、`rotate` 播放，会与元素原有的 `transform` 自动叠加，无需为动效改写元素原有 `transform`。

---

## 4. 保护设计师修改（`edited`）与减少动态效果

- **`edited` 保护规则**：
  - 设计师在 Tweaks 中调参时，编辑器仅把修改过的字段写入该段动效的 `edited`（如 `{"delay": 200}`；`from`/`to` 写入时整体替换），Agent 原本写的字段则作为“恢复默认”基准保留。
  - **绝不自己写入 `edited`**；修改动效时保留已有 `edited`，不删除也不擅自合并。
  - 仅当用户明确要求“把我的调整设为新默认”时，将 `edited` 字段合并进主字段并删除 `edited`。
- **减少动态效果（`prefers-reduced-motion`）**：运行时已自动处理——系统开启“减少动态效果”时动效不播放、元素直接呈现画板原样，无需额外手写媒体查询。

---

## 5. `design_check` 校验清单

`design_check` 会自动拦截以下 `$motion` 问题：

1. 字段缺失、类型不对或超出取值范围；
2. 组 `id` 或动效 `id` 重复；
3. `"transition"` 误用了 `to` 或 `repeat`，或 `"loop"` 误用了 `from`；
4. `edited` 包含不可调字段；
5. 声明的动效找不到对应的 `data-motion` 元素，或 `data-motion` 引用了未声明的 `id`（注：`data-motion` 用 `{{ }}` 绑定如 `<sc-for>` 内时，不报缺少元素）；
6. `click` / `hover` / `press` 组缺少 `data-motion-trigger`，或 `data-motion-trigger` 指向了非这三类的组。
