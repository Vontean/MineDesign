import { activeResizeGuides, type SnapGuide, type SnapResult } from "../../editor/geometry/snapping";
import { annotationTransformSnapshot } from "../../editor/geometry/selection-transform";
import { artboardTransformSnapshot } from "../../editor/geometry/selection-transform";
import { bothTransformAxes } from "../interaction-geometry";
import { canvasTouchDragThresholdPixels } from "../interaction-geometry";
import { focusCanvasDocument } from "../focus";
import { resizeRect } from "../../editor/geometry/resize";
import { resizeRectKeepingAspect } from "../../editor/geometry/resize";
import { resizeRotatedRect } from "../../editor/geometry/rotation";
import { selectionScaleLimits } from "../../editor/geometry/selection-transform";
import { selectionTransformMembers, type SelectionTransformMember } from "../../editor/geometry/selection-transform";
import { selectionUniformScaleTransform } from "../../editor/geometry/selection-transform";
import { snapResize } from "../../editor/geometry/snapping";
import { transformAnnotationBounds } from "../../editor/geometry/selection-transform";
import { transformArtboardBounds } from "../../editor/geometry/selection-transform";
import { transformTouchedProperties, type TransformValues } from "../../editor/geometry/selection-transform";
import type { Artboard, CanvasAnnotation } from "../../contracts/canvas";
import type { Point, Rectangle, ResizeHandle, Size, SizeLimits } from "../../contracts/geometry";

/** 清单里的批注：恢复产物可能带契约之外的字段。 */
type ManifestAnnotation = Omit<CanvasAnnotation, "kind"> & {
  kind?: string;
  w?: number;
  h?: number;
  css?: Record<string, unknown>;
  video?: unknown;
  [key: string]: unknown;
};

/** 变换写入的画布清单。 */
interface SelectionManifest {
  artboards: Artboard[];
  annotations?: ManifestAnnotation[];
  [key: string]: unknown;
}

/** 选区里的便签条目。 */
/** 便签条目里的批注：交互层用同一套宽松字段描述恢复产物。 */
type NoteEntrySpec = Omit<CanvasAnnotation, "kind"> & {
  kind?: string;
  w?: number;
  h?: number;
  css?: Record<string, unknown>;
  video?: unknown;
};

interface NoteEntry {
  spec: ManifestAnnotation | NoteEntrySpec;
  box: Rectangle;
  bounds: Rectangle;
}

/** 变换后的选区框与成员位置。 */
export interface GroupTransformSnapshot {
  box: Rectangle;
  deg: number;
  members: SelectionTransformMember[];
}

/** 一次手势算出的变换：新框、角度与两类对象的写回函数。 */
interface SelectionTransform {
  box: Rectangle;
  deg: number;
  keys: ReadonlySet<string>;
  board(entry: Artboard): TransformValues;
  ann(entry: NoteEntry): TransformValues;
}

/** 手势的指针事件子集；旋转路径传入的合成事件只有坐标与目标。 */
interface HandlePointerEvent {
  button?: number;
  pointerId?: number;
  clientX: number;
  clientY: number;
  currentTarget?: Element;
  preventDefault?(): void;
  stopPropagation?(): void;
}

/** 拖动手柄的手势回调。 */
interface HandleGestureCallbacks {
  live(moveEvent: PointerEvent): void;
  commit(upEvent: PointerEvent): void;
  revert(): void;
  end?(): void;
}

