/** 元素变换会话（editor-picker/element-transform）使用的数据类型。 */
import type { Point, Rectangle } from "./geometry";
import type { SvgLineSnapshot } from "../scripts/editor-picker/svg-line-preview";

/** 可变换元素：组件渲染出的 HTML 元素，或 SVG 线条的宿主 SVG。 */
export type TransformElement = HTMLElement | SVGElement;
/** 变换矩阵，与 element-transform-geometry 的解构结果一致。 */
export interface TransformMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e?: number;
  f?: number;
  none?: boolean;
}
/** decomposedElementTransform 的结果；plain 表示祖先没有独立变换。 */
export interface DecomposedPose {
  m: TransformMatrix;
  rot: number;
  sx: number;
  sy: number;
  mirror: boolean;
  plain: boolean;
}
/** parseTransformFunctions 的结果：解析出的位移、角度与缩放。 */
export interface ParsedTransform {
  x: string;
  y: string;
  deg: number;
  sx: number;
  sy: number;
}
/** authoredPositioning 的结果：元素定位锚点与写入用的起始像素值。 */
export interface PositioningAnchors {
  useRight: boolean;
  useBottom: boolean;
  bothX: boolean;
  bothY: boolean;
  startLeft: number;
  startTop: number;
  startRight: number;
  startBottom: number;
}
/** positioningAnchors 的结果：元素按哪条边定位。 */
export interface PositioningAxis {
  x: "left" | "right";
  y: "top" | "bottom";
}
/** 可编辑 SVG 线条的几何（editableSvgGeometry 的结果）。 */
export interface EditorLineGeometry {
  shaft: SVGElement;
  tag: string;
  legacy: boolean;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
  px: number;
  py: number;
  tx: number;
  ty: number;
  back: number;
  startBack: number;
  legacyBack: number;
  isArrow: boolean;
  vbW: number;
  vbH: number;
  unitScale: number;
  paint: Record<string, string>;
  svgPaint: Record<string, string>;
}
/** 线条预览几何，与 svg-line-preview 的 LinePreviewGeometry 同形。 */
export interface LineEndpointGeometry {
  left: number;
  top: number;
  w: number;
  h: number;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
  d: string;
}
/** 缩放方向：dir 是规范化的手柄名，四边标记该次缩放影响哪一侧。 */
export interface ResizeDirections {
  dir: string;
  west: boolean;
  east: boolean;
  north: boolean;
  south: boolean;
  rot: number;
  sx: number;
  sy: number;
}
/** 选区在进入变换会话前的成员形状；会话开始时再补齐 *0/start* 字段。 */
export interface SelectionMember {
  el: TransformElement;
  pe: Element;
  tid: number;
  r: DOMRect;
  cs: CSSStyleDeclaration;
  anc: PositioningAnchors | null;
  sep: EditorLineGeometry | null;
  pose: DecomposedPose | null;
  deg: number;
  scl: number;
  fixed: boolean;
  movable: boolean;
  sizable: boolean;
  rotatable: boolean;
  turned: boolean;
}

