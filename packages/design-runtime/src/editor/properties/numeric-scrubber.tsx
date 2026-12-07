import type * as React from "react";
import * as reactForUseNumericScrub from "react";

const PropertiesNumericScrubberUseGroupingConfig = {
  useGrouping: false,
};
const PropertiesNumericScrubberClassNames = "select-none text-muted";
const PropertiesNumericScrubberResolvedValue = PropertiesNumericScrubberClassNames + " text-caption";
const scrubberStepButtonClassName = "flex h-2.5 w-3 items-center justify-center rounded-sm text-muted outline-none hover:text-primary disabled:opacity-50";

/** 数值拖拽期间读取的选项。 */
export interface NumericScrubOptions {
  value: number;
  step?: number;
  min?: number;
  max?: number;
  origin?: number;
  disabled?: boolean;
  onScrub: (value: number) => void;
  onScrubbing?: (scrubbing: boolean) => void;
  onScrubEnd?: () => void;
}

/** 拖动步进时应用的上下限与步长。 */
export interface NumericStepLimits {
  step?: number;
  min?: number;
  max?: number;
}

/** 键盘修饰键中影响步长倍率的字段。 */
export interface NumericStepModifiers {
  altKey: boolean;
  shiftKey: boolean;
}

/** 一个进行中的横向拖动计数器。 */
export interface NumericScrubber {
  move(clientX: number, isFast: boolean): void;
  up(): void;
  readonly live: boolean;
}

let PropertiesNumericScrubberAlias: (() => void) | null = null;

