/** Restored application module; prepare first, initialize in original order. */

var CanvasImageDecodeSchedulerSubscribers: Set<string>;
var CanvasImageDecodeSchedulerCache: Map<string, () => void>;
var isImageDecodeQueued: (requester: string) => boolean;
function scheduleImageDecode(requester: string, startDecode: () => void): () => void {
  CanvasImageDecodeSchedulerSubscribers.has(requester) ||
  CanvasImageDecodeSchedulerSubscribers.size < 4
    ? (CanvasImageDecodeSchedulerSubscribers.add(requester), startDecode())
    : CanvasImageDecodeSchedulerCache.set(requester, startDecode);
  return (): void => {
    CanvasImageDecodeSchedulerCache.delete(requester);
    if (!CanvasImageDecodeSchedulerSubscribers.delete(requester)) return;
    let nextQueued = CanvasImageDecodeSchedulerCache.entries().next();
    if (nextQueued.done) return;
    let [nextRequester, startNextDecode] = nextQueued.value;
    CanvasImageDecodeSchedulerCache.delete(nextRequester);
    CanvasImageDecodeSchedulerSubscribers.add(nextRequester);
    startNextDecode();
  };
}
function isTouchSelectionStart(pointerType: string, hasSelectionFlag: boolean): boolean {
  return pointerType === "touch" && !hasSelectionFlag;
}
type PointerStartEvent = Pick<PointerEvent, "pointerId" | "clientX" | "clientY"> & { isPrimary?: boolean };
function watchPointerRelease(downEvent: PointerEvent, onRelease: (event: PointerEvent) => void, eventTarget?: EventTarget): () => void;
// 画板交互层把 nativeEvent 声明为只含 offsetX/offsetY 的子集，运行期仍是 PointerEvent。
function watchPointerRelease(downEvent: object, onRelease: (event: PointerEvent) => void, eventTarget?: EventTarget): () => void;
function watchPointerRelease(
  downEvent: unknown,
  onRelease: (event: PointerEvent) => void,
  eventTarget: EventTarget = window,
): () => void {
  // 断言依据：调用方传的是 DOM 或 React 指针事件，这里按指针事件字段读取。
  if ((downEvent as PointerStartEvent).isPrimary === false) return (): void => {};
  let { pointerId: pointerId, clientX: startX, clientY: startY } = downEvent as PointerStartEvent,
    stopWatching: () => void = (): void => {
      // 断言依据：与下面注册时是同一组指针事件处理器。
      eventTarget.removeEventListener("pointerup", handlePointerUp as EventListener);
      eventTarget.removeEventListener("pointercancel", handlePointerCancel as EventListener);
      eventTarget.removeEventListener("pointerdown", handleOtherPointerDown as EventListener);
    },
    handlePointerUp: (upEvent: PointerEvent) => void = (upEvent: PointerEvent): void => {
      upEvent.pointerId === pointerId &&
        (stopWatching(),
        !(upEvent.button != null && upEvent.button !== 0) &&
          Math.hypot(upEvent.clientX - startX, upEvent.clientY - startY) <=
            10 &&
          onRelease(upEvent));
    },
    handlePointerCancel: (cancelEvent: PointerEvent) => void = (cancelEvent: PointerEvent): void => {
      cancelEvent.pointerId === pointerId && stopWatching();
    },
    handleOtherPointerDown: (otherEvent: PointerEvent) => void = (otherEvent: PointerEvent): void => {
      // downEvent 在这里只用于身份比较。
      otherEvent !== (downEvent as PointerStartEvent) &&
        (otherEvent.pointerType === "touch" || otherEvent.pointerId === pointerId) &&
        stopWatching();
    };
  // 断言依据：DOM 对 pointerup、pointercancel、pointerdown 派发的事件是 PointerEvent。
  eventTarget.addEventListener("pointerup", handlePointerUp as EventListener);
  eventTarget.addEventListener("pointercancel", handlePointerCancel as EventListener);
  eventTarget.addEventListener("pointerdown", handleOtherPointerDown as EventListener);
  return stopWatching;
}
function preventTouchScroll(scrollTarget?: HTMLElement | null): () => void {
  if (!scrollTarget) return (): void => {};
  let handleTouchStart: (touchEvent: TouchEvent) => void = (touchEvent: TouchEvent): void => {
    touchEvent.cancelable && touchEvent.preventDefault();
  };
  scrollTarget.addEventListener("touchstart", handleTouchStart, {
    passive: false,
  });
  return (): void => scrollTarget.removeEventListener("touchstart", handleTouchStart);
}
interface PointerGestureEvent {
  pointerType: string;
  shiftKey: boolean;
}
function prefersDragGesture(pointerEvent: PointerGestureEvent, hasSelectionFlag: boolean): boolean {
  return pointerEvent.pointerType !== "mouse" || pointerEvent.shiftKey || !hasSelectionFlag;
}
export {
  CanvasImageDecodeSchedulerCache,
  CanvasImageDecodeSchedulerSubscribers,
  isImageDecodeQueued,
  isTouchSelectionStart,
  prefersDragGesture,
  preventTouchScroll,
  scheduleImageDecode,
  watchPointerRelease,
};
export function installCanvasImageDecodeScheduler(): () => void {
  return () => {
    CanvasImageDecodeSchedulerSubscribers = new Set();
    CanvasImageDecodeSchedulerCache = new Map();
    isImageDecodeQueued = (requester: string): boolean =>
      CanvasImageDecodeSchedulerCache.has(requester);
  };
}
