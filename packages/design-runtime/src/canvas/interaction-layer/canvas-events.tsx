import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { OutlineDcOutlineHandler } from "../../editor/outline/dc-outline";
import { canvasContextMenuTargetFromElement } from "../hit-testing";
import { constrainLineAngle } from "../../editor/svg/drawing";
import { focusCanvasDocument } from "../focus";
import { freehandDrawingAnnotation } from "../interaction-geometry";
import type { FreehandAnnotationDraft } from "../interaction-geometry";
import { freehandSimplifyTolerance } from "../interaction-geometry";
import { isPrimaryModifierEvent } from "../interaction-geometry";
import { maximumArtboardSize } from "../interaction-geometry";
import { minimumArtboardSize } from "../interaction-geometry";
import { supportsClickPlacement } from "../../editor/tools";
import type { Artboard } from "../../contracts/canvas";
import type { Point, Rectangle } from "../../contracts/geometry";
import type { Viewport } from "../viewport-store";

/** 画布右键菜单命中的目标。 */
export type CanvasMenuTarget =
  | { kind: "object"; id: string }
  | { kind: "artboard"; file: string }
  | { kind: "canvas" };

/** 菜单打开位置；键盘触发时不带指针坐标来源。 */
interface CanvasMenuPoint {
  x: number;
  y: number;
  keyboard?: boolean;
}

/** 画布上下文菜单的外部依赖。 */
interface CanvasContextMenuDeps {
  readonly isContextMenuPointerEvent: (event: PointerEvent) => boolean;
  readonly isEventInsideTarget: (event: { target: EventTarget | null; currentTarget: Element }) => boolean;
  readonly onCanvasMenu: ((target: CanvasMenuTarget, point: CanvasMenuPoint) => void) | null | undefined;
  readonly handleCanvasMenu: (target: CanvasMenuTarget, point: CanvasMenuPoint) => void;
  readonly deferredContextClick: { contextmenu(): boolean; clear(): void; down(event: ReactPointerEvent<HTMLElement>, target: CanvasMenuTarget): void };
  readonly scrimRightClickRef: { current: { x: number; y: number } | null };
  readonly isCanvasInertRef: { readonly current: boolean };
  readonly activeGesturesRef: { readonly current: ReadonlySet<string> };
  readonly fullscreenFileRef: { readonly current: string | null };
}

/** 在画布上右键或长按时运行：识别点击目标（画板、对象或空白处），阻止系统菜单并在指针或键盘位置打开画布右键菜单。 */
export function openCanvasContextMenu(deps: CanvasContextMenuDeps, event: ReactMouseEvent<HTMLElement>): void {
          if (
            deps.onCanvasMenu == null ||
            deps.fullscreenFileRef.current != null ||
            deps.isCanvasInertRef.current ||
            OutlineDcOutlineHandler(event.target)
          )
            return;
          if (deps.deferredContextClick.contextmenu()) return void event.preventDefault();
          let menuTarget: CanvasMenuTarget | null =
              deps.isEventInsideTarget(event) && deps.activeGesturesRef.current.size === 0
                ? canvasContextMenuTargetFromElement(
                    event.target,
                  )
                : null,
            lastPress: { x: number; y: number } | null = deps.scrimRightClickRef.current;
          deps.scrimRightClickRef.current = null;
          if (menuTarget === null) return;
          let isStillPress: boolean =
            lastPress !== null &&
            Math.hypot(
              event.clientX - lastPress.x,
              event.clientY - lastPress.y,
            ) <= 3;
          if (lastPress !== null && !isStillPress)
            return void event.preventDefault();
          // 该判定只读取 pointerType、button 与 target 三个字段。
          if (
            (event.button >= 0 &&
              !isStillPress &&
              deps.isContextMenuPointerEvent({
                pointerType: "mouse",
                button: 2,
                target: event.target,
              // 该对象只提供判定读取的三个字段。
              } as PointerEvent)) ||
            (event.button < 0 && event.defaultPrevented)
          )
            return;
          event.preventDefault();
          let isTouchOrPen: boolean =
              "pointerType" in event.nativeEvent &&
              ["touch", "pen"].includes(
                String(event.nativeEvent.pointerType),
              ),
            keyboardAnchorRect: DOMRect | null =
              event.button < 0 && !isTouchOrPen && event.target instanceof Element
                ? event.target.getBoundingClientRect()
                : null;
          deps.handleCanvasMenu(
            menuTarget,
            keyboardAnchorRect
              ? {
                  x: keyboardAnchorRect.left,
                  y: keyboardAnchorRect.bottom,
                  keyboard: true,
                }
              : {
                  x: event.clientX,
                  y: event.clientY,
                },
          );
        }

