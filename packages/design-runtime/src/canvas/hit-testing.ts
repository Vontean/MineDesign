/** Restored application module; prepare first, initialize in original order. */
import { annotationPathViewBox, getAnnotationStrokeWidth } from "./annotation-shape-style";
import { parsePenPath } from "../editor/geometry/pen";
import { rotatedRectCorner, rotatePoint } from "../editor/geometry/rotation";
import { boardSelectionCount, boardSelectionItems, hasBoardSelection, toggleBoardSelection } from "../editor/selection/canvas-selection";
import { annotationRotation, rotatedAnnotationBounds } from "../platform/file-content";
import type { CanvasAnnotation } from "../contracts/canvas";
import type { Rectangle } from "../contracts/geometry";
import type { BoardItem, BoardSelection } from "../editor/selection/canvas-selection";
import type { PenPoint } from "../editor/geometry/pen";

type CanvasContextMenuTarget =
  | { kind: "object"; id: string }
  | { kind: "artboard"; file: string }
  | { kind: "canvas" }
  | null;
interface PointerDownDecision {
  selectNow: boolean;
  carry: BoardSelection;
  click: "toggle" | "collapse" | null;
}
interface FacePointerHit {
  faceOverlay?: boolean;
  pointerType: string;
  editing: boolean;
  tool?: string | null;
  fullscreen?: boolean;
}
interface MarqueeGestureHit {
  bare: boolean;
  pointerType: string;
  button?: number;
  tool?: string | null;
}
interface ContextMenuHit {
  button?: number;
  pointerType: string;
  chrome?: string | null;
}
interface ContextMenuHitTarget {
  blanket?: boolean;
  object?: string | null;
  chrome?: string | null;
  file?: string | null;
}
interface FileDropHit {
  filesDrag: boolean;
  chrome?: string | null;
}
interface MarqueeManifest {
  artboards: ReadonlyArray<Rectangle & { file: string }>;
  annotations: ReadonlyArray<CanvasAnnotation>;
  annBox(annotation: CanvasAnnotation): Rectangle;
}
interface MarqueeSelection {
  files: Iterable<string>;
  notes: Iterable<string>;
}
interface MarqueeLine {
  x: number;
  y: number;
  x2: number;
  y2: number;
}
var canvasContextMenuTargetFromElement: (element: EventTarget) => CanvasContextMenuTarget;
var artboardOverlayIdPrefixes: Record<string, string>;
var inclusiveRectIntersects: (rectA: Rectangle, rectB: Rectangle) => boolean;
var expandHitTestRect: (rect: Rectangle, margin: number) => Rectangle;
var penHitTestPointsCache: WeakMap<CanvasAnnotation, PenPoint[]>;
function selectionPointerDownDecision(
  selection: BoardSelection,
  target: BoardItem,
  additive: boolean,
): PointerDownDecision {
  return hasBoardSelection(selection, target) &&
    (additive || boardSelectionCount(selection) > 1)
    ? {
        selectNow: false,
        carry: selection,
        click: additive ? "toggle" : "collapse",
      }
    : {
        selectNow: true,
        carry: additive
          ? toggleBoardSelection(selection, target)
          : boardSelectionItems(target),
        click: null,
      };
}
function canvasFacePointerAction(pointerHit: FacePointerHit): "leave" | "pick" | "artboard" {
  return pointerHit.faceOverlay && pointerHit.pointerType === "touch"
    ? "leave"
    : pointerHit.editing &&
        (pointerHit.tool == null ||
          pointerHit.tool === "select" ||
          pointerHit.tool === "vector") &&
        !pointerHit.fullscreen
      ? "pick"
      : "artboard";
}
function shouldBeginCanvasMarquee(pointerHit: MarqueeGestureHit): boolean {
  return (
    pointerHit.bare &&
    pointerHit.pointerType === "mouse" &&
    pointerHit.button === 0 &&
    ((pointerHit.tool ?? "select") === "select" || pointerHit.tool === "vector")
  );
}
function isCanvasContextMenuPointer(pointerHit: ContextMenuHit): boolean {
  return pointerHit.button !== 2 || pointerHit.pointerType === "touch"
    ? false
    : pointerHit.chrome == null ||
        pointerHit.chrome === "set-box-pad" ||
        pointerHit.chrome === "focus-overlay" ||
        pointerHit.chrome === "face-overlay" ||
        pointerHit.chrome === "set-overlay" ||
        pointerHit.chrome === "comments";
}
function canvasContextMenuTarget(hitTarget: ContextMenuHitTarget): CanvasContextMenuTarget {
  return hitTarget.blanket === true
    ? null
    : hitTarget.object != null
      ? {
          kind: "object",
          id: hitTarget.object,
        }
      : hitTarget.chrome == null || hitTarget.chrome === "set-box-pad"
        ? hitTarget.file != null
          ? {
              kind: "artboard",
              file: hitTarget.file,
            }
          : {
              kind: "canvas",
            }
        : hitTarget.file != null &&
            [
              "title",
              "focus-overlay",
              "face-overlay",
              "set-overlay",
            ].includes(hitTarget.chrome)
          ? {
              kind: "artboard",
              file: hitTarget.file,
            }
          : null;
}
function shouldPassFileDropThroughOverlay(pointerHit: FileDropHit): boolean {
  return (
    pointerHit.filesDrag &&
    (pointerHit.chrome === "face-overlay" || pointerHit.chrome === "set-overlay")
  );
}
function applyElementRectStyle(element?: (Element & { style?: CSSStyleDeclaration }) | null, rect?: Rectangle | null): void {
  !element ||
    !rect ||
    // 断言依据：框选元素挂到 div 的 ref 上，带 style；Element 类型里没有 style 字段。
    ((element.style!.left = String(rect.x) + "px"),
    (element.style!.top = String(rect.y) + "px"),
    (element.style!.width = String(rect.w) + "px"),
    (element.style!.height = String(rect.h) + "px"));
}
function objectsWithinCanvasMarquee(
  manifest: MarqueeManifest,
  rect: Rectangle,
  selection: MarqueeSelection,
): { files: Set<string>; notes: Set<string> } {
  let hitFiles: Set<string> = new Set(selection.files);
  for (let artboard of manifest.artboards)
    inclusiveRectIntersects(rect, artboard) && hitFiles.add(artboard.file);
  let hitNotes: Set<string> = new Set(selection.notes);
  for (let annotation of manifest.annotations) {
    let isHit: boolean,
      rotation: number = annotationRotation(annotation);
    if (
      annotation.kind === "line" ||
      annotation.kind === "arrow" ||
      annotation.kind === "pen"
    ) {
      let expandedRect: Rectangle = expandHitTestRect(
        rect,
        getAnnotationStrokeWidth(annotation) / 2,
      );
      isHit =
        annotation.kind === "pen"
          ? inclusiveRectIntersects(
              expandedRect,
              rotatedAnnotationBounds(
                annotation,
                manifest.annBox(annotation),
              ),
            ) && penIntersectsMarquee(annotation, expandedRect)
          : lineIntersectsMarquee(annotation, expandedRect);
    } else
      isHit = rotation
        ? rotatedRectCorner(manifest.annBox(annotation), rotation, rect)
        : inclusiveRectIntersects(rect, manifest.annBox(annotation));
    isHit && hitNotes.add(annotation.id);
  }
  return {
    files: hitFiles,
    notes: hitNotes,
  };
}
function penIntersectsMarquee(annotation: CanvasAnnotation & { kind: "pen" }, rect: Rectangle): boolean {
  let entry: PenPoint[] | undefined = penHitTestPointsCache.get(annotation);
  if (!entry) {
    let [pathViewBox, rotationAngle]: [{ w: number; h: number }, number] = [
        annotationPathViewBox(annotation.d),
        annotationRotation(annotation),
      ],
      rotationCenter: { x: number; y: number } = {
        x: annotation.x + annotation.w / 2,
        y: annotation.y + annotation.h / 2,
      };
    entry = parsePenPath(annotation.d).map(
      (penPoint: PenPoint): PenPoint => {
        let scaledPoint: { x: number; y: number } = {
          x: annotation.x + (penPoint.x * annotation.w) / pathViewBox.w,
          y: annotation.y + (penPoint.y * annotation.h) / pathViewBox.h,
        };
        return {
          move: penPoint.move,
          ...(rotationAngle
            ? rotatePoint(scaledPoint, rotationCenter, rotationAngle)
            : scaledPoint),
        };
      },
    );
    penHitTestPointsCache.set(annotation, entry);
  }
  let previousPoint: PenPoint | null = null;
  for (let point of entry) {
    let segmentStart: PenPoint = point.move || !previousPoint ? point : previousPoint;
    if (
      lineIntersectsMarquee(
        {
          x: segmentStart.x,
          y: segmentStart.y,
          x2: point.x,
          y2: point.y,
        },
        rect,
      )
    )
      return true;
    previousPoint = point;
  }
  return false;
}
function lineIntersectsMarquee(line: MarqueeLine, rect: Rectangle): boolean {
  let deltaX: number = line.x2 - line.x,
    deltaY: number = line.y2 - line.y,
    tEnter: number = 0,
    tExit: number = 1;
  for (let [edgeDirection, edgeDistance] of [
    [-deltaX, line.x - rect.x],
    [deltaX, rect.x + rect.w - line.x],
    [-deltaY, line.y - rect.y],
    [deltaY, rect.y + rect.h - line.y],
  ] as [number, number][]) {
    if (edgeDirection === 0) {
      if (edgeDistance < 0) return false;
      continue;
    }
    edgeDirection < 0
      ? (tEnter = Math.max(tEnter, edgeDistance / edgeDirection))
      : (tExit = Math.min(tExit, edgeDistance / edgeDirection));
    if (tEnter > tExit) return false;
  }
  return true;
}
export {
  applyElementRectStyle,
  artboardOverlayIdPrefixes,
  canvasContextMenuTarget,
  canvasContextMenuTargetFromElement,
  canvasFacePointerAction,
  expandHitTestRect,
  inclusiveRectIntersects,
  isCanvasContextMenuPointer,
  lineIntersectsMarquee,
  objectsWithinCanvasMarquee,
  penHitTestPointsCache,
  penIntersectsMarquee,
  selectionPointerDownDecision,
  shouldBeginCanvasMarquee,
  shouldPassFileDropThroughOverlay,
};
export function installCanvasHitTesting(): () => void {
  return () => {
    canvasContextMenuTargetFromElement = (element: EventTarget): CanvasContextMenuTarget => {
      let readAttribute: (attributeName: string) => string | null | undefined = (attributeName: string): string | null | undefined =>
        element instanceof Element
          ? element.closest("[" + attributeName + "]")?.getAttribute(attributeName)
          : null;
      return canvasContextMenuTarget({
        object: readAttribute("data-mega-annotation"),
        chrome: readAttribute("data-mega-chrome"),
        file: readAttribute("data-mega-artboard"),
        blanket: readAttribute("data-mega-pan-blanket") != null,
      });
    };
    artboardOverlayIdPrefixes = {
      "face-overlay": "mega-artboard-face-",
      "set-overlay": "mega-artboard-set-",
      "focus-overlay": "mega-artboard-overlay-",
    };
    inclusiveRectIntersects = (rectA: Rectangle, rectB: Rectangle): boolean =>
      rectA.x <= rectB.x + rectB.w &&
      rectB.x <= rectA.x + rectA.w &&
      rectA.y <= rectB.y + rectB.h &&
      rectB.y <= rectA.y + rectA.h;
    expandHitTestRect = (rect: Rectangle, margin: number): Rectangle => ({
      x: rect.x - margin,
      y: rect.y - margin,
      w: rect.w + 2 * margin,
      h: rect.h + 2 * margin,
    });
    penHitTestPointsCache = new WeakMap();
  };
}
