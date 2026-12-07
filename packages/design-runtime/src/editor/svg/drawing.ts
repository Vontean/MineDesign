/** Restored application module; prepare first, initialize in original order. */
import type { Point } from "../../contracts/geometry";
import { createArrowHeadId, defaultArrowHeadDefs, shortenLineEnd, arrowHeadTipInset } from "./arrows";

/** 线段绘制的包围盒与端点。 */
interface LineDrawingBox {
  bw: number;
  bh: number;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
}

const SvgDrawingConstant: number = 4;
const minSvgBoundingBoxSize: number = 8;
function svgStrokeHtml(
  width: number,
  height: number,
  pathData: string,
  style: string,
  markerKind: string,
  markerId: string | null = null,
): string {
  return (
    `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" style="${style}width: ${width}px; height: ${height}px; overflow: visible; fill: none; stroke: ${markerKind}; stroke-width: ${SvgDrawingConstant}; stroke-linecap: round; stroke-linejoin: round">` +
    (markerId ? defaultArrowHeadDefs(markerId, markerKind) : "") +
    `<path d="${pathData}"${markerId ? ` marker-end="url(#${markerId})"` : ""}></path></svg>`
  );
}
function lineDrawingInset(width: number, height: number): { dx: number; dy: number } {
  return {
    dx: (Math.max(width, minSvgBoundingBoxSize) - width) / 2,
    dy: (Math.max(height, minSvgBoundingBoxSize) - height) / 2,
  };
}
function lineDrawingBox(
  width: number,
  height: number,
  horizontalDirection: number,
  verticalDirection: number,
): LineDrawingBox {
  let boxWidth = Math.max(width, minSvgBoundingBoxSize),
    boxHeight = Math.max(height, minSvgBoundingBoxSize),
    insetX = (boxWidth - width) / 2,
    insetY = (boxHeight - height) / 2,
    startX = insetX + (horizontalDirection === 1 ? 0 : width),
    startY = insetY + (verticalDirection === 1 ? 0 : height);
  return {
    bw: boxWidth,
    bh: boxHeight,
    sx: startX,
    sy: startY,
    ex: insetX + (horizontalDirection === 1 ? width : 0),
    ey: insetY + (verticalDirection === 1 ? height : 0),
  };
}
function arrowDrawingHtml(
  width: number,
  height: number,
  horizontalDirection: number,
  verticalDirection: number,
  markerKind: string,
  markerId: string,
): string {
  let {
      bw: boxWidth,
      bh: boxHeight,
      sx: startX,
      sy: startY,
      ex: endX,
      ey: endY,
    } = lineDrawingBox(width, height, horizontalDirection, verticalDirection),
    shortenedEnd = shortenLineEnd(
      startX,
      startY,
      endX,
      endY,
      arrowHeadTipInset * SvgDrawingConstant,
    );
  return svgStrokeHtml(
    boxWidth,
    boxHeight,
    `M ${startX} ${startY} L ${shortenedEnd.x} ${shortenedEnd.y}`,
    markerKind,
    markerId,
    createArrowHeadId(),
  );
}
function lineDrawingHtml(
  width: number,
  height: number,
  horizontalDirection: number,
  verticalDirection: number,
  markerKind: string,
  markerId: string,
): string {
  let {
    bw: boxWidth,
    bh: boxHeight,
    sx: startX,
    sy: startY,
    ex: endX,
    ey: endY,
  } = lineDrawingBox(width, height, horizontalDirection, verticalDirection);
  return svgStrokeHtml(
    boxWidth,
    boxHeight,
    `M ${startX} ${startY} L ${endX} ${endY}`,
    markerKind,
    markerId,
  );
}
function constrainLineAngle(startPoint: Point, endPoint: Point): Point {
  let value = endPoint.x - startPoint.x,
    deltaY = endPoint.y - startPoint.y,
    distance = Math.hypot(value, deltaY),
    octant =
      ((Math.round(Math.atan2(deltaY, value) / (Math.PI / 4)) % 8) + 8) % 8,
    reciprocalSqrt2 = Math.SQRT1_2,
    directionX = [1, reciprocalSqrt2, 0, -reciprocalSqrt2, -1, -reciprocalSqrt2, 0, reciprocalSqrt2][
      octant
    ],
    directionY = [0, reciprocalSqrt2, 1, reciprocalSqrt2, 0, -reciprocalSqrt2, -1, -reciprocalSqrt2][
      octant
    ];
  return {
    x: startPoint.x + distance * directionX,
    y: startPoint.y + distance * directionY,
  };
}
export {
  arrowDrawingHtml,
  constrainLineAngle,
  lineDrawingBox,
  lineDrawingHtml,
  lineDrawingInset,
  SvgDrawingConstant,
  minSvgBoundingBoxSize,
  svgStrokeHtml,
};