/** 在画布空白处按下指针时运行：按当前工具添加批注、拖出新画板、放置形状、绘制线条或箭头、自由绘制，或在选择工具下开始框选或清空选中。 */
type CanvasBackgroundPressDependencies = {
  readonly shouldPanFromTarget: (event: PointerEvent) => boolean;
  readonly isPanPointerEvent: (event: PointerEvent) => boolean;
  readonly shouldStartMarquee: (event: PointerEvent) => boolean;
  readonly clientToCanvasPoint: (clientX: number, clientY: number, rect: DOMRect) => Point;
  readonly beginMarquee: (event: ReactPointerEvent<HTMLElement>, options: { origin: { kind: "canvas" | "artboard"; file?: string }; mode: string; toggle?: boolean; capture: Element; onStillRelease?: () => void }) => void;
  readonly isEventInsideTarget: (event: { target: EventTarget | null; currentTarget: Element }) => boolean;
  readonly trackPointerGesture: (kind: string, buttonMask?: number) => void;
  readonly camera: { get(): Viewport };
  readonly manifest: { artboards: readonly Artboard[] };
  readonly onAddAnnotation: ((x: number, y: number) => void) | undefined;
  readonly onAddPen: ((annotation: Rectangle) => void) | undefined;
  readonly onAddShape: ((tool: string | null | undefined, rect: Rectangle, direction: Point) => void) | undefined;
  readonly onClearSelection: () => void;
  readonly onDrawArtboard: ((rect: Rectangle) => void) | undefined;
  readonly onPlaceBlocked: ((tool: string | null | undefined, reason: string) => void) | undefined;
  readonly onPlaceTool: ((tool: string, file: string, rect: Rectangle, direction: Point) => void) | undefined;
  readonly deferredContextClick: { clear(): void; down(event: ReactPointerEvent<HTMLElement>, target: CanvasMenuTarget): void };
  readonly isCanvasInertRef: { readonly current: boolean };
  readonly activeGesturesRef: { readonly current: ReadonlySet<string> };
  readonly trackGesture: (kind: string, isActive: boolean) => void;
  readonly enteredFileRef: { readonly current: string | null };
  readonly canEditCanvasRef: { readonly current: boolean };
  readonly blockedFiles: ReadonlySet<string>;
  readonly fullscreenFileRef: { readonly current: string | null };
  readonly setPointerGhost: (rect: Rectangle | null) => void;
  readonly backgroundPressRef: { current: boolean };
  readonly setShapeDraft: (draft: ({ tool: string | null | undefined; onCanvas: boolean; dirX: number; dirY: number } & Rectangle) | null) => void;
  readonly setFrameDraft: (draft: FreehandAnnotationDraft | null) => void;
  readonly armedToolRef: { readonly current: string | null | undefined };
  readonly spaceHeldRef: { readonly current: boolean };
};

