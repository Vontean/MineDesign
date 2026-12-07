/** 组合、解组与拖动元素时共享的数据形状；只含类型，避免运行期依赖。 */
import type { SelectionModel } from "../editor/selection/selection-model";

/** 从 computed style 推断出的渲染约束。 */
export interface GroupLayoutConstraints {
  /** 捕获脚本只写入这些布尔约束。 */
  [key: string]: boolean;
  widthAuto: boolean;
  heightAuto: boolean;
  widthPercent: boolean;
  heightPercent: boolean;
  left: boolean;
  right: boolean;
  top: boolean;
  bottom: boolean;
  marginAuto: boolean;
}

/** 组合前在预览帧里捕获的单个元素布局。 */
export interface GroupLayoutCapture {
  left: number;
  top: number;
  width: number;
  height: number;
  marginLeft: number;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  cssWidth: number;
  cssHeight: number;
  position: "absolute" | "fixed" | "flow";
  pinWidth: number;
  pinHeight: number;
  freeze: Record<string, unknown> | null;
  changed: string[];
  carry: Record<string, string>;
  lostPosition: boolean;
  lostWidth: boolean;
  lostHeight: boolean;
  lostBoxSizing: "" | "border-box" | "content-box";
  rendered: GroupLayoutConstraints | null;
  transformed: boolean;
  sameSpace: boolean;
  zIndex: number;
  localZ: boolean;
  liftable: boolean;
  positioned: boolean;
  wraps: boolean;
  opaque: boolean;
}

/** 解组后写回元素的矩形参数；宽度或高度为 null 表示沿用布局里的 CSS 尺寸。 */
export interface UngroupedElementRect {
  left: number;
  top: number;
  zeroMargins: boolean;
  width: number | null;
  height: number | null;
  autoWidth: boolean;
}

/** 冻结样式缓存：同一个手势键下按 tid 记住第一次读到的内联样式。 */
export interface FrozenStyleStore {
  key: string;
  styles: Map<number, string>;
  clear(): void;
  capture(key: string, tid: number, readStyle: () => string): void;
  baselineFor(key: string, tid: number): string | undefined;
  tids(key: string): number[];
  forget(key: string): void;
}

/** 捕获脚本用到的度量函数；实现来自预览帧的运行时脚本。 */
export interface GroupCaptureMetrics {
  capture(
    element: Element,
    style: CSSStyleDeclaration,
    properties: readonly string[] | null,
  ): Record<string, string> | null;
  width(style: CSSStyleDeclaration): number;
  height(element: Element, style: CSSStyleDeclaration): number;
}

/** 移动计划里跟随元素与同组元素的成员。 */
export interface ElementMoveMember {
  tid: number;
  freezeStyle?: Record<string, unknown> | null;
  absStyles?: Record<string, string>;
  fixed?: boolean;
}

/** 一次元素移动请求；字段随拖动来源不同而缺省。 */
export interface ElementMove {
  tid: number;
  targetTid?: number | null;
  position?: string;
  alt?: boolean;
  absolute?: boolean;
  breakout?: boolean;
  fixed?: boolean;
  absStyles?: Record<string, string>;
  parentNeedsPositioning?: boolean;
  previewPositioned?: Set<number>;
  flatten?: Record<string, unknown> | null;
  followers?: ElementMoveMember[];
  group?: ElementMoveMember[];
  block?: number[] | null;
  previewBlock?: boolean;
  clearPositioning?: boolean;
  freezeStyle?: Record<string, unknown> | null;
}

/**
 * 布局、解组与拖动会读写到的编辑模型能力。
 * position 允许 undefined：拖动计划可能没有落点位置，模型按未知位置处理，与传入前一致。
 */
export interface LayoutModel extends SelectionModel {
  wrapElements(tids: number[], wrapperHtml: string): Element | null;
  unwrapElement(tid: number): Element[] | null;
  hasAuthoredStyle(tid: number, property: string): boolean;
  attribute(tid: number, name: string): string | null;
  setInnerHtml(tid: number, html: string): boolean;
  setAttribute(tid: number, name: string, value: string | null | undefined): boolean;
  setInlineStyleAttr(tid: number, style: string): boolean;
  setText(tid: number, text: string): boolean;
  inlineStyleAttr(tid: number): string;
  ensureWebfontLink(fontFamily: string): boolean;
  insertHtml(html: string, targetTid: number | null, position: string): Element[] | null;
  removeElement(tid: number): boolean;
  targetParentLocked(tid: number | null | undefined, position: string | undefined): boolean;
  duplicateElement(tid: number): Element | null;
  restamp(): void;
  moveRelative(tid: number, referenceTid: number | null | undefined, position: string | undefined): boolean;
  moveBlockRelative(tids: number[], referenceTid: number | null | undefined, position: string | undefined): boolean;
  isBlockInPlace(tids: number[], referenceTid: number | null | undefined, position: string | undefined): boolean;
  isInPlace(tid: number, referenceTid: number | null | undefined, position: string | undefined): boolean;
  canMoveBlockRelative(tids: number[], referenceTid: number | null | undefined, position: string | undefined): boolean;
  canMoveRelative(tid: number, referenceTid: number | null | undefined, position: string | undefined): boolean;
}

/** 能读写设计稿元素的宿主，move-elements 只用到它的模型。 */
export interface ElementMoveHost {
  model: LayoutModel;
}

/** 移动后需要把文字样式固定到新父级的元素。 */
export interface ElementMovePin {
  tid: number;
  el: Element;
  pinned: Map<string, string>;
  freeze: Record<string, unknown> | null | undefined;
}

/** moveModelElement 的返回值。 */
export interface ElementMoveResult {
  newTid: number;
  movingEl: Element | null;
  groupTids: number[];
  reparented: boolean;
  pins: ElementMovePin[];
  kind: "duplicate-drag" | "breakout-drag" | "move-drag";
}
