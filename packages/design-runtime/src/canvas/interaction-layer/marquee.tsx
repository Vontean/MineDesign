import { SelectionActionsReplace } from "../../editor/selection/actions";
import { applyElementRectStyle } from "../hit-testing";
import { canvasDragThresholdPixels } from "../interaction-geometry";
import { emptyBoardSelection, type BoardSelection } from "../../editor/selection/canvas-selection";
import { inclusiveRectIntersects } from "../hit-testing";
import { objectsWithinCanvasMarquee } from "../hit-testing";
import type { Artboard, CanvasAnnotation } from "../../contracts/canvas";
import type { Point, Rectangle } from "../../contracts/geometry";
import type { Viewport } from "../viewport-store";

/** 画板内的局部矩形。 */
interface LocalRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 框选命中的画板内元素。 */
interface MarqueeHitElement {
  name: string;
  tids: number[];
}

/** 框选选中的全部对象。 */
export interface MarqueeHits {
  files: Set<string>;
  notes: ReadonlySet<string>;
  elements: Map<string, MarqueeHitElement>;
}

/** 框选时按树状层级扫选的辅助器。 */
interface MarqueeTreeSweeper {
  sweep(hits: MarqueeHits): void;
  cancel(): void;
}

/** 画板句柄中框选用到的能力。 */
interface MarqueeArtboardHandle {
  isReady(): boolean;
  pickIn(rect: LocalRect, mode: string): Promise<number[] | null | undefined>;
}

/** 画板里的批注。 */
interface MarqueeAnnotation {
  id: string;
}

/** 框选读取的作品清单。 */
interface MarqueeManifest {
  artboards: readonly Artboard[];
  annotations?: readonly MarqueeAnnotation[];
}

/** 框选选项：起源、模式、切换、捕获元素与树状扫选。 */
export interface MarqueeOptions {
  origin: { kind: "canvas" | "artboard"; file?: string };
  mode: string;
  toggle?: boolean;
  capture: { hasPointerCapture(pointerId: number): boolean; setPointerCapture(pointerId: number): void };
  onStillRelease?: () => void;
  tree?: MarqueeTreeSweeper | null;
  from?: Point;
}

/** 框选的指针事件子集。 */
interface MarqueePointerEvent {
  pointerId: number;
  clientX: number;
  clientY: number;
}

/** 框选依赖的画布状态与回调。 */
interface MarqueeDeps {
  readonly clientToCanvasPoint: (clientX: number, clientY: number, rect: DOMRect) => Point;
  readonly trackGesture: (kind: string, isActive: boolean) => void;
  readonly manifestRef: { readonly current: MarqueeManifest };
  readonly canEditCanvasRef: { readonly current: boolean };
  readonly artboardHandlesRef: { readonly current: ReadonlyMap<string, MarqueeArtboardHandle> };
  readonly annotationBoxRef: { readonly current: (annotation: MarqueeAnnotation) => Rectangle };
  readonly cameraRef: { readonly current: { get(): Viewport } };
  readonly selectionRef: { readonly current: BoardSelection };
  readonly onSelectObjectsRef: { readonly current: (selection: BoardSelection, mode: "replace") => void };
  readonly setIsMarqueeActive: (isActive: boolean) => void;
  readonly marqueeRectRef: { current: Rectangle | null };
  readonly marqueeElementRef: { current: HTMLElement | null };
  readonly canvasRootRef: { readonly current: HTMLElement | null };
  readonly marqueeStateRef: { current: (() => void) | null };
  readonly onMarqueeBeginRef: { readonly current: ((toggle?: boolean) => unknown) | null };
}

