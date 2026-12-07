import { clampPointToRect } from "../paste-placement";
import { insertionPointerMatchesContent } from "../paste-placement";
import { visibleArtboardCenter } from "../paste-placement";
import type { Artboard } from "../../contracts/canvas";
import type { Point } from "../../contracts/geometry";
import type { BoardSelection } from "../../editor/selection/canvas-selection";

/** 画布上的指针位置；进入画板帧时带 frameFile。 */
export interface PointerPosition {
  x: number;
  y: number;
  inFrame?: boolean;
  frameFile?: string | null;
  stale?: boolean;
  file?: string | null;
}

/** 画板帧内上报的插入点。 */
export interface PendingInsert {
  file: string;
  x: number;
  y: number;
  clientPoint?: Point;
}

/** 插入落点：画布坐标与命中的画板文件；可标记命中批注。 */
export interface CanvasInsertionPoint {
  x: number;
  y: number;
  file: string | null;
  overAnnotation?: boolean;
}

/** 粘贴落点的外部依赖。 */
interface PointerInsertionDeps {
  readonly isHandToolActive: () => boolean;
  readonly clientToCanvasPoint: (clientX: number, clientY: number, rect: DOMRect) => Point;
  readonly manifestRef: { readonly current: { artboards: readonly Artboard[] } };
  readonly lastPointerRef: { current: PointerPosition | null };
  readonly pendingInsertRef?: { current: PendingInsert | null };
  readonly focusedFileRef: { current: string | null };
  readonly enteredFileRef: { current: string | null };
  readonly fullscreenFileRef: { current: string | null };
  readonly playingFileRef: { current: string | null };
  readonly canvasRootRef: { current: HTMLElement | null };
  readonly spaceHeldRef: { current: boolean };
}

/** 粘贴或放置内容需要落点时运行：根据最近一次指针位置找到其下的画板，排除界面装饰和无效区域，返回夹在画板范围内的画布坐标，指针在画布空白处时返回不带画板的坐标。 */
export function resolvePointerInsertionPoint(deps: PointerInsertionDeps, pointerEvent?: string): CanvasInsertionPoint | null {
        const isElementPaste = pointerEvent === "element";
        const lastPointer = deps.lastPointerRef.current;
        const framePointer = deps.pendingInsertRef?.current;
        const current: PointerPosition | null = isElementPaste && lastPointer?.inFrame && framePointer?.file === deps.focusedFileRef.current
          ? framePointer?.clientPoint ?? lastPointer
          : lastPointer;
        let canvasElement: HTMLElement | null = deps.canvasRootRef.current;
        if (
          !current ||
          (current.inFrame && !isElementPaste) ||
          !canvasElement ||
          deps.fullscreenFileRef.current != null ||
          (!isElementPaste && (deps.spaceHeldRef.current || deps.isHandToolActive()))
        )
          return null;
        let elementUnderPointer = document.elementFromPoint(current.x, current.y);
        if (isElementPaste && elementUnderPointer?.getAttribute("data-testid") === "mega-comment-layer") {
          elementUnderPointer = document.elementsFromPoint(current.x, current.y).find(hit =>
            hit !== elementUnderPointer && !hit.closest('[data-testid="mega-comment-layer"]'),
          ) ?? null;
        }
        if (!elementUnderPointer || !canvasElement.contains(elementUnderPointer)) return null;
        let ancestor: Element | null = elementUnderPointer.closest("[data-mega-artboard]"),
          // data-mega-artboard 只出现在画板槽位的 HTML 元素上。
          artboardFile: string | null = (ancestor as HTMLElement | null)?.dataset.megaArtboard ?? null;
        artboardFile != null &&
          artboardFile !== deps.enteredFileRef.current &&
          deps.manifestRef.current.artboards.some(
            (board: Artboard) =>
              board.file === artboardFile && board.frameless,
          ) &&
          (artboardFile = null);
        let isOverAnnotation: boolean =
          (ancestor == null || isElementPaste) &&
          elementUnderPointer.closest(isElementPaste
            ? '[data-mega-chrome="annotation"], [data-mega-chrome="annotation-resize"], [data-mega-chrome="picture-pending"], [data-testid="mega-comment-layer"], [data-mdn-comment-marker]'
            : '[data-mega-chrome="annotation"], [data-mega-chrome="picture-pending"]') != null;
        if (isElementPaste && isOverAnnotation) artboardFile = null;
        if (
          (ancestor == null &&
            !isOverAnnotation &&
            elementUnderPointer.closest("[data-mega-chrome]") != null &&
            elementUnderPointer.getAttribute("data-mega-chrome") !== "set-box-pad") ||
          (artboardFile != null &&
            insertionPointerMatchesContent(
              pointerEvent,
              artboardFile,
              deps.focusedFileRef.current,
              deps.playingFileRef.current,
            ))
        )
          return null;
        let canvasPoint: Point = deps.clientToCanvasPoint(
          current.x,
          current.y,
          canvasElement.getBoundingClientRect(),
        );
        if (artboardFile == null)
          return isOverAnnotation
            ? {
                x: canvasPoint.x,
                y: canvasPoint.y,
                file: null,
                overAnnotation: isOverAnnotation,
              }
            : {
                x: canvasPoint.x,
                y: canvasPoint.y,
                file: null,
              };
        let artboard: Artboard | undefined = deps.manifestRef.current.artboards.find(
          (board: Artboard): boolean => board.file === artboardFile,
        );
        return artboard
          ? {
              ...clampPointToRect(canvasPoint, artboard),
              file: artboardFile,
            }
          : null;
      }