export function pressCanvasBackground(deps: CanvasBackgroundPressDependencies, event: ReactPointerEvent<HTMLElement>): void {
          deps.deferredContextClick.clear();
          if (!!deps.isEventInsideTarget(event) && !deps.activeGesturesRef.current.has("marquee")) {
            if (
              !deps.spaceHeldRef.current &&
              deps.armedToolRef.current === "note" &&
              event.button === 0 &&
              deps.fullscreenFileRef.current == null &&
              (!(event.target instanceof Element) ||
                event.target.closest("[data-mega-chrome]") == null)
            ) {
              event.preventDefault();
              event.stopPropagation();
              focusCanvasDocument();
              let canvasRect: DOMRect =
                event.currentTarget.getBoundingClientRect();
              deps.onAddAnnotation?.(
                deps.camera.get().x +
                  (event.clientX - canvasRect.left) / deps.camera.get().scale,
                deps.camera.get().y +
                  (event.clientY - canvasRect.top) / deps.camera.get().scale,
              );
              return;
            }
            if (
              !deps.spaceHeldRef.current &&
              deps.armedToolRef.current === "frame" &&
              event.button === 0 &&
              deps.fullscreenFileRef.current == null &&
              (!(event.target instanceof Element) ||
                event.target.closest("[data-mega-chrome]") == null)
            ) {
              beginArtboardDrawing(deps, event);
              return;
            }
            if (
              !deps.spaceHeldRef.current &&
              deps.canEditCanvasRef.current &&
              supportsClickPlacement(deps.armedToolRef.current) &&
              event.button === 0 &&
              event.isPrimary &&
              !deps.backgroundPressRef.current &&
              deps.fullscreenFileRef.current == null &&
              (!(event.target instanceof Element) ||
                event.target.closest("[data-mega-chrome]") == null)
            ) {
              beginShapePlacement(deps, event);
              return;
            }
            if (
              !deps.spaceHeldRef.current &&
              deps.canEditCanvasRef.current &&
              deps.armedToolRef.current === "draw" &&
              deps.onAddPen &&
              event.button === 0 &&
              event.isPrimary &&
              !deps.backgroundPressRef.current &&
              deps.fullscreenFileRef.current == null &&
              event.target instanceof Element &&
              event.target.closest("[data-mega-chrome]") == null &&
              event.target.closest("[data-mega-artboard]") == null
            ) {
              beginFreehandDrawing(deps, event);
              return;
            }
            if (
              !deps.spaceHeldRef.current &&
              deps.fullscreenFileRef.current == null &&
              deps.shouldStartMarquee(event.nativeEvent)
            ) {
              deps.beginMarquee(event, {
                origin: {
                  kind: "canvas",
                },
                mode: isPrimaryModifierEvent(event)
                  ? "deep"
                  : "plain",
                toggle: event.shiftKey,
                capture: event.currentTarget,
                onStillRelease: event.shiftKey ? undefined : deps.onClearSelection,
              });
              return;
            }
            (event.target === event.currentTarget ||
              (event.target instanceof Element &&
                event.target.getAttribute("data-mega-chrome") ===
                  "set-box-pad")) &&
              event.button === 0 &&
              !event.shiftKey &&
              deps.onClearSelection();
            if (
              deps.fullscreenFileRef.current == null &&
              (deps.isPanPointerEvent(event.nativeEvent) ||
                (event.button === 0 && deps.shouldPanFromTarget(event.nativeEvent)))
            ) {
              deps.trackGesture("pan", true);
              event.pointerType === "mouse" &&
                event.currentTarget.setAttribute("data-mega-grabbing", "");
              let menuTarget: CanvasMenuTarget | null =
                event.button === 2 && !deps.isCanvasInertRef.current
                  ? canvasContextMenuTargetFromElement(
                      event.target,
                    )
                  : null;
              menuTarget !== null && deps.deferredContextClick.down(event, menuTarget);
              deps.trackPointerGesture(
                "pan",
                event.button === 1 ? 4 : event.button === 2 ? 2 : 1,
              );
            }
          }
        }

