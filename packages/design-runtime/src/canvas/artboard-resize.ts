/** Restored application module; prepare first, initialize in original order. */
import { focusCanvasDocument } from "./focus";

/** 起手事件只读取这些字段；DOM 与 React 指针事件都满足。 */
type ResizePointerEvent = Pick<PointerEvent, "button" | "clientX" | "clientY" | "pointerId" | "preventDefault" | "stopPropagation">;

/** 手势补丁：形状由各手势自定，只交给 onChange 与序列化比较。 */
type ResizePatch = Record<string, unknown>;

/** 缩放/旋转手势需要的外围操作。 */
interface ResizeGestureConfig {
  src: string;
  scale: number;
  sound?: () => boolean;
  onGesture(src: string, active: boolean): void;
  armWindowGestureEnd(src: string): void;
  patchAt(deltaX: number, deltaY: number, moveEvent: PointerEvent): ResizePatch;
  onChange(patch: ResizePatch, commit: boolean): void;
  restore: ResizePatch;
  onEnd?(): void;
}

function beginArtboardResize(event: ResizePointerEvent, resizeConfig: ResizeGestureConfig): void {
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  focusCanvasDocument();
  resizeConfig.onGesture(resizeConfig.src, true);
  resizeConfig.armWindowGestureEnd(resizeConfig.src);
  let [startX, startY, startPointerId]: [number, number, number] = [
      event.clientX,
      event.clientY,
      event.pointerId,
    ],
    latestPatch: ResizePatch | null = null,
    handlePointerMove: (moveEvent: PointerEvent) => void = (moveEvent: PointerEvent): void => {
      if (
        moveEvent.pointerId === startPointerId &&
        !(
          latestPatch === null &&
          Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < 4
        )
      ) {
        if (resizeConfig.sound && !resizeConfig.sound()) return handlePointerCancel();
        latestPatch = resizeConfig.patchAt(
          (moveEvent.clientX - startX) / resizeConfig.scale,
          (moveEvent.clientY - startY) / resizeConfig.scale,
          moveEvent,
        );
        resizeConfig.onChange(latestPatch, false);
      }
    },
    endGesture: () => void = (): void => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
      window.removeEventListener("keydown", handleKeyDown, true);
      resizeConfig.onGesture(resizeConfig.src, false);
      resizeConfig.onEnd?.();
    },
    serializeRounded: (patch: ResizePatch) => string = (patch: ResizePatch): string =>
      JSON.stringify(
        patch,
        (fieldKey: string, fieldValue: unknown): unknown =>
          typeof fieldValue == "number" ? Math.round(fieldValue) : fieldValue,
      ),
    handlePointerUp: (upEvent: PointerEvent) => void = (upEvent: PointerEvent): void => {
      if (upEvent.pointerId !== startPointerId) return;
      let finalPatch: ResizePatch | null = latestPatch;
      endGesture();
      finalPatch !== null &&
        (serializeRounded(finalPatch) === serializeRounded(resizeConfig.restore) ||
        (resizeConfig.sound && !resizeConfig.sound())
          ? resizeConfig.onChange(resizeConfig.restore, false)
          : resizeConfig.onChange(finalPatch, true));
    },
    handlePointerCancel: (cancelEvent?: PointerEvent) => void = (cancelEvent?: PointerEvent): void => {
      if (cancelEvent && cancelEvent.pointerId !== startPointerId) return;
      let hasPatch: boolean = latestPatch !== null;
      endGesture();
      hasPatch && resizeConfig.onChange(resizeConfig.restore, false);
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
}
export {
  beginArtboardResize,
};
