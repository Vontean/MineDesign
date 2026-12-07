import { canvasSnapReferenceObjects, preserveUnroundedDragPosition, snapCanvasDrag, type CanvasSnapResult, type SnapReferenceObject } from "../../editor/geometry/canvas-snapping";
import { canvasDragThresholdPixels, canvasTouchDragThresholdPixels } from "../interaction-geometry";
import { focusCanvasDocument } from "../focus";
import { boardSelectionItems, hasBoardSelection } from "../../editor/selection/canvas-selection";
import { rectangleSnapGuides, type SnapGuide } from "../../editor/geometry/snapping";
import { rotatedAnnotationBounds } from "../../platform/file-content";
import { unionRects } from "../../editor/geometry/resize";
import type { BoardSelection } from "../../editor/selection/canvas-selection";
import type { Artboard } from "../../contracts/canvas";
import type { Point, Rectangle } from "../../contracts/geometry";
import type { ObjectDrop } from "../design-canvas/drag-types";
import type { BoardDragEvent, DragBoard, DragCommitExtra, DragManifest, DragNote, DragSession, DragSnap, DragTarget, DuplicateBoard, DuplicateNote, DuplicateObjectsHandler, ObjectHoverEvent } from "../../contracts/interaction-layer";
export type { DragBoard, DragNote, DragSession, DragTarget, DuplicateBoard, DuplicateNote, DuplicateObjectsHandler } from "../../contracts/interaction-layer";

/** updateBoardDrag 依赖里的悬停回调。 */
type ObjectHoverHandler = ((event: ObjectHoverEvent) => void) | undefined;

/** 宿主正在拖入文件时（streamDragFile 存在）运行的 effect：监听全局指针事件，把鼠标在画布上的坐标以 move、up、cancel、stale 回报给宿主拖放。 */
export function subscribeHostDragPointer(deps: { readonly clientToCanvasPoint: (clientX: number, clientY: number, rect: DOMRect) => Point; readonly streamDragFile: string | null | undefined; readonly canvasRootRef: { readonly current: HTMLElement | null }; readonly onHostDragRef: { readonly current: ((type: string, x: number, y: number, isAlt?: boolean, isCtrl?: boolean) => void) | undefined } }): (() => void) | undefined {
    if (deps.streamDragFile == null) return;
    let toCanvasPoint: (event: PointerEvent) => Point | null = (event: PointerEvent): Point | null => {
        let canvasRect: DOMRect | undefined = deps.canvasRootRef.current?.getBoundingClientRect();
        return canvasRect
          ? deps.clientToCanvasPoint(event.clientX, event.clientY, canvasRect)
          : null;
      },
      reportCancel: () => void = (): void =>
        deps.onHostDragRef.current?.("cancel", 0, 0, false),
      handlePointerDown: (downEvent: PointerEvent) => void = (downEvent: PointerEvent): void => {
        downEvent.pointerType === "mouse" &&
          deps.onHostDragRef.current?.("stale", 0, 0, false);
      },
      handlePointerMove: (moveEvent: PointerEvent) => void = (moveEvent: PointerEvent): void => {
        if (moveEvent.pointerType !== "mouse") return;
        if (!(moveEvent.buttons & 1)) {
          reportCancel();
          return;
        }
        let canvasPoint: Point | null = toCanvasPoint(moveEvent);
        canvasPoint &&
          deps.onHostDragRef.current?.(
            "move",
            canvasPoint.x,
            canvasPoint.y,
            moveEvent.altKey,
            moveEvent.ctrlKey,
          );
      },
      handlePointerUp: (upEvent: PointerEvent) => void = (upEvent: PointerEvent): void => {
        if (upEvent.pointerType !== "mouse" || upEvent.button !== 0) return;
        let point: Point | null = toCanvasPoint(upEvent),
          isInsideCanvas: boolean =
            !!deps.canvasRootRef.current &&
            upEvent.target instanceof Node &&
            deps.canvasRootRef.current.contains(upEvent.target);
        point && isInsideCanvas
          ? deps.onHostDragRef.current?.(
              "up",
              point.x,
              point.y,
              upEvent.altKey,
              upEvent.ctrlKey,
            )
          : reportCancel();
      };
    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("pointermove", handlePointerMove, true);
    window.addEventListener("pointerup", handlePointerUp, true);
    window.addEventListener("pointercancel", reportCancel, true);
    window.addEventListener("blur", reportCancel);
    return (): void => {
      window.removeEventListener(
        "pointerdown",
        handlePointerDown,
        true,
      );
      window.removeEventListener(
        "pointermove",
        handlePointerMove,
        true,
      );
      window.removeEventListener("pointerup", handlePointerUp, true);
      window.removeEventListener(
        "pointercancel",
        reportCancel,
        true,
      );
      window.removeEventListener("blur", reportCancel);
    };
  }

