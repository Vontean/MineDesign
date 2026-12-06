import type * as React from "react";
import { useInspectorContext } from "../inspector/context-part-2";
import { snapNumericStep } from "./numeric-scrubber";
import * as reactPropertiesShadowEffects from "react";

/** 实时拖拽期间读取的选项。 */
export interface LiveStyleScrubOptions {
  value: number;
  step?: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onScrub: (value: number) => void;
}

/** 属性面板拖动几何时用来临时隐藏覆盖层与显示实时值。 */
export interface LiveStyleScrub {
  start(event: React.PointerEvent<HTMLElement>): void;
  live: number | null;
}

/** 拖动提交的钩子：拖拽开始时隐藏覆盖层，结束后恢复。 */
export interface StyleCommitScrub<Value = unknown> {
  onScrub(value: Value): void;
  onScrubEnd(afterEnd?: () => void): void;
}

interface InspectorScrubContext {
  setOverlayHidden(hidden: boolean): void;
  setScrubbing(scrubbing: boolean): void;
}

function useLiveStyleScrub(latestOptions: LiveStyleScrubOptions): LiveStyleScrub {
  let optionsRef = (0, reactPropertiesShadowEffects.useRef)(
    latestOptions,
  ) as React.MutableRefObject<LiveStyleScrubOptions>;
  optionsRef.current = latestOptions;
  let [liveValue, setLiveValue] = (0,
    reactPropertiesShadowEffects.useState)(null) as [
    number | null,
    React.Dispatch<React.SetStateAction<number | null>>,
  ],
    { setOverlayHidden: setOverlayHidden, setScrubbing: setScrubbing } =
      useInspectorContext() as InspectorScrubContext,
    cancelActiveScrubRef = (0, reactPropertiesShadowEffects.useRef)(
      null,
    ) as React.MutableRefObject<((event?: Event) => void) | null>;
  (0, reactPropertiesShadowEffects.useEffect)(
    () => (): void => cancelActiveScrubRef.current?.(),
    [],
  );
  return {
    start: (event: React.PointerEvent<HTMLElement>): void => {
      if (optionsRef.current.disabled) return;
      event.preventDefault();
      let currentTarget = event.currentTarget,
        pointerId = event.pointerId;
      currentTarget.setPointerCapture(pointerId);
      let activeElement = document.activeElement;
      activeElement instanceof HTMLElement &&
        activeElement !== event.currentTarget &&
        (activeElement.tagName === "INPUT" ||
          activeElement.tagName === "TEXTAREA") &&
        activeElement.blur();
      let clientX = event.clientX,
        lastClientX = clientX,
        scrubValue: number | null = null,
        startValue = NaN,
        hasPassedThreshold = false,
        hasChangedValue = false,
        isOverlayHidden = false,
        frameRequestId = 0,
        snapToLimits = (rawValue: number): number => {
          let scrubOptions = optionsRef.current;
          if (rawValue === scrubOptions.min || rawValue === scrubOptions.max) return rawValue;
          let snappedValue = snapNumericStep(
            rawValue,
            scrubOptions.step ?? 1,
          );
          scrubOptions.min != null && (snappedValue = Math.max(scrubOptions.min, snappedValue));
          scrubOptions.max != null && (snappedValue = Math.min(scrubOptions.max, snappedValue));
          return snappedValue;
        },
        flushScrubFrame = (): void => {
          frameRequestId = 0;
          if (scrubValue == null || !hasChangedValue) return;
          let nextValue = snapToLimits(scrubValue);
          isOverlayHidden && setLiveValue(nextValue);
          optionsRef.current.onScrub(nextValue);
        },
        handlePointerMove = (moveEvent: PointerEvent): void => {
          if (moveEvent.buttons === 0) return endScrub();
          let scrubOptions = optionsRef.current,
            deltaX = moveEvent.clientX - lastClientX;
          deltaX !== 0 &&
            (scrubValue == null &&
              (startValue = scrubValue =
                Number.isFinite(scrubOptions.value) ? scrubOptions.value : 0),
            (lastClientX = moveEvent.clientX),
            isOverlayHidden || ((isOverlayHidden = true), setOverlayHidden(true), setScrubbing(true)),
            (scrubValue +=
              deltaX * (scrubOptions.step ?? 1) * (moveEvent.shiftKey ? 10 : 1)),
            scrubOptions.min != null && (scrubValue = Math.max(scrubOptions.min, scrubValue)),
            scrubOptions.max != null && (scrubValue = Math.min(scrubOptions.max, scrubValue)),
            Math.abs(moveEvent.clientX - clientX) > 0.5 && (hasPassedThreshold = true),
            hasPassedThreshold && snapToLimits(scrubValue) !== startValue && (hasChangedValue = true),
            frameRequestId || (frameRequestId = requestAnimationFrame(flushScrubFrame)));
        },
        hasEnded = false,
        endScrub = (endEvent?: Event): void => {
          (endEvent instanceof PointerEvent &&
            endEvent.pointerId !== pointerId) ||
            hasEnded ||
            ((hasEnded = true),
            (cancelActiveScrubRef.current = null),
            currentTarget.removeEventListener("pointermove", handlePointerMove),
            currentTarget.removeEventListener("pointerup", endScrub),
            currentTarget.removeEventListener("pointercancel", endScrub),
            currentTarget.removeEventListener(
              "lostpointercapture",
              endScrub,
            ),
            window.removeEventListener(
              "pointerup",
              endScrub,
              true,
            ),
            window.removeEventListener(
              "pointercancel",
              endScrub,
              true,
            ),
            window.removeEventListener(
              "keydown",
              handleEscapeKey,
              true,
            ),
            frameRequestId && (cancelAnimationFrame(frameRequestId), flushScrubFrame()),
            isOverlayHidden && (setLiveValue(null), setScrubbing(false), setOverlayHidden(false)));
        };
      currentTarget.addEventListener("pointermove", handlePointerMove);
      currentTarget.addEventListener("pointerup", endScrub);
      currentTarget.addEventListener("pointercancel", endScrub);
      currentTarget.addEventListener("lostpointercapture", endScrub);
      let handleEscapeKey = (keyEvent: KeyboardEvent): void => {
        keyEvent.key === "Escape" &&
          (isOverlayHidden && keyEvent.preventDefault(), endScrub());
      };
      window.addEventListener("pointerup", endScrub, true);
      window.addEventListener("pointercancel", endScrub, true);
      window.addEventListener("keydown", handleEscapeKey, true);
      cancelActiveScrubRef.current = endScrub;
    },
    live: liveValue,
  };
}
function useStyleCommitScrub<Value>(latestCommit: (value: Value) => void): StyleCommitScrub<Value> {
  let { setOverlayHidden: setOverlayHidden, setScrubbing: setScrubbing } =
      useInspectorContext() as InspectorScrubContext,
    isScrubbingRef = (0, reactPropertiesShadowEffects.useRef)(false),
    isMountedRef = (0, reactPropertiesShadowEffects.useRef)(true),
    commitRef = (0, reactPropertiesShadowEffects.useRef)(latestCommit) as React.MutableRefObject<(value: Value) => void>;
  commitRef.current = latestCommit;
  (0, reactPropertiesShadowEffects.useEffect)(
    () => (
      (isMountedRef.current = true),
      () => {
        isMountedRef.current = false;
        isScrubbingRef.current &&
          ((isScrubbingRef.current = false), setScrubbing(false), setOverlayHidden(false));
      }
    ),
    [setOverlayHidden, setScrubbing],
  );
  return {
    onScrub: (scrubValue: Value): void => {
      isMountedRef.current &&
        (isScrubbingRef.current ||
          ((isScrubbingRef.current = true), setOverlayHidden(true), setScrubbing(true)),
        commitRef.current(scrubValue));
    },
    onScrubEnd: (afterEnd?: () => void): void => {
      isScrubbingRef.current &&
        (typeof afterEnd == "function" && afterEnd(),
        (isScrubbingRef.current = false),
        setScrubbing(false),
        setOverlayHidden(false));
    },
  };
}
export {
  useLiveStyleScrub,
  useStyleCommitScrub,
};
