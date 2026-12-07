/** Restored application module; prepare first, initialize in original order. */
import type { PointerEvent as ReactPointerEvent } from "react";
import type { Point } from "../../contracts/geometry";
import type {
  VectorAnchor,
  VectorContour,
  VectorPath,
  VectorPointSelection,
} from "../../contracts/vector";
import type {
  VectorControlsVisibility,
  VectorPathView,
} from "../../contracts/vector-editor";
import { reactForUseVectorEditor } from "../hooks/latest-callback";
import { blurVectorInput, captureVectorPointer, constrainVectorPointAngle, deleteVectorAnchor, moveVectorPart, previousContourAnchor, resetVectorControl, sameVectorPath, showVectorControls, vectorHitRadius, vectorPartPoint, VectorPathEditingConstant, TOUCH_HIT_RADIUS_PX, VectorPathEditingLimit, vectorUsesCoarsePointer } from "./path-editing";

/** useVectorEditor 的输入：路径、视图、工具与回调。 */
export interface VectorEditorRequest {
  path: VectorPath;
  view: VectorPathView;
  tool: "select" | "pen";
  selected?: VectorPointSelection;
  controls: VectorControlsVisibility;
  readOnly?: boolean;
  onLive: (path: VectorPath) => void;
  onCommit: (path: VectorPath, nextPath: VectorPath, isFinal?: boolean) => void;
  onSelect: (selection: VectorPointSelection | undefined) => void;
  onPanStart?: (event: ReactPointerEvent<SVGElement>) => void;
  onToolDone?: () => void;
}

/** 指针与键盘入口，直接展开到 SVG 手柄上。 */
export interface VectorEditorHandles {
  onPointerDown: (event: ReactPointerEvent<SVGElement>) => void;
  onPointerMove: (event: ReactPointerEvent<SVGElement>) => void;
  onPointerLeave: (event: ReactPointerEvent<SVGElement>) => void;
  onPointerUp: (event: ReactPointerEvent<SVGElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<SVGElement>) => void;
  handleKey: (event: KeyboardEvent) => boolean;
}

/** 会话状态与命令；draft 只在 pen 工具下增长。 */
export interface VectorEditorSession {
  handles: VectorEditorHandles;
  draft: Point[];
  hover: Point | undefined;
  hitRadiusPx: number;
  cancelSession: () => void;
  closeDraft: () => void;
  discardDraft: () => void;
  cancelPenDown: () => void;
}

/** 指针按下后的拖拽现场；moved 置真后才把变化写回路径。 */
interface VectorDragGesture {
  sel: VectorPointSelection;
  before: VectorPath;
  chordOrigin: Point | undefined;
  startModel: Point;
  grabOffset: Point;
  startScreen: Point;
  pointerId: number;
  moved: boolean;
  lastRaw?: Point;
}