/** 在画布或画板内开始框选时运行：捕获指针，拖动中计算与框相交的画板、便签和画板内元素并实时更新选中，松手或按 Esc 时结束；移动不足阈值视为单击。 */
export function beginCanvasMarquee(deps: MarqueeDeps, pointerEvent: MarqueePointerEvent,
      marqueeOptions: MarqueeOptions): void {
      let canvasElement: HTMLElement | null = deps.canvasRootRef.current;
      if (!canvasElement) return;
      let {
          pointerId: pointerId,
          clientX: startClientX,
          clientY: startClientY,
        }: MarqueePointerEvent = pointerEvent,
        startPoint: Point = deps.clientToCanvasPoint(
          startClientX,
          startClientY,
          canvasElement.getBoundingClientRect(),
        ),
        treeSweeper: MarqueeTreeSweeper | null =
          marqueeOptions.tree !== undefined
            ? marqueeOptions.tree
            // 上级 onMarqueeBegin 返回扫树器或空值。
            : ((deps.onMarqueeBeginRef.current?.(marqueeOptions.toggle) ?? null) as MarqueeTreeSweeper | null),
        initialSelection: BoardSelection = deps.selectionRef.current,
        baseSelection: BoardSelection = marqueeOptions.toggle
          ? initialSelection
          : emptyBoardSelection;
      try {
        marqueeOptions.capture.hasPointerCapture(pointerId) ||
          marqueeOptions.capture.setPointerCapture(pointerId);
      } catch {}
      deps.trackGesture("marquee", true);
      let lastSelectionKey: string | null = null,
        currentClientX: number = startClientX,
        currentClientY: number = startClientY,
        currentBox: Rectangle | null = null,
        releasedAt: number = 0,
        isCancelled: boolean = false,
        pickedTidsByFile: Map<string, number[]> = new Map(),
        pendingPickFiles: Set<string> = new Set(),
        queuedRectByFile: Map<string, LocalRect> = new Map(),
        lastRectKeyByFile: Map<string, string> = new Map(),
        failedPickFiles: Set<string> = new Set(),
        requestElementPick: (
          file: string,
          localRect: LocalRect,
        ) => boolean = (
          file: string,
          localRect: LocalRect,
        ): boolean => {
          let rectKey: string = [
            localRect.x0,
            localRect.y0,
            localRect.x1,
            localRect.y1,
          ]
            .map((coordinate: number): number => Math.round(coordinate))
            .join(",");
          if (lastRectKeyByFile.get(file) === rectKey) return true;
          if (pendingPickFiles.has(file)) {
            queuedRectByFile.set(file, localRect);
            return true;
          }
          let artboardEntry: MarqueeArtboardHandle | undefined = deps.artboardHandlesRef.current.get(file);
          return !artboardEntry || !artboardEntry.isReady()
            ? false
            : (pendingPickFiles.add(file),
              lastRectKeyByFile.set(file, rectKey),
              artboardEntry.pickIn(localRect, marqueeOptions.mode).then(
                (pickedTids: number[] | null | undefined) => {
                  pendingPickFiles.delete(file);
                  if (isCancelled || (releasedAt && Date.now() - releasedAt > 1500)) return;
                  pickedTids == null
                    ? failedPickFiles.add(file)
                    : pickedTidsByFile.set(file, pickedTids);
                  updateSelection();
                  let queuedRect: LocalRect | undefined = queuedRectByFile.get(file);
                  queuedRectByFile.delete(file);
                  queuedRect && requestElementPick(file, queuedRect);
                },
                () => {
                  pendingPickFiles.delete(file);
                  failedPickFiles.add(file);
                  !isCancelled &&
                    !(releasedAt && Date.now() - releasedAt > 1500) &&
                    updateSelection();
                },
              ),
              true);
        },
        computeMarqueeHits: (box: Rectangle) => MarqueeHits = (box: Rectangle): MarqueeHits => {
          let manifest: MarqueeManifest = deps.manifestRef.current,
            hitFiles: Set<string> = new Set(),
            hitElements: Map<string, MarqueeHitElement> = new Map(),
            candidateBoards: readonly Artboard[] =
              marqueeOptions.origin.kind === "canvas"
                ? manifest.artboards
                : manifest.artboards.filter(
                    (candidate: Artboard): boolean =>
                      candidate.file === marqueeOptions.origin.file,
                  );
          for (let board of candidateBoards) {
            if (!inclusiveRectIntersects(box, board)) {
              pickedTidsByFile.delete(board.file);
              queuedRectByFile.delete(board.file);
              lastRectKeyByFile.delete(board.file);
              continue;
            }
            let isFullyEnclosed: boolean =
              box.x <= board.x &&
              board.x + board.w <= box.x + box.w &&
              box.y <= board.y &&
              board.y + board.h <= box.y + box.h;
            if (
              marqueeOptions.origin.kind === "canvas" &&
              (board.frameless || (isFullyEnclosed && marqueeOptions.mode === "plain"))
            ) {
              hitFiles.add(board.file);
              pickedTidsByFile.delete(board.file);
              continue;
            }
            if (
              !(
                !failedPickFiles.has(board.file) &&
                requestElementPick(board.file, {
                  x0: Math.max(0, box.x - board.x),
                  y0: Math.max(0, box.y - board.y),
                  x1: Math.min(board.w, box.x + box.w - board.x),
                  y1: Math.min(board.h, box.y + box.h - board.y),
                })
              )
            ) {
              marqueeOptions.origin.kind === "canvas" && hitFiles.add(board.file);
              continue;
            }
            let pickedTids: number[] | undefined = pickedTidsByFile.get(board.file);
            pickedTids &&
              pickedTids.length > 0 &&
              hitElements.set(board.file, {
                name: SelectionActionsReplace(board.file),
                tids: pickedTids,
              });
          }
          let annotations: readonly MarqueeAnnotation[] =
              deps.canEditCanvasRef.current && marqueeOptions.origin.kind === "canvas"
                ? (manifest.annotations ?? [])
                : [],
            notes: ReadonlySet<string> = objectsWithinCanvasMarquee(
              {
                artboards: [],
                // 断言依据：清单里的批注在运行期就是画布批注。
                annotations: annotations as CanvasAnnotation[],
                annBox: deps.annotationBoxRef.current,
              },
              box,
              emptyBoardSelection,
            ).notes;
          return {
            files: hitFiles,
            notes: notes,
            elements: hitElements,
          };
        },
        updateSelection: () => void = (): void => {
          if (!currentBox) return;
          let hits: MarqueeHits = computeMarqueeHits(currentBox),
            selectionKey: string =
              [...hits.files].sort().join(`
`) +
              `

` +
              [...hits.notes].sort().join(`
`) +
              `

` +
              [...hits.elements]
                .map(
                  ([file, hit]: [string, MarqueeHitElement]): string =>
                    file +
                    "#" +
                    [...hit.tids]
                      .sort(
                        (tidA: number, tidB: number): number =>
                          tidA - tidB,
                      )
                      .join("."),
                )
                .sort().join(`
`);
          selectionKey !== lastSelectionKey &&
            ((lastSelectionKey = selectionKey),
            treeSweeper
              ? treeSweeper.sweep(hits)
              : deps.onSelectObjectsRef.current(
                  {
                    files: new Set([...baseSelection.files, ...hits.files]),
                    notes: new Set([...baseSelection.notes, ...hits.notes]),
                  },
                  "replace",
                ));
        },
        updateMarquee: () => void = (): void => {
          let currentPoint: Point = deps.clientToCanvasPoint(
            currentClientX,
            currentClientY,
            canvasElement.getBoundingClientRect(),
          );
          currentBox = {
            x: Math.min(startPoint.x, currentPoint.x),
            y: Math.min(startPoint.y, currentPoint.y),
            w: Math.abs(currentPoint.x - startPoint.x),
            h: Math.abs(currentPoint.y - startPoint.y),
          };
          let cameraState: Viewport = deps.cameraRef.current.get();
          deps.marqueeRectRef.current = {
            x: (currentBox.x - cameraState.x) * cameraState.scale,
            y: (currentBox.y - cameraState.y) * cameraState.scale,
            w: currentBox.w * cameraState.scale,
            h: currentBox.h * cameraState.scale,
          };
          applyElementRectStyle(
            deps.marqueeElementRef.current,
            deps.marqueeRectRef.current,
          );
          updateSelection();
        };
      deps.marqueeStateRef.current = (): void => {
        lastSelectionKey != null && updateMarquee();
      };
      let handlePointerMove: (moveEvent: PointerEvent) => void = (moveEvent: PointerEvent): void => {
          if (moveEvent.pointerId === pointerId) {
            if (!(moveEvent.buttons & 1)) return endMarquee();
            if (lastSelectionKey == null) {
              if (
                Math.hypot(
                  moveEvent.clientX - startClientX,
                  moveEvent.clientY - startClientY,
                ) < canvasDragThresholdPixels
              )
                return;
              deps.setIsMarqueeActive(true);
            }
            currentClientX = moveEvent.clientX;
            currentClientY = moveEvent.clientY;
            updateMarquee();
          }
        },
        endMarquee: () => void = (): void => {
          releasedAt = Date.now();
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
          window.removeEventListener("blur", handleBlur);
          window.removeEventListener("contextmenu", endMarquee);
          deps.marqueeStateRef.current = null;
          deps.marqueeRectRef.current = null;
          deps.setIsMarqueeActive(false);
          deps.trackGesture("marquee", false);
        },
        handleBlur: () => void = (): void => {
          document.hasFocus() || ((isCancelled = true), endMarquee());
        },
        handlePointerUp: (upEvent: PointerEvent) => void = (upEvent: PointerEvent): void => {
          if (upEvent.pointerId !== pointerId) return;
          let isStillClick: boolean = lastSelectionKey == null;
          endMarquee();
          isStillClick && marqueeOptions.onStillRelease?.();
        },
        handlePointerCancel: (cancelEvent: PointerEvent) => void = (cancelEvent: PointerEvent): void => {
          cancelEvent.pointerId === pointerId && ((isCancelled = true), endMarquee());
        },
        handleKeyDown: (keyEvent: KeyboardEvent) => void = (keyEvent: KeyboardEvent): void => {
          keyEvent.key !== "Escape" ||
            lastSelectionKey == null ||
            (keyEvent.preventDefault(),
            keyEvent.stopPropagation(),
            (isCancelled = true),
            endMarquee(),
            treeSweeper
              ? treeSweeper.cancel()
              : deps.onSelectObjectsRef.current(initialSelection, "replace"));
        };
      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerCancel);
      window.addEventListener("keydown", handleKeyDown, true);
      window.addEventListener("blur", handleBlur);
      window.addEventListener("contextmenu", endMarquee);
      marqueeOptions.from &&
        (deps.setIsMarqueeActive(true),
        (currentClientX = marqueeOptions.from.x),
        (currentClientY = marqueeOptions.from.y),
        updateMarquee());
    }