/** 数字文本的小数位数；指数写法按 0 位处理。 */
function decimalPlaces(numericValue?: number): number {
  let text = String(numericValue),
    dotIndex = text.indexOf(".");
  return dotIndex === -1 || text.includes("e") ? 0 : text.length - dotIndex - 1;
}
/** 把数字按步长精度四舍五入。 */
function roundNumericStep(num?: number, step?: number): number {
  let factor = 10 ** numericStepPrecision(step);
  return Math.round(num! * factor) / factor;
}
/** 步长需要保留的小数精度，至少 2 位。 */
function numericStepPrecision(step?: number): number {
  return Math.max(
    2,
    decimalPlaces(step),
    Math.ceil(-Math.log10(Math.max(step!, Number.EPSILON))),
  );
}
/** 把原始值吸附到步长网格；整数步长且无原点时按 1 吸附。 */
function snapNumericStep(
  rawValue?: number,
  step?: number,
  origin?: number,
): number {
  if (!(step! > 0) || !Number.isFinite(step as number) || !Number.isFinite(rawValue as number))
    return rawValue! + 0;
  let effectiveStep =
      origin == null && Number.isInteger(step!) ? 1 : step!,
    effectiveOrigin = origin ?? 0,
    stepsFloat = (rawValue! - effectiveOrigin) / effectiveStep,
    stepCount = Math.round(Number(stepsFloat.toPrecision(12))),
    scale =
      10 ** Math.max(numericStepPrecision(effectiveStep), decimalPlaces(effectiveOrigin)),
    snapped =
      Math.round((stepCount * effectiveStep + effectiveOrigin) * scale) / scale + 0;
  if (Math.abs(stepsFloat) < 1e12 && Number.isFinite(snapped)) return snapped;
  let fallback = roundNumericStep(rawValue, step) + 0;
  return Number.isFinite(fallback) ? fallback : rawValue! + 0;
}
/** 按方向与修饰键步进一次，并夹在上下限内。 */
function stepNumericValue(
  startValue: number,
  direction: number,
  modifiers: NumericStepModifiers,
  limits: NumericStepLimits = {},
): number {
  let stepSize: number = limits.step ?? 1,
    fineStep: number = Math.min(0.1, stepSize),
    stepAmount: number = modifiers.altKey
      ? fineStep
      : stepSize * (modifiers.shiftKey ? 10 : 1),
    steppedValue: number = roundNumericStep(startValue + direction * stepAmount, stepSize);
  limits.min != null && (steppedValue = Math.max(limits.min, steppedValue));
  limits.max != null && (steppedValue = Math.min(limits.max, steppedValue));
  return steppedValue;
}
/** 创建一次横向拖动的计数器；位移由 move 传入，释放时调用 up。 */
function createNumericScrubber(
  getOptions: () => NumericScrubOptions,
  startX: number,
): NumericScrubber {
  let lastX = startX,
    scrubValue: number | null = null,
    flag = false;
  return {
    move(clientX: number, isFast: boolean): void {
      let scrubOptions = getOptions(),
        deltaX = clientX - lastX;
      lastX = clientX;
      if (!flag) {
        if (deltaX === 0) return;
        flag = true;
        scrubOptions.onScrubbing?.(true);
      }
      scrubValue == null &&
        (scrubValue = Number.isFinite(scrubOptions.value) ? scrubOptions.value : 0);
      let stepSize = scrubOptions.step ?? 1,
        clampValue = (candidate: number): number =>
          Math.min(
            scrubOptions.max ?? 1 / 0,
            Math.max(scrubOptions.min ?? -1 / 0, candidate),
          );
      scrubValue = clampValue(scrubValue + deltaX * stepSize * (isFast ? 10 : 1));
      let snappedValue =
        scrubValue === scrubOptions.min || scrubValue === scrubOptions.max
          ? scrubValue
          : clampValue(snapNumericStep(scrubValue, stepSize, scrubOptions.origin));
      scrubOptions.onScrub(snappedValue + 0);
    },
    up(): void {
      if (!flag) return;
      let scrubOptions = getOptions();
      scrubOptions.onScrubbing?.(false);
      scrubOptions.onScrubEnd?.();
    },
    get live() {
      return flag;
    },
  };
}
/** 返回绑定到元素的按下处理器，开始横向拖动并读取最新的选项。 */
function useNumericScrub(
  latestOptions: NumericScrubOptions,
): (event: React.MouseEvent<HTMLElement>) => void {
  let optionsRef = (0, reactForUseNumericScrub.useRef)(
    latestOptions,
  ) as React.MutableRefObject<NumericScrubOptions>;
  optionsRef.current = latestOptions;
  let cancelGestureRef = (0, reactForUseNumericScrub.useRef)(
    null,
  ) as React.MutableRefObject<(() => void) | null>;
  (0, reactForUseNumericScrub.useEffect)(
    () => (): void => {
      cancelGestureRef.current &&
        cancelGestureRef.current === PropertiesNumericScrubberAlias &&
        cancelGestureRef.current();
    },
    [],
  );
  return (event: React.MouseEvent<HTMLElement>): void => {
    if (optionsRef.current.disabled || event.button !== 0) return;
    event.preventDefault();
    let activeElement = document.activeElement;
    activeElement &&
      activeElement !== event.currentTarget &&
      (activeElement.tagName === "INPUT" ||
        activeElement.tagName === "TEXTAREA") &&
      (activeElement as HTMLElement).blur?.();
    cancelGestureRef.current = installNumericScrubGesture(
      createNumericScrubber((): NumericScrubOptions => optionsRef.current, event.clientX),
    );
  };
}
/** 主键按下时捕获指针，触摸输入不捕获。 */
function captureNumericPointer(event: React.PointerEvent<HTMLElement>): void {
  if (!(event.button !== 0 || event.pointerType === "touch"))
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {}
}
/** 在窗口上安装一次拖动监听，返回结束拖动的函数。 */
function installNumericScrubGesture(
  scrubber: NumericScrubber,
  eventTarget: Window = window,
): () => void {
  PropertiesNumericScrubberAlias?.();
  let handleMouseMove = (rawEvent: MouseEvent): void => {
      let mouseEvent = rawEvent;
      if (mouseEvent.buttons === 0) {
        endGesture();
        return;
      }
      scrubber.move(mouseEvent.clientX, mouseEvent.shiftKey);
    },
    handleKeyDown = (event: KeyboardEvent): void => {
      event.key === "Escape" &&
        (scrubber.live && event.preventDefault(), endGesture());
    },
    endGesture = (): void => {
      PropertiesNumericScrubberAlias === endGesture &&
        (PropertiesNumericScrubberAlias = null);
      eventTarget.removeEventListener("mousemove", handleMouseMove);
      eventTarget.removeEventListener("mouseup", endGesture);
      eventTarget.removeEventListener("blur", endGesture);
      eventTarget.removeEventListener("keydown", handleKeyDown, true);
      scrubber.up();
    };
  PropertiesNumericScrubberAlias = endGesture;
  eventTarget.addEventListener("mousemove", handleMouseMove);
  eventTarget.addEventListener("mouseup", endGesture);
  eventTarget.addEventListener("blur", endGesture);
  eventTarget.addEventListener("keydown", handleKeyDown, true);
  return endGesture;
}
/** 数值输入框用来对齐步进结果的小数位数。 */
function numericInputDecimalPlaces(numericValue?: number): number {
  let text = String(numericValue),
    dotIndex = text.indexOf(".");
  return dotIndex === -1 || text.includes("e") ? 0 : text.length - dotIndex - 1;
}
const numericInputFormatter = new Intl.NumberFormat(
  "en-US",
  PropertiesNumericScrubberUseGroupingConfig,
);
export {
  captureNumericPointer,
  createNumericScrubber,
  decimalPlaces,
  installNumericScrubGesture,
  numericInputDecimalPlaces,
  numericInputFormatter,
  numericStepPrecision,
  PropertiesNumericScrubberAlias,
  PropertiesNumericScrubberClassNames,
  scrubberStepButtonClassName,
  PropertiesNumericScrubberResolvedValue,
  PropertiesNumericScrubberUseGroupingConfig,
  roundNumericStep,
  snapNumericStep,
  stepNumericValue,
  useNumericScrub,
};
