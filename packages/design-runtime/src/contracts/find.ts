import type { RefObject } from "react";
import type { Artboard, CanvasAnnotation, CanvasPage } from "./canvas";
import type { CanvasView, Rectangle } from "./geometry";

/** 查找栏状态；place 是当前匹配所在的页面与画板描述。 */
export interface FindStatus {
  query: string;
  total: number;
  current: number;
  capped: boolean;
  searching: boolean;
  place?: string;
}

/** 文本折叠方式，与 white-space 的取值对应。 */
export type FindWhitespaceCollapseMode = "keep-newlines" | "all" | "none";

/** 一段连续渲染文本及其节点索引。 */
export interface RenderedTextRun {
  text: string;
  nodes: Node[];
  nodeAt: number[];
  offsetAt: number[];
  collapses: boolean;
}

/** findRenderedTextRanges 的选项。 */
export interface FindRangeOptions {
  limit?: number;
  skip?: (element: Element) => boolean;
}

/** 查找结果；name/text 指画板标题与正文，note 指画布笔记。 */
export interface FindSourceBase {
  page: string;
  /** 只有笔记来源有 id；文本来源按原实现查询 undefined。 */
  id?: string;
  key: string;
  query: string;
  index: number;
  range: Range | StaticRange | null;
}
export interface FindNoteSource extends FindSourceBase {
  kind: "note";
  id: string;
}
export interface FindNameSource extends FindSourceBase {
  kind: "name";
  file: string;
}
export interface FindTextSource extends FindSourceBase {
  kind: "text";
  file: string;
}
export type FindSource = FindNoteSource | FindNameSource | FindTextSource;

/** 画布查找适配器，控制器只依赖这些入口。 */
export interface FindAdapter {
  search(query: string, signal: AbortSignal): Promise<FindSource[]>;
  reveal(source: FindSource, signal: AbortSignal): Promise<boolean>;
  paint(items: FindSource[], activeIndex: number): void;
  clear(): void;
  describe?(source: FindSource): string | undefined;
  subscribe?(listener: () => void): () => void;
}

/** 查找控制器对外暴露的入口。 */
export interface FindController {
  setQuery(query: string): void;
  step(amount: number): void;
  clear(): void;
  status(): FindStatus;
  subscribe(subscriber: (status: FindStatus) => void): () => void;
  dispose(): void;
}

/** useFindInPage 的输入。 */
export interface FindPageOptions {
  adapter: FindAdapter;
  enabled: boolean;
  isOurs?: (target: EventTarget | null) => boolean;
  ownsStepChord?: (event: KeyboardEvent) => boolean;
  viewMoves?: () => number;
  restoreFocus?: () => void;
  returnTo?: (element: Element | null) => (() => HTMLElement | null) | null;
}

/** useFindInPage 内部保存的最新状态。 */
export interface FindPageState extends FindPageOptions {
  isOpen: boolean;
}

/** 查找栏渲染所需的属性。 */
export interface FindBarProps {
  open: boolean;
  subscribe: (listener: (status: FindStatus) => void) => () => void;
  getStatus: () => FindStatus;
  fieldRef: RefObject<HTMLInputElement | null>;
  onQuery: (query: string) => void;
  onStep: (amount: number) => void;
  onClose: () => void;
  onMounted: (mounted: boolean) => void;
}

/** useFindInPage 返回的句柄。 */
export interface FindPageHandle {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  step: (amount: number) => void;
  /** 在目标（画板窗口）上挂查找快捷键；第二个参数判断当前是否由该页面在冒泡阶段处理按键。 */
  attach: (
    callbackFn: EventTarget,
    callbackOptions?: () => unknown,
    runGuarded?: (run: () => void, options?: unknown) => void,
  ) => () => void;
  bar: FindBarProps;
}

/** 镜头滑动的起止视图。 */
export interface FindCameraGlide {
  from: CanvasView;
  to: CanvasView;
}

/** 返回到画布、页面或适配后视图的判定输入。 */
export interface FindReturnToScopeState {
  crossPage: boolean;
  findShowed: CanvasView | null;
  glide: FindCameraGlide | null;
  now: CanvasView;
}

/** 查找导航来源追踪器。 */
export interface FindNavigationOrigin {
  showedPage(page: string, view: CanvasView): void;
  pageIs(page: string): void;
  pansFrom(now: CanvasView, glide: FindCameraGlide | null): void;
  opensWindow(
    page: string,
    crossPage: boolean,
    now: CanvasView,
    glide: FindCameraGlide | null,
  ): "page" | "canvas" | "fit";
}

/** 画布查找读取的标注；kind 在数据里可能是 title1 等更宽的取值。 */
export interface FindAnnotation {
  id: string;
  kind?: string;
  page?: string;
  text: string;
  x?: unknown;
  y?: unknown;
  w?: number;
  h?: number;
  maxH?: number;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fill?: string;
}

/** 排序时按矩形排列的画板或窗口文本条目。 */
export interface FindAnchor extends Rectangle {
  board?: Artboard;
  note?: FindAnnotation;
  file?: string;
  title?: string;
}

/** 画布查找读取的作品清单。 */
export interface FindCanvasManifest {
  artboards: Artboard[];
  pages?: CanvasPage[];
  annotations?: FindAnnotation[];
}

/** 画布查找依赖的宿主能力。 */
export interface FindCanvasEnvironment {
  manifest(): FindCanvasManifest;
  pageId(): string;
  windowFile(): string | null;
  showsTextMatchesOnCanvas(): boolean;
  scrollsItself(file: string | null): boolean;
  frame(file: string): HTMLIFrameElement | null;
  canvasRoot(): Element | null | undefined;
  storedText?(file: string): string[] | null;
  keepRunning(file: string | null): void;
  showPage(
    page: string,
    file?: string,
    options?: AbortSignal,
  ): boolean | Promise<boolean> | undefined;
  showInWindow(
    page: string,
    file: string,
    options?: AbortSignal,
  ): boolean | Promise<boolean> | undefined;
  editorOn?: (file: string) => boolean;
  panTo(bounds: Rectangle, isRestoring?: boolean): void;
  toCanvas(rect: Rectangle): Rectangle;
}

/** 画布查找适配器额外提供给键盘路由的入口。 */
export interface FindCanvasAdapter extends FindAdapter {
  changed(): void;
  frameBooted(fileKey: string): void;
  describe(source: FindSource): string | undefined;
}

/** 文本滚动还原需要记录的滚动容器状态。 */
export interface FindScrollEntry {
  from: [number, number];
  free: () => boolean;
  owed: boolean;
}

/** revealTextRange 的选项。 */
export interface FindRevealOptions {
  viewport?: boolean;
  within?: Element;
  fade?: number;
  card?: Element | null;
  onScroll?: (target: Element | Window) => void;
}

/** 元素内容区在视口里的位置与缩放。 */
export interface FindClientContentRect {
  left: number;
  top: number;
  w: number;
  h: number;
  sx: number;
  sy: number;
}
