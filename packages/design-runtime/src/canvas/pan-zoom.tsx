/** Restored application module; prepare first, initialize in original order. */
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";
import { PlatformFileContentMin } from "../platform/file-content";
import type { Viewport } from "./viewport-store";

/** 缩放范围。 */
interface PanZoomLimits {
  minScale?: number;
  maxScale?: number;
}
/** 滚轮判定出的模式。 */
type WheelGestureMode = "zoom" | "pan" | "native" | "consume";
/** 正在跟踪的指针：位置、类型与最后活动时间。 */
interface TrackedPointer {
  x: number;
  y: number;
  type: string;
  lastSeen: number;
}
/** 双指缩放起点：两指距离与当时的缩放。 */
interface PinchStart {
  dist: number;
  scale: number;
}
/** WebKit 手势事件（gesturestart/change/end），标准 DOM 类型里没有。 */
interface GestureEventLike extends Event {
  scale?: number;
  clientX?: number;
  clientY?: number;
}
/** 手势插件表：元素到事件处理。 */
type GestureHandlers = Record<string, (event: Event) => void>;
/** 绑定手势时需要的元素操作。 */
interface PanZoomConfig {
  element: HTMLElement;
  allowNativeScroll?(event: WheelEvent): boolean;
  onGestureEnd?(): void;
  shouldPan?(event: PointerEvent): boolean;
  panSecondaryButton?: boolean;
  getView(): Viewport;
  setView(view: Viewport): void;
  limits?: PanZoomLimits;
}
/** 手势绑定返回的释放与销毁。 */
interface PanZoomBinding {
  release(pointerId: number): boolean;
  destroy(): void;
}
/** 仍带 -webkit-user-select 的样式表。 */
interface SelectionStyle {
  userSelect?: string;
  webkitUserSelect?: string;
}

