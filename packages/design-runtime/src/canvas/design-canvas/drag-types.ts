import type { BoardSelection, CanvasSelection, ElementSelectionEntry } from "../../editor/selection/canvas-selection";
import type { CanvasHistoryOp, CanvasManifest } from "../manifest-history";
import type { ProjectFiles } from "../../preview/asset-rewriting";
import type { RuntimeAssets } from "../../preview/runtime-loading";
import type { CanvasManifest as HistoryManifest } from "../manifest-history";
import type { DragGhost } from "./drag-ghost";
export type { DragGhost };

/** 入口持有的可变引用；拖动会话只在事件触发时读取。 */
export interface Ref<T> {
  current: T;
}

export type PlacementMode = "keep" | "flow";

/** 拖动开始时元素的屏幕外框与抓取点偏移（画板坐标）。 */
export interface DragBox {
  w: number;
  h: number;
  ew: number;
  eh: number;
  ox: number;
  oy: number;
  gx: number;
  gy: number;
}

/** 画板里一个可移动元素的几何；由 pastedElementGeometry 给出。 */
export interface DragMemberGeometry {
  tid: number;
  tag: string;
  w: number;
  h: number;
  dx: number;
  dy: number;
}

export interface DropPlanLanding {
  tid: number;
  [key: string]: unknown;
}

/** 目标画板给出的落点计划。 */
export interface DropPlan {
  container?: unknown;
  landing: DropPlanLanding[];
  refused?: number[];
}

/** 画板槽位对外暴露的拖动与序列化能力（本领域用到的部分）。 */
export interface DragArtboardEntry {
  dropPlanClear(token: string, force?: boolean): void;
  dropPlanAt(token: string, point: { x: number; y: number }, members: unknown[], mode: PlacementMode): Promise<DropPlan | null>;
  moveHost(token: string, mode: "open" | "close"): Promise<boolean>;
  moveCancel(token: string): void;
  moveSettle(): void;
  hostDrag(action: "cancel" | "finish" | "exit", key: string, alt?: boolean): void;
  renderDefaults(): Promise<unknown>;
  serializeSelection(tids: number[], options: { bakeProps?: boolean; lift?: Partial<DragBox>; vals?: unknown }): string | null;
  pieceContent(): Promise<string | null> | string | null;
  travellerHtml(tid: number): Promise<string | null>;
  flushPending(): Promise<unknown>;
  isFreeCanvas(html: string): Promise<boolean>;
  isReady(): boolean;
  holdsDeck(): boolean;
  insertHtml(html: string, position: "page" | "root-end", offset?: { ew?: number; ox: number; oy: number }): Promise<number[]>;
  swapImageAttrs(src: string, attrs: Record<string, string | null>): Promise<boolean>;
  describeTids(tids: number[]): { tag: string; kind: string }[];
  landTravellers(items: { key: number; html: string; landing: DropPlanLanding }[], plans: DropPlanLanding[], ownTids: number[]): Promise<ElementLandResult | "failed">;
  removeTravelled(tids: number[], remainingTids: number[]): Promise<{ kept: number[] } | string>;
  moveElements(plans: DropPlanLanding[]): Promise<{ newTids: number[] } | string>;
  removeSelection(tids: number[]): Promise<boolean>;
  applyHistory(name: string | null, direction: "undo" | "redo"): Promise<boolean>;
  dropRedo(): void;
  setShownSelection(tids: number[] | null, name: string | null): void;
}

export interface ElementLandResult {
  landed: Map<number, number[]>;
  stayers?: { newTids: number[] } | "refused";
  stayersOwn?: number[];
}

/** 悬停命中的画板：frameless 画板只有在激活时才接收悬停。 */
export interface HoverableArtboard {
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
  title?: string;
  frameless?: boolean;
}

export interface HoverTarget {
  file: string;
  opened: Promise<boolean>;
}

/** 画布对象拖过其他画板时的会话与落点预览状态。 */
export interface DragHoverSession {
  gestureKey: string;
  token: string;
  html: string | null;
  member: DragMemberGeometry | null;
  laidOut: Map<string, Promise<boolean>>;
  target: HoverTarget | null;
  closing: Map<string, Promise<boolean>>;
  inFlight: Promise<void> | null;
  pending: { cx: number; cy: number; mode: PlacementMode } | null;
}

