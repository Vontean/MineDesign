/** 矢量路径编辑的数据形状；只含类型，避免运行期依赖。 */
import type { Point, Rectangle } from "./geometry";

/** 锚点切线的推断结果，来自路径数据本身。 */
export type VectorTangentKind = "corner" | "smooth" | "symmetric";

/** 直线段：锚点之间没有控制点。 */
export interface VectorLineSegment {
  kind: "line";
}

/** 二次贝塞尔段，c 为二次控制点。 */
export interface VectorQuadSegment {
  kind: "quad";
  c: Point;
}

/** 三次贝塞尔段，c1、c2 依次为入、出控制点。 */
export interface VectorCubicSegment {
  kind: "cubic";
  c1: Point;
  c2: Point;
}

export type VectorSegment =
  | VectorLineSegment
  | VectorQuadSegment
  | VectorCubicSegment;

/** 路径上的一个锚点；seg 描述从前一个锚点到它的那一段。 */
export interface VectorAnchor extends Point {
  seg: VectorSegment;
  tangent?: VectorTangentKind;
}

/** 一条连续的轮廓（开放或闭合）。 */
export interface VectorContour {
  anchors: VectorAnchor[];
  closed: boolean;
}

/** 完整的矢量路径。 */
export interface VectorPath {
  contours: VectorContour[];
}

/** 定位路径上某个锚点。 */
export interface VectorAnchorRef {
  contour: number;
  anchor: number;
}

/** 被选中的锚点或控制柄。 */
export interface VectorPointSelection extends VectorAnchorRef {
  part: "anchor" | "c" | "c2";
}

/** 路径控制点的包围盒。 */
export interface VectorBounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 序列化后的路径外框与路径数据。 */
export interface VectorPathBounds extends Rectangle {
  d: string;
}

/** 一组三次贝塞尔控制点。 */
export interface VectorControlPoints {
  c1: Point;
  c2: Point;
}