/** 粘贴图片时的外部依赖。 */
interface PastedImagesDeps {
  readonly camera: { get(): { x: number; y: number; scale: number } };
  readonly onImageDrop: (items: File[], x: number, y: number, operation?: string, file?: string, detail?: unknown, argument?: unknown) => void;
  readonly manifestRef: { readonly current: { artboards: readonly Artboard[] } };
  readonly getPastePoint: () => CanvasInsertionPoint | null;
  readonly fullscreenFileRef: { current: string | null };
  readonly selectionRef: { current: BoardSelection };
  readonly canvasRootRef: { current: HTMLElement | null };
}

/** 粘贴时是否仍处于选区上下文。 */
interface PasteContext {
  selection?: unknown;
}

/** 粘贴图片时运行：优先放在当前指针落点，只选中一块画板时放到该画板可见区域中心，否则放到目标画板中心，并交给图片放置回调。 */
export function placePastedImagesOnCanvas(deps: PastedImagesDeps, targetFile: string | undefined, imagePayload: File[], pasteContext: PasteContext): boolean {
        if (!deps.onImageDrop) return false;
        let pointerInsertion: CanvasInsertionPoint | null = navigator.userActivation?.isActive
          ? deps.getPastePoint()
          : null;
        if (pointerInsertion) {
          let current: BoardSelection = deps.selectionRef.current,
            singleSelectedBoard: Artboard | undefined =
              pointerInsertion.file == null &&
              current.notes.size === 0 &&
              current.files.size === 1
                ? deps.manifestRef.current.artboards.find(
                    (board: Artboard): boolean =>
                      current.files.has(board.file) && !board.frameless,
                  )
                : undefined;
          if (singleSelectedBoard) {
            let canvasRect: DOMRect | undefined = deps.canvasRootRef.current?.getBoundingClientRect(),
              boardCenter: Point = visibleArtboardCenter(
                singleSelectedBoard,
                deps.fullscreenFileRef.current == null && canvasRect
                  ? {
                      ...deps.camera.get(),
                      width: canvasRect.width,
                      height: canvasRect.height,
                    }
                  : null,
              );
            deps.onImageDrop(
              imagePayload,
              boardCenter.x,
              boardCenter.y,
              "pasted",
              singleSelectedBoard.file,
            );
          } else
            deps.onImageDrop(
              imagePayload,
              pointerInsertion.x,
              pointerInsertion.y,
              "pasted",
              pointerInsertion.file ?? undefined,
            );
          return true;
        }
        if (pasteContext.selection) return false;
        let targetBoard: Artboard | undefined = deps.manifestRef.current.artboards.find(
          (board: Artboard): boolean => board.file === targetFile,
        );
        if (!targetBoard) return false;
        let canvasRectForTarget: DOMRect | undefined = deps.canvasRootRef.current?.getBoundingClientRect(),
          targetCenter: Point = visibleArtboardCenter(
            targetBoard,
            deps.fullscreenFileRef.current == null && canvasRectForTarget
              ? {
                  ...deps.camera.get(),
                  width: canvasRectForTarget.width,
                  height: canvasRectForTarget.height,
                }
              : null,
          );
        deps.onImageDrop(
          imagePayload,
          targetCenter.x,
          targetCenter.y,
          "pasted",
          targetBoard.file,
        );
        return true;
      }