/** 拖出画板并在释放时提交；取消只清除预览。 */
function beginArtboardDrawing(deps: Pick<CanvasBackgroundPressDependencies, "clientToCanvasPoint" | "trackGesture" | "trackPointerGesture" | "setPointerGhost" | "onDrawArtboard">, event: ReactPointerEvent<HTMLElement>): void {
event.preventDefault();
event.stopPropagation();
focusCanvasDocument();
let canvasRect: DOMRect =
    event.currentTarget.getBoundingClientRect(),
  startPoint: Point = deps.clientToCanvasPoint(
    event.clientX,
    event.clientY,
    canvasRect,
  );
deps.trackGesture("frame-tool", true);
deps.trackPointerGesture("frame-tool");
let getDragRect: (moveEvent: PointerEvent) => Rectangle = (moveEvent: PointerEvent): Rectangle => {
    let endPoint: Point = deps.clientToCanvasPoint(
      moveEvent.clientX,
      moveEvent.clientY,
      canvasRect,
    );
    return {
      x: Math.min(startPoint.x, endPoint.x),
      y: Math.min(startPoint.y, endPoint.y),
      w: Math.abs(endPoint.x - startPoint.x),
      h: Math.abs(endPoint.y - startPoint.y),
    };
  },
  previewDragRect: (moveEvent: PointerEvent) => void = (moveEvent: PointerEvent): void =>
    deps.setPointerGhost(getDragRect(moveEvent)),
  finishDrag: (upEvent: PointerEvent) => void = (upEvent: PointerEvent): void => {
    window.removeEventListener(
      "pointermove",
      previewDragRect,
    );
    window.removeEventListener(
      "pointerup",
      finishDrag,
    );
    window.removeEventListener(
      "pointercancel",
      cancelDrag,
    );
    deps.setPointerGhost(null);
    deps.trackGesture("frame-tool", false);
    let dragRect: Rectangle = getDragRect(upEvent);
    dragRect.w < 8 && dragRect.h < 8
      ? deps.onDrawArtboard?.({
          x: dragRect.x,
          y: dragRect.y,
          w: 0,
          h: 0,
        })
      : deps.onDrawArtboard?.({
          x: Math.round(dragRect.x),
          y: Math.round(dragRect.y),
          w: Math.round(
            Math.min(
              maximumArtboardSize.w,
              Math.max(
                dragRect.w,
                minimumArtboardSize.w,
              ),
            ),
          ),
          h: Math.round(
            Math.min(
              maximumArtboardSize.h,
              Math.max(
                dragRect.h,
                minimumArtboardSize.h,
              ),
            ),
          ),
        });
  },
  cancelDrag: () => void = (): void => {
    window.removeEventListener(
      "pointermove",
      previewDragRect,
    );
    window.removeEventListener(
      "pointerup",
      finishDrag,
    );
    window.removeEventListener(
      "pointercancel",
      cancelDrag,
    );
    deps.setPointerGhost(null);
    deps.trackGesture("frame-tool", false);
  };
window.addEventListener("pointermove", previewDragRect);
window.addEventListener("pointerup", finishDrag);
window.addEventListener(
  "pointercancel",
  cancelDrag,
);
}

/** 放置工具算出的外框：几何加方向。 */
interface PlacementRect extends Rectangle {
  dirX: number;
  dirY: number;
}