/** 按住画板标题栏或便签开始拖动时运行：捕获指针，收集要一起移动的画板与便签（按 Alt 时准备复制），计算吸附参照，并在 Ctrl/Esc 等按键下切换或取消拖动。 */
export function beginBoardDrag(deps: { readonly trackPointerGesture: (kind: string, buttonMask?: number) => void; readonly endBoardDrag: (pointerId: number) => void; readonly manifest: DragManifest; readonly onDuplicateObjects: DuplicateObjectsHandler | null | undefined; readonly trackGesture: (kind: string, isActive: boolean) => void; readonly annotationBoxRef: { readonly current: (note: DragNote) => Rectangle }; readonly endBoardDragRef: { readonly current: (pointerId: number) => void }; readonly updateBoardDragRef: { readonly current: (event: BoardDragEvent, isRelease: boolean) => void }; readonly dragSessionRef: { current: DragSession | null } }, pointerEvent: { button: number; pointerId: number; clientX: number; clientY: number; altKey: boolean; currentTarget: Element },
      dragTarget: DragTarget,
      fallbackBox: Rectangle,
      selection: BoardSelection,
      onClick?: unknown,
      shouldFocus: boolean = false): void {
      if (pointerEvent.button !== 0) return;
      let previousDrag: DragSession | null = deps.dragSessionRef.current;
      previousDrag && deps.endBoardDrag(previousDrag.pointerId);
      let isReusingPrevious: boolean | null = previousDrag && previousDrag.live && !previousDrag.alt,
        previousBoardByFile: Map<string, DragBoard> = new Map(
          isReusingPrevious
            // isReusingPrevious 为真说明 previousDrag 存在。
            ? previousDrag!.set.map(
                (board: DragBoard): [string, DragBoard] => [board.file, board],
              )
            : [],
        ),
        previousNoteById: Map<string, DragNote> = new Map(
          isReusingPrevious
            // isReusingPrevious 为真说明 previousDrag 存在。
            ? previousDrag!.notes.map(
                (note: DragNote): [string, DragNote] => [note.id, note],
              )
            : [],
        );
      pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
      deps.trackGesture("frame-drag", true);
      deps.trackPointerGesture("frame-drag");
      let dragBoards: DragBoard[] = deps.manifest.artboards
          .filter(
            (board: Artboard): boolean =>
              hasBoardSelection(selection, {
                file: board.file,
              }) ||
              ("file" in dragTarget && dragTarget.file === board.file),
          )
          .map(
            (board: Artboard): DragBoard =>
              previousBoardByFile.get(board.file) ?? {
                file: board.file,
                x: board.x,
                y: board.y,
                w: board.w,
                h: board.h,
              },
          ),
        dragNotes: DragNote[] = (deps.manifest.annotations ?? [])
          .filter(
            (note: DragNote): boolean =>
              hasBoardSelection(selection, {
                note: note.id,
              }) ||
              ("note" in dragTarget && dragTarget.note === note.id),
          )
          .map(
            (note: DragNote): DragNote => previousNoteById.get(note.id) ?? note,
          ),
        originBox: Point =
          ("file" in dragTarget
            ? previousBoardByFile.get(dragTarget.file)
            : previousNoteById.get(dragTarget.note)) ?? fallbackBox,
        isDuplicating: boolean = pointerEvent.altKey && deps.onDuplicateObjects != null,
        dragBounds: Rectangle | null = unionRects([
          ...dragBoards,
          ...dragNotes.map(
            (note: DragNote): Rectangle =>
              rotatedAnnotationBounds(
                note,
                deps.annotationBoxRef.current(note),
              ),
          ),
        ]),
        allBoards: Artboard[] = deps.manifest.artboards.map(
          (board: Artboard): Artboard => previousBoardByFile.get(board.file) ?? board,
        ),
        allNoteBounds: (Rectangle & { id: string })[] = (deps.manifest.annotations ?? []).map(
          (note: DragNote): Rectangle & { id: string } => {
            let displayedNote: DragNote = previousNoteById.get(note.id) ?? note;
            return {
              id: displayedNote.id,
              ...rotatedAnnotationBounds(
                displayedNote,
                deps.annotationBoxRef.current(displayedNote),
              ),
            };
          },
        ),
        movingSet: { files: Set<string>; notes: Set<string> } = {
          files: new Set(
            dragBoards.map((board: DragBoard): string => board.file),
          ),
          notes: new Set(
            dragNotes.map((note: DragNote): string => note.id),
          ),
        },
        moveSnapObjects: SnapReferenceObject[] = canvasSnapReferenceObjects(
          allBoards,
          allNoteBounds,
          movingSet,
          false,
        ),
        copySnapObjects: SnapReferenceObject[] = canvasSnapReferenceObjects(
          allBoards,
          allNoteBounds,
          movingSet,
          true,
        ),
        pointerId: number = pointerEvent.pointerId;
      focusCanvasDocument();
      let isEscapeHeld: boolean = false,
        handleKey: (keyEvent: KeyboardEvent) => void = (keyEvent: KeyboardEvent): void => {
          let activeDrag: DragSession | null = deps.dragSessionRef.current;
          keyEvent.key === "Escape" && keyEvent.type === "keyup" && (isEscapeHeld = false);
          if (keyEvent.key === "Escape" && keyEvent.type === "keydown" && isEscapeHeld) {
            keyEvent.preventDefault();
            keyEvent.stopImmediatePropagation();
            return;
          }
          if (
            !(!activeDrag || activeDrag.pointerId !== pointerId || !activeDrag.live)
          ) {
            if (keyEvent.key === "Escape" && keyEvent.type === "keydown") {
              keyEvent.preventDefault();
              keyEvent.stopImmediatePropagation();
              isEscapeHeld = true;
              deps.endBoardDragRef.current(pointerId);
              return;
            }
            keyEvent.key === "Alt" &&
              !keyEvent.repeat &&
              activeDrag.last &&
              deps.updateBoardDragRef.current(
                {
                  ...activeDrag.last,
                  pointerId: pointerId,
                  altKey: keyEvent.type === "keydown",
                },
                false,
              );
            keyEvent.key === "Control" &&
              !keyEvent.repeat &&
              activeDrag.last &&
              activeDrag.hoverKey &&
              deps.updateBoardDragRef.current(
                {
                  ...activeDrag.last,
                  pointerId: pointerId,
                  altKey: activeDrag.alt,
                  ctrlKey: keyEvent.type === "keydown",
                },
                false,
              );
          }
        },
        cancelDrag: () => void = (): void => deps.endBoardDragRef.current(pointerId);
      window.addEventListener("keydown", handleKey, true);
      window.addEventListener("keyup", handleKey, true);
      window.addEventListener("blur", cancelDrag);
      deps.dragSessionRef.current = {
        ref: dragTarget,
        set: dragBoards,
        notes: dragNotes,
        pointerId: pointerId,
        startX: pointerEvent.clientX,
        startY: pointerEvent.clientY,
        origX: originBox.x,
        origY: originBox.y,
        alt: isDuplicating,
        last: null,
        unlisten: (): void => {
          window.removeEventListener("blur", cancelDrag);
          if (!isEscapeHeld) {
            window.removeEventListener(
              "keydown",
              handleKey,
              true,
            );
            window.removeEventListener(
              "keyup",
              handleKey,
              true,
            );
            return;
          }
          let releaseKeyListeners: (keyupEvent: KeyboardEvent) => void = (keyupEvent: KeyboardEvent): void => {
            keyupEvent.key !== "Escape" ||
              keyupEvent.type !== "keyup" ||
              (window.removeEventListener(
                "keydown",
                handleKey,
                true,
              ),
              window.removeEventListener(
                "keyup",
                handleKey,
                true,
              ),
              window.removeEventListener(
                "keyup",
                releaseKeyListeners,
                true,
              ));
          };
          window.addEventListener("keyup", releaseKeyListeners, true);
        },
        click: onClick,
        focus: shouldFocus && !pointerEvent.altKey,
        live: false,
        snap: dragBounds
          ? {
              box: dragBounds,
              moveLines: rectangleSnapGuides(moveSnapObjects),
              copyLines: rectangleSnapGuides(copySnapObjects),
              moveStill: moveSnapObjects,
              copyStill: copySnapObjects,
            }
          : null,
      };
    }

