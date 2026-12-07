/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { reactChromePanelShell } from "./panel-shell";
import { ToolbarPrimitivesMediaQuery } from "../toolbar/primitives";

const McSideValue = "mc-side/";
const ChromePanelWidthHandler: Dynamic = (candidate?: Dynamic) =>
  typeof candidate == "number" && Number.isFinite(candidate);
const ChromePanelWidthConstant = 285;
const compactMinPanelWidth = 376;
function readPanelPreference(key?: string, isValid?: Dynamic): Dynamic {
  try {
    let storedText = localStorage.getItem(McSideValue + key);
    if (storedText === null) return;
    let storedValue: Dynamic = JSON.parse(storedText);
    if (isValid(storedValue)) return storedValue;
  } catch {}
}
function writePanelPreference(key?: string, preference?: Dynamic) {
  try {
    localStorage.setItem(McSideValue + key, JSON.stringify(preference));
  } catch {}
}
function panelMaximumWidth() {
  return Math.max(
    ChromePanelWidthConstant,
    Math.min(560, (window).innerWidth - 120),
  );
}
function clampPanelWidth(width?: Dynamic) {
  return Math.max(
    ChromePanelWidthConstant,
    Math.min(panelMaximumWidth(), Math.round(width)),
  );
}
function startPanelResizeGesture(
  event?: Dynamic,
  axis?: string,
  callbacks?: Dynamic,
  pointerMode = "touch",
): Dynamic {
  let noop = () => {};
  if (
    (pointerMode === "touch" && event.pointerType === "mouse") ||
    !event.isPrimary ||
    event.button !== 0
  )
    return noop;
  event.preventDefault();
  let currentTarget: Dynamic = event.currentTarget,
    pointerId: Dynamic = event.pointerId;
  currentTarget.setPointerCapture?.(pointerId);
  let readPointerPosition: Dynamic = (pointerEvent?: Dynamic): Dynamic =>
      axis === "x" ? pointerEvent.clientX : pointerEvent.clientY,
    startPosition: Dynamic = readPointerPosition(event),
    gestureId = "pointer:" + pointerId,
    hasMoved = false,
    isEnded = false;
  callbacks.onResizeStart(gestureId);
  let handlePointerMove: Dynamic = (moveEvent?: Dynamic) => {
      if (moveEvent.pointerId !== pointerId) return;
      let delta = readPointerPosition(moveEvent) - startPosition;
      Math.abs(delta) > 3 && (hasMoved = true);
      callbacks.onResize(delta, gestureId);
    },
    endGesture: Dynamic = (endEvent?: Dynamic) => {
      isEnded ||
        ((isEnded = true),
        (window).removeEventListener("pointermove", handlePointerMove),
        (window).removeEventListener("pointerup", handlePointerEnd),
        (window).removeEventListener("pointercancel", handlePointerEnd),
        currentTarget.removeEventListener("lostpointercapture", handlePointerEnd),
        callbacks.onResizeEnd(hasMoved, gestureId, endEvent));
    },
    handlePointerEnd: Dynamic = (endEvent?: Dynamic) => {
      endEvent.pointerId === pointerId && endGesture();
    };
  (window).addEventListener("pointermove", handlePointerMove);
  (window).addEventListener("pointerup", handlePointerEnd);
  (window).addEventListener("pointercancel", handlePointerEnd);
  currentTarget.addEventListener("lostpointercapture", handlePointerEnd);
  return endGesture;
}
function usePanelWidth(initialWidth = 304, onWidthChange?: Dynamic): Dynamic {
  let [defaultWidth]: Dynamic = (0, reactChromePanelShell.useState)(
      () =>
        typeof matchMedia == "function" &&
        matchMedia(ToolbarPrimitivesMediaQuery).matches
          ? Math.max(initialWidth, compactMinPanelWidth)
          : initialWidth,
    ),
    [width, setWidth]: Dynamic = (0, reactChromePanelShell.useState)(
      (): Dynamic =>
        readPanelPreference("width", ChromePanelWidthHandler) ?? defaultWidth,
    ),
    [maxWidth, setMaxWidth]: Dynamic = (0, reactChromePanelShell.useState)(
      panelMaximumWidth,
    );
  (0, reactChromePanelShell.useLayoutEffect)(() => {
    let updateLimits = () => {
      setMaxWidth(panelMaximumWidth());
      setWidth((currentWidth?: Dynamic) => clampPanelWidth(currentWidth));
    };
    updateLimits();
    (window).addEventListener("resize", updateLimits);
    return () =>
      (window).removeEventListener("resize", updateLimits);
  }, []);
  let widthRef: Dynamic = (0, reactChromePanelShell.useRef)(width),
    onWidthChangeRef: Dynamic = (0, reactChromePanelShell.useRef)(onWidthChange);
  (0, reactChromePanelShell.useLayoutEffect)(() => {
    widthRef.current = width;
    onWidthChangeRef.current = onWidthChange;
  });
  let gestureStartWidthRef: Dynamic = (0, reactChromePanelShell.useRef)(width),
    gesture: Dynamic = (0, reactChromePanelShell.useMemo)(
      (): Dynamic => ({
        onResizeStart: () => {
          gestureStartWidthRef.current = widthRef.current;
        },
        onResize: (deltaPx?: Dynamic) => {
          let nextWidth = clampPanelWidth(gestureStartWidthRef.current - deltaPx);
          setWidth(nextWidth);
          onWidthChangeRef.current?.(nextWidth, gestureStartWidthRef.current);
        },
        onResizeEnd: () => {
          setWidth(
            (currentWidth?: Dynamic): Dynamic => (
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
