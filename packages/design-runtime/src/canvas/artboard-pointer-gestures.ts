import { announce } from "../editor/accessibility/announcer";
import { normalizeStyleEdits } from "../editor/css/edit-validation";
import { canStartCanvasDrag } from "../editor/geometry/resize";
import { cropIntoFrame, resizeImageCropFrame } from "../editor/media/crop-geometry";
import { imageCropStyleEdits, MediaObjectCropSupports, MediaObjectCropZoom, ThisBrowserCanTZoomAPictureMessage, YouCanTCropAnyFurtherAtMessage } from "../editor/media/object-crop";
import { holdPickerStyle, patchPickerStyle, pickerGesturePhase, resizePickerSelection } from "../editor/picker/bridge";
import { registerElementSession, registerLateGesture, unregisterElementSession } from "../editor/session/element-state";
import { createPreviewHandle } from "../preview/evaluation";
import { focusCanvasDocument } from "./focus";
import type { AnnotationCrop } from "../contracts/canvas";
import type { Rectangle, Size } from "../contracts/geometry";
import type { ArtboardBox } from "./frame-payloads";
import { reactCanvasShape } from "./shape";

type PointerHandlerEvent = Pick<PointerEvent, "pointerId" | "clientX" | "clientY" | "button" | "pointerType" | "stopPropagation" | "target" | "preventDefault"> & {
  currentTarget: Element;
};

export type ArtboardCropPointerHandler = (
  direction: string,
  event: PointerHandlerEvent,
  context: { frame: ArtboardBox; natural: ArtboardBox; rot: number },
) => boolean;

type GripHandle =
  | { kind: "resize"; dir: string }
  | { kind: "rotate"; corner: string }
  | { kind: "endpoint"; which: 0 | 1 };

/** 裁剪中的媒体：元素、当前裁剪与写回状态。 */
interface CropSelectedMedia {
  tid: number;
  live: AnnotationCrop;
  at: { frame: Size; natural: Size };
  el: Element;
  token: string;
  wrote?: string;
  closed?: "dropped" | "wrote" | "held";
}

/** 选中媒体的界面状态（裁剪会话的 setState 形状）。 */
interface CropSelectedMediaView {
  tid: number;
  live: AnnotationCrop;
  src: string | null;
  noZoom: string | undefined;
}

/** 当前渲染的媒体盒子。 */
interface ActiveMediaBounds {
  w: number;
  h: number;
  media?: { autoW?: unknown; autoH?: unknown };
}

interface ArtboardPointerOptions {
  iframeRef: { current: HTMLIFrameElement | null };
  chromeSlot: HTMLElement | null | undefined;
  box: ArtboardBox | null | undefined;
  artboardComponentId: string;
  crop: {
    selectedMediaRef: { current: CropSelectedMedia | null };
    activeMediaRef: { current: ActiveMediaBounds | null };
    readCropEnabled(): boolean;
    readCropState(): number | null;
    setSelectedMedia(updater: (state: CropSelectedMediaView | null) => CropSelectedMediaView | null): void;
  };
  applyStyleEdit(element: Element): number;
  replayStyleEdit(element: Element, editCount: number, edits: Array<[string, string | null]>): void;
  onHostGesture?(type: "element-crop" | "element-grip", active: boolean): void;
}