/** 按下缩放或编组变换手柄时运行：捕获指针，移动超过 4px 后持续调用 live，松开时 commit，按 Esc、丢失捕获或手柄消失时 revert，最后清理监听。 */
export function trackHandleDragGesture(deps: { readonly trackPointerGesture: (kind: string, buttonMask?: number) => void; readonly activeGesturesRef: { readonly current: ReadonlySet<string> }; readonly trackGesture: (kind: string, isActive: boolean) => void; readonly canEditCanvas: boolean; readonly canEditCanvasRef: { readonly current: boolean } }, event: HandlePointerEvent,
      handleName: string,
      gestureCallbacks: HandleGestureCallbacks): void {
      if (event.button !== 0 || !deps.canEditCanvas || deps.activeGesturesRef.current.has("resize"))
        return;
      // 指针事件带这两个方法；旋转合成事件在 button 检查处已返回。
      event.preventDefault!();
      event.stopPropagation!();
      focusCanvasDocument();
      // 指针事件都带 currentTarget；ResizeMoveEvent 的类型省略了该字段。
      let pointerId: number = event.pointerId!,
        ancestor: Element | null = event.currentTarget!.closest(
          '[data-mega-chrome="' + handleName + '"]',
        ),
        capturePointer: (captureTarget?: Element | null) => void = (captureTarget?: Element | null): void => {
          try {
            captureTarget?.setPointerCapture(pointerId);
          } catch {}
        };
      // 指针事件都带 currentTarget。
      capturePointer(event.currentTarget!);
      deps.trackGesture("resize", true);
      deps.trackPointerGesture("resize");
      let [startX, startY]: [number, number] = [event.clientX, event.clientY],
        isHandleAlive: () => boolean = (): boolean =>
          !!ancestor?.isConnected && deps.canEditCanvasRef.current,
        hasMoved: boolean = false,
        handlePointerMove: (moveEvent: PointerEvent) => void = (moveEvent: PointerEvent): void => {
          if (moveEvent.pointerId === pointerId) {
            if (!isHandleAlive()) return handlePointerCancel();
            (!hasMoved &&
              Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) <
                4) ||
              ((hasMoved = true), gestureCallbacks.live(moveEvent));
          }
        },
        handleLostCapture: (lostCaptureEvent: PointerEvent) => void = (lostCaptureEvent: PointerEvent): void => {
          lostCaptureEvent.pointerId === pointerId && capturePointer(ancestor);
        },
        cleanup: () => void = (): void => {
          window.removeEventListener("pointermove", handlePointerMove);
          window.removeEventListener("pointerup", handlePointerUp);
          window.removeEventListener(
            "pointercancel",
            handlePointerCancel,
          );
          window.removeEventListener(
            "keydown",
            handleKeyDown,
            true,
          );
          document.removeEventListener(
            "lostpointercapture",
            handleLostCapture,
            true,
          );
          deps.trackGesture("resize", false);
          gestureCallbacks.end?.();
        },
        handlePointerUp: (upEvent: PointerEvent) => void = (upEvent: PointerEvent): void => {
          upEvent.pointerId === pointerId &&
            (cleanup(),
            hasMoved &&
              (isHandleAlive() ? gestureCallbacks.commit(upEvent) : gestureCallbacks.revert()));
        },
        handlePointerCancel: (cancelEvent?: PointerEvent) => void = (cancelEvent?: PointerEvent): void => {
          (cancelEvent && cancelEvent.pointerId !== pointerId) ||
            (cleanup(), hasMoved && gestureCallbacks.revert());
        },
        handleKeyDown: (keyEvent: KeyboardEvent) => void = (keyEvent: KeyboardEvent): void => {
          keyEvent.key === "Escape" &&
            (keyEvent.preventDefault(),
            keyEvent.stopImmediatePropagation(),
            handlePointerCancel());
        };
      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerCancel);
      window.addEventListener("keydown", handleKeyDown, true);
      document.addEventListener(
        "lostpointercapture",
        handleLostCapture,
        true,
      );
    }

