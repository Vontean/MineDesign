/** Worker 运行期的内部数据形状；只含类型，避免运行期依赖。 */
import type { HandleRow } from "../worker/protocol";

/** 运行期使用的 jQuery 调用面：本文件只依赖这些方法与动态方法表。 */
export interface RuntimeJQuery {
  (selector?: unknown, context?: unknown): RuntimeJQueryInstance;
  [index: number]: Element;
  length: number;
  jquery: string;
  fn: RuntimeJQueryInstance;
  prototype: RuntimeJQueryInstance;
  style(element: HTMLElement | undefined, cssProperty: string, propertyValue?: unknown, fallbackValue?: unknown): unknown;
  attrHooks: Record<string, { set: (element: HTMLElement, value: unknown) => unknown }>;
  cssHooks: Record<string, { set?: (element: Element, value: unknown) => unknown }>;
  find(selector: string): RuntimeJQueryInstance;
  toArray(): Element[];
  pushStack(elements: ArrayLike<Element>): RuntimeJQueryInstance;
  clone(): RuntimeJQueryInstance;
  attr(name: string, value?: string): RuntimeJQueryInstance;
  remove(): RuntimeJQueryInstance;
  after(content: Element | RuntimeJQueryInstance): RuntimeJQueryInstance;
  before(content: Element | RuntimeJQueryInstance): RuntimeJQueryInstance;
  each(callback: (index: number, element: Element) => void): RuntimeJQueryInstance;
  css(properties: Record<string, unknown>): RuntimeJQueryInstance;
  text(value?: unknown): RuntimeJQueryInstance;
  html(value?: unknown): RuntimeJQueryInstance;
  children(): RuntimeJQueryInstance;
}
export type RuntimeJQueryInstance = RuntimeJQuery &
  Record<string, (...args: unknown[]) => RuntimeJQueryInstance>;

/** 一段 slide / file 在运行期内的记录。 */
export interface RuntimeSlideRecord {
  id: string;
  text: string;
  holder: HTMLElement | null;
  el: HTMLElement | null;
  last: string | null;
  removed: boolean;
  hadTbody: boolean;
  made?: boolean;
  born?: number;
  rootId?: string | null;
  hadSection?: boolean;
  section?: string | null;
  raw?: string | null;
  title?: string;
  op?: RuntimeOperation;
  src?: string | null;
  idAt?: number;
}

export interface RuntimeSection {
  start: string;
  title: string;
}

/** deck / file 结构操作；形状由本模块构造，发出前再对齐 protocol。 */
export interface RuntimeOperation {
  op: string;
  id?: string;
  html?: string;
  newId?: string;
  minted?: boolean;
  where?: Record<string, string | number>;
  before?: string;
  after?: string;
  ids?: string[];
  title?: string;
  action?: "start" | "remove" | "rename";
  prompt?: string;
}

export interface RuntimeQueuedOperation {
  op: RuntimeOperation;
  entry: RuntimeSlideRecord | null;
}

export interface RuntimeFrame {
  id: string;
  html: string;
}

export type RuntimeProblem = string | unknown[];

export interface RuntimeSettlement {
  frames: RuntimeFrame[];
  ops: RuntimeOperation[];
  problems: RuntimeProblem[];
}

export interface RuntimePreviewTarget {
  root?: boolean;
  file?: string | null;
  id?: string | null;
}

export interface RuntimeSectionHandle {
  start: string;
  readonly title: string | undefined;
  rename(nextTitle?: string): void;
  remove(): void;
}

export interface RuntimeDeckSlide {
  id: string | null;
  title: string;
}

export interface RuntimePlacement {
  before?: string;
  after?: string;
}

export interface RuntimeHtmlInput {
  jquery?: string;
  outerHTML?: string;
  [index: number]: Element;
}

export interface RuntimeDeckApi {
  readonly slides: RuntimeDeckSlide[];
  readonly current: string;
  move(slideId: string, placement: RuntimePlacement): void;
  remove(slideId: string): void;
  duplicate(slideId: string, requestedId?: string): RuntimeJQueryInstance | void;
  add(slideHtml: unknown, placement?: RuntimePlacement): RuntimeJQueryInstance | void;
  slide?(slideId: string): RuntimeJQueryInstance;
  all?(selector?: string): RuntimeJQueryInstance;
  readonly layouts?: string[];
  layout?(layoutName: string): string;
  title?(titleText?: string): string | void;
  section?(startSlideId: string, title?: string): RuntimeSectionHandle;
  sections?(): RuntimeSection[];
  undo?(): void;
  [key: string]: unknown;
}

export type RuntimeIdProblem = [string, Record<string, unknown>] | null;

export interface RuntimeDomDeckValidationState {
  order: string[];
  added: Array<{ id: string; html: string }>;
  clones: Array<{ id: string; cloneOf: string | null }>;
  removed: string[];
}

export interface RuntimeDomDeckValidation {
  ok: boolean;
  message?: string;
  state?: RuntimeDomDeckValidationState;
}

/** DOM deck 模式的壳状态。 */
export interface RuntimeDomDeck {
  main: HTMLElement;
  current: string;
  initial: Set<string>;
  last: string;
}

export interface RuntimePreviewState {
  key: number;
  head: string;
  form?: import("../worker/preview-form").PreviewForm | null;
  dead: boolean;
  at: number;
  last: string;
  target?: RuntimePreviewTarget | null;
  g?: unknown;
}

/** 运行期项目状态：先建骨架，再按初始化顺序补齐字段。 */
export interface RuntimeProjectState {
  current: string;
  slides: Map<string, RuntimeSlideRecord>;
  layouts: Record<string, string>;
  title: string;
  ops: RuntimeQueuedOperation[];
  touched: Set<string>;
  n: number;
  logged: number;
  logChars: number;
  logCalls: number;
  halted: boolean;
  order(): string[];
  sections: RuntimeSection[];
  v3: boolean;
  paths: Map<string, string>;
  pathOf: Map<string, string>;
  kOf: WeakMap<Element, string>;
  elOf: Map<string, Element>;
  kN: number;
  rows: Element[];
  currentRemoved: boolean;
  goneMsg: string;
  ghost: object;
  ensure(value: RuntimeSlideRecord | string): RuntimeSlideRecord | string;
  text(entry: RuntimeSlideRecord): string;
  touch(slideId: string): void;
  log(value: unknown): void;
  one: boolean;
  entryOf: WeakMap<Element, RuntimeSlideRecord>;
  origId: WeakMap<Element, string>;
  copyOf: WeakMap<Element, string>;
  whereOf: WeakMap<Element, Record<string, string | number>>;
  opsLeft: number;
  retired: Set<string>;
  P: string;
  fileOf(element: Element): string | null;
  used: Set<string>;
  started: boolean;
  assign(): void;
  clean(entry: RuntimeSlideRecord): string;
  view(id: string): string | null;
  list(since: number): HandleRow[];
  attr: string;
  seen(elements: RuntimeJQueryInstance): RuntimeJQueryInstance;
  rehandled: Set<string>;
  prev: string[];
  settle(): RuntimeSettlement;
  me(): RuntimeJQueryInstance | object;
  pub: string[];
  pubVals: unknown[];
  previewing: boolean;
}
