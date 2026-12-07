/** 画板脚本选区叠层与变换预览的共享几何形状。 */
import type { Rectangle } from "./geometry";
import type {
  GroupBox as SelectionRotation,
  SelectionMember as TransformMember,
} from "./element-transform";

export type { DecomposedPose } from "./element-transform";
export type { PositioningAnchors as AuthoredAnchors } from "./element-transform";
export type { EditorLineGeometry as EditableLine } from "./element-transform";
export type { TransformMember, SelectionRotation };

/** 旋转后的框：左上角、尺寸与弧度。 */
export interface SelectionChromeBox extends Rectangle {
  rot: number;
}

/** 手绘路径叠层使用的信息。 */
export interface PenChrome {
  tid: number;
  x: number;
  y: number;
  w: number;
  h: number;
  vbW: number;
  vbH: number;
  kx: number;
  ky: number;
  d: string;
}

/** 媒体裁剪叠层信息或不可裁剪原因。 */
export interface MediaCropChrome {
  off?: string;
  tid?: number;
  w?: number;
  h?: number;
  inset?: [number, number, number, number];
  fit?: string;
  pos?: string;
  box?: string;
  video?: boolean;
  abs?: boolean;
  autoW?: boolean;
  autoH?: boolean;
}

/** selection-transform-chrome 交给 selection-chrome 的变换描述。 */
export interface SelectionChromeTransform {
  el: Element | null;
  group?: boolean;
  members?: TransformMember[];
  x: number;
  y: number;
  w: number;
  h: number;
  box: SelectionChromeBox | null;
  media?: MediaCropChrome | null;
  pen?: PenChrome | null;
  rotatable: boolean;
  noRotate?: "none" | "layout" | null;
  noResize?: boolean;
  aspectLock?: boolean;
  deg?: number | null;
  stroke: { x1: number; y1: number; x2: number; y2: number } | null;
}