/** 其他手势通过 canvas.start 接管为画板拖动时运行：结束旧的拖动，按当前选择收集画板与便签，记录起点与原位置，建立拖动状态。 */
export function beginHandedOffBoardDrag(deps: { readonly manifestRef: { readonly current: DragManifest }; readonly endBoardDragRef: { readonly current: (pointerId: number) => void }; readonly dragSessionRef: { current: DragSession | null } }, moveCallback: unknown,
      pointerId: number,
      dragTarget: DragTarget,
      selection: BoardSelection,
      startX?: number,
      startY?: number): void {
      let previousDrag: DragSession | null = deps.dragSessionRef.current;
      previousDrag && deps.endBoardDragRef.current(previousDrag.pointerId);
      let manifest: DragManifest = deps.manifestRef.current,
        boards: DragBoard[] = manifest.artboards
          .filter(
            (board: Artboard): boolean =>
              hasBoardSelection(selection, {
                file: board.file,
              }),
          )
          .map(
            (board: Artboard): DragBoard => ({
              file: board.file,
              x: board.x,
              y: board.y,
              w: board.w,
              h: board.h,
            }),
          ),
        notes: DragNote[] = (manifest.annotations ?? []).filter(
          (note: DragNote): boolean =>
            hasBoardSelection(selection, {
              note: note.id,
            }),
        ),
        originBox: Point = ("file" in dragTarget
          ? boards.find(
              (board: DragBoard): boolean => board.file === dragTarget.file,
            )
          : notes.find(
              (note: DragNote): boolean => note.id === dragTarget.note,
            )) ??
          boards[0] ??
          notes[0] ?? {
            x: 0,
            y: 0,
          };
      deps.dragSessionRef.current = {
        ref: dragTarget,
        set: boards,
        notes: notes,
        pointerId: pointerId,
        // 已接管的拖动会带起点；缺失时与原来一样不参与阈值判断。
        startX: startX as number,
        // 已接管的拖动会带起点；缺失时与原来一样不参与阈值判断。
        startY: startY as number,
        origX: originBox.x,
        origY: originBox.y,
        alt: false,
        last: null,
        unlisten: (): void => {},
        click: null,
        focus: false,
        live: true,
        setMove: moveCallback,
        snap: null,
      };
    }