/** 放置形状并处理释放、指针取消和 Escape。 */
function beginShapePlacement(deps: Pick<CanvasBackgroundPressDependencies, "armedToolRef" | "manifest" | "enteredFileRef" | "blockedFiles" | "onAddShape" | "onPlaceBlocked" | "clientToCanvasPoint" | "camera" | "backgroundPressRef" | "trackGesture" | "setShapeDraft" | "canEditCanvasRef" | "onPlaceTool">, event: ReactPointerEvent<HTMLElement>): void {
event.preventDefault();
event.stopPropagation();
focusCanvasDocument();
let activeTool: string | null | undefined = deps.armedToolRef.current,
  artboardFile: string | null =
    (event.target instanceof Element
      ? event.target.closest("[data-mega-artboard]")
      : null
    )?.getAttribute("data-mega-artboard") ?? null,
  hitBoard: Artboard | null | undefined =
    artboardFile != null
      ? deps.manifest.artboards.find(
          (board: Artboard): boolean => board.file === artboardFile,
        )
      : null,
  isFramelessOther: boolean =
    hitBoard?.frameless === true &&
    deps.enteredFileRef.current !== artboardFile,
  outsideFile: string | null = isFramelessOther ? null : artboardFile,
  targetBoard: Artboard | null | undefined = isFramelessOther ? null : hitBoard;
if (
  targetBoard
    ? deps.blockedFiles.has(targetBoard.file)
    : outsideFile != null || !deps.onAddShape
) {
  deps.onPlaceBlocked?.(activeTool, targetBoard ? "blocked" : "outside");
  return;
}
let canvasRect: DOMRect =
    event.currentTarget.getBoundingClientRect(),
  startPoint: Point = deps.clientToCanvasPoint(
    event.clientX,
    event.clientY,
    canvasRect,
  ),
  pointerId: number = event.pointerId,
  getScale: () => number = (): number => deps.camera.get().scale,
  isLineTool: boolean = activeTool === "arrow" || activeTool === "line",
  computePlacementRect: (pointerEvent: PointerEvent) => PlacementRect = (pointerEvent: PointerEvent): PlacementRect => {
    let endPoint: Point = deps.clientToCanvasPoint(
        pointerEvent.clientX,
        pointerEvent.clientY,
        canvasRect,
      ),
      constrainedPoint: Point =
        pointerEvent.shiftKey && isLineTool
          ? constrainLineAngle(startPoint, endPoint)
          : endPoint,
      width: number = Math.abs(constrainedPoint.x - startPoint.x),
      height: number = Math.abs(constrainedPoint.y - startPoint.y);
    pointerEvent.shiftKey &&
      !isLineTool &&
      (width = height = Math.max(width, height));
    return {
      x:
        constrainedPoint.x < startPoint.x
          ? startPoint.x - width
          : startPoint.x,
      y:
        constrainedPoint.y < startPoint.y
          ? startPoint.y - height
          : startPoint.y,
      w: width,
      h: height,
      dirX: constrainedPoint.x >= startPoint.x ? 1 : -1,
      dirY: constrainedPoint.y >= startPoint.y ? 1 : -1,
    };
  };
deps.backgroundPressRef.current = true;
deps.trackGesture("place-tool", true);
let snapTinyToPoint: (rect: PlacementRect) => PlacementRect = (rect: PlacementRect): PlacementRect => {
    let [widthPx, heightPx]: [number, number] = [
      rect.w * getScale(),
      rect.h * getScale(),
    ];
    return (
      isLineTool
        ? widthPx > 4 || heightPx > 4
        : widthPx > 4 && heightPx > 4
    )
      ? rect
      : {
          ...rect,
          x: startPoint.x,
          y: startPoint.y,
          w: 0,
          h: 0,
        };
  },
  lastRect: PlacementRect | null = null,
  handlePointerMove: (moveEvent: PointerEvent) => void = (moveEvent: PointerEvent): void => {
    if (moveEvent.pointerId !== pointerId) return;
    let rect: PlacementRect = computePlacementRect(moveEvent),
      screenDistanceSq: number =
        (rect.w * rect.w + rect.h * rect.h) *
        getScale() *
        getScale();
    (!lastRect && screenDistanceSq <= 16) ||
      ((lastRect = rect),
      deps.setShapeDraft({
        tool: activeTool,
        ...rect,
        onCanvas: !targetBoard,
      }));
  },
  endPlacement: () => void = (): void => {
    window.removeEventListener(
      "pointermove",
      handlePointerMove,
    );
    window.removeEventListener(
      "pointerup",
      handlePointerUp,
    );
    window.removeEventListener(
      "pointercancel",
      handlePointerCancel,
    );
    window.removeEventListener(
      "keydown",
      handleKeyDown,
      true,
    );
    deps.backgroundPressRef.current = false;
    deps.setShapeDraft(null);
    deps.trackGesture("place-tool", false);
  },
  handlePointerUp: (upEvent: PointerEvent) => void = (upEvent: PointerEvent): void => {
    if (
      upEvent.pointerId !== pointerId ||
      (endPlacement(), !deps.canEditCanvasRef.current)
    )
      return;
    let finalRect: PlacementRect = lastRect ?? computePlacementRect(upEvent),
      placedRect: PlacementRect = lastRect
        ? snapTinyToPoint(finalRect)
        : {
            ...finalRect,
            x: startPoint.x,
            y: startPoint.y,
            w: 0,
            h: 0,
          },
      direction: Point = {
        x: finalRect.dirX,
        y: finalRect.dirY,
      },
      relativeRect: Rectangle = {
        x: Math.round(placedRect.x - (targetBoard?.x ?? 0)),
        y: Math.round(placedRect.y - (targetBoard?.y ?? 0)),
        w: Math.round(placedRect.w),
        h: Math.round(placedRect.h),
      };
    targetBoard
      // 运行时保证：放置形状时已经有选中的工具。
      ? deps.onPlaceTool?.(activeTool!, targetBoard.file, relativeRect, direction)
      : deps.onAddShape?.(activeTool, relativeRect, direction);
  },
  handlePointerCancel: (cancelEvent: PointerEvent) => void = (cancelEvent: PointerEvent): void => {
    cancelEvent.pointerId === pointerId && endPlacement();
  },
  handleKeyDown: (keyEvent: KeyboardEvent) => void = (keyEvent: KeyboardEvent): void => {
    keyEvent.key === "Escape" &&
      (keyEvent.preventDefault(),
      keyEvent.stopPropagation(),
      endPlacement());
  };
window.addEventListener("pointermove", handlePointerMove);
window.addEventListener("pointerup", handlePointerUp);
window.addEventListener(
  "pointercancel",
  handlePointerCancel,
);
window.addEventListener(
  "keydown",
  handleKeyDown,
  true,
);
}