/** 元素拖出的起点：按下后记录，用于生成跟随指针的预览。 */
export interface DragStart {
  key: string;
  file: string;
  tids: number[];
  alt?: boolean;
  box: DragBox | null;
  label: string;
}

/** 画板 iframe 上报的元素拖动会话。 */
export interface FrameDrag extends DragStart {
  ctrl: boolean;
  moves: number[];
  latched: boolean;
  startedAt: number;
  echoed: boolean;
  pendingDrop: { cx: number; cy: number; alt?: boolean } | null;
}

/** 跨画板拖动中的一个元素。 */
export interface DragPiece {
  file: string;
  tid: number;
  box: { x: number; y: number; w: number; h: number };
}

/** 跨画板拖动中的一个来源画板。 */
export interface DragTraveller {
  file: string;
  external?: boolean;
  members: { tid: number; index: number; html?: string | null }[];
}

/** 元素拖到目标画板后的落点计划与来源。 */
export interface DragTravel {
  target: string;
  pureTarget?: boolean;
  copy?: boolean;
  plan: DropPlan;
  travellers: DragTraveller[];
  pieces?: DragPiece[];
  endHome(file: string, didMove: boolean): void;
}

/** 撤销历史的分组视图。 */
export interface InlineHistoryGroup {
  settled(file: string): void;
  end(): void;
  discard(file: string): (() => void) | null;
  admit(file: string): void;
}

export interface InlineHistoryKeeper {
  headBound(direction: "undo" | "redo"): unknown;
  busy(): boolean;
  undo(): string;
  clearRedo(): void | (() => void);
  group(files: readonly string[], options: { bound?: string; atomic?: boolean; holder?: string; waiting?: readonly string[] }): InlineHistoryGroup;
}

export interface DragPreviewState {
  key: string;
  x: number;
  y: number;
  label: string;
  alt?: boolean;
  box?: DragBox | null;
  ghost: DragGhost | null;
  [key: string]: unknown;
}

/** 元素拖动的来源信息：画板 iframe 与外壳侧上报的同一组字段。 */
export interface ElementDragSource {
  key: string;
  file: string;
  tids: number[];
  box: DragBox | null;
  label: string;
  ctrl?: boolean;
}

/** 元素拖动松手时提交的数据。 */
export interface ElementDrag {
  token: string;
  key: string;
  file: string;
  tids: number[];
  box: DragBox | null;
  label: string;
  ctrl?: boolean;
  plans: Map<string, DropPlanLanding[]>;
  unanswered: string[];
  travel: DragTravel | null;
  copy: boolean;
  canvasMoved: boolean;
  canvasDropped: boolean;
  canvas(): unknown;
}

export interface CommitResult {
  written: string[];
  refused: string[];
  selection: CanvasSelection;
}

/** 画布对象落进画板时传给元素提交的拖动数据（没有来源画板与元素列表）。 */
export interface CanvasObjectDropDrag {
  token: string;
  releasedAt?: number;
  plans: Map<string, DropPlanLanding[]>;
  unanswered: string[];
  canvasMoved: boolean;
  copy: boolean;
  canvas(): unknown;
  travel: DragTravel;
}

/** 跨画板携带 pieces 的拖动。 */
export interface PieceDrag extends ElementDrag {
  travel: DragTravel | null;
}

/** 画布对象（说明、图片或无框画板）拖进画板时提交的数据。 */
export interface ObjectDrop {
  target: string;
  point: { x: number; y: number };
  at: { x: number; y: number; w: number; h: number };
  ctrl: boolean;
  key: string;
  object: { note: string } | { file: string };
}

export interface MoveRecord {
  moves: { file: string; from: { x: number; y: number }; to: { x: number; y: number } }[];
  annMoves: { id: string; from: { x: number; y: number }; to: { x: number; y: number } }[];
}

export type RecordManifestHistory = (
  step: CanvasHistoryOp,
  excluded?: Set<string>,
  extras?: string[],
  bound?: string,
) => unknown;

/** 拖动提交时共用的文档能力。 */
export interface DragDocumentAccess {
  doc: { content(): { files: ProjectFiles } };
  supportsLoadState: boolean;
  manifest: Ref<CanvasManifest>;
  persistManifest(patch: { artboards: readonly object[] }): void;
  markArtboardDropped(file: string): unknown;
}

export interface DragProjectAccess {
  assets: RuntimeAssets;
  doc: { content(): { files: ProjectFiles } };
}

export type { BoardSelection, CanvasSelection, ElementSelectionEntry, HistoryManifest };
