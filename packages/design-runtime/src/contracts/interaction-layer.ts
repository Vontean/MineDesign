/** 画布交互层的共享类型：拖动会话、拖动目标与清单形状。 */
import type { Artboard, CanvasAnnotation } from "./canvas";
import type { Point, Rectangle } from "./geometry";
import type { SnapGuide } from "../editor/geometry/snapping";
import type { SnapReferenceObject } from "../editor/geometry/canvas-snapping";

/** 拖动的画板位置。 */
export interface DragBoard {
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 拖动的便签：清单里的宽松标注形状。 */
export type DragNote = Omit<CanvasAnnotation, "kind"> & {
  kind?: string;
  w?: number;
  h?: number;
  css?: Record<string, unknown>;
  video?: unknown;
  [key: string]: unknown;
};

/** 拖动目标：一个画板或一个便签。 */
export type DragTarget = { file: string } | { note: string };

/** 拖动的吸附参照。 */
export interface DragSnap {
  box: Rectangle;
  moveLines: SnapGuide[];
  copyLines: SnapGuide[];
  moveStill: SnapReferenceObject[];
  copyStill: SnapReferenceObject[];
}

/** 一次指针移动记录。 */
export interface DragPointerSample {
  clientX: number;
  clientY: number;
  metaKey: boolean;
  ctrlKey: boolean;
  pointerType: string;
}

/** 进行中的画板拖动会话。 */
export interface DragSession {
  ref: DragTarget;
  set: DragBoard[];
  notes: DragNote[];
  pointerId: number;
  startX: number | undefined;
  startY: number | undefined;
  origX: number;
  origY: number;
  alt: boolean;
  last: DragPointerSample | null;
  unlisten(): void;
  click: unknown;
  focus: boolean;
  live: boolean;
  setMove?: unknown;
  bound?: unknown;
  snap: DragSnap | null;
  left?: Set<string>;
  hoverKey?: string;
}

/** 拖动过程中指针事件的子集；释放阶段只需要 pointerId。 */
export interface BoardDragEvent {
  pointerId: number;
  clientX?: number;
  clientY?: number;
  altKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
  pointerType?: string;
  fromSetMove?: boolean;
}

/** 拖动画布清单：画板与批注。 */
export interface DragManifest {
  artboards: Artboard[];
  annotations?: DragNote[];
  [key: string]: unknown;
}

/** 拖动提交时随清单写入的历史信息。 */
export interface DragCommitExtra {
  moved: Map<string, Point>;
  movedNotes: Map<string, DragNote>;
  bound?: unknown;
}

/** 对象悬停回报：target 为空表示没有可放入的画板。 */
export interface ObjectHoverEvent {
  key: string;
  target: string | null;
  point: Point;
  object: DragTarget;
  at: Rectangle;
  ctrl: boolean;
}

/** 复制后的新画板与便签位置。 */
export type DuplicateBoard = Point & { file: string };
export type DuplicateNote = Point & { id: string };

/** 拖动复制回调。 */
export type DuplicateObjectsHandler = (boards: DuplicateBoard[], notes: DuplicateNote[], bound: unknown, fromSetMove: boolean) => void;