/** 采集画笔轨迹并处理释放、指针取消和 Escape。 */
function beginFreehandDrawing(deps: Pick<CanvasBackgroundPressDependencies, "camera" | "backgroundPressRef" | "trackGesture" | "clientToCanvasPoint" | "setFrameDraft" | "canEditCanvasRef" | "onAddPen">, event: ReactPointerEvent<HTMLElement>): void {
event.preventDefault();
event.stopPropagation();
focusCanvasDocument();
let canvasRect: DOMRect =
    event.currentTarget.getBoundingClientRect(),
  pointerId: number = event.pointerId,
  points: [number, number][] = [[event.clientX, event.clientY]],
  distanceThresholdSq: number = 4,
  getTolerance: () => number = (): number =>
    freehandSimplifyTolerance / deps.camera.get().scale;
deps.backgroundPressRef.current = true;
deps.trackGesture("place-tool", true);
let updatePreview: () => void = (): void => {
    let canvasPoints: Point[] = points.map(
      ([clientX, clientY]: [number, number]): Point =>
        deps.clientToCanvasPoint(clientX, clientY, canvasRect),
    );
    deps.setFrameDraft(
      freehandDrawingAnnotation(
        canvasPoints,
        getTolerance(),
        false,
      ),
    );
  },
  handlePointerMove: (moveEvent: PointerEvent) => void = (moveEvent: PointerEvent): void => {
    if (moveEvent.pointerId !== pointerId) return;
    let [lastX, lastY]: [number, number] = points[points.length - 1];
    (moveEvent.clientX - lastX) ** 2 +
      (moveEvent.clientY - lastY) ** 2 <
      distanceThresholdSq ||
      (points.push([moveEvent.clientX, moveEvent.clientY]),
      points.length > 3e3 &&
        ((points = points.filter(
          (point: [number, number], index: number): boolean =>
            index % 2 === 0,
        )),
        (distanceThresholdSq *= 4)),
      updatePreview());
  },
  endDrawing: () => void = (): void => {
    window.removeEventListener(
      "pointermove",
      handlePointerMove,
    );
    window.removeEventListener(
      "pointerup",
      handlePointerUp,
    );
    window.removeEventListener(
      "pointercancel",
      handlePointerCancel,
    );
    window.removeEventListener(
      "keydown",
      handleKeyDown,
      true,
    );
    deps.backgroundPressRef.current = false;
    deps.setFrameDraft(null);
    deps.trackGesture("place-tool", false);
  },
  handlePointerUp: (upEvent: PointerEvent) => void = (upEvent: PointerEvent): void => {
    // beginFreehandDrawing 只在 onAddPen 存在时被调用。
    upEvent.pointerId === pointerId &&
      (endDrawing(),
      !(!deps.canEditCanvasRef.current || points.length < 2) &&
        deps.onAddPen!(
          freehandDrawingAnnotation(
            points.map(
              ([clientX, clientY]: [number, number]): Point =>
                deps.clientToCanvasPoint(clientX, clientY, canvasRect),
            ),
            getTolerance(),
          ),
        ));
  },
  handlePointerCancel: (cancelEvent: PointerEvent) => void = (cancelEvent: PointerEvent): void => {
    cancelEvent.pointerId === pointerId && endDrawing();
  },
  handleKeyDown: (keyEvent: KeyboardEvent) => void = (keyEvent: KeyboardEvent): void => {
    keyEvent.key === "Escape" &&
      (keyEvent.preventDefault(),
      keyEvent.stopPropagation(),
      endDrawing());
  };
window.addEventListener("pointermove", handlePointerMove);
window.addEventListener("pointerup", handlePointerUp);
window.addEventListener(
  "pointercancel",
  handlePointerCancel,
);
window.addEventListener(
  "keydown",
  handleKeyDown,
  true,
);
}
