# 可调动效：`$motion`

画板里有一段值得设计师调时间和曲线的动效时，读这一页。没声明的动画（画板里普通的 CSS `transition`、`@keyframes`）照常可用，只是不会出现在 Tweaks 里。

## 什么时候声明

`$motion` 和其他 tweak 一样是调节杆，不是动画清单。

- **声明**：页面或界面的主动效（进场编排、关键操作的反馈、加载状态），以及用户点名要调的动效。
- **不声明**：hover 颜色变化、焦点环这类细小的状态过渡，用普通 CSS。
- 用户说“把 X 的动效做成可调的”或“我想自己调这个动画”时，把它改写成 `$motion` 声明，同时删掉对应的 CSS 动画，不能两套并存。

## 写在哪里

- **声明**：写在 `data-props` 里，用保留键 `$motion`，与 `$preview` 并列。值是动效组的列表。
- **作用的元素**：在 markup 里给元素加 `data-motion="<动效 id>"`。
  - 多个元素可以共用一个 id，它们一起动。
  - 一个元素可以写多个 id，用空格分开。
- **触发元素**：点击、悬停、按住类的组，要给触发它的元素加 `data-motion-trigger="<组 id>"`。

## 示例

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

## 动效组

| 字段 | 取值 |
| --- | --- |
| `id` | 以字母开头，只用字母、数字、`-`、`_`；在本画板内唯一 |
| `name` | 设计师能理解的场景名，如“进场”“发送验证码”“打开菜单”；不要写技术名 |
| `trigger` | 见下表；由你决定，设计师在面板里不能改 |
| `motions` | 至少一段；同一组的动效按各自的 `delay` 依次播放 |

| `trigger` | 何时播放 | 需要 |
| --- | --- | --- |
| `load` | 画板载入、元素出现时 | — |
| `view` | 元素滚动进入视口时（只播一次） | — |
| `click` | 点击触发元素时 | `data-motion-trigger` |
| `hover` | 指针移入触发元素时播放，移出时停止并回到原样 | `data-motion-trigger` |
| `press` | 按下触发元素时播放，松开时停止 | `data-motion-trigger` |
| `manual` | 脚本调用 `this.playMotion('<组 id>')` 时，例如异步操作完成后 | — |

点击后要先改 state 再播放时，在处理函数里调用 `this.playMotion(...)`，并用 `manual`。

## 一段动效

| 字段 | 取值 |
| --- | --- |
| `id` | 规则同组 id；在整块画板内唯一，与 `data-motion` 对应 |
| `name` | 描述这段动效，如“卡片入场” |
| `kind` | `"transition"`：从 `from` 的值过渡到元素在画板上的样子，播一次<br>`"loop"`：每个周期从画板上的样子变到 `to` 的值，如加载转圈 |
| `duration` | 毫秒，1–10000；循环类在面板里叫“周期” |
| `delay` | 毫秒，0–10000，默认 0 |
| `easing` | 预设：`linear`、`ease`、`ease-in`、`ease-out`、`ease-in-out`、`back-out`<br>贝塞尔：`{"bezier": [x1, y1, x2, y2]}`，x1 和 x2 在 0–1 之间<br>弹簧：`{"spring": 弹性}`，弹性 0–0.9，时长沿用 `duration`<br>默认：过渡类 `ease-out`，循环类 `linear` |
| `from` | 只用于过渡类：起始值，至少一个效果 |
| `to` | 只用于循环类：每个周期变到的值，至少一个效果 |
| `repeat` | 只用于循环类：`"infinite"`（默认，无限循环）、`"alternate"`（往返循环）或 1–100 的整数（重复 N 次） |
| `edited` | 设计师的修改，由编辑器写入，见下文 |

效果属性只有 6 个，值按 CSS 习惯写。只写真正变化的属性，面板默认只显示这些。

| 效果 | 取值 | 含义 |
| --- | --- | --- |
| `opacity` | 0–1 | 透明度 |
| `x`、`y` | px，-2000 到 2000 | 位移 |
| `scale` | 0–5，1 为原大小 | 缩放 |
| `rotate` | deg，-3600 到 3600 | 旋转 |
| `blur` | px，0–100 | 模糊 |

位移、缩放和旋转用 CSS 的独立属性 `translate`、`scale`、`rotate` 播放，会和元素自己的 `transform` 叠加。因此元素原有的 `transform` 不需要为动效改写。

## 设计师的修改：`edited`

- 设计师在 Tweaks 里修改时，编辑器只把改过的字段写进这段动效的 `edited`，例如 `{"delay": 200}`。`from` / `to` 写入时整体替换。
- 你写的其余字段就是“恢复默认”时回到的值。
- 改动效时保留 `edited`，不要删除，也不要合并进你的值。除非用户明确要求采用设计师的值作为新默认：这时把 `edited` 的字段写进对应字段，再删掉 `edited`。
- 不要自己写 `edited`。

## 减少动态效果

运行时自动处理：系统开启“减少动态效果”时，动效不播放，元素直接显示画板上的样子。不需要你另写 `prefers-reduced-motion` 规则。

## 检查

design_check 会报告以下问题：

- 字段缺失、类型或范围不对。
- id 重复。
- 过渡类用了 `to` 或 `repeat`，循环类用了 `from`。
- `edited` 里有不可调的字段。
- 动效没有对应的 `data-motion` 元素，或 `data-motion` 引用了未声明的 id。
- 点击、悬停、按住类的组缺少 `data-motion-trigger`，或 `data-motion-trigger` 指向的组不是这三类。

`data-motion` 也可以用 `{{ }}` 绑定，例如在 `<sc-for>` 里。这时检查不再报告“动效缺少元素”。
