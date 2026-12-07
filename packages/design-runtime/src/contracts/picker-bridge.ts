/** picker 桥接层与预览帧之间的消息负载：预览回报属于外部数据，桥接层逐字段校验后才交出这里的形状。 */
import type { Rectangle } from "./geometry";

/** 拖拽或绘制时按住的修饰键。 */
export interface PickerDragModifiers {
  alt?: boolean;
  ctrl?: boolean;
  meta?: boolean;
  shift?: boolean;
}

/** 一次手势的起点：kind 决定序列化时带 dir、corner 还是 which。 */
export interface PickerGestureSource {
  phase: "start" | "move" | "end";
  kind: string;
  x?: number;
  y?: number;
  shift?: boolean;
  commit?: boolean;
  dir?: string;
  corner?: string | number;
  which?: number;
}

/** 评论矩形查询：page 取页面矩形，verify 顺带核对元素是否仍在。 */
export interface PickerRectQuery {
  page?: boolean;
  path?: string | null;
  tid?: number | null;
  fp?: unknown;
  verify?: boolean;
}

/** 规整后的评论锚点：元素（或画板页面）在画板内的位置。 */
export interface PickerCommentAnchor {
  path: string | null;
  tid: number | null;
  fp: string | null;
  rect: Rectangle;
  fx: number;
  fy: number;
  tag: string | null;
  text: string | null;
  page: Rectangle | null;
}

/** 区域评论覆盖到的一个元素。 */
export interface PickerCoveredElement {
  tid: number;
  tag: string;
  rect: Rectangle;
}

/** 区域内的元素：最小包住区域的元素，以及区域覆盖到的元素。 */
export interface PickerCoverage {
  enclosing: PickerCommentAnchor | null;
  covered: PickerCoveredElement[];
  total: number;
}

/** 只管模板序号的元素引用。 */
export interface PickerTemplateRef {
  tid: number;
  tag: string;
}

/** 已校验但矩形可能缺失的元素引用（pickAt 允许元素量不到矩形）。 */
export interface PickerElementTarget extends PickerTemplateRef {
  rect: Rectangle | null;
}

/** 带矩形的元素引用。 */
export interface PickerTextTarget extends PickerTemplateRef {
  rect: Rectangle;
}

/** 按位置拾取命中的元素。 */
export interface PickerHit extends PickerTextTarget {
  root: boolean;
  page: boolean;
  text: PickerTextTarget | null;
}

/** 拾取到空白舞台。 */
export interface PickerEmptyHit {
  empty: true;
}

export type PickerPickResult = PickerHit | PickerEmptyHit;

/** 拖放计划条目：桥接层只转交校验过的字段。 */
export interface PickerDropItem {
  tid: number;
  tag: string;
  w: number;
  h: number;
  dx: number;
  dy: number;
}

/** finishEdit 的回报：正在编辑的元素与是否为外部模板；字段都可能缺失。 */
export interface PickerEditResult {
  tid?: number;
  foreign?: unknown;
}

/** moveEnd 的回报：plan 是落点计划，原始结构由调用方解析。 */
export interface PickerMoveEndResult {
  plan?: unknown;
}

/** 预览 inspect 的结果；元素不存在时 missing 为 true。 */
export interface PickerInspection {
  tag: string;
  instances: number;
  computed: Record<string, string>;
  parent: { display: string; flexDirection: string } | null;
  rendered: boolean;
  missing?: boolean;
  ground?: { behind: unknown; ink: unknown };
  pose?: unknown;
}

/** inspect 的附加开关。 */
export interface PickerInspectFlags {
  srgb?: boolean;
  unpinned?: boolean;
  ground?: boolean;
  pose?: boolean;
  afterPaint?: boolean;
}

/** 预览回报的矩形原始值：逐项校验后才成为 Rectangle。 */
export interface PickerRawRect {
  x?: unknown;
  y?: unknown;
  w?: unknown;
  h?: unknown;
}

/** 预览回报的元素原始值。 */
export interface PickerRawElement {
  tid?: unknown;
  tag?: unknown;
  rect?: PickerRawRect | null;
}

/** pickAt 回报的原始拾取结果。 */
export interface PickerRawPick extends PickerRawElement {
  empty?: unknown;
  text?: PickerRawElement | null;
  root?: unknown;
  page?: unknown;
}

/** 预览回报的评论锚点原始值。 */
export interface PickerRawAnchor {
  path?: unknown;
  tid?: unknown;
  fp?: unknown;
  rect?: unknown;
  fx?: unknown;
  fy?: unknown;
  tag?: unknown;
  text?: unknown;
  page?: unknown;
}

/** commentIn 回报的原始区域结果。 */
export interface PickerRawCoverage {
  enclosing?: unknown;
  covered?: unknown;
  total?: unknown;
}

/** peerRects 回报的原始条目：i 是模板序号在请求数组里的下标。 */
export interface PickerRawPeerRect extends PickerRawRect {
  i?: unknown;
}
