/** 源拖拽手势由 source-drag-start 创建，motion 与 release 共享读写。 */
import type { Point } from "./geometry";

/** 拖拽时跟随指针的浮层；wrap 承载克隆节点。 */
export interface DragProxyState {
  wrap: HTMLDivElement;
  s: number;
  ox: number;
  oy: number;
}

/** 组拖拽里每个成员自己的浮层偏移。 */
export interface DragGroupProxyState {
  p: DragProxyState;
  tid: number;
  dx: number;
  dy: number;
  out?: boolean;
}

/** 代理定位只依赖指针位移与浮层本身。 */
export interface DragPreviewState {
  proxy?: DragProxyState | null;
  groupProxies?: DragGroupProxyState[];
  grabDx: number;
  grabDy: number;
  alt: boolean;
  parked?: boolean;
}

/** 绝对定位的跟随元素，按四边锚点记录初始位置。 */
export interface PositionedFollower {
  el: Element;
  tid: number;
  fixed: boolean;
  useRight: boolean;
  useBottom: boolean;
  startLeft: number;
  startTop: number;
  startRight: number;
  startBottom: number;
  lastPatch?: Record<string, unknown> | null;
  absStyles?: Record<string, string> | null;
}

/** 从流式布局里脱离的跟随元素。 */
export interface ResizeDimensions {
  startW: number;
  startH: number;
  startLines: Record<string, string>;
}

export interface BreakoutFollower extends ResizeDimensions {
  tid: number;
  el: Element;
  startRect: DOMRect;
  freezeStyle?: Record<string, unknown> | null;
  absStyles?: Record<string, string> | null;
  skip?: boolean;
}

export interface DragLift {
  s: number;
  w: number;
  h: number;
  ew: number;
  eh: number;
  ox: number;
  oy: number;
}

/** 流式插入计划的落点。 */
export interface FlowSlot {
  n: number;
  epoch?: number;
  targetTid: number | null;
  position: "root-end" | "into" | "before" | "after";
}

export type SourceDragCommit =
  | { kind: "absSame" }
  | {
      kind: "abs";
      tid: number | null;
      epoch: number;
      brk: boolean;
      followers?: { tid: number; absStyles: Record<string, string>; freezeStyle?: unknown }[] | undefined;
      needsPositioning: boolean;
    }
  | { kind: "flow"; slot: FlowSlot; clearPositioning: boolean };

/** 拖拽时命中的绝对定位父级。 */
export interface AbsoluteParent {
  el: Element;
  display: string;
  needsPositioning: boolean;
}

export interface SourceDragGesture extends DragPreviewState {
  tid: number;
  name: string | null;
  gestureKey: string;
  el: HTMLElement | SVGElement;
  tag: string;
  fromDrawing: boolean;
  mode: "abs" | "flow";
  epoch: number;
  alt: boolean;
  origStyle: string;
  origParent?: Element | null;
  origNext?: Node | null;
  origParentStamped: Element | null;
  origAncestorEls: Element[];
  peerParent?: Element | null;
  peerTid?: number | null;
  startRect: DOMRect;
  startW: number;
  startH: number;
  startLines: Record<string, string>;
  startX: number;
  startY: number;
  grabDx: number;
  grabDy: number;
  scl: number;
  am: Point;
  lift?: DragLift;
  canBreak: boolean;
  brk?: boolean;
  flatten?: unknown;
  freezeStyle?: Record<string, unknown> | null;
  useRight: boolean;
  useBottom: boolean;
  bothX: boolean;
  bothY: boolean;
  fixed: boolean;
  startLeft: number;
  startTop: number;
  startRight: number;
  startBottom: number;
  followers?: PositionedFollower[] | null;
  brkFollowers?: BreakoutFollower[] | null;
  group?: { tid: number; freezeStyle?: unknown }[] | null;
  groupProxies?: DragGroupProxyState[];
  absParent?: AbsoluteParent | null;
  absStyles?: Record<string, string> | null;
  lastPatch?: Record<string, unknown> | null;
  commit?: SourceDragCommit | null;
  slotPt?: Point | null;
  lastPt?: (Point & { shift?: boolean }) | null;
  lastStream?: number;
  previewParentEl?: Element | null;
  previewKey?: string;
  previewActive?: boolean;
  flowBox?: Element | null;
  hostKey?: string;
  hostParked?: boolean;
  exited?: boolean;
  droppedOut?: boolean;
  altClone?: HTMLElement | SVGElement | null;
  maskX?: boolean;
  maskY?: boolean;
}