/** Coordinate the crop and transform handles drawn outside the preview iframe. */
export function useArtboardPointerGestures({
  iframeRef,
  chromeSlot,
  box,
  artboardComponentId,
  crop: { selectedMediaRef, activeMediaRef, readCropEnabled, readCropState, setSelectedMedia },
  applyStyleEdit,
  replayStyleEdit,
  onHostGesture,
}: ArtboardPointerOptions) {
  const pointerActive = (0, reactCanvasShape.useRef)(false);

  const handleCropPointerDown: ArtboardCropPointerHandler = (directions, cropPointerEvent, cropContext) => {
    // 上一行只读取 ref；缺失时下面的判空会提前返回。
    let selectedMedia: CropSelectedMedia = selectedMediaRef.current!,
      previewHandle = createPreviewHandle(
        iframeRef.current,
      ),
      // 上一行只读取 ref；缺失时下面的判空会提前返回。
      mediaBounds: ActiveMediaBounds = activeMediaRef.current!;
    if (
      !selectedMedia ||
      !previewHandle ||
      !mediaBounds ||
      !chromeSlot ||
      !box ||
      pointerActive.current ||
      !readCropEnabled() ||
      !canStartCanvasDrag(cropPointerEvent)
    )
      return true;
    const boardBox = box;
    cropPointerEvent.stopPropagation();
    pointerActive.current = true;
    try {
      cropPointerEvent.currentTarget.setPointerCapture(cropPointerEvent.pointerId);
    } catch {}
    onHostGesture?.("element-crop", true);
    let [pointerId, pointerStartX, pointerStartY, chromeElement]: [number, number, number, HTMLElement] = [
        cropPointerEvent.pointerId,
        cropPointerEvent.clientX,
        cropPointerEvent.clientY,
        chromeSlot,
      ],
      getCanvasScale: () => number = (): number => {
        let bounds: DOMRect = chromeElement.getBoundingClientRect();
        return bounds.width > 0 ? bounds.width / boardBox.w : 1;
      },
      toCanvasPoint: (clientX: number, clientY: number) => { x: number; y: number } = (
        clientX: number,
        clientY: number,
      ): { x: number; y: number } => {
        let bounds: DOMRect = chromeElement.getBoundingClientRect();
        return {
          x: (clientX - bounds.left) / getCanvasScale(),
          y: (clientY - bounds.top) / getCanvasScale(),
        };
      },
      pointerStartPoint = toCanvasPoint(pointerStartX, pointerStartY),
      {
        frame: cropFrame,
        natural: naturalImageSize,
        rot: rotation,
      } = cropContext,
      [liveCrop, supportsZoom, cropTid]: [AnnotationCrop, boolean, number] = [
        selectedMedia.live,
        MediaObjectCropSupports(),
        selectedMedia.tid,
      ],
      isCurrentCrop: () => boolean = (): boolean =>
        selectedMediaRef.current === selectedMedia && readCropState() === cropTid,
      [widthDelta, heightDelta]: [number, number] = [
        mediaBounds.w - cropFrame.w,
        mediaBounds.h - cropFrame.h,
      ],
      resizeCropFrame: (direction: string, nextFrame: Rectangle) => Rectangle = (
        direction: string,
        nextFrame: Rectangle,
      ): Rectangle => {
        let nextWidth: number =
            direction.includes("e") || direction.includes("w")
              ? Math.max(1, Math.round(nextFrame.w + widthDelta) - widthDelta)
              : cropFrame.w,
          nextHeight: number =
            direction.includes("n") || direction.includes("s")
              ? Math.max(1, Math.round(nextFrame.h + heightDelta) - heightDelta)
              : cropFrame.h;
        return {
          x: direction.includes("w") ? cropFrame.w - nextWidth : 0,
          y: direction.includes("n") ? cropFrame.h - nextHeight : 0,
          w: nextWidth,
          h: nextHeight,
        };
      },
      resizeForDirection: (direction: Rectangle) => Rectangle = (direction: Rectangle): Rectangle =>
        resizeCropFrame(directions, direction),
      { autoW: autoWidth, autoH: autoHeight } =
        mediaBounds.media ?? {},
      resizeDirection: string =
        directions.length === 2
          ? directions
          : directions === "e"
            ? autoHeight
              ? "se"
              : "e"
            : directions === "w"
              ? autoHeight
                ? "sw"
                : "w"
              : directions === "s"
                ? autoWidth
                  ? "se"
                  : "s"
                : autoWidth
                  ? "ne"
                  : "n";
    registerElementSession(artboardComponentId, selectedMedia.el);
    pickerGesturePhase(previewHandle, {
      phase: "start",
      kind: "resize",
      dir: resizeDirection,
      x: pointerStartPoint.x,
      y: pointerStartPoint.y,
    });
    let [hasMoved, zoomWarningShown, didResize]: [boolean, boolean, boolean] = [false, false, false],
      getCropStyleEdits: (
        liveState: AnnotationCrop,
        frameState: { w: number; h: number },
      ) => Record<string, string> = (
        liveState: AnnotationCrop,
        frameState: { w: number; h: number },
      ): Record<string, string> =>
        Object.fromEntries(
          imageCropStyleEdits(
            frameState,
            naturalImageSize,
            liveState,
          ).map(
            ([propertyName, propertyValue]: [string, string | null]): [string, string] => [
              propertyName,
              propertyValue ?? "none",
            ],
          ),
        ),
      updateCropState: (liveState: AnnotationCrop, frameState: { w: number; h: number }) => void = (
        liveState: AnnotationCrop,
        frameState: { w: number; h: number },
      ): void => {
        selectedMedia.live = liveState;
        selectedMedia.at = {
          frame: frameState,
          natural: naturalImageSize,
        };
        setSelectedMedia(
          (selectedMediaState: CropSelectedMediaView | null): CropSelectedMediaView | null =>
            selectedMediaState && {
              ...selectedMediaState,
              live: liveState,
            },
        );
      },
      handleCropPointerMove: (moveEvent: PointerEvent) => void = (moveEvent: PointerEvent): void => {
        if (
          moveEvent.pointerId !== pointerId ||
          (!hasMoved &&
            Math.hypot(moveEvent.clientX - pointerStartX, moveEvent.clientY - pointerStartY) <
              4)
        )
          return;
        if (!isCurrentCrop()) return finishCropGesture(false);
        hasMoved = true;
        let currentPoint = toCanvasPoint(moveEvent.clientX, moveEvent.clientY),
          [deltaX, deltaY, cosRotation, sinRotation]: [number, number, number, number] = [
            currentPoint.x - pointerStartPoint.x,
            currentPoint.y - pointerStartPoint.y,
            Math.cos(rotation),
            Math.sin(rotation),
          ],
          [rotatedDeltaX, rotatedDeltaY, minimumCropSize]: [number, number, number] = [
            deltaX * cosRotation + deltaY * sinRotation,
            deltaY * cosRotation - deltaX * sinRotation,
            Math.max(16 / getCanvasScale(), 8),
          ],
          exceedsZoomLimit: (cropResult: AnnotationCrop) => boolean = (cropResult: AnnotationCrop): boolean =>
            !supportsZoom && cropResult.zoom > Math.max(1, liveCrop.zoom) + 0.001,
          resizedCrop = resizeImageCropFrame(
            cropFrame,
            naturalImageSize,
            liveCrop,
            directions,
            rotatedDeltaX,
            rotatedDeltaY,
            minimumCropSize,
          ),
          constrainedFrame = resizeForDirection(resizedCrop.frame),
          nextCrop = cropIntoFrame(
            cropFrame,
            naturalImageSize,
            liveCrop,
            constrainedFrame,
          );
        for (let alternateDirection of (exceedsZoomLimit(nextCrop) && directions.length === 2
          ? [directions[1], directions[0]]
          : [])) {
          let alternateCrop = resizeImageCropFrame(
              cropFrame,
              naturalImageSize,
              liveCrop,
              alternateDirection,
              rotatedDeltaX,
              rotatedDeltaY,
              minimumCropSize,
            ),
            [alternateFrame, alternateCropResult]: [Rectangle, AnnotationCrop] = [
              resizeCropFrame(alternateDirection, alternateCrop.frame),
              cropIntoFrame(
                cropFrame,
                naturalImageSize,
                liveCrop,
                resizeCropFrame(alternateDirection, alternateCrop.frame),
              ),
            ];
          if (!exceedsZoomLimit(alternateCropResult)) {
            [resizedCrop, constrainedFrame, nextCrop] = [alternateCrop, alternateFrame, alternateCropResult];
            break;
          }
        }
        let cropTooSmall: boolean =
          (constrainedFrame.w < selectedMedia.at.frame.w ||
            constrainedFrame.h < selectedMedia.at.frame.h) &&
          MediaObjectCropZoom(
            {
              w: constrainedFrame.w,
              h: constrainedFrame.h,
            },
            naturalImageSize,
            nextCrop,
          );
        if (exceedsZoomLimit(nextCrop) || cropTooSmall) {
          zoomWarningShown ||
            announce(
              exceedsZoomLimit(nextCrop)
                ? ThisBrowserCanTZoomAPictureMessage()
                : YouCanTCropAnyFurtherAtMessage(),
            );
          zoomWarningShown = true;
          return;
        }
        let edgeOffsetX: number = directions.includes("e")
            ? resizedCrop.frame.w - cropFrame.w
            : directions.includes("w")
              ? resizedCrop.frame.x
              : 0,
          edgeOffsetY: number = directions.includes("s")
            ? resizedCrop.frame.h - cropFrame.h
            : directions.includes("n")
              ? resizedCrop.frame.y
              : 0;
        resizePickerSelection(
          previewHandle,
          getCropStyleEdits(nextCrop, constrainedFrame),
        );
        didResize = true;
        pickerGesturePhase(previewHandle, {
          phase: "move",
          kind: "resize",
          x: pointerStartPoint.x + edgeOffsetX * cosRotation - edgeOffsetY * sinRotation,
          y: pointerStartPoint.y + edgeOffsetX * sinRotation + edgeOffsetY * cosRotation,
          shift: false,
        });
        updateCropState(nextCrop, {
          w: constrainedFrame.w,
          h: constrainedFrame.h,
        });
      },
      finishCropGesture: (shouldCommit?: boolean) => void = (shouldCommit?: boolean): void => {
        window.removeEventListener(
          "pointermove",
          handleCropPointerMove,
        );
        window.removeEventListener("pointerup", handlePointerUp);
        window.removeEventListener(
          "pointercancel",
          handlePointerCancel,
        );
        window.removeEventListener("blur", handleWindowBlur);
        window.removeEventListener(
          "keydown",
          handleCropKeyDown,
          true,
        );
        pointerActive.current = false;
        onHostGesture?.("element-crop", false);
        unregisterElementSession(
          artboardComponentId,
          selectedMedia.el,
          didResize,
        );
        let shouldPersistCrop: boolean | undefined =
          shouldCommit &&
          hasMoved &&
          isCurrentCrop() &&
          (Math.abs(selectedMedia.at.frame.w - cropFrame.w) >= 0.5 ||
            Math.abs(selectedMedia.at.frame.h - cropFrame.h) >= 0.5);
        if (shouldPersistCrop) {
          let normalizedEdits: Array<[string, string | null]> = normalizeStyleEdits(
              imageCropStyleEdits(
                selectedMedia.at.frame,
                naturalImageSize,
                selectedMedia.live,
              ),
            ),
            serializedEdits: string = JSON.stringify(normalizedEdits),
            editCount: number = applyStyleEdit(selectedMedia.el);
          registerLateGesture(artboardComponentId, cropTid, {
            el: selectedMedia.el,
            edits: normalizedEdits,
            lapsed: (status?: string): void => {
              if (status === "stale") return void (selectedMedia.wrote = "");
              selectedMediaRef.current === selectedMedia
                ? ((selectedMedia.wrote = ""),
                  isCurrentCrop() &&
                    patchPickerStyle(
                      previewHandle,
                      artboardComponentId,
                      [selectedMedia.tid],
                      getCropStyleEdits(selectedMedia.live, selectedMedia.at.frame),
                      selectedMedia.token,
                    ))
                : selectedMedia.closed === "held" &&
                  selectedMedia.wrote === serializedEdits &&
                  replayStyleEdit(selectedMedia.el, editCount, normalizedEdits);
            },
          });
          selectedMedia.wrote = serializedEdits;
        } else
          hasMoved &&
            selectedMediaRef.current === selectedMedia &&
            updateCropState(liveCrop, cropFrame);
        pickerGesturePhase(previewHandle, {
          phase: "end",
          kind: "resize",
          commit: shouldPersistCrop,
        });
        isCurrentCrop() &&
          holdPickerStyle(
            previewHandle,
            artboardComponentId,
            [selectedMedia.tid],
            getCropStyleEdits(selectedMedia.live, selectedMedia.at.frame),
            selectedMedia.token,
          );
      },
      handlePointerUp: (pointerEvent: PointerEvent) => void = (pointerEvent: PointerEvent): void => {
        pointerEvent.pointerId === pointerId && finishCropGesture(true);
      },
      handlePointerCancel: (pointerEvent: PointerEvent) => void = (pointerEvent: PointerEvent): void => {
        pointerEvent.pointerId === pointerId && finishCropGesture(false);
      },
      handleCropKeyDown: (event: KeyboardEvent) => void = (event: KeyboardEvent): void => {
        /^(Shift|Control|Alt|AltGraph|Meta|OS|CapsLock|NumLock)$/.test(
          event.key,
        ) ||
          (event.preventDefault(),
          event.stopImmediatePropagation(),
          event.key === "Escape" && finishCropGesture(false));
      },
      handleWindowBlur: () => void = (): void => finishCropGesture(true);
    window.addEventListener("pointermove", handleCropPointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("keydown", handleCropKeyDown, true);
    return true;
  };

  function handleGripDown(source: GripHandle, event: PointerHandlerEvent) {
    if (pointerActive.current || !chromeSlot || !box) return;
    const preview = createPreviewHandle(iframeRef.current);
    if (!preview || !canStartCanvasDrag(event)) return;

    const { pointerId, clientX, clientY, currentTarget } = event;
    const chromeElement = chromeSlot;
    const boardBox = box;
    focusCanvasDocument();
    event.stopPropagation();
    pointerActive.current = true;
    try {
      currentTarget.setPointerCapture(pointerId);
    } catch {}
    onHostGesture?.("element-grip", true);

    function toChromePoint(x: number, y: number) {
      const bounds = chromeElement.getBoundingClientRect();
      const scale = bounds.width > 0 ? bounds.width / boardBox.w : 1;
      return { x: (x - bounds.left) / scale, y: (y - bounds.top) / scale };
    }
    pickerGesturePhase(preview, { phase: "start", ...source, ...toChromePoint(clientX, clientY) });

    let hasMoved = false;
    function move(pointer: PointerEvent) {
      if (
        pointer.pointerId !== pointerId ||
        (!hasMoved && Math.hypot(pointer.clientX - clientX, pointer.clientY - clientY) < 4)
      ) return;
      hasMoved = true;
      pickerGesturePhase(preview, {
        phase: "move",
        kind: source.kind,
        ...toChromePoint(pointer.clientX, pointer.clientY),
        shift: pointer.shiftKey,
      });
    }

    function restoreCapture(pointer: PointerEvent) {
      if (pointer.pointerId !== pointerId || !pointerActive.current) return;
      try {
        chromeElement.setPointerCapture(pointerId);
      } catch {}
    }

    function finish(commit: boolean) {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", keyDown, true);
      document.removeEventListener("lostpointercapture", restoreCapture, true);
      pointerActive.current = false;
      onHostGesture?.("element-grip", false);
      pickerGesturePhase(preview, { phase: "end", kind: source.kind, commit });
    }

    function release(pointer: PointerEvent) {
      if (pointer.pointerId === pointerId) finish(hasMoved);
    }

    function cancel(pointer: PointerEvent) {
      if (pointer.pointerId === pointerId) finish(false);
    }

    function keyDown(key: KeyboardEvent) {
      if (key.key !== "Escape") return;
      key.preventDefault();
      key.stopImmediatePropagation();
      finish(false);
    }

    document.addEventListener("lostpointercapture", restoreCapture, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", keyDown, true);
  }

  return { handleCropPointerDown, handleGripDown };
}