/** 拖动手势的递增序号，用于生成悬停键；安装清理时归零。 */
export let canvasDragSequence: number;
export function resetCanvasDragSequence(): void {
  canvasDragSequence = 0;
}

/** 拖动画板或便签时随指针移动与松开运行：超过阈值后计算吸附与参考线、更新位置并检测放入目标，松开时提交到画布清单（或复制、放入画板），未移动则按单击处理选中与聚焦。 */
export function updateBoardDrag(deps: { readonly clientToCanvasPoint: (clientX: number, clientY: number, rect: DOMRect) => Point; readonly manifestWithDragPositions: (artboards: Map<string, Artboard>, notes: Map<string, DragNote>) => DragManifest; readonly getAnnotationBox: (note: DragNote) => Rectangle; readonly applyDragPositions: (boards: DragBoard[], notes: DragNote[]) => void; readonly camera: { get(): { scale: number } }; readonly manifest: DragManifest; readonly onDropObjectInto: ((objectDrop: ObjectDrop) => boolean) | undefined; readonly onDuplicateObjects: DuplicateObjectsHandler | null | undefined; readonly onFocus: (file: string) => void; readonly onManifestChange: (manifest: DragManifest, isRelease: boolean, extra?: DragCommitExtra) => void; readonly onObjectHover: ObjectHoverHandler; readonly onSelectObjects: (selection: BoardSelection, mode: "replace" | "toggle") => void; readonly trackGesture: (kind: string, isActive: boolean) => void; readonly canEditCanvas: boolean; readonly dragSessionRef: { current: DragSession | null }; readonly setSnapGuides: (guides: SnapGuide[] | null) => void; readonly setGapGuides: (guides: CanvasSnapResult["gaps"] | null) => void; readonly setDragPreviewItems: (items: { x: number; y: number; w: number; h: number }[] | null) => void; readonly canvasRootRef: { readonly current: HTMLElement | null } }, dragEvent: BoardDragEvent,
      isRelease: boolean): void {
      let current: DragSession | null = deps.dragSessionRef.current;
      if (
        !current ||
        dragEvent.pointerId !== current.pointerId ||
        (current.setMove && dragEvent.fromSetMove !== true)
      )
        return;
      isRelease &&
        ((deps.dragSessionRef.current = null),
        current.unlisten(),
        deps.trackGesture("frame-drag", false));
      if (!current.live) {
        if (
          Math.hypot(
            // live 为假时起点由 beginBoardDrag 写入。
            dragEvent.clientX! - current.startX!,
            dragEvent.clientY! - current.startY!,
          ) <
          (dragEvent.pointerType === "touch"
            ? 10
            : canvasDragThresholdPixels)
        ) {
          isRelease &&
            (current.click &&
              deps.onSelectObjects(
                boardSelectionItems(current.ref),
                current.click === "toggle" ? "toggle" : "replace",
              ),
            current.focus &&
              "file" in current.ref &&
              deps.onFocus(current.ref.file));
          return;
        }
        if (!deps.canEditCanvas) return;
        current.live = true;
      }
      // 真实拖动事件都带这些字段；释放阶段只传 pointerId，并在下面的阈值分支返回。
      current.last = {
        clientX: dragEvent.clientX!,
        clientY: dragEvent.clientY!,
        metaKey: dragEvent.metaKey!,
        ctrlKey: dragEvent.ctrlKey!,
        pointerType: dragEvent.pointerType!,
      };
      let isCopying: boolean | undefined = dragEvent.altKey && deps.onDuplicateObjects != null;
      // 真实拖动事件带 altKey，结果一定是布尔值。
      isCopying !== current.alt &&
        (isCopying ? deps.applyDragPositions(current.set, current.notes) : deps.setDragPreviewItems(null),
        (current.alt = isCopying!));
      let { scale: zoomScale }: { scale: number } = deps.camera.get(),
        {
          dx: deltaX,
          dy: deltaY,
          guides: snapGuideLines,
          gaps: snapGaps,
        }: CanvasSnapResult = snapCanvasDrag(
          // 真实拖动事件带坐标；已接管拖动带起点。
          (dragEvent.clientX! - current.startX!) / zoomScale,
          (dragEvent.clientY! - current.startY!) / zoomScale,
          current.snap
            ? {
                box: current.snap.box,
                lines: isCopying
                  ? current.snap.copyLines
                  : current.snap.moveLines,
                boxes: isCopying
                  ? current.snap.copyStill
                  : current.snap.moveStill,
              }
            : null,
          canvasTouchDragThresholdPixels / zoomScale,
          dragEvent.metaKey || dragEvent.ctrlKey,
        );
      deps.setSnapGuides(isRelease || snapGuideLines.length === 0 ? null : snapGuideLines);
      deps.setGapGuides(isRelease || snapGaps.length === 0 ? null : snapGaps);
      let movedPosition: (item: Point) => Point = (item: Point): Point => ({
          x: Math.round(item.x + deltaX),
          y: Math.round(item.y + deltaY),
        }),
        movedOrigin: Point = movedPosition({
          x: current.origX,
          y: current.origY,
        }),
        hasMoved: boolean = !(
          movedOrigin.x === Math.round(current.origX) &&
          movedOrigin.y === Math.round(current.origY)
        );
      if (current.alt) {
        current.hoverKey &&
          deps.onObjectHover?.({
            key: current.hoverKey,
            target: null,
            point: {
              x: 0,
              y: 0,
            },
            object: current.set[0]
              ? {
                  file: current.set[0].file,
                }
              : {
                  note: current.notes[0].id,
                },
            at: {
              x: 0,
              y: 0,
              w: 0,
              h: 0,
            },
            ctrl: false,
          });
        if (!isRelease) {
          deps.setDragPreviewItems([
            ...current.set.map(
              (item: DragBoard): { x: number; y: number; w: number; h: number } => ({
                ...movedPosition(item),
                w: item.w,
                h: item.h,
              }),
            ),
            ...current.notes.map((item: DragNote): { x: number; y: number; w: number; h: number } => {
              let noteBounds: Rectangle = rotatedAnnotationBounds(
                item,
                deps.getAnnotationBox(item),
              );
              return {
                ...noteBounds,
                ...movedPosition(noteBounds),
              };
            }),
          ]);
          return;
        }
        deps.setDragPreviewItems(null);
        hasMoved
          ? deps.onDuplicateObjects?.(
              current.set.map(
                (item: DragBoard): DuplicateBoard => ({
                  file: item.file,
                  ...movedPosition(item),
                }),
              ),
              current.notes.map(
                (item: DragNote): DuplicateNote => ({
                  id: item.id,
                  ...movedPosition(item),
                }),
              ),
              current.bound,
              current.setMove != null,
            )
          : current.setMove != null &&
            current.bound !== undefined &&
            deps.onDuplicateObjects?.([], [], current.bound, true);
        return;
      }
      if (isRelease && !hasMoved) {
        deps.applyDragPositions(current.set, current.notes);
        current.hoverKey &&
          deps.onObjectHover?.({
            key: current.hoverKey,
            target: null,
            point: {
              x: 0,
              y: 0,
            },
            object: current.set[0]
              ? {
                  file: current.set[0].file,
                }
              : {
                  note: current.notes[0].id,
                },
            at: {
              x: 0,
              y: 0,
              w: 0,
              h: 0,
            },
            ctrl: false,
          });
        return;
      }
      if (
        !current.alt &&
        !current.setMove &&
        (deps.onDropObjectInto || deps.onObjectHover) &&
        current.set.length + current.notes.length === 1
      ) {
        let dragObject: DragTarget = current.set[0]
            ? {
                file: current.set[0].file,
              }
            : {
                note: current.notes[0].id,
              },
          isFramelessOrNote: boolean =
            "note" in dragObject ||
            deps.manifest.artboards.find(
              (item: Artboard): boolean => item.file === dragObject.file,
            )?.frameless === true,
          surfaceRect: DOMRect | undefined = deps.canvasRootRef.current?.getBoundingClientRect(),
          pointerPoint: Point | null =
            isFramelessOrNote && surfaceRect
              // 真实拖动事件带坐标。
              ? deps.clientToCanvasPoint(dragEvent.clientX!, dragEvent.clientY!, surfaceRect)
              : null;
        if (pointerPoint) {
          let containsPoint: (
            rect: Rectangle,
            point: Point,
          ) => boolean = (
            rect: Rectangle,
            point: Point,
          ): boolean =>
            point.x >= rect.x &&
            point.x <= rect.x + rect.w &&
            point.y >= rect.y &&
            point.y <= rect.y + rect.h;
          current.left ??= new Set();
          for (let artboardItem of deps.manifest.artboards)
            !artboardItem.frameless &&
              !containsPoint(artboardItem, pointerPoint) &&
              current.left.add(artboardItem.file);
          let dropCandidate: Artboard | null =
              [...deps.manifest.artboards]
                .reverse()
                .find(
                  (item: Artboard): boolean =>
                    !item.frameless &&
                    item.file !==
                      ("file" in dragObject ? dragObject.file : "") &&
                    containsPoint(item, pointerPoint),
                ) ?? null,
            dropTarget: Artboard | null =
              dropCandidate && current.left.has(dropCandidate.file) ? dropCandidate : null,
            objectBox: Rectangle = current.set[0]
              ? {
                  ...movedPosition(current.set[0]),
                  w: current.set[0].w,
                  h: current.set[0].h,
                }
              : ((): Rectangle => {
                  let draggedNote: DragNote = current.notes[0],
                    draggedNoteBox: Rectangle = deps.getAnnotationBox(draggedNote);
                  return {
                    ...movedPosition(draggedNoteBox),
                    w: draggedNoteBox.w,
                    h: draggedNoteBox.h,
                  };
                })();
          current.hoverKey ??= "obj-" + String(++canvasDragSequence);
          if (!isRelease)
            deps.onObjectHover?.({
              key: current.hoverKey,
              target: dropTarget?.file ?? null,
              point: pointerPoint,
              object: dragObject,
              at: objectBox,
              // 真实拖动事件带 ctrlKey。
              ctrl: dragEvent.ctrlKey!,
            });
          else if (dropTarget && deps.onDropObjectInto) {
            deps.applyDragPositions(current.set, current.notes);
            if (
              deps.onDropObjectInto({
                key: current.hoverKey,
                target: dropTarget.file,
                point: pointerPoint,
                object: dragObject,
                at: objectBox,
                // 真实拖动事件带 ctrlKey。
                ctrl: dragEvent.ctrlKey!,
              })
            )
              return;
            deps.onObjectHover?.({
              key: current.hoverKey,
              target: null,
              point: pointerPoint,
              object: dragObject,
              at: objectBox,
              // 真实拖动事件带 ctrlKey。
              ctrl: dragEvent.ctrlKey!,
            });
          } else
            deps.onObjectHover?.({
              key: current.hoverKey,
              target: null,
              point: pointerPoint,
              object: dragObject,
              at: objectBox,
              // 真实拖动事件带 ctrlKey。
              ctrl: dragEvent.ctrlKey!,
            });
        }
      }
      let artboardPositions: Map<string, Artboard> = new Map(
          current.set.map(
            (item: DragBoard): [string, Artboard] => [
              item.file,
              // 保持原实现：该函数只复制坐标，下游也只读取 x/y。
              preserveUnroundedDragPosition(
                item,
                movedPosition(item),
              // 保持原实现：该函数只复制坐标，下游也只读取 x/y。
              ) as Artboard,
            ],
          ),
        ),
        notePositions: Map<string, DragNote> = new Map(
          current.notes.map(
            (item: DragNote): [string, DragNote] => [
              item.id,
              // 保持原实现：该函数只复制坐标，下游也只读取 x/y。
              preserveUnroundedDragPosition(
                item,
                movedPosition(item),
              // 保持原实现：该函数只复制坐标，下游也只读取 x/y。
              ) as DragNote,
            ],
          ),
        );
      deps.onManifestChange(
        deps.manifestWithDragPositions(artboardPositions, notePositions),
        isRelease,
        isRelease
          ? {
              moved: new Map(
                current.set.map(
                  (item: DragBoard): [string, Point] => [
                    item.file,
                    {
                      x: item.x,
                      y: item.y,
                    },
                  ],
                ),
              ),
              movedNotes: new Map(
                current.notes.map(
                  (item: DragNote): [string, DragNote] => [item.id, item],
                ),
              ),
              ...(current.bound !== undefined
                ? {
                    bound: current.bound,
                  }
                : {}),
            }
          : undefined,
      );
    }
