/** Restored application module; prepare first, initialize in original order. */
import { load_react_jsx_runtime } from "../dependencies";
import { fitPenCurve, flattenCubicPath, penPathBounds } from "../editor/geometry/pen";
import { isDesktopMac as isMetaPrimaryKey } from "../editor/inspector/color-pick";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";
import type { BoxAnnotation, LineAnnotation } from "../contracts/canvas";
import { minEmbeddedArtboardDimension as minArtboardEdge, minShapeDimension as minPenPathExtent, maxCanvasItemDimension as maxArtboardEdge, maxPenPathChars as maxPenPathCoordinates, sanitizePenPath } from "../platform/file-content";

export interface FreehandAnnotationDraft {
  x: number;
  y: number;
  w: number;
  h: number;
  d: string;
}
export interface PlacementDraft {
  tool: string | null | undefined;
  x: number;
  y: number;
  w: number;
  h: number;
  dirX: number;
  dirY: number;
}
interface PrimaryModifierEvent {
  metaKey: boolean;
  ctrlKey: boolean;
}
interface ReservedShortcutEvent {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
}
var jsx_Nn: ModuleNamespace<typeof import("react/jsx-runtime")>;
const freehandSimplifyTolerance: number = 1.25;
const bothTransformAxes: { x: boolean; y: boolean } = {
  x: true,
  y: true,
};
const isPrimaryModifierEvent: (event: PrimaryModifierEvent) => boolean = (event: PrimaryModifierEvent): boolean =>
  isMetaPrimaryKey ? event.metaKey : event.ctrlKey;
var minimumArtboardSize: { w: number; h: number };
var maximumArtboardSize: { w: number; h: number };
const canvasDragActivationDelayMs: number = 200;
const canvasTouchDragActivationDelayMs: number = 600;
const canvasLongPressDelayMs: number = 2e3;
const canvasDragThresholdPixels: number = 4;
const canvasTouchDragThresholdPixels: number = 8;
function freehandDrawingAnnotation(
  points: ReadonlyArray<{ x: number; y: number }>,
  initialTolerance: number,
  closed: boolean = true,
): FreehandAnnotationDraft {
  let [originX, originY] = [1 / 0, 1 / 0];
  for (let point of points)
    [originX, originY] = [
      Math.min(originX, Math.floor(point.x)),
      Math.min(originY, Math.floor(point.y)),
    ];
  let localPoints: [number, number][] = points.map(
      (point): [number, number] => [point.x - originX, point.y - originY],
    ),
    maxCoordinate: number = 1;
  for (let [localX, localY] of localPoints)
    maxCoordinate = Math.max(maxCoordinate, localX, localY);
  let scale: number = Math.min(
      1,
      maxArtboardEdge / maxCoordinate,
    ),
    toAnnotation: (bounds: { x: number; y: number; w: number; h: number; d: string }) => FreehandAnnotationDraft = (bounds: { x: number; y: number; w: number; h: number; d: string }): FreehandAnnotationDraft => ({
      x: Math.round((originX + bounds.x) * 10) / 10,
      y: Math.round((originY + bounds.y) * 10) / 10,
      w: Math.max(minPenPathExtent, bounds.w),
      h: Math.max(minPenPathExtent, bounds.h),
      d: bounds.d,
    });
  for (
    let tolerance: number = initialTolerance;
    tolerance > 0 && Number.isFinite(tolerance) && tolerance <= 16 * initialTolerance;
    tolerance *= 2
  ) {
    let curve = fitPenCurve(
      localPoints.map(
        ([scaledX, scaledY]): [number, number] => [
          scaledX * scale,
          scaledY * scale,
        ],
      ),
      tolerance * scale,
    );
    if (
      !curve ||
      curve.length <= 4 ||
      (!closed && curve.length * 2 > maxPenPathCoordinates)
    )
      break;
    let flattenedPath: number[] = flattenCubicPath(curve);
    if (flattenedPath.length * 2 > maxPenPathCoordinates) continue;
    let pathBounds = penPathBounds(flattenedPath, 1);
    if (!closed) {
      if (pathBounds.d.length > maxPenPathCoordinates) break;
      return toAnnotation(pathBounds);
    }
    let overscale: number =
      Math.max(pathBounds.w, pathBounds.h) /
      (maxArtboardEdge - 0.5);
    overscale > 1 &&
      (pathBounds = penPathBounds(
        flattenedPath.map((coordinate: number): number => coordinate / overscale),
        1,
      ));
    if (sanitizePenPath(pathBounds.d) !== null)
      return toAnnotation(pathBounds);
  }
  let sampleStep: number = Math.max(1, Math.ceil(points.length / 1500)),
    sampledPoints: [number, number][] = localPoints.filter(
      (_point: [number, number], index: number): boolean =>
        index % sampleStep === 0 || index === localPoints.length - 1,
    ),
    [width, height, pathData]: [number, number, string] = [
      minPenPathExtent,
      minPenPathExtent,
      "",
    ];
  sampledPoints.forEach(([pointX, pointY]: [number, number], index: number): void => {
    let [roundedX, roundedY]: [number, number] = [
      Math.round(pointX * scale),
      Math.round(pointY * scale),
    ];
    [width, height] = [Math.max(width, roundedX), Math.max(height, roundedY)];
    pathData +=
      (index === 0 ? "M" : " L") + String(roundedX) + " " + String(roundedY);
  });
  return {
    x: originX,
    y: originY,
    w: width,
    h: height,
    d: pathData,
  };
}
function placementGhostAnnotation(placement: PlacementDraft): LineAnnotation | BoxAnnotation {
  return placement.tool === "arrow" || placement.tool === "line"
    ? {
        id: "place-ghost",
        kind: placement.tool,
        x: placement.dirX === 1 ? placement.x : placement.x + placement.w,
        y: placement.dirY === 1 ? placement.y : placement.y + placement.h,
        x2: placement.dirX === 1 ? placement.x + placement.w : placement.x,
        y2: placement.dirY === 1 ? placement.y + placement.h : placement.y,
      }
    : {
        id: "place-ghost",
        kind: placement.tool === "oval" ? "oval" : "rect",
        x: placement.x,
        y: placement.y,
        w: Math.max(placement.w, 1),
        h: Math.max(placement.h, 1),
      };
}
function isCanvasReservedShortcut(event: ReservedShortcutEvent): boolean {
  return event.key === "Shift" ||
    event.key === "Control" ||
    event.key === "Alt" ||
    event.key === "Meta" ||
    event.key === "CapsLock" ||
    /^F\d{1,2}$/.test(event.key) ||
    event.key === " "
    ? true
    : (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        ["z", "y", "=", "+", "-", "0", "\\"].includes(
          event.key.toLowerCase(),
        );
}
export {
  bothTransformAxes,
  canvasDragActivationDelayMs,
  canvasDragThresholdPixels,
  canvasLongPressDelayMs,
  canvasTouchDragActivationDelayMs,
  canvasTouchDragThresholdPixels,
  freehandDrawingAnnotation,
  freehandSimplifyTolerance,
  isCanvasReservedShortcut,
  isPrimaryModifierEvent,
  jsx_Nn,
  maximumArtboardSize,
  minimumArtboardSize,
  placementGhostAnnotation,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并读取 minArtboardEdge、maxArtboardEdge）
export function installCanvasInteractionGeometry(): () => void {
  return () => {
    jsx_Nn = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    minimumArtboardSize = {
      w: minArtboardEdge,
      h: minArtboardEdge,
    };
    maximumArtboardSize = {
      w: maxArtboardEdge,
      h: maxArtboardEdge,
    };
  };
}
