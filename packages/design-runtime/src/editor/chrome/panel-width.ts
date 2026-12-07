/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { reactChromePanelShell } from "./panel-shell";
import { ToolbarPrimitivesMediaQuery } from "../toolbar/primitives";

/** 面板宽度拖动回调。 */
export interface PanelResizeGesture {
  onResizeStart(source?: string): void;
  onResize(delta: number, source?: string): void;
  onResizeEnd(committed?: boolean, source?: string, endContext?: PointerEvent): void;
}

/** usePanelWidth 暴露给拖动手柄的状态。 */
export interface PanelWidthState {
  width: number;
  min: number;
  max: number;
  defaultWidth: number;
  gesture: PanelResizeGesture;
}

const McSideValue = "mc-side/";
const ChromePanelWidthHandler = (candidate?: unknown): candidate is number =>
  typeof candidate == "number" && Number.isFinite(candidate);
const ChromePanelWidthConstant = 285;
const compactMinPanelWidth = 376;
function readPanelPreference<T>(key: string, isValid: (value: unknown) => value is T): T | undefined {
  try {
    let storedText = localStorage.getItem(McSideValue + key);
    if (storedText === null) return;
    let storedValue: unknown = JSON.parse(storedText);
    if (isValid(storedValue)) return storedValue;
  } catch {}
}
function writePanelPreference(key: string, preference: unknown): void {
  try {
    localStorage.setItem(McSideValue + key, JSON.stringify(preference));
  } catch {}
}
function panelMaximumWidth(): number {
  return Math.max(
    ChromePanelWidthConstant,
    Math.min(560, window.innerWidth - 120),
  );
}
function clampPanelWidth(width: number): number {
  return Math.max(
    ChromePanelWidthConstant,
    Math.min(panelMaximumWidth(), Math.round(width)),
  );
}
function startPanelResizeGesture(
  event: React.PointerEvent<HTMLElement>,
  axis: string,
  callbacks: PanelResizeGesture,
  pointerMode = "touch",
): () => void {
  let noop = () => {};
  if (
    (pointerMode === "touch" && event.pointerType === "mouse") ||
    !event.isPrimary ||
    event.button !== 0
  )
    return noop;
  event.preventDefault();
  let currentTarget = event.currentTarget,
    pointerId = event.pointerId;
  currentTarget.setPointerCapture?.(pointerId);
  let readPointerPosition = (pointerEvent: { clientX: number; clientY: number }): number =>
      axis === "x" ? pointerEvent.clientX : pointerEvent.clientY,
    startPosition = readPointerPosition(event),
    gestureId = "pointer:" + pointerId,
    hasMoved = false,
    isEnded = false;
  callbacks.onResizeStart(gestureId);
  let handlePointerMove = (moveEvent: PointerEvent): void => {
      if (moveEvent.pointerId !== pointerId) return;
      let delta = readPointerPosition(moveEvent) - startPosition;
      Math.abs(delta) > 3 && (hasMoved = true);
      callbacks.onResize(delta, gestureId);
    },
    endGesture = (endEvent?: PointerEvent): void => {
      isEnded ||
        ((isEnded = true),
        window.removeEventListener("pointermove", handlePointerMove),
        window.removeEventListener("pointerup", handlePointerEnd),
        window.removeEventListener("pointercancel", handlePointerEnd),
        currentTarget.removeEventListener("lostpointercapture", handlePointerEnd),
        callbacks.onResizeEnd(hasMoved, gestureId, endEvent));
    },
    handlePointerEnd = (endEvent: PointerEvent): void => {
      endEvent.pointerId === pointerId && endGesture();
    };
  window.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerup", handlePointerEnd);
  window.addEventListener("pointercancel", handlePointerEnd);
  currentTarget.addEventListener("lostpointercapture", handlePointerEnd);
  return endGesture;
}
function usePanelWidth(initialWidth = 304, onWidthChange?: (width: number, previousWidth: number) => void): PanelWidthState {
  let [defaultWidth]: [number, unknown] = (0, reactChromePanelShell.useState)(
      () =>
        typeof matchMedia == "function" &&
        matchMedia(ToolbarPrimitivesMediaQuery).matches
          ? Math.max(initialWidth, compactMinPanelWidth)
          : initialWidth,
    ),
    [width, setWidth]: [number, (next: number | ((current: number) => number)) => void] = (0, reactChromePanelShell.useState)(
      (): number =>
        readPanelPreference("width", ChromePanelWidthHandler) ?? defaultWidth,
    ),
    [maxWidth, setMaxWidth]: [number, (next: number) => void] = (0, reactChromePanelShell.useState)(
      panelMaximumWidth,
    );
  (0, reactChromePanelShell.useLayoutEffect)(() => {
    let updateLimits = (): void => {
      setMaxWidth(panelMaximumWidth());
      setWidth((currentWidth: number): number => clampPanelWidth(currentWidth));
    };
    updateLimits();
    window.addEventListener("resize", updateLimits);
    return () =>
      window.removeEventListener("resize", updateLimits);
  }, []);
  let widthRef = (0, reactChromePanelShell.useRef)(width),
    onWidthChangeRef = (0, reactChromePanelShell.useRef)(onWidthChange);
  (0, reactChromePanelShell.useLayoutEffect)(() => {
    widthRef.current = width;
    onWidthChangeRef.current = onWidthChange;
  });
  let gestureStartWidthRef = (0, reactChromePanelShell.useRef)(width),
    gesture: PanelResizeGesture = (0, reactChromePanelShell.useMemo)(
      (): PanelResizeGesture => ({
        onResizeStart: (): void => {
          gestureStartWidthRef.current = widthRef.current;
        },
        onResize: (deltaPx: number): void => {
          let nextWidth = clampPanelWidth(gestureStartWidthRef.current - deltaPx);
          setWidth(nextWidth);
          onWidthChangeRef.current?.(nextWidth, gestureStartWidthRef.current);
        },
        onResizeEnd: (): void => {
          setWidth(
            (currentWidth: number): number => (
              writePanelPreference("width", currentWidth),
              currentWidth
            ),
          );
        },
      }),
      [],
    );
  return {
    width: width,
    min: ChromePanelWidthConstant,
    max: maxWidth,
    defaultWidth: defaultWidth,
    gesture: gesture,
  };
}
export {
  ChromePanelWidthConstant,
  compactMinPanelWidth,
  ChromePanelWidthHandler,
  clampPanelWidth,
  McSideValue,
  panelMaximumWidth,
  readPanelPreference,
  startPanelResizeGesture,
  usePanelWidth,
  writePanelPreference,
};