var CanvasPanZoomLimit: number;
var wheelAfterGestureMs: number;
var CanvasPanZoomGesturestartGesturechangeGestureendValues: string[];
var CanvasPanZoomTouchstartTouchendTouchcancelValues: string[];
var CanvasPanZoomCache: Map<Element, GestureHandlers>;
var CanvasPanZoomResolvedValue: number;
var canvasGestureActive: boolean;
var CanvasPanZoomTouches: (touchEvent: Event) => void;
var CanvasPanZoomKeys: (clientX?: number, clientY?: number) => Element | undefined;
var CanvasPanZoomCtrlKey: (event: WheelEvent) => void;
var CanvasPanZoomDefaultPrevented: (event: Event) => void;
var CanvasPanZoomSet: (element: Element, handlers: GestureHandlers) => () => void;
var reactCanvasPanZoom: typeof import("react") & { default: typeof import("react") };
var CanvasPanZoomRound: (fontSize: number) => number;
var CanvasPanZoomScrollTop: (scroller: HTMLElement) => { above: boolean; below: boolean };
function zoomViewportAtPoint(
  viewport: Viewport,
  anchorX: number,
  anchorY: number,
  factor: number,
  limits?: PanZoomLimits,
): Viewport {
  let scale: number = Math.min(
    limits?.maxScale ?? 40,
    Math.max(limits?.minScale ?? 0.05, viewport.scale * factor),
  );
  if (scale === viewport.scale) return viewport;
  let worldX: number = viewport.x + anchorX / viewport.scale,
    worldY: number = viewport.y + anchorY / viewport.scale;
  return {
    x: worldX - anchorX / scale,
    y: worldY - anchorY / scale,
    scale: scale,
  };
}
function panViewport(
  viewport: Viewport,
  deltaX: number,
  deltaY: number,
): Viewport {
  return deltaX === 0 && deltaY === 0
    ? viewport
    : {
        x: viewport.x - deltaX / viewport.scale,
        y: viewport.y - deltaY / viewport.scale,
        scale: viewport.scale,
      };
}
function wheelZoomFactor(deltaY: number): number {
  return Math.min(1.25, Math.max(0.8, Math.exp(-deltaY * 0.01)));
}
function createWheelGestureDecider(idleGapMs: number = 200): {
  decide(timeStamp: number, isZoomModifier: boolean, hasDelta: boolean, allowNative: () => boolean): WheelGestureMode;
} {
  let currentMode: "native" | "pan" | undefined,
    lastEventTime: number = -1 / 0;
  return {
    decide(
      timeStamp: number,
      isZoomModifier: boolean,
      hasDelta: boolean,
      allowNative: () => boolean,
    ): WheelGestureMode {
      if (isZoomModifier) {
        currentMode = undefined;
        lastEventTime = timeStamp;
        return "zoom";
      }
      timeStamp - lastEventTime > idleGapMs && (currentMode = undefined);
      lastEventTime = timeStamp;
      if (currentMode === undefined) {
        if (!hasDelta) return "consume";
        currentMode = allowNative() ? "native" : "pan";
      }
      return currentMode;
    },
  };
}
function installCanvasPanZoom_local(config: PanZoomConfig): PanZoomBinding {
  let element: HTMLElement = config.element,
    touchAction: string = element.style.touchAction;
  element.style.touchAction = "none";
  let resetScroll: () => void = (): void => {
    element.scrollLeft !== 0 && (element.scrollLeft = 0);
    element.scrollTop !== 0 && (element.scrollTop = 0);
  };
  resetScroll();
  element.addEventListener("scroll", resetScroll, {
    passive: true,
  });
  let touchPanAllowed: Map<number, boolean> = new Map(),
    isScrollableTarget: (target: EventTarget | null) => boolean = (target: EventTarget | null): boolean => {
      // 触摸目标由浏览器给出，这里按元素读取标签、可编辑性与滚动尺寸。
      let node: HTMLElement | null = (target as HTMLElement | null) ?? null,
        boundary: HTMLElement = element;
      for (; node && node !== boundary; ) {
        let tagName: string = node.tagName;
        if (
          tagName === "INPUT" ||
          tagName === "SELECT" ||
          tagName === "TEXTAREA" ||
          node.isContentEditable === true
        )
          return true;
        if (tagName !== undefined) {
          let computedStyle: CSSStyleDeclaration | undefined;
          try {
            computedStyle = window.getComputedStyle(node);
          } catch {
            computedStyle = undefined;
          }
          if (computedStyle) {
            let canScrollY: boolean =
                (computedStyle.overflowY === "auto" ||
                  computedStyle.overflowY === "scroll") &&
                (node.scrollHeight ?? 0) > (node.clientHeight ?? 0),
              canScrollX: boolean =
                (computedStyle.overflowX === "auto" ||
                  computedStyle.overflowX === "scroll") &&
                (node.scrollWidth ?? 0) > (node.clientWidth ?? 0);
            if (canScrollY || canScrollX) return true;
          }
        }
        node = node.parentElement ?? null;
      }
      return false;
    },
    handleTouchStart: (event: TouchEvent) => void = (event: TouchEvent): void => {
      let changedTouches: TouchList = event.changedTouches;
      for (
        let touchIndex: number = 0;
        touchIndex < (changedTouches?.length ?? 0);
        touchIndex++
      ) {
        let touch: Touch | undefined = changedTouches[touchIndex];
        touch && touchPanAllowed.set(touch.identifier, !isScrollableTarget(touch.target));
      }
    },
    handleTouchMove: (event: TouchEvent) => void = (event: TouchEvent): void => {
      if (!event.cancelable) return;
      let changedTouches: TouchList = event.changedTouches,
        touchCount: number = changedTouches?.length ?? 0;
      if (touchCount !== 0) {
        for (let touchIndex: number = 0; touchIndex < touchCount; touchIndex++) {
          let touch: Touch | undefined = changedTouches[touchIndex];
          if (!touch || touchPanAllowed.get(touch.identifier) !== true) return;
        }
        event.preventDefault();
      }
    },
    handleTouchEnd: (event: TouchEvent) => void = (event: TouchEvent): void => {
      let changedTouches: TouchList = event.changedTouches;
      for (
        let touchIndex: number = 0;
        touchIndex < (changedTouches?.length ?? 0);
        touchIndex++
      ) {
        let touch: Touch | undefined = changedTouches[touchIndex];
        touch && touchPanAllowed.delete(touch.identifier);
      }
    },
    wheelDecider = createWheelGestureDecider(),
    activePointers: Map<number, TrackedPointer> = new Map(),
    pinchStart: PinchStart | undefined,
    queuedPointers: Map<number, TrackedPointer> = new Map(),
    savedUserSelect: string | undefined,
    savedWebkitUserSelect: string | undefined,
    lockTextSelection: () => void = (): void => {
      if (savedUserSelect !== undefined) return;
      // CSSStyleDeclaration 在部分浏览器还有 -webkit-user-select。
      let style = element.style as CSSStyleDeclaration & SelectionStyle;
      style &&
        ((savedUserSelect = style.userSelect ?? ""),
        (savedWebkitUserSelect = style.webkitUserSelect ?? ""),
        (style.webkitUserSelect = "none"),
        (style.userSelect = "none"));
    },
    unlockTextSelection: () => void = (): void => {
      if (savedUserSelect === undefined) return;
      // CSSStyleDeclaration 在部分浏览器还有 -webkit-user-select。
      let style = element.style as CSSStyleDeclaration & SelectionStyle;
      style &&
        ((style.userSelect = savedUserSelect),
        (style.webkitUserSelect = savedWebkitUserSelect ?? ""));
      savedUserSelect = undefined;
      savedWebkitUserSelect = undefined;
    },
    isGestureActive: boolean = false,
    lastGestureTime: number = 0,
    gestureBaseScale: number = 1,
    rejectedTouches: Map<number, number> = new Map(),
    pruneRejectedTouches: (now: number) => void = (now: number): void => {
      for (let [pointerId, rejectedTime] of rejectedTouches)
        now - rejectedTime > CanvasPanZoomLimit && rejectedTouches.delete(pointerId);
    },
    hasTwoTouches: () => boolean = (): boolean => {
      let touchCount: number = 0;
      for (let pointer of activePointers.values())
        pointer.type === "touch" && (touchCount += 1);
      return touchCount >= 2;
    },
    hasTwoRecentTouches: (now: number) => boolean = (now: number): boolean => {
      let touchCount: number = 0,
        recentCount: number = 0;
      for (let pointer of activePointers.values())
        pointer.type === "touch" &&
          ((touchCount += 1),
          now - pointer.lastSeen <= CanvasPanZoomLimit && (recentCount += 1));
      return touchCount >= 2 && recentCount >= 1;
    },
    primaryPointerId: number | undefined,
    panButtonMask: number = 1,
    hasPointerGesture: boolean = false,
    toElementCoordinates: (clientX: number, clientY: number) => { sx: number; sy: number } = (clientX: number, clientY: number): { sx: number; sy: number } => {
      let bounds: DOMRect = element.getBoundingClientRect();
      return {
        sx: clientX - bounds.left,
        sy: clientY - bounds.top,
      };
    },
    handleWheel: (event: WheelEvent) => void = (event: WheelEvent): void => {
      let isZoomKey: boolean = event.ctrlKey || event.metaKey;
      if (isGestureActive && event.timeStamp - lastGestureTime <= wheelAfterGestureMs) {
        event.preventDefault();
        return;
      }
      let wheelMode: WheelGestureMode = wheelDecider.decide(
        event.timeStamp,
        isZoomKey,
        event.deltaX !== 0 || event.deltaY !== 0,
        (): boolean => config.allowNativeScroll?.(event) ?? false,
      );
      if (
        wheelMode === "native" ||
        (event.preventDefault(), wheelMode === "consume")
      )
        return;
      let deltaScaleY: number =
          event.deltaMode === 1
            ? 16
            : event.deltaMode === 2
              ? window.innerHeight
              : 1,
        deltaScaleX: number =
          event.deltaMode === 1
            ? 16
            : event.deltaMode === 2
              ? window.innerWidth
              : 1;
      if (wheelMode === "zoom") {
        let { sx: anchorX, sy: anchorY } = toElementCoordinates(
          event.clientX,
          event.clientY,
        );
        config.setView(
          zoomViewportAtPoint(
            config.getView(),
            anchorX,
            anchorY,
            wheelZoomFactor(event.deltaY * deltaScaleY),
            config.limits,
          ),
        );
      } else
        config.setView(
          panViewport(
            config.getView(),
            -event.deltaX * deltaScaleX,
            -event.deltaY * deltaScaleY,
          ),
        );
    },
    endGestureIfIdle: () => void = (): void => {
      hasPointerGesture &&
        activePointers.size === 0 &&
        ((hasPointerGesture = false), unlockTextSelection(), config.onGestureEnd?.());
    },
    canStartPan: (event: PointerEvent) => boolean = (event: PointerEvent): boolean => {
      if (config.shouldPan) return config.shouldPan(event);
      // 指针目标由浏览器给出，这里按元素读取标签与属性。
      let target: HTMLElement | null = event.target as HTMLElement | null;
      for (; target; ) {
        let tagName: string = target.tagName;
        if (
          tagName === "BUTTON" ||
          tagName === "A" ||
          tagName === "INPUT" ||
          tagName === "SELECT" ||
          tagName === "TEXTAREA" ||
          target.getAttribute?.("role") === "slider" ||
          target.hasAttribute?.("data-no-pan")
        )
          return false;
        target = target.parentElement;
      }
      return true;
    },
    reassignPointers: (now: number) => void = (now: number): void => {
      pinchStart = undefined;
      if (activePointers.size === 1) {
        let pointerType: string | undefined = activePointers.values().next().value?.type,
          hasRestored: boolean = false;
        for (let [queuedId, queuedPointer] of queuedPointers)
          if (
            queuedPointer.type === pointerType &&
            (queuedPointers.delete(queuedId),
            !(now - queuedPointer.lastSeen > CanvasPanZoomLimit))
          ) {
            activePointers.set(queuedId, queuedPointer);
            primaryPointerId = undefined;
            hasRestored = true;
            break;
          }
        hasRestored || (primaryPointerId = [...activePointers.keys()][0]);
      }
      endGestureIfIdle();
    },
    prunePointersOnPointerDown: (event: PointerEvent) => void = (event: PointerEvent): void => {
      queuedPointers.delete(event.pointerId);
      rejectedTouches.delete(event.pointerId);
      let wasRemoved: boolean = activePointers.delete(event.pointerId);
      wasRemoved && primaryPointerId === event.pointerId && (primaryPointerId = undefined);
      let hasRemovedSameType: boolean = false;
      if (event.isPrimary && event.button === 0) {
        for (let [pointerId, pointer] of activePointers)
          pointer.type === event.pointerType &&
            (activePointers.delete(pointerId), (hasRemovedSameType = true));
        for (let [queuedId, queuedPointer] of queuedPointers)
          queuedPointer.type === event.pointerType && queuedPointers.delete(queuedId);
        event.pointerType === "touch" && rejectedTouches.clear();
        primaryPointerId !== undefined && !activePointers.has(primaryPointerId) && (primaryPointerId = undefined);
      }
      (wasRemoved || hasRemovedSameType) && reassignPointers(event.timeStamp);
    },
    isEditableTarget: (target: EventTarget | null) => boolean = (target: EventTarget | null): boolean => {
      // 事件目标由浏览器给出，这里按元素读取标签与可编辑性。
      for (
        let node: HTMLElement | null = target as HTMLElement | null;
        node && node !== element;
        node = node.parentElement ?? null
      )
        if (
          node.tagName === "INPUT" ||
          node.tagName === "TEXTAREA" ||
          node.tagName === "SELECT" ||
          node.isContentEditable === true
        )
          return true;
      return false;
    },
    handlePointerDown: (event: PointerEvent) => void = (event: PointerEvent): void => {
      if (
        !(
          event.button !== 0 &&
          event.button !== 1 &&
          !(event.button === 2 && config.panSecondaryButton)
        ) &&
        !(event.button === 1 && isEditableTarget(event.target))
      ) {
        if (activePointers.size > 0) {
          let values: Set<string> = new Set();
          for (let pointer of activePointers.values())
            values.add(pointer.type);
          for (let pointerType of values) {
            let isStale: boolean = true;
            for (let pointer of activePointers.values())
              if (
                pointer.type === pointerType &&
                event.timeStamp - pointer.lastSeen <= CanvasPanZoomLimit
              ) {
                isStale = false;
                break;
              }
            if (isStale) {
              for (let queuedPointer of queuedPointers.values())
                if (
                  queuedPointer.type === pointerType &&
                  event.timeStamp - queuedPointer.lastSeen <= CanvasPanZoomLimit
                ) {
                  isStale = false;
                  break;
                }
            }
            if (isStale && pointerType !== event.pointerType) {
              for (let [pointerId, pointer] of activePointers)
                pointer.type === pointerType &&
                  (activePointers.delete(pointerId),
                  primaryPointerId === pointerId && (primaryPointerId = undefined));
              for (let [queuedId, queuedPointer] of queuedPointers)
                queuedPointer.type === pointerType && queuedPointers.delete(queuedId);
            }
          }
          hasTwoTouches() || (pinchStart = undefined);
          endGestureIfIdle();
          let firstType: string | undefined = activePointers.values().next().value?.type;
          if (firstType !== undefined && firstType !== event.pointerType) return;
        }
        if (activePointers.size === 0) {
          if (!canStartPan(event)) {
            event.pointerType === "touch" &&
              config.shouldPan &&
              rejectedTouches.set(event.pointerId, event.timeStamp);
            return;
          }
          primaryPointerId = event.pointerId;
          panButtonMask = event.button === 1 ? 4 : event.button === 2 ? 2 : 1;
          event.button === 1 && event.preventDefault();
          lockTextSelection();
        } else {
          if (event.pointerType !== "touch") return;
          if (!canStartPan(event)) {
            config.shouldPan && rejectedTouches.set(event.pointerId, event.timeStamp);
            return;
          }
          if (activePointers.size >= 2) {
            queuedPointers.set(event.pointerId, {
              x: event.clientX,
              y: event.clientY,
              type: event.pointerType,
              lastSeen: event.timeStamp,
            });
            return;
          }
          primaryPointerId = undefined;
        }
        activePointers.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY,
          type: event.pointerType,
          lastSeen: event.timeStamp,
        });
        hasPointerGesture = true;
        try {
          element.setPointerCapture(event.pointerId);
        } catch {}
      }
    },
    handlePointerMove: (event: PointerEvent) => void = (event: PointerEvent): void => {
      rejectedTouches.has(event.pointerId) &&
        rejectedTouches.set(event.pointerId, event.timeStamp);
      let entry: TrackedPointer | undefined = queuedPointers.get(event.pointerId);
      if (entry) {
        queuedPointers.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY,
          type: entry.type,
          lastSeen: event.timeStamp,
        });
        return;
      }
      let activePointer: TrackedPointer | undefined = activePointers.get(event.pointerId);
      if (activePointer) {
        if (
          event.pointerType !== "touch" &&
          (event.buttons & panButtonMask) === 0
        ) {
          handlePointerUp(event);
          return;
        }
        if (activePointers.size === 2) {
          let otherEntry = [...activePointers.entries()].find(
            ([pointerId]: [number, TrackedPointer]): boolean => pointerId !== event.pointerId,
          );
          if (otherEntry) {
            let [, otherPointer] = otherEntry,
              newDistance: number = Math.hypot(
                event.clientX - otherPointer.x,
                event.clientY - otherPointer.y,
              ),
              previousCenter: { x: number; y: number } = {
                x: (activePointer.x + otherPointer.x) / 2,
                y: (activePointer.y + otherPointer.y) / 2,
              },
              currentCenter: { x: number; y: number } = {
                x: (event.clientX + otherPointer.x) / 2,
                y: (event.clientY + otherPointer.y) / 2,
              };
            (!pinchStart || pinchStart.dist <= 0) &&
              (pinchStart = {
                dist: Math.hypot(activePointer.x - otherPointer.x, activePointer.y - otherPointer.y),
                scale: config.getView().scale,
              });
            let nextView: Viewport = panViewport(
              config.getView(),
              currentCenter.x - previousCenter.x,
              currentCenter.y - previousCenter.y,
            );
            if (pinchStart.dist > 0 && newDistance > 0) {
              let targetScale: number = pinchStart.scale * (newDistance / pinchStart.dist);
              if (targetScale !== nextView.scale) {
                let { sx: anchorX, sy: anchorY } = toElementCoordinates(
                  currentCenter.x,
                  currentCenter.y,
                );
                nextView = zoomViewportAtPoint(
                  nextView,
                  anchorX,
                  anchorY,
                  targetScale / nextView.scale,
                  config.limits,
                );
              }
            }
            config.setView(nextView);
          }
        } else
          event.pointerId === primaryPointerId &&
            config.setView(
              panViewport(
                config.getView(),
                event.clientX - activePointer.x,
                event.clientY - activePointer.y,
              ),
            );
        activePointers.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY,
          type: activePointer.type,
          lastSeen: event.timeStamp,
        });
      }
    },
    handlePointerUp: (event: PointerEvent) => void = (event: PointerEvent): void => {
      rejectedTouches.delete(event.pointerId);
      queuedPointers.delete(event.pointerId);
      activePointers.has(event.pointerId) &&
        (activePointers.delete(event.pointerId),
        event.pointerId === primaryPointerId && (primaryPointerId = undefined),
        reassignPointers(event.timeStamp));
    },
    handleGestureStart: (event: Event) => void = (event: Event): void => {
      event.preventDefault();
      isGestureActive = true;
      lastGestureTime = typeof event.timeStamp == "number" ? event.timeStamp : 0;
      gestureBaseScale = config.getView().scale;
      wheelDecider.decide(
        typeof event.timeStamp == "number" ? event.timeStamp : 0,
        true,
        true,
        (): boolean => false,
      );
    },
    handleGestureChange: (event: GestureEventLike) => void = (event: GestureEventLike): void => {
      event.preventDefault();
      if (!isGestureActive || !event.scale) return;
      lastGestureTime = typeof event.timeStamp == "number" ? event.timeStamp : 0;
      pruneRejectedTouches(lastGestureTime);
      if (hasTwoRecentTouches(lastGestureTime) || rejectedTouches.size > 0) {
        gestureBaseScale = config.getView().scale / event.scale;
        return;
      }
      let currentView: Viewport = config.getView(),
        targetScale: number = gestureBaseScale * event.scale;
      if (targetScale === currentView.scale) return;
      let { sx: anchorX, sy: anchorY } = toElementCoordinates(
        event.clientX ?? 0,
        event.clientY ?? 0,
      );
      config.setView(
        zoomViewportAtPoint(
          currentView,
          anchorX,
          anchorY,
          targetScale / currentView.scale,
          config.limits,
        ),
      );
    },
    handleGestureEnd: (event: Event) => void = (event: Event): void => {
      event.preventDefault();
      isGestureActive = false;
    },
    handleDragStart: (event: DragEvent) => void = (event: DragEvent): void => {
      (primaryPointerId !== undefined || activePointers.size > 0) && event.preventDefault();
    },
    handleMouseDown: (event: MouseEvent) => void = (event: MouseEvent): void => {
      event.button === 1 &&
        primaryPointerId !== undefined &&
        panButtonMask === 4 &&
        event.preventDefault();
    };
  element.addEventListener("dragstart", handleDragStart);
  element.addEventListener("mousedown", handleMouseDown);
  element.addEventListener("touchstart", handleTouchStart, {
    passive: true,
  });
  element.addEventListener("touchmove", handleTouchMove, {
    passive: false,
  });
  element.addEventListener("touchend", handleTouchEnd, {
    passive: true,
  });
  element.addEventListener("touchcancel", handleTouchEnd, {
    passive: true,
  });
  element.addEventListener("wheel", handleWheel, {
    passive: false,
  });
  window.addEventListener("pointerdown", prunePointersOnPointerDown, true);
  element.addEventListener("pointerdown", handlePointerDown);
  element.addEventListener("gesturestart", handleGestureStart, {
    passive: false,
  });
  // WebKit 手势事件不是标准 DOM 事件，处理函数按 GestureEventLike 读取 scale。
  element.addEventListener("gesturechange", handleGestureChange as EventListener, {
    passive: false,
  });
  element.addEventListener("gestureend", handleGestureEnd, {
    passive: false,
  });
  window.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("pointercancel", handlePointerUp);
  // WebKit 手势事件不是标准 DOM 事件，回调按 GestureEventLike 读取 scale 与坐标。
  let unregisterGestures: () => void = CanvasPanZoomSet(element, {
    gesturestart: handleGestureStart,
    gesturechange: handleGestureChange as (event: Event) => void,
    gestureend: handleGestureEnd,
  });
  return {
    release(pointerId: number): boolean {
      let entry: TrackedPointer | undefined = activePointers.get(pointerId);
      if (entry === undefined || activePointers.size !== 1 || queuedPointers.size > 0)
        return false;
      activePointers.delete(pointerId);
      pointerId === primaryPointerId && (primaryPointerId = undefined);
      try {
        element.releasePointerCapture(pointerId);
      } catch {}
      reassignPointers(entry.lastSeen);
      return true;
    },
    destroy(): void {
      unregisterGestures();
      element.removeEventListener("scroll", resetScroll);
      element.removeEventListener("dragstart", handleDragStart);
      element.removeEventListener("mousedown", handleMouseDown);
      element.removeEventListener("touchstart", handleTouchStart);
      element.removeEventListener("touchmove", handleTouchMove);
      element.removeEventListener("touchend", handleTouchEnd);
      element.removeEventListener("touchcancel", handleTouchEnd);
      element.removeEventListener("wheel", handleWheel);
      window.removeEventListener(
        "pointerdown",
        prunePointersOnPointerDown,
        true,
      );
      element.removeEventListener("pointerdown", handlePointerDown);
      element.removeEventListener("gesturestart", handleGestureStart);
      element.removeEventListener("gesturechange", handleGestureChange as EventListener);
      element.removeEventListener("gestureend", handleGestureEnd);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      rejectedTouches.clear();
      queuedPointers.clear();
      touchPanAllowed.clear();
      unlockTextSelection();
      element.style.touchAction = touchAction;
    },
  };
}
export {
  canvasGestureActive,
  CanvasPanZoomCache,
  CanvasPanZoomCtrlKey,
  CanvasPanZoomDefaultPrevented,
  CanvasPanZoomGesturestartGesturechangeGestureendValues,
  CanvasPanZoomKeys,
  CanvasPanZoomLimit,
  CanvasPanZoomResolvedValue,
  CanvasPanZoomRound,
  CanvasPanZoomScrollTop,
  CanvasPanZoomSet,
  CanvasPanZoomTouches,
  CanvasPanZoomTouchstartTouchendTouchcancelValues,
  createWheelGestureDecider,
  installCanvasPanZoom_local as installCanvasPanZoom_binding,
  panViewport,
  reactCanvasPanZoom,
  wheelZoomFactor,
  zoomViewportAtPoint,
};
export function installCanvasPanZoom(): () => void {
  return () => {
    CanvasPanZoomLimit = 1e4;
    wheelAfterGestureMs = 1e3;
    CanvasPanZoomGesturestartGesturechangeGestureendValues = [
      "gesturestart",
      "gesturechange",
      "gestureend",
    ];
    CanvasPanZoomTouchstartTouchendTouchcancelValues = [
      "touchstart",
      "touchend",
      "touchcancel",
    ];
    CanvasPanZoomCache = new Map();
    CanvasPanZoomResolvedValue = 0;
    canvasGestureActive = false;
    CanvasPanZoomTouches = (touchEvent: Event): void => {
      // touchstart/touchend/touchcancel 的事件是 TouchEvent。
      CanvasPanZoomResolvedValue = (touchEvent as TouchEvent).touches?.length ?? 0;
    };
    CanvasPanZoomKeys = (clientX?: number, clientY?: number): Element | undefined => {
      let hitElement: Element | undefined;
      if (clientX === undefined || clientY === undefined) return hitElement;
      for (let candidate of CanvasPanZoomCache.keys()) {
        if (candidate.closest("[inert]") || candidate.checkVisibility?.() === false)
          continue;
        let bounds: DOMRect = candidate.getBoundingClientRect();
        clientX >= bounds.left &&
          clientX < bounds.right &&
          clientY >= bounds.top &&
          clientY < bounds.bottom &&
          (hitElement = candidate);
      }
      return hitElement;
    };
    CanvasPanZoomCtrlKey = (event: WheelEvent): void => {
      if (
        !event.ctrlKey ||
        !event.cancelable ||
        event.defaultPrevented ||
        canvasGestureActive
      )
        return;
      let hitElement: Element | undefined = CanvasPanZoomKeys(event.clientX, event.clientY);
      if (!hitElement) return;
      event.preventDefault();
      let forwardedWheelEvent: WheelEvent = new WheelEvent("wheel", {
        bubbles: true,
        cancelable: true,
        clientX: event.clientX,
        clientY: event.clientY,
        deltaX: event.deltaX,
        deltaY: event.deltaY,
        deltaMode: event.deltaMode,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
      });
      canvasGestureActive = true;
      try {
        hitElement.dispatchEvent(forwardedWheelEvent);
      } finally {
        canvasGestureActive = false;
      }
    };
    CanvasPanZoomDefaultPrevented = (event: Event): void => {
      if (event.defaultPrevented || CanvasPanZoomResolvedValue > 0) return;
      // 这条路径只由 wheel 与手势事件触发，坐标从事件上读取。
      let gestureEvent = event as WheelEvent,
        hitElement: Element | undefined = CanvasPanZoomKeys(gestureEvent.clientX, gestureEvent.clientY);
      hitElement &&
        (event.preventDefault(),
        CanvasPanZoomCache.get(hitElement)?.[event.type](gestureEvent));
    };
    CanvasPanZoomSet = (element: Element, handlers: GestureHandlers): () => void => {
      CanvasPanZoomCache.set(element, handlers);
      window.addEventListener("wheel", CanvasPanZoomCtrlKey, {
        passive: false,
      });
      for (let eventName of CanvasPanZoomGesturestartGesturechangeGestureendValues)
        window.addEventListener(
          eventName,
          CanvasPanZoomDefaultPrevented,
          {
            passive: false,
          },
        );
      for (let eventName of CanvasPanZoomTouchstartTouchendTouchcancelValues)
        window.addEventListener(eventName, CanvasPanZoomTouches, {
          capture: true,
          passive: true,
        });
      return (): void => {
        CanvasPanZoomCache.get(element) === handlers &&
          CanvasPanZoomCache.delete(element);
        if (!(CanvasPanZoomCache.size > 0)) {
          window.removeEventListener(
            "wheel",
            CanvasPanZoomCtrlKey,
          );
          for (let eventName of CanvasPanZoomGesturestartGesturechangeGestureendValues)
            window.removeEventListener(
              eventName,
              CanvasPanZoomDefaultPrevented,
            );
          for (let eventName of CanvasPanZoomTouchstartTouchendTouchcancelValues)
            window.removeEventListener(
              eventName,
              CanvasPanZoomTouches,
              true,
            );
        }
      };
    };
    reactCanvasPanZoom = toModuleNamespace(
      load_react(),
      1,
    );
    CanvasPanZoomRound = (fontSize: number): number =>
      Math.round(fontSize * PlatformFileContentMin(fontSize).lh * 1.25);
    CanvasPanZoomScrollTop = (scroller: HTMLElement): { above: boolean; below: boolean } => ({
      above: scroller.scrollTop > 1,
      below: scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 1,
    });
    initializeCdsIndex();
  };
}
