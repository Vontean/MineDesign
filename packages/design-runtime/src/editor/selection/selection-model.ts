/**
 * 选择、排序、微移与翻转操作读写画板元素时用到的编辑模型子集。
 * 编辑模型（editor/model/dc-editor-model.ts）满足这个形状；tid 是元素的模板序号。
 */
export interface SelectionModel {
  /** 元素不存在时返回 null。 */
  element(tid: number): Element | null;
  isLoopDriven(tid: number): boolean;
  isUneditable(tid: number): boolean;
  /** descendantTid 是否在 ancestorTid 之内（含自身）。 */
  isWithin(ancestorTid: number, descendantTid: number): boolean;
  /** 元素的 HTML（不含 tid 标记）；元素不存在时返回 null。 */
  subtreeHtml(tid: number): string | null;
  /** 顶层元素没有父级，返回 null。 */
  parentTid(tid: number): number | null;
  /** parentTid 传 null 表示顶层。 */
  childTids(parentTid: number | null): number[];
  tagName(tid: number): string | null;
  /** 是否出现在大纲里（排除 helmet、script 等）。 */
  isOutlineRow(tid: number): boolean;
  inlineStyleValue(tid: number, property: string): string;
  effectiveStyleValue(tid: number, property: string): string;
  classOnlyStyleAttr(tid: number): string;
  attributes(tid: number): Record<string, string | undefined>;
  setStyleProperty(tid: number, property: string, value: string | null): unknown;
  setAttribute(tid: number, name: string, value: string | null): unknown;
  /** 把元素移到参照元素的内部或前后；位置不合法时返回 false。 */
  moveRelative(tid: number, referenceTid: number | null, position: string): boolean;
}