function useVectorEditor(request: VectorEditorRequest): VectorEditorSession {
  let [value, setRequest]: [Point[], (next: Point[]) => void] = (0,
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
    reactForUseVectorEditor.useState)([] as Point[]),
    draftRef: { current: Point[] } = (0, reactForUseVectorEditor.useRef)([]),
    setDraft: (nextRequest: Point[]) => void = (0, reactForUseVectorEditor.useCallback)(
      (nextRequest: Point[]): void => {
        draftRef.current = nextRequest;
        setRequest(nextRequest);
      },
      [],
    ),
    [hoveredPoint, setHoveredPoint]: [Point | undefined, (next: Point | undefined) => void] = (0,
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
    reactForUseVectorEditor.useState)(undefined as Point | undefined),
    activePointerRef: { current: Point | undefined } = (0, reactForUseVectorEditor.useRef)(
      undefined,
    ),
    pointerTypeRef: { current: string } = (0, reactForUseVectorEditor.useRef)("mouse"),
    pointerIdRef: { current: number | undefined } = (0, reactForUseVectorEditor.useRef)(
      undefined,
    ),
    shiftKeyRef: { current: boolean } = (0, reactForUseVectorEditor.useRef)(false),
    pathRef: { current: VectorPath } = (0, reactForUseVectorEditor.useRef)(
      request.path,
    );
  pathRef.current = request.path;
  let viewRef: { current: VectorPathView } = (0, reactForUseVectorEditor.useRef)(
    request.view,
  );
  viewRef.current = request.view;
  let interactionModeRef: { current: "append" | "close" | undefined } = (0, reactForUseVectorEditor.useRef)(
      undefined,
    ),
    gestureRef: { current: VectorDragGesture | undefined } = (0, reactForUseVectorEditor.useRef)(
      undefined,
    ),
    livePathRef: { current: VectorPath | null } = (0, reactForUseVectorEditor.useRef)(null),
    hitRadius: number = vectorUsesCoarsePointer()
      ? TOUCH_HIT_RADIUS_PX
      : VectorPathEditingConstant,
    getPointAtEvent: (point: Point, radius: number) => VectorPointSelection | undefined = (0, reactForUseVectorEditor.useCallback)(
      (point: Point, radius: number): VectorPointSelection | undefined => {
        let modelRadius = radius / request.view.scale,
          radiusSquared = modelRadius * modelRadius,
          nearestDistance: VectorPointSelection | undefined,
          nearestPoint = radiusSquared,
          callback = (candidate: Point, candidateIndex: VectorPointSelection): void => {
            let deltaX = candidate.x - point.x,
              deltaY = candidate.y - point.y,
              distanceSquared = deltaX * deltaX + deltaY * deltaY;
            distanceSquared <= nearestPoint && ((nearestPoint = distanceSquared), (nearestDistance = candidateIndex));
          };
        request.path.contours.forEach(
          (contour: VectorContour, contourIndex: number): void => {
            contour.anchors.forEach(
              (anchor: VectorAnchor, anchorIndex: number): void => {
                callback(anchor, {
                  contour: contourIndex,
                  anchor: anchorIndex,
                  part: "anchor",
                });
                if (!(anchorIndex > 0 || contour.closed)) return;
                let getControlPoint = (controlPart: string): boolean =>
                  showVectorControls(
                    request.controls,
                    contour,
                    contourIndex,
                    anchorIndex,
                    controlPart,
                    request.selected,
                  );
                anchor.seg.kind === "quad"
                  ? getControlPoint("c") &&
                    callback(anchor.seg.c, {
                      contour: contourIndex,
                      anchor: anchorIndex,
                      part: "c",
                    })
                  : anchor.seg.kind === "cubic" &&
                    (getControlPoint("c") &&
                      callback(anchor.seg.c1, {
                        contour: contourIndex,
                        anchor: anchorIndex,
                        part: "c",
                      }),
                    getControlPoint("c2") &&
                      callback(anchor.seg.c2, {
                        contour: contourIndex,
                        anchor: anchorIndex,
                        part: "c2",
                      }));
              },
            );
          },
        );
        return nearestDistance;
      },
      [request.path, request.view.scale, request.controls, request.selected],
    ),
    getChordOrigin: (selection: VectorPointSelection) => Point | undefined = (0, reactForUseVectorEditor.useCallback)(
      (selection: VectorPointSelection): Point | undefined => {
        let contour: VectorContour | undefined = request.path.contours[selection.contour];
        if (!contour) return;
        let anchor: VectorAnchor | undefined = contour.anchors[selection.anchor];
        if (!anchor) return;
        if (selection.part === "c" && anchor.seg.kind === "cubic") {
          let previousAnchor: VectorAnchor | undefined = previousContourAnchor(
            contour,
            selection.anchor,
          );
          return previousAnchor
            ? {
                x: previousAnchor.x,
                y: previousAnchor.y,
              }
            : {
                x: anchor.x,
                y: anchor.y,
              };
        }
        if (selection.part !== "anchor")
          return {
            x: anchor.x,
            y: anchor.y,
          };
        let nextAnchor: VectorAnchor | undefined = previousContourAnchor(
          contour,
          selection.anchor,
        );
        return nextAnchor
          ? {
              x: nextAnchor.x,
              y: nextAnchor.y,
            }
          : undefined;
      },
      [request.path],
    ),
    handlePointerDown: (event: ReactPointerEvent<SVGElement>) => void = (0, reactForUseVectorEditor.useCallback)(
      (event: ReactPointerEvent<SVGElement>): void => {
        if (event.button !== 0) return;
        let modelPoint: Point = request.view.toModel(
          event.clientX,
          event.clientY,
        );
        if (request.readOnly) {
          request.tool !== "pen"
            ? request.onPanStart?.(event)
            : captureVectorPointer(
                event.currentTarget,
                event.pointerId,
              );
          return;
        }
        if (request.tool === "pen") {
          event.preventDefault();
          if (pointerIdRef.current !== undefined) return;
          blurVectorInput();
          let current: Point[] = draftRef.current,
            firstDraftPoint: Point =
              event.shiftKey && current.length > 0
                ? constrainVectorPointAngle(
                    current[current.length - 1],
                    modelPoint,
                  )
                : modelPoint;
          if (current.length >= 3) {
            let draftStart: Point = current[0],
              draftEnd: number =
                vectorHitRadius(event) / request.view.scale;
            if (
              Math.hypot(draftStart.x - firstDraftPoint.x, draftStart.y - firstDraftPoint.y) <=
              draftEnd
            ) {
              pointerIdRef.current = event.pointerId;
              interactionModeRef.current = "close";
              captureVectorPointer(
                event.currentTarget,
                event.pointerId,
              );
              return;
            }
          }
          setDraft([...current, firstDraftPoint]);
          interactionModeRef.current = "append";
          setHoveredPoint(firstDraftPoint);
          captureVectorPointer(
            event.currentTarget,
            event.pointerId,
          );
          return;
        }
        if (gestureRef.current) return;
        let selectedPoint: VectorPointSelection | undefined = getPointAtEvent(
          modelPoint,
          Math.max(vectorHitRadius(event), hitRadius),
        );
        request.onSelect(selectedPoint);
        if (!selectedPoint) {
          request.onPanStart?.(event);
          return;
        }
        blurVectorInput();
        event.preventDefault();
        captureVectorPointer(
          event.currentTarget,
          event.pointerId,
        );
        let selectedPartPoint: Point | undefined = vectorPartPoint(
          request.path,
          selectedPoint,
        );
        gestureRef.current = {
          sel: selectedPoint,
          before: request.path,
          chordOrigin: getChordOrigin(selectedPoint),
          startModel: modelPoint,
          grabOffset: selectedPartPoint
            ? {
                x: selectedPartPoint.x - modelPoint.x,
                y: selectedPartPoint.y - modelPoint.y,
              }
            : {
                x: 0,
                y: 0,
              },
          startScreen: {
            x: event.clientX,
            y: event.clientY,
          },
          pointerId: event.pointerId,
          moved: false,
        };
        livePathRef.current = null;
      },
      [
        request.readOnly,
        request.tool,
        request.view,
        request.path,
        value,
        getPointAtEvent,
        getChordOrigin,
      ],
    ),
    handlePointerMove: (pointerEvent: ReactPointerEvent<SVGElement>) => void = (0, reactForUseVectorEditor.useCallback)(
      (pointerEvent: ReactPointerEvent<SVGElement>): void => {
        let modelPoint: Point = request.view.toModel(
          pointerEvent.clientX,
          pointerEvent.clientY,
        );
        if (request.tool === "pen") {
          let draftPoints: Point[] = draftRef.current;
          pointerTypeRef.current = pointerEvent.pointerType;
          pointerEvent.buttons === 0 && (activePointerRef.current = modelPoint);
          setHoveredPoint(
            pointerEvent.shiftKey && draftPoints.length > 0
              ? constrainVectorPointAngle(
                  draftPoints[draftPoints.length - 1],
                  modelPoint,
                )
              : modelPoint,
          );
          return;
        }
        let current: VectorDragGesture | undefined = gestureRef.current;
        if (!current || pointerEvent.pointerId !== current.pointerId) return;
        if (!current.moved) {
          let screenDeltaX = pointerEvent.clientX - current.startScreen.x,
            screenDeltaY = pointerEvent.clientY - current.startScreen.y;
          if (Math.hypot(screenDeltaX, screenDeltaY) < VectorPathEditingLimit)
            return;
          current.moved = true;
          current.before = pathRef.current;
          let selectedPartPoint: Point | undefined = vectorPartPoint(
            current.before,
            current.sel,
          );
          selectedPartPoint &&
            (current.grabOffset = {
              x: selectedPartPoint.x - current.startModel.x,
              y: selectedPartPoint.y - current.startModel.y,
            });
          current.chordOrigin = getChordOrigin(current.sel);
        }
        let state: Point = {
            x: modelPoint.x + current.grabOffset.x,
            y: modelPoint.y + current.grabOffset.y,
          },
          shouldConstrain: Point = pointerEvent.shiftKey
            ? constrainVectorPointAngle(
                current.chordOrigin ?? {
                  x: current.startModel.x + current.grabOffset.x,
                  y: current.startModel.y + current.grabOffset.y,
                },
                state,
              )
            : state;
        current.lastRaw = state;
        let updatedPath: VectorPath = moveVectorPart(
          current.before,
          current.sel,
          shouldConstrain,
        );
        livePathRef.current = updatedPath;
        request.onLive(updatedPath);
      },
      [request.tool, request.view, request.onLive, value, getChordOrigin],
    ),
    handlePointerUp: (pointerEvent: ReactPointerEvent<SVGElement>) => void = (0, reactForUseVectorEditor.useCallback)(
      (pointerEvent: ReactPointerEvent<SVGElement>): void => {
        if (pointerIdRef.current === pointerEvent.pointerId) {
          pointerIdRef.current = undefined;
          interactionModeRef.current = undefined;
          let draftPoints: Point[] = draftRef.current,
            firstPoint: Point = draftPoints[0];
          if (firstPoint) {
            let viewTransform: VectorPathView = viewRef.current,
              modelPoint: Point = viewTransform.toModel(
                pointerEvent.clientX,
                pointerEvent.clientY,
              ),
              lastPoint: Point = draftPoints[draftPoints.length - 1],
              distanceToStart: Point =
                pointerEvent.shiftKey && draftPoints.length > 0 && lastPoint
                  ? constrainVectorPointAngle(lastPoint, modelPoint)
                  : modelPoint,
              pointToStart: number =
                vectorHitRadius(pointerEvent) / viewTransform.scale;
            Math.hypot(firstPoint.x - distanceToStart.x, firstPoint.y - distanceToStart.y) <=
              pointToStart && cancelGesture.current();
          }
          return;
        }
        let current: VectorDragGesture | undefined = gestureRef.current;
        if (
          !current ||
          pointerEvent.pointerId !== current.pointerId ||
          ((gestureRef.current = undefined), !current.moved)
        )
          return;
        let livePath: VectorPath | null = livePathRef.current;
        livePathRef.current = null;
        livePath &&
          !sameVectorPath(livePath, current.before) &&
          request.onCommit(current.before, livePath);
      },
      [request.onCommit],
    ),
    cancelSession: () => void = (0,
    reactForUseVectorEditor.useCallback)(() => {
      pointerIdRef.current = undefined;
      let current: VectorDragGesture | undefined = gestureRef.current;
      gestureRef.current = undefined;
      current &&
        ((livePathRef.current = null),
        current.moved && request.onLive(current.before));
    }, [request.onLive]);
  (0, reactForUseVectorEditor.useEffect)(() => {
    let callback = (keyboardEvent: KeyboardEvent): void => {
      if (keyboardEvent.key !== "Shift") return;
      let isShiftKeyDown = keyboardEvent.type === "keydown";
      shiftKeyRef.current = isShiftKeyDown;
      let current: VectorDragGesture | undefined = gestureRef.current;
      if (current && current.moved && current.lastRaw) {
        let shiftSelection: Point = isShiftKeyDown
            ? constrainVectorPointAngle(
                current.chordOrigin ?? {
                  x: current.startModel.x + current.grabOffset.x,
                  y: current.startModel.y + current.grabOffset.y,
                },
                current.lastRaw,
              )
            : current.lastRaw,
          updatedPath: VectorPath = moveVectorPart(
            current.before,
            current.sel,
            shiftSelection,
          );
        livePathRef.current = updatedPath;
        request.onLive(updatedPath);
      }
      if (request.tool === "pen" && activePointerRef.current) {
        let draftPoints: Point[] = draftRef.current;
        setHoveredPoint(
          isShiftKeyDown && draftPoints.length > 0
            ? constrainVectorPointAngle(
                draftPoints[draftPoints.length - 1],
                activePointerRef.current,
              )
            : activePointerRef.current,
        );
      }
    };
    (window).addEventListener("keydown", callback);
    (window).addEventListener("keyup", callback);
    return () => {
      (window).removeEventListener("keydown", callback);
      (window).removeEventListener("keyup", callback);
    };
  }, [request.tool, request.onLive]);
  (0, reactForUseVectorEditor.useEffect)(() => {
    request.tool !== "pen" &&
      ((pointerIdRef.current = undefined),
      draftRef.current.length > 0 && setDraft([]),
      resetInteraction());
  }, [request.tool]);
  function resetInteraction() {
    setHoveredPoint(undefined);
    activePointerRef.current = undefined;
  }
  function commitPath(items: Point[], constrain?: boolean) {
    let current: Point | undefined = activePointerRef.current;
    if (!current || items.length === 0) {
      resetInteraction();
      return;
    }
    let lastPoint: Point = items[items.length - 1];
    setHoveredPoint(
      constrain && lastPoint
        ? constrainVectorPointAngle(lastPoint, current)
        : current,
    );
  }
  function buildPath() {
    let current: Point[] = draftRef.current;
    if (current.length < 3) return;
    pointerIdRef.current = undefined;
    let anchors: VectorAnchor[] = current.map(
        (point: Point): VectorAnchor => ({
          x: point.x,
          y: point.y,
          seg: {
            kind: "line",
          },
        }),
      ),
      path: VectorPath = request.path;
    request.onCommit(path, {
      contours: [
        ...path.contours,
        {
          anchors: anchors,
          closed: true,
        },
      ],
    });
    setDraft([]);
    resetInteraction();
    request.onToolDone?.();
  }
  let cancelGesture: { current: () => void } = (0, reactForUseVectorEditor.useRef)(
    buildPath,
  );
  cancelGesture.current = buildPath;
  let handleKeyboard: (event: KeyboardEvent) => boolean = (0, reactForUseVectorEditor.useCallback)(
    (event: KeyboardEvent): boolean => {
      if (request.tool === "pen") {
        if (
          event.key === "Enter" &&
          !request.readOnly &&
          draftRef.current.length >= 3
        ) {
          event.preventDefault();
          buildPath();
          return true;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          pointerIdRef.current = undefined;
          setDraft([]);
          resetInteraction();
          request.onToolDone?.();
          return true;
        }
        if (event.key === "Backspace" && draftRef.current.length > 0) {
          event.preventDefault();
          let remainingDraft: Point[] = draftRef.current.slice(0, -1);
          setDraft(remainingDraft);
          interactionModeRef.current = undefined;
          commitPath(remainingDraft, event.shiftKey === true);
          return true;
        }
        if (event.key !== "Delete" && event.key !== "Backspace") return false;
      }
      if (
        (event.key === "Delete" || event.key === "Backspace") &&
        request.selected &&
        !request.readOnly
      ) {
        event.preventDefault();
        let current: VectorDragGesture | undefined = gestureRef.current;
        cancelSession();
        let basePath: VectorPath = current?.moved ? current.before : request.path,
          nextPath: VectorPath =
            request.selected.part === "anchor"
              ? deleteVectorAnchor(basePath, request.selected)
              : resetVectorControl(basePath, request.selected);
        nextPath !== basePath &&
          (request.onCommit(basePath, nextPath), request.onSelect(undefined));
        return true;
      }
      return false;
    },
    [request.tool, request.selected, request.readOnly, request.path],
  );
  return {
    handles: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerLeave: (pointerEvent: ReactPointerEvent<SVGElement>): void => {
        pointerEvent.pointerType === "touch"
          ? pointerTypeRef.current === "touch" && setHoveredPoint(undefined)
          : resetInteraction();
      },
      onPointerUp: handlePointerUp,
      onPointerCancel: (pointerEvent: ReactPointerEvent<SVGElement>): void => {
        if (pointerIdRef.current === pointerEvent.pointerId) {
          pointerIdRef.current = undefined;
          interactionModeRef.current = undefined;
          return;
        }
        let current: VectorDragGesture | undefined = gestureRef.current;
        if (current && pointerEvent.pointerId === current.pointerId) {
          cancelSession();
          return;
        }
      },
      handleKey: handleKeyboard,
    },
    draft: value,
    hover: hoveredPoint,
    hitRadiusPx: hitRadius,
    cancelSession: cancelSession,
    closeDraft: buildPath,
    discardDraft: (): void => {
      pointerIdRef.current = undefined;
      setDraft([]);
      resetInteraction();
      request.onToolDone?.();
    },
    cancelPenDown: (): void => {
      if (interactionModeRef.current === "append") {
        let remainingDraft: Point[] = draftRef.current.slice(0, -1);
        setDraft(remainingDraft);
        commitPath(remainingDraft, shiftKeyRef.current);
      } else interactionModeRef.current === "close" && (pointerIdRef.current = undefined);
      interactionModeRef.current = undefined;
    },
  };
}
export {
  useVectorEditor,
};