/** 选中多个画板或便签并整体缩放或旋转时运行：记录变换前的快照，手势中把计算出的新几何写入画布清单并显示变换框，结束时提交或还原。 */
export function runSelectionTransformGesture(deps: { readonly trackHandleDragGestureBound: (event: HandlePointerEvent, kind: string, callbacks: HandleGestureCallbacks) => void; readonly onManifestChange: (manifest: SelectionManifest, shouldCommit: boolean, extra?: { transformed: { label: string; keys: ReadonlySet<string>; boards: ReadonlyMap<string, Artboard>; notes: ReadonlyMap<string, ManifestAnnotation> } }) => void; readonly manifestRef: { readonly current: SelectionManifest }; readonly selectedArtboardSpecs: readonly Artboard[]; readonly selectedNoteEntries: readonly NoteEntry[]; readonly setGroupTransformPreview: (preview: { box: Rectangle; deg: number; turning: boolean } | null) => void; readonly setGroupSnapTransforms: (updater: (previous: GroupTransformSnapshot[]) => GroupTransformSnapshot[]) => void; readonly selectionBox: Rectangle | null; readonly selectionRotation: number; readonly setSnapGuides: (guides: SnapGuide[] | null) => void }, pointerEvent: HandlePointerEvent,
      gestureLabel: string,
      touchedKeys: ReadonlySet<string>,
      computeTransform: (moveEvent: PointerEvent) => SelectionTransform | null,
      isRotated: boolean = false): void {
      let boardEntries: Map<string, Artboard> = new Map(
          deps.selectedArtboardSpecs.map((boardEntry: Artboard): [string, Artboard] => [boardEntry.file, boardEntry]),
        ),
        noteEntries: Map<string, NoteEntry> = new Map(
          deps.selectedNoteEntries.map(
            (noteEntry: NoteEntry): [string, NoteEntry] => [noteEntry.spec.id, noteEntry],
          ),
        ),
        pickTouchedProps: (snapshot: TransformValues) => TransformValues = (snapshot: TransformValues): TransformValues =>
          Object.fromEntries(
            Object.entries(snapshot).filter(
              ([key]: [string, number]): boolean => touchedKeys.has(key),
            ),
          ),
        // 运行时保证：调用方只在存在选区框时才启动变换手势。
        startBox: Rectangle = deps.selectionBox!,
        applyTransform: (
          transform: SelectionTransform | null,
          shouldCommit: boolean,
        ) => void = (
          transform: SelectionTransform | null,
          shouldCommit: boolean,
        ): void => {
          deps.setGroupTransformPreview(
            transform && !shouldCommit
              ? {
                  box: transform.box,
                  deg: transform.deg,
                  turning: gestureLabel === "Rotate",
                }
              : null,
          );
          let manifest: SelectionManifest = deps.manifestRef.current,
            nextManifest: SelectionManifest = {
              ...manifest,
              artboards: manifest.artboards.map(
                (board: Artboard): Artboard => {
                  let transformEntry: Artboard | undefined = boardEntries.get(board.file);
                  return transformEntry
                    ? {
                        ...board,
                        ...(transform
                          ? transform.board(transformEntry)
                          : pickTouchedProps(
                              artboardTransformSnapshot(transformEntry),
                            )),
                      }
                    : board;
                },
              ),
              ...(noteEntries.size > 0
                ? {
                    annotations: (manifest.annotations ?? []).map(
                      (annotation: ManifestAnnotation): ManifestAnnotation => {
                        let transformEntry: NoteEntry | undefined = noteEntries.get(annotation.id);
                        return transformEntry
                          ? {
                              ...annotation,
                              ...(transform
                                ? transform.ann(transformEntry)
                                : pickTouchedProps(
                                    annotationTransformSnapshot(
                                      // 便签条目来自清单，运行时就是契约里的标注。
                                      transformEntry.spec as ManifestAnnotation & CanvasAnnotation,
                                    ),
                                  )),
                            }
                          : annotation;
                      },
                    ),
                  }
                : {}),
            };
          shouldCommit &&
            transform &&
            (transform.deg !== 0 || isRotated) &&
            deps.setGroupSnapTransforms(
              (previousTransforms: GroupTransformSnapshot[]): GroupTransformSnapshot[] =>
                [
                  {
                    box: transform.box,
                    deg: transform.deg,
                    members: selectionTransformMembers(
                      nextManifest.artboards.filter(
                        (board: Artboard): boolean =>
                          boardEntries.has(board.file),
                      ),
                      (nextManifest.annotations ?? []).filter(
                        (annotation: ManifestAnnotation): boolean =>
                          noteEntries.has(annotation.id),
                      // 便签条目来自清单，运行时就是契约里的标注。
                      ) as ManifestAnnotation[] & CanvasAnnotation[],
                    ),
                  },
                  ...previousTransforms,
                ].slice(0, 8),
            );
          deps.onManifestChange(
            nextManifest,
            shouldCommit,
            shouldCommit
              ? {
                  transformed: {
                    label: gestureLabel,
                    keys: touchedKeys,
                    boards: boardEntries,
                    notes: new Map(
                      deps.selectedNoteEntries.map(
                        (noteEntry: NoteEntry): [string, ManifestAnnotation] => [
                          noteEntry.spec.id,
                          noteEntry.spec,
                        ],
                      ),
                    ),
                  },
                }
              : undefined,
          );
        },
        currentTransform: SelectionTransform | null = null;
      deps.trackHandleDragGestureBound(pointerEvent, "group-resize", {
        live: (moveEvent: PointerEvent): void => {
          currentTransform = computeTransform(moveEvent);
          applyTransform(currentTransform, false);
          currentTransform ||
            deps.setGroupTransformPreview({
              box: startBox,
              deg: deps.selectionRotation,
              turning: gestureLabel === "Rotate",
            });
        },
        commit: (): void => {
          currentTransform ? applyTransform(currentTransform, true) : applyTransform(null, false);
        },
        revert: (): void => applyTransform(null, false),
        end: (): void => {
          deps.setGroupTransformPreview(null);
          deps.setSnapGuides(null);
        },
      });
    }

