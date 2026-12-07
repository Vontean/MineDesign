/** 元素移动会话（canvas/element-move-sessions）使用的数据类型与宿主契约。 */
import type { DropPlan, DropPlanLanding, DragPiece, DragTravel, PlacementMode, CommitResult } from "../canvas/design-canvas/drag-types";
import type { PickerDropItem } from "./picker-bridge";
import type { Point, Rectangle } from "./geometry";
import type { BoardSelection } from "../editor/selection/canvas-selection";
import type { PickerMoveStart } from "../canvas/artboard-picker-move";

/** 指针与键盘事件共有的修饰键字段。 */
export interface ModifierKeys {
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}
/** 一次指针采样里的修饰键。 */
export interface PointerModifiers {
  alt: boolean;
  ctrl: boolean;
  meta: boolean;
  shift: boolean;
}
/** 未换算到画布坐标的指针位置。 */
export interface ClientPoint {
  clientX: number;
  clientY: number;
}
/** 最近一次指针快照。 */
export interface PointerSample extends ClientPoint {
  mods: PointerModifiers;
  free: boolean;
  alt: boolean;
}
/** 命中画板：local 为画板内坐标，blocked 表示画板正在播放。 */
export interface MoveHit {
  file: string;
  local: Point;
  blocked?: "playing";
}
/** 移动目标；非 pure 表示指针落在已经开始移动的元素上。 */
export interface MoveTarget {
  file: string;
  pure: boolean;
  canvas?: true;
  opened: Promise<boolean> | null;
}
/** 计算中的下一目标，尚未附带打开 Promise。 */
export interface MoveTargetCandidate {
  file: string;
  pure: boolean;
  canvas?: true;
}
/** 一次落点计划及其来源。 */
export interface MoveDropPlan {
  file: string;
  plan: DropPlan;
  members: TravellerMapEntry[];
  at: ClientPoint;
  mode: PlacementMode;
  alt: boolean;
}
/** 画板里一个参与移动的元素。 */
export interface MoveMember {
  tid: number;
  tag: string;
  rect: Rectangle;
}
/** 单个画板的移动状态。 */
export interface MoveFileState {
  tids: number[];
  started: boolean;
  anchor: Point | null;
  pending: (Point & { mods: PointerModifiers }) | null;
  raf: number;
  members: MoveMember[];
  travelling: boolean;
}
/** 拖动成员到落点计划的序号映射。 */
export interface TravellerMapEntry {
  file: string;
  tid: number;
  index: number;
}
/** 跨画板携带的成员与映射。 */
export interface Travellers {
  members: PickerDropItem[];
  map: TravellerMapEntry[];
}
/** 画布上的拖动目标：一个画板或一个便签。 */
export type CanvasDragTarget = { file: string } | { note: string };
/** 一次移动的发起方：画板元素或画板槽位。 */
export type MoveLeader = { file: string; tid?: number } | { canvas: CanvasDragTarget };
/** 携带 pieces 的跨画板落点计划里的单个元素。 */
export interface TravelPiece extends DragPiece {
  index: number;
}

/** 画板槽位在移动中用到的能力。 */
export interface MoveHandle {
  isReady(): boolean;
  moveHost(key: string, mode: "open" | "close"): Promise<boolean>;
  dropPlanClear(key: string, force?: boolean): void;
  moveCancel(key: string): void;
  moveStart(key: string, tid: number, point: Point | null, modifiers: PointerModifiers, allowedIds: number[]): Promise<PickerMoveStart | null>;
  moveMove(key: string, point: Point, modifiers: PointerModifiers): void;
  moveEnd(key: string, point: Point, modifiers: PointerModifiers, fallback: number[]): Promise<DropPlanLanding | null>;
  moveSettle(): void;
  moveExit(reason: string): void;
  moveReturn(reason: string): void;
  moveTouch(touch: string): void;
  dropPlanAt(key: string, point: Point, members: PickerDropItem[], mode: PlacementMode): Promise<DropPlan | null>;
}

/** 一次移动会话的全部状态。 */
export interface MoveSession {
  key: string;
  pointerId: number;
  captureEl: HTMLElement | undefined;
  press: ClientPoint;
  last: PointerSample;
  leader: MoveLeader;
  files: Map<string, MoveFileState>;
  canvas: BoardSelection;
  live: boolean;
  starting: Promise<void> | null;
  keepalive: number;
  dropped: string[];
  armWait: Promise<boolean> | null | undefined;
  stillAction: (() => void) | null | undefined;
  heldCover: string | null | undefined;
  done: boolean;
  releasing: boolean;
  canvasCommitted: boolean;
  committed: boolean;
  offPointer: () => void;
  offKeys: () => void;
  target: MoveTarget | null;
  blockedTarget: string | null;
  dropPlan: MoveDropPlan | null;
  closing: Map<string, Promise<boolean | undefined>>;
  planInFlight: Promise<void> | null;
  planPending: boolean;
  off: () => void;
}

/** 会话内使用的移动请求：来源元素与画布选区由交互层补齐。 */
export interface ElementMoveGesture {
  pointerId: number;
  captureEl?: HTMLElement;
  clientX: number;
  clientY: number;
  leader: MoveLeader;
  files: ReadonlyMap<string, readonly number[]>;
  canvas: BoardSelection;
  armWait?: Promise<boolean> | null;
  stillAction?: (() => void) | null;
  heldCover?: string | null;
  from?: ClientPoint | null;
}

/** 松手后交给宿主的提交数据；设计画布只读取这些字段。 */
export interface MoveCommitRequest {
  token: string;
  releasedAt: number;
  plans: Map<string, DropPlanLanding[]>;
  unanswered: string[];
  canvasMoved: boolean;
  canvasDropped: boolean;
  copy: boolean;
  canvas: () => unknown;
  travel: DragTravel | null;
}

/** 交互层提供给移动会话的画板、画布与提交能力。 */
export interface ElementMoveHost {
  handle(file: string): MoveHandle | undefined;
  targetAt(clientX: number, clientY: number): MoveHit | null;
  showGhost(ghost: Rectangle[] | null): void;
  say(message: string): void;
  origin(file: string): Point | undefined;
  canvasPoint(clientX: number, clientY: number): Point;
  slopPx: number;
  canvas: {
    start(key: string, pointerId: number, target: CanvasDragTarget, selection: BoardSelection, startX: number, startY: number): void;
    update(key: string, pointerId: number, clientX: number, clientY: number, free: boolean, moveDetail?: unknown, bound?: unknown, alt?: boolean): boolean;
    cancel(key: string, pointerId: number): void;
  };
  setGestureSource(gestureKind: string, isActive: boolean): void;
  claimKeyboard(): void;
  setHeldCover(cover: string | null | undefined): void;
  commit(request: MoveCommitRequest): Promise<CommitResult | null | undefined>;
  readOnly(): boolean;
  piecesAllowed(): boolean;
  bounds(file: string): Rectangle | undefined;
}

/** 元素移动会话对外暴露的入口。 */
export interface ElementMoveSessions {
  active(): boolean;
  begin(gesture: ElementMoveGesture): boolean;
}