/** 变换会话持有的选中元素快照；带 *0/start* 的字段在手势开始时写入。 */
export interface TransformMember {
  el: TransformElement;
  pe: Element;
  tid: number;
  r: DOMRect;
  cs: CSSStyleDeclaration;
  anc: PositioningAnchors;
  sep: EditorLineGeometry | null;
  pose: DecomposedPose | null;
  deg: number;
  scl: number;
  fixed: boolean;
  movable: boolean;
  sizable: boolean;
  rotatable: boolean;
  turned: boolean;
  c0: Point;
  c1: Point;
  still?: boolean;
  startRect: DOMRect;
  startLeft: number;
  startTop: number;
  shaft: SVGElement;
  svgSnapshot: SvgLineSnapshot;
  p0: Point;
  q0: Point;
  back?: number;
  startBack?: number;
  s: number;
  w0: number;
  h0: number;
  fx: number;
  fy: number;
  m: TransformMatrix;
  rot: number;
  boxDx: number;
  boxDy: number;
  tf: ParsedTransform | null;
  deg1?: number;
  lastPatch?: Record<string, string>;
  last?: LineEndpointGeometry;
}
/** 分组包围盒：中心点、尺寸与角度。 */
export interface GroupFrame {
  c: Point;
  deg: number;
}
export interface GroupBox extends GroupFrame {
  w: number;
  h: number;
}
/** 一次分组旋转留下的锚点，用于下次进入分组变换时还原。 */
export interface RotationAnchor {
  tid: number;
  dx: number;
  dy: number;
  w: number;
  h: number;
  deg: number;
}
/** 分组旋转历史。 */
export interface RotationRecord {
  key: string;
  w: number;
  h: number;
  deg: number;
  anchors: RotationAnchor[];
}
/** 分组缩放的上下限。 */
export interface GroupResizeLimits {
  min: { w: number; h: number };
  max: { w: number; h: number };
}
/** 手势共有的撤销/预览字段。 */
interface GestureBase {
  gestureKey: string;
  lastPatch?: Record<string, string> | null;
  lastDeg?: number | null;
  /** 分组手势不参与单元素预览。 */
  el?: TransformElement;
  els?: Element[];
  /** 缩放会话写入的四边方向与上一帧尺寸；旋转与分组会话没有这些值。 */
  west?: boolean;
  east?: boolean;
  north?: boolean;
  south?: boolean;
  lastW?: number | null;
  lastH?: number | null;
  lastLeft?: number | null;
  lastTop?: number | null;
  lastRight?: number | null;
  lastBottom?: number | null;
  boxDx?: number;
  boxDy?: number;
}
/** 单元素缩放会话。 */
export interface ResizeGesture extends GestureBase {
  rotate?: false;
  group?: false;
  el: TransformElement;
  els: Element[];
  tid: number;
  name: string | null;
  dir: string;
  west: boolean;
  east: boolean;
  north: boolean;
  south: boolean;
  scl: number;
  x0: number;
  y0: number;
  w0: number;
  h0: number;
  plain: boolean;
  m: TransformMatrix;
  grip: ResizeDirections;
  fx: number;
  fy: number;
  lastW: number | null;
  lastH: number | null;
  boxDx: number;
  boxDy: number;
  absX: boolean;
  absY: boolean;
  pinR: boolean;
  pinB: boolean;
  startLeft: number;
  startTop: number;
  startRight: number;
  startBottom: number;
  lastLeft: number | null;
  lastTop: number | null;
  lastRight: number | null;
  lastBottom: number | null;
  extra?: Record<string, string>;
}
/** 单元素旋转会话。 */
export interface RotationGesture extends GestureBase {
  rotate: true;
  group?: false;
  el: TransformElement;
  els: Element[];
  tid: number;
  name: string | null;
  tf: ParsedTransform;
  sense: number;
  px: number;
  py: number;
  a0: number;
  deg0: number;
  lastDeg: number | null;
  extra?: Record<string, string>;
}
/** 分组会话共有字段。 */
interface GroupGestureBase extends GestureBase {
  group: true;
  name: string | null;
  members: TransformMember[];
  dir: string | null;
  west: boolean;
  east: boolean;
  north: boolean;
  south: boolean;
  x0: number;
  y0: number;
  f0: GroupBox;
  live: GroupBox;
  lim: GroupResizeLimits;
  lock: boolean;
  a0: number;
  lastDeg: number | null;
  previewed: boolean;
  ky?: number;
}
/** 分组缩放手势。 */
export interface GroupResizeGesture extends GroupGestureBase {
  rotate: false;
}
/** 分组旋转手势。 */
export interface GroupRotationGesture extends GroupGestureBase {
  rotate: true;
}
export type GroupGesture = GroupResizeGesture | GroupRotationGesture;
export type TransformGesture = ResizeGesture | RotationGesture | GroupGesture;
/** 单元素样式预览事件。 */
export interface StylePreviewEvent {
  type: "stylePreview";
  tid: number;
  name: string | null;
  gestureKey: string;
  styles: Record<string, string>;
  crop?: boolean;
}
/** 样式撤回事件。 */
export interface StyleRevertEvent {
  type: "styleRevert";
  tid: number;
  name: string | null;
  gestureKey: string;
  keepUndo?: boolean;
  follower?: boolean;
  crop?: boolean;
}
/** 提交旋转事件。 */
export interface RotateCommitEvent {
  type: "rotate";
  tid: number;
  name: string | null;
  gestureKey: string;
  angle: number | null;
}
/** 提交缩放事件，四边偏移按实际方向附带。 */
export interface ResizeCommitEvent {
  type: "resize";
  tid: number;
  name: string | null;
  gestureKey: string;
  width?: number;
  height?: number;
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
  crop?: boolean;
}
/** 分组提交里单个成员的变化。 */
export interface GroupMemberCommit {
  tid: number;
  stroke?: {
    left: number;
    top: number;
    width: number;
    height: number;
    d: string;
    isArrow: boolean;
    unitScale: number;
    paint: Record<string, string>;
    svgPaint: Record<string, string>;
  };
  styles?: Record<string, string>;
  fixed?: boolean;
  angle?: number;
}
/** 提交分组变换事件。 */
export interface GroupTransformCommitEvent {
  type: "groupTransform";
  kind: "rotate" | "resize";
  name: string | null;
  gestureKey: string;
  members: GroupMemberCommit[];
}
/** 原点比例：0..1，相对元素盒子。 */
export interface TransformOrigin {
  fx: number;
  fy: number;
}
/** 一次单元素变换要作用的目标。 */
export interface TransformTarget {
  el: TransformElement;
  els: Element[];
}
/** 分组成员包围盒的并集。 */
export type MemberUnionBounds = Rectangle;