/** 拖动选中范围的缩放手柄时运行：根据指针位移和缩放上下限计算新的选区框（支持吸附、Shift 等比、旋转后的矩形），再交给整体变换手势应用到画板与便签。 */
export function beginSelectionGroupResize(deps: { readonly buildSnapReferenceLines: (scope: { files: ReadonlySet<string>; notes: ReadonlySet<string> }) => SnapGuide[]; readonly runSelectionTransform: (event: HandlePointerEvent, label: string, touchedKeys: Set<string>, computeTransform: (moveEvent: PointerEvent) => SelectionTransform | null, isRotated: boolean) => void; readonly camera: { get(): { scale: number } }; readonly selectedArtboards: ReadonlySet<string>; readonly selectedNotes: ReadonlySet<string>; readonly selectedArtboardSpecs: readonly Artboard[]; readonly selectedNoteEntries: readonly NoteEntry[]; readonly selectionBox: Rectangle | null; readonly selectionRotation: number; readonly isRotatedSelection: boolean; readonly setSnapGuides: (guides: SnapGuide[] | null) => void }, handleAxes: ResizeHandle, pointerEvent: HandlePointerEvent): void {
      if (!deps.selectionBox) return;
      // 便签条目来自清单，运行时就是契约里的标注。
      let [startBox, rotationDeg]: [Rectangle, number] = [deps.selectionBox, deps.selectionRotation],
        { min: sizeMin, max: sizeMax }: SizeLimits = selectionScaleLimits(startBox, deps.selectedArtboardSpecs, deps.selectedNoteEntries as readonly { spec: CanvasAnnotation; box: Size }[]),
        activeAxes: { x: boolean; y: boolean } = {
          x: handleAxes.x !== null,
          y: handleAxes.y !== null,
        },
        canKeepAspect: boolean = activeAxes.x && activeAxes.y && startBox.w > 0 && startBox.h > 0,
        [startClientX, startClientY]: [number, number] = [pointerEvent.clientX, pointerEvent.clientY],
        touchedKeys: Set<string> = transformTouchedProperties(
          rotationDeg
            ? {
                x: true,
                y: true,
              }
            : activeAxes,
        ),
        snapTargets: SnapGuide[] = rotationDeg
          ? []
          : deps.buildSnapReferenceLines({
              files: deps.selectedArtboards,
              notes: deps.selectedNotes,
            });
      deps.runSelectionTransform(
        pointerEvent,
        "Resize",
        touchedKeys,
        (moveEvent: PointerEvent): SelectionTransform | null => {
          let scale: number = deps.camera.get().scale,
            pointerDelta: { dx: number; dy: number } = {
              dx: (moveEvent.clientX - startClientX) / scale,
              dy: (moveEvent.clientY - startClientY) / scale,
            },
            snapped: SnapResult =
              rotationDeg || moveEvent.metaKey || moveEvent.ctrlKey
                ? {
                    ...pointerDelta,
                    guides: [],
                  }
                : snapResize(
                    startBox,
                    handleAxes,
                    pointerDelta.dx,
                    pointerDelta.dy,
                    snapTargets,
                    canvasTouchDragThresholdPixels / scale,
                  ),
            [deltaX, deltaY]: [number, number] = [snapped.dx, snapped.dy];
          if (rotationDeg) {
            let rotatedBox: Rectangle = resizeRotatedRect(
              startBox,
              rotationDeg,
              handleAxes,
              deltaX,
              deltaY,
              sizeMin,
              sizeMax,
              true,
            );
            if (rotatedBox.w === startBox.w && rotatedBox.h === startBox.h) return null;
            let uniformScale: { from: Rectangle; to: Rectangle } = selectionUniformScaleTransform(
              {
                x: startBox.x + startBox.w / 2,
                y: startBox.y + startBox.h / 2,
              },
              {
                x: rotatedBox.x + rotatedBox.w / 2,
                y: rotatedBox.y + rotatedBox.h / 2,
              },
              rotatedBox.w / startBox.w,
            );
            return {
              box: rotatedBox,
              deg: rotationDeg,
              keys: touchedKeys,
              board: (board: Artboard): TransformValues =>
                transformArtboardBounds(
                  board,
                  uniformScale.from,
                  uniformScale.to,
                  bothTransformAxes,
                ),
              ann: (annotation: NoteEntry): TransformValues =>
                transformAnnotationBounds(
                  // 便签条目来自清单，运行时就是契约里的标注。
                  annotation.spec as ManifestAnnotation & CanvasAnnotation,
                  uniformScale.from,
                  uniformScale.to,
                  bothTransformAxes,
                ),
            };
          }
          let resizedBox: Rectangle =
              canKeepAspect && (deps.isRotatedSelection || moveEvent.shiftKey)
                ? resizeRectKeepingAspect(
                    startBox,
                    handleAxes,
                    deltaX,
                    deltaY,
                    sizeMin,
                    sizeMax,
                  )
                : resizeRect(
                    startBox,
                    handleAxes,
                    deltaX,
                    deltaY,
                    sizeMin,
                    sizeMax,
                  ),
            activeGuides: SnapGuide[] = activeResizeGuides(
              resizedBox,
              handleAxes,
              snapped.guides,
            );
          deps.setSnapGuides(activeGuides.length > 0 ? activeGuides : null);
          return resizedBox.x === startBox.x &&
            resizedBox.y === startBox.y &&
            resizedBox.w === startBox.w &&
            resizedBox.h === startBox.h
            ? null
            : {
                box: resizedBox,
                deg: 0,
                keys: touchedKeys,
                board: (board: Artboard): TransformValues =>
                  transformArtboardBounds(
                    board,
                    startBox,
                    resizedBox,
                    activeAxes,
                  ),
                ann: (annotation: NoteEntry): TransformValues =>
                  transformAnnotationBounds(
                    // 便签条目来自清单，运行时就是契约里的标注。
                    annotation.spec as ManifestAnnotation & CanvasAnnotation,
                    startBox,
                    resizedBox,
                    activeAxes,
                  ),
              };
        },
        rotationDeg !== 0,
      );
    }
