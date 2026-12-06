import { useUiLocale } from "../hooks/use-ui-locale";
import type { ControlSize, FlipGeometry } from "../contracts/ui";
import type * as React from "react";
import * as reactComponentsSelectionPoints from "react";
import * as reactComponentsSelectionRing from "react";
import * as jsxComponentsSelectionPoints from "react/jsx-runtime";
import { useButtonAnimation } from "../button/context";
import { Icon } from "./icon";
import { parseSingleShortcut, useAppleKeyboard } from "./shortcut";
import { AspectSquareValue, ComponentsSelectionRingClassNames, flexGrowClassName, mutedTextClassName, segmentIdleHoverClassName, segmentedThumbClassName, segmentedOutlineClassName, ComponentsSelectionRingConstant, unscaledStillFrames as ComponentsSelectionRingUnscaledStillFrames, ComponentsSelectionRingLabel, thumbShadowClasses, ComponentsSelectionRingLimit, HFullValue, selectionRingClasses } from "./selection-ring";
import { getConnectedOwnerWindow, getOwnerWindow } from "../dom/owner-window";
import { withSelectionPrevention } from "../dom/selection-prevention";
import { isInsideField } from "../field/context";
import { initializeHooksLayoutEffect, useIsomorphicLayoutEffect } from "../hooks/layout-effect";
import { animateFlipIndicator, hasFlipAnimation, isFlipIndicatorEntering, seekFlipAnimation } from "../switch/context";
import { cn, initializeClassNames } from "../theme/class-names";
import { getSizeAttribute } from "../theme/root";
import { DisabledReasonTooltip, Tooltip, TooltipGroup, useTooltipGroup } from "../tooltip/tooltip";
import { getResizeObserver } from "../tooltip/trigger";
import { clsx as npm_clsx_Ea } from "clsx";
import { LabelableProvider as npm_LabelableProvider_NR } from "@base-ui/react/internals/labelable-provider";
import { Radio as npm_Radio_iP, RadioGroup as R_npm_RadioGroup_uF } from "@base-ui/react";

export type SegmentedControlSide = "inline-start" | "inline-end" | "top" | "bottom";
export interface SegmentedControlSegment<Value extends string = string> {
  value: Value;
  label?: React.ReactNode;
  icon?: string;
  indicator?: React.ReactNode;
  disabled?: boolean;
  disabledReason?: React.ReactNode;
  tooltip?: React.ReactNode;
  tooltipDetail?: React.ReactNode;
  shortcut?: string;
  tooltipHoverable?: boolean;
}

export interface ThumbPosition {
  get(): number | null;
  on(event: "change", listener: (progress: number | null) => void): () => void;
}

export interface SegmentedControlProps<Value extends string = string> {
  segments: readonly SegmentedControlSegment<Value>[];
  value?: Value;
  onChange: (value: Value) => void;
  variant?: "contained" | "outlined";
  size?: ControlSize;
  fullWidth?: boolean;
  disabled?: boolean;
  tooltipSide?: "top" | "bottom" | "left" | "right";
  tooltipClassName?: string;
  "aria-label"?: string;
  "aria-required"?: boolean;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  thumbPosition?: ThumbPosition;
  className?: string;
  /** 包含式分段未选中文字颜色；设计系统编辑器取值不同。 */
  containedTextClassName?: string;
  /** 禁用原因提示包裹层基础类名；设计系统编辑器需要额外的定位与焦点样式。 */
  disabledReasonWrapperClassName?: string;
  /** 段控件内部提示在打印时隐藏；设计系统编辑器需要。 */
  tooltipPrintHidden?: boolean;
}

interface FlipPoll {
  cancel: () => void;
  width: number;
  still: number;
  frames: number;
}
interface FlipState {
  live: boolean;
  poll: FlipPoll | null;
}

export const ComponentsSelectionPointsLimit = 3;
export const ComponentsSelectionPointsConstant = 8;
export const ComponentsSelectionPointsShiftStep = 32;
export const ComponentsSelectionPointsInlineStartInlineEndTopConfig: Record<SegmentedControlSide, string> = {
  "inline-start":
    "inset-y-0 start-[calc(-6px_-_(var(--cds-ring-outer,0px)_-_var(--cds-ring-inner,0px))_/_2)]",
  "inline-end":
    "inset-y-0 end-[calc(-6px_-_(var(--cds-ring-outer,0px)_-_var(--cds-ring-inner,0px))_/_2)]",
  top: "inset-x-0 top-[calc(-6px_-_(var(--cds-ring-outer,0px)_-_var(--cds-ring-inner,0px))_/_2)]",
  bottom:
    "inset-x-0 bottom-[calc(-6px_-_(var(--cds-ring-outer,0px)_-_var(--cds-ring-inner,0px))_/_2)]",
};

export function SegmentedControl<Value extends string = string>({
  segments,
  value: selectedValue,
  onChange,
  variant = "contained",
  size,
  fullWidth = false,
  disabled: isDisabled,
  tooltipSide,
  tooltipClassName,
  "aria-label": ariaLabel,
  "aria-required": ariaRequired,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedby,
  thumbPosition,
  className,
  containedTextClassName = mutedTextClassName,
  disabledReasonWrapperClassName = HFullValue,
  tooltipPrintHidden = false,
}: SegmentedControlProps<Value>): React.ReactElement {
  useUiLocale();
  let usesAppleKeyboard = useAppleKeyboard();
  let rootRef = (0, reactComponentsSelectionRing.useRef)<HTMLDivElement | null>(
    null,
  );
  useButtonAnimation(rootRef, "SegmentedControl");
  let indicatorRef = (0, reactComponentsSelectionRing.useRef)<HTMLDivElement | null>(
      null,
    ),
    isInField = isInsideField(),
    flipStateRef = (0, reactComponentsSelectionRing.useRef)<FlipState>({
      live: false,
      poll: null,
    }),
    syncIndicator = (0, reactComponentsSelectionRing.useCallback)(
      function syncIndicatorFrame(isCorrection = false): void {
        let rootNode = rootRef.current,
          indicatorNode = indicatorRef.current;
        if (!rootNode || !indicatorNode) return;
        let element = rootNode.querySelector<HTMLElement>("[data-checked]"),
          rootMeasure = element ? scaledContainerWidth(rootNode) : null;
        if (
          !isCorrection ||
          !(rootMeasure?.scaled || isFlipIndicatorEntering(indicatorNode))
        ) {
          let checkedBounds = element
            ? relativeIndicatorBounds(element, rootNode)
            : null;
          animateFlipIndicator(indicatorNode, rootNode, checkedBounds, {
            correction: isCorrection,
          });
        }
        if (!flipStateRef.current.live) return;
        let poll = flipStateRef.current.poll;
        poll?.cancel();
        flipStateRef.current.poll = null;
        if (!rootMeasure || (!isCorrection && !poll && !rootMeasure.scaled)) return;
        let {
          width: lastWidth,
          still: stillFrames,
          frames: frameCount,
        } = poll ?? {
          width: rootMeasure.width,
          still: 0,
          frames: 0,
        };
        if (
          isCorrection &&
          ((stillFrames = lastWidth === rootMeasure.width ? stillFrames + 1 : 0),
          (lastWidth = rootMeasure.width),
          (frameCount += 1),
          stillFrames >=
            (rootMeasure.scaled
              ? ComponentsSelectionRingConstant
              : ComponentsSelectionRingUnscaledStillFrames) ||
            frameCount >= ComponentsSelectionRingLimit)
        )
          return;
        let cancelFrame = requestElementAnimationFrame(
          rootNode,
          (): void => syncIndicatorFrame(true),
        );
        cancelFrame &&
          (flipStateRef.current.poll = {
            cancel: cancelFrame,
            width: lastWidth,
            still: stillFrames,
            frames: frameCount,
          });
      },
      [],
    ),
    segmentValuesKey = segments
      .map((segment) => segment.value)
      .join("\0");
  (0, reactComponentsSelectionRing.useLayoutEffect)((): (() => void) | undefined => {
    let rootNode = rootRef.current,
      indicatorNode = indicatorRef.current,
      ResizeObserverClass = getResizeObserver(rootNode),
      canObserve = rootNode !== null && ResizeObserverClass !== undefined,
      flipState = flipStateRef.current;
    flipState.live = true;
    (!canObserve ||
      (indicatorNode !== null && hasFlipAnimation(indicatorNode))) &&
      syncIndicator();
    let resizeObserver: ResizeObserver | null = null;
    canObserve &&
      ((resizeObserver = new (ResizeObserverClass as typeof ResizeObserver)((): void => syncIndicator())),
      resizeObserver.observe(rootNode!));
    return (): void => {
      resizeObserver?.disconnect();
      flipState.live = false;
      flipState.poll?.cancel();
    };
  }, [selectedValue, variant, fullWidth, segmentValuesKey, syncIndicator]);
  (0, reactComponentsSelectionRing.useLayoutEffect)((): (() => void) | undefined => {
    if (!thumbPosition) return;
    let handleThumbChange = (thumbProgress: number | null): void => {
      let rootNode = rootRef.current,
        indicatorNode = indicatorRef.current;
      if (!(!rootNode || !indicatorNode)) {
        if (thumbProgress === null) {
          isFlipIndicatorEntering(indicatorNode) && syncIndicator();
          return;
        }
        seekFlipAnimation(
          indicatorNode,
          thumbProgress,
          (): readonly FlipGeometry[] =>
            Array.from(
              rootNode.querySelectorAll<HTMLElement>('[role="radio"]'),
              (radioElement) =>
                relativeIndicatorBounds(radioElement, rootNode),
            ),
        );
      }
    };
    handleThumbChange(thumbPosition.get());
    let unsubscribe = thumbPosition.on("change", handleThumbChange);
    return (): void => {
      unsubscribe();
      handleThumbChange(null);
    };
  }, [thumbPosition, syncIndicator]);
  let handleValueChange = (0, reactComponentsSelectionRing.useCallback)(
      (nextValue: string): void => {
        onChange(nextValue as Value);
      },
      [onChange],
    ),
    isContained = variant === "contained",
    hasTooltipGroup = useTooltipGroup(),
    radioGroup = (
      <R_npm_RadioGroup_uF
        ref={rootRef}
        data-cds={"SegmentedControl"}
        aria-label={ariaLabel}
        aria-required={ariaRequired}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedby}
        value={selectedValue}
        onValueChange={handleValueChange}
        disabled={isDisabled}
        {...getSizeAttribute(size)}
        className={cn(
          "relative inline-flex",
          fullWidth ? "w-full" : "w-fit",
          "shrink-0 items-stretch h-control font-sans",
          isContained
            ? "rounded bg-[var(--cds-segmented-control-track)] p-px"
            : "gap-[1px]",
          className,
        )}
      >
        <div
          aria-hidden={true}
          className={`pointer-events-none absolute inset-0 overflow-clip ${isContained ? "rounded" : ""}`}
        >
          <div
            ref={indicatorRef}
            className={`${segmentedThumbClassName} ${isContained ? thumbShadowClasses : segmentedOutlineClassName}`}
          />
        </div>
        {segments.map((segment) => {
          let isIconOnly = segment.icon && segment.label === undefined,
            tooltipContent = isIconOnly
              ? (segment.tooltip ?? String(segment.value))
              : segment.tooltip,
            ariaLabelText =
              typeof segment.tooltip == "string"
                ? segment.tooltip
                : String(segment.value),
            iconNode = segment.icon ? (
              <Icon name={segment.icon} size={"auto"} />
            ) : null,
            radioItem = (
              <npm_Radio_iP.Root
                value={segment.value}
                disabled={segment.disabled}
                aria-label={isIconOnly ? (ariaLabelText) : (undefined)}
                aria-keyshortcuts={
                  segment.shortcut
                    ? parseSingleShortcut(segment.shortcut, usesAppleKeyboard)
                    : undefined
                }
                onMouseDown={withSelectionPrevention(undefined)}
                className={`${selectionRingClasses} ${isContained ? containedTextClassName : segmentIdleHoverClassName} ${isIconOnly ? AspectSquareValue : ComponentsSelectionRingClassNames}${fullWidth ? " flex-1" : ""}`}
              >
                {iconNode && segment.indicator ? (<span className={"grid"}>
                    <span
                      className={
                        "col-start-1 row-start-1 [--seg-dot-r:calc(0.1875rem*var(--cds-rem-scale,1))] [--seg-dot-x:calc(100%_-_var(--seg-dot-r)_+_1px)] [&:dir(rtl)]:[--seg-dot-x:calc(var(--seg-dot-r)_-_1px)] not-forced-colors:has-[~[data-cds-part=indicator]>*]:[mask-image:radial-gradient(circle_at_var(--seg-dot-x)_calc(var(--seg-dot-r)_-_1px),transparent_calc(var(--seg-dot-r)_+_2px),black_calc(var(--seg-dot-r)_+_2.5px))]"
                      }
                    >
                      {iconNode}
                    </span>
                    <span
                      aria-hidden={true}
                      data-cds-part={"indicator"}
                      className={
                        "relative col-start-1 row-start-1 -me-px -mt-px self-start justify-self-end has-[>[data-cds=Pulse]]:[--cds-page-bg:transparent]"
                      }
                    >
                      {segment.indicator}
                    </span>
                  </span>) : (iconNode)}
                {segment.label}
              </npm_Radio_iP.Root>
            ),
            segmentNode: React.ReactNode =
              segment.disabled && segment.disabledReason ? (
                <DisabledReasonTooltip
                  reason={segment.disabledReason}
                  side={tooltipSide}
                  hoverable={false}
                  printHidden={tooltipPrintHidden}
                  wrapperClassName={
                    fullWidth
                      ? `${disabledReasonWrapperClassName} ${isIconOnly ? flexGrowClassName : ComponentsSelectionRingLabel}`
                      : disabledReasonWrapperClassName
                  }
                >
                  {radioItem}
                </DisabledReasonTooltip>
              ) : tooltipContent !== undefined ? (
                <Tooltip
                  content={tooltipContent}
                  detail={segment.tooltipDetail}
                  shortcut={segment.shortcut}
                  side={tooltipSide}
                  hoverable={segment.tooltipHoverable ?? false}
                  printHidden={tooltipPrintHidden}
                  className={tooltipClassName}
                >
                  {radioItem}
                </Tooltip>
              ) : (
                radioItem
              );
          return isInField
            ? (() => {
                const _Component = npm_LabelableProvider_NR;
                const _props = {
                  children: segmentNode,
                } as const;
                const _key = segment.value;
                return <_Component key={_key} {..._props} />;
              })()
            : (() => {
                const _FragmentComponent =
                  reactComponentsSelectionRing.Fragment;
                const _fragmentProps = {
                  children: segmentNode,
                } as const;
                const _fragmentKey = segment.value;
                return <_FragmentComponent key={_fragmentKey} {..._fragmentProps} />;
              })();
        })}
      </R_npm_RadioGroup_uF>
    );
  return hasTooltipGroup ? (
    radioGroup
  ) : (
    <TooltipGroup>{radioGroup}</TooltipGroup>
  );
}

export function relativeIndicatorBounds(
  indicator: HTMLElement,
  container: HTMLElement,
): FlipGeometry {
  let containerBounds = container.getBoundingClientRect(),
    borderBoxWidth = elementBorderBoxWidth(container),
    scale =
      Math.abs(containerBounds.width - borderBoxWidth) < 0.01 ? 1 : containerBounds.width / borderBoxWidth;
  if (!(scale > 0) || !Number.isFinite(scale))
    return {
      left: indicator.offsetLeft,
      width: indicator.offsetWidth,
    };
  let indicatorBounds = indicator.getBoundingClientRect(),
    pixelRatio =
      getOwnerWindow(container)?.devicePixelRatio || 1,
    snapToPixel = (coordinate: number): number =>
      Math.round(coordinate * pixelRatio) / pixelRatio;
  return {
    left: (snapToPixel(indicatorBounds.left) - snapToPixel(containerBounds.left)) / scale,
    width: (snapToPixel(indicatorBounds.right) - snapToPixel(indicatorBounds.left)) / scale,
  };
}

export function scaledContainerWidth(container: HTMLElement): {
  width: number;
  scaled: boolean;
} {
  let width = container.getBoundingClientRect().width;
  return {
    width: width,
    scaled:
      container.offsetWidth > 0 &&
      Math.abs(width - elementBorderBoxWidth(container)) >= 0.01,
  };
}

export function requestElementAnimationFrame(
  element?: Element,
  frameCallback?: FrameRequestCallback,
): (() => void) | null {
  let ownerWindow = getConnectedOwnerWindow(element);
  if (!ownerWindow || typeof ownerWindow.requestAnimationFrame != "function") return null;
  let frameId = ownerWindow.requestAnimationFrame(frameCallback!);
  return (): void => {
    try {
      ownerWindow.cancelAnimationFrame(frameId);
    } catch {}
  };
}

export function elementBorderBoxWidth(element: Element): number {
  let style = (
      getOwnerWindow(element) ?? window
    ).getComputedStyle(element),
    contentWidth = parseFloat(style.width);
  return style.boxSizing === "border-box"
    ? contentWidth
    : contentWidth +
        parseFloat(style.paddingLeft) +
        parseFloat(style.paddingRight) +
        parseFloat(style.borderLeftWidth) +
        parseFloat(style.borderRightWidth);
}

export interface ResizeHandleProps extends React.ComponentPropsWithoutRef<"div"> {
  orientation?: "vertical" | "horizontal";
  side?: SegmentedControlSide;
  onResize: (delta: number) => void;
  onResizeStart?: () => void;
  onResizeEnd?: (moved: boolean) => void;
}

export const ComponentsSelectionPointsComponent = reactComponentsSelectionPoints.forwardRef<
  HTMLDivElement,
  ResizeHandleProps
>(function SelectionPointsComponent(
  {
    orientation = "vertical",
    side,
    onResize,
    onResizeStart,
    onResizeEnd,
    onMouseDown,
    onKeyDown,
    className,
    ...props
  },
  forwardedRef,
): React.ReactElement {
  let isHorizontalDrag =
      side === undefined
        ? orientation === "vertical"
        : side === "inline-start" || side === "inline-end",
    [isDragging, setIsDragging] = (0,
    reactComponentsSelectionPoints.useState)(false),
    onResizeRef = (0, reactComponentsSelectionPoints.useRef)(
      onResize,
    ),
    onResizeStartRef = (0, reactComponentsSelectionPoints.useRef)(
      onResizeStart,
    ),
    onResizeEndRef = (0, reactComponentsSelectionPoints.useRef)(
      onResizeEnd,
    );
  useIsomorphicLayoutEffect((): void => {
    onResizeRef.current = onResize;
    onResizeStartRef.current = onResizeStart;
    onResizeEndRef.current = onResizeEnd;
  }, [onResize, onResizeStart, onResizeEnd]);
  let dragStartRef = (0, reactComponentsSelectionPoints.useRef)(0),
    hasMovedRef = (0, reactComponentsSelectionPoints.useRef)(false),
    isReleasedRef = (0, reactComponentsSelectionPoints.useRef)(true),
    endDrag = (0,
    reactComponentsSelectionPoints.useCallback)((): void => {
      isReleasedRef.current ||
        ((isReleasedRef.current = true),
        setIsDragging(false),
        onResizeEndRef.current?.(hasMovedRef.current));
    }, []);
  (0, reactComponentsSelectionPoints.useEffect)((): (() => void) | undefined => {
    if (!isDragging) return;
    let handleMouseMove = (moveEvent: MouseEvent): void => {
        let dragDelta =
          (isHorizontalDrag ? moveEvent.clientX : moveEvent.clientY) - dragStartRef.current;
        Math.abs(dragDelta) > ComponentsSelectionPointsLimit &&
          (hasMovedRef.current = true);
        onResizeRef.current(dragDelta);
      },
      style = document.body.style;
    style.cursor = isHorizontalDrag ? "col-resize" : "row-resize";
    style.userSelect = "none";
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", endDrag);
    return (): void => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", endDrag);
      style.cursor = "";
      style.userSelect = "";
    };
  }, [isDragging, isHorizontalDrag, endDrag]);
  (0, reactComponentsSelectionPoints.useEffect)(
    (): (() => void) => endDrag,
    [endDrag],
  );
  let handleMouseDown = (event: React.MouseEvent<HTMLDivElement>): void => {
      event.button === 0 &&
        (event.preventDefault(),
        (dragStartRef.current = isHorizontalDrag ? event.clientX : event.clientY),
        (hasMovedRef.current = false),
        (isReleasedRef.current = false),
        setIsDragging(true),
        onResizeStartRef.current?.());
      onMouseDown?.(event);
    },
    handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        !isReleasedRef.current
      )
        return;
      if (
        (event.key === "Enter" || event.key === " ") &&
        !event.shiftKey
      ) {
        event.preventDefault();
        if (event.repeat) return;
        onResizeStartRef.current?.();
        onResizeEndRef.current?.(false);
        return;
      }
      let keyStep = event.shiftKey
          ? ComponentsSelectionPointsShiftStep
          : ComponentsSelectionPointsConstant,
        [decreaseKey, increaseKey] = isHorizontalDrag
          ? ["ArrowLeft", "ArrowRight"]
          : ["ArrowUp", "ArrowDown"],
        keyDelta =
          event.key === decreaseKey
            ? -keyStep
            : event.key === increaseKey
              ? keyStep
              : 0;
      keyDelta !== 0 &&
        (event.preventDefault(),
        onResizeStartRef.current?.(),
        onResizeRef.current(keyDelta),
        onResizeEndRef.current?.(true));
    };
  return (
    <div
      {...props}
      ref={forwardedRef}
      data-cds={"ResizeHandle"}
      role={"separator"}
      aria-orientation={isHorizontalDrag ? "vertical" : "horizontal"}
      tabIndex={0}
      data-dragging={isDragging ? "" : undefined}
      onMouseDown={handleMouseDown}
      onKeyDown={(keyEvent): void => {
        handleKeyDown(keyEvent);
        onKeyDown?.(keyEvent);
      }}
      className={cn(
        "cds-reset group/resize outline-none focus-visible:outline-hidden",
        isHorizontalDrag ? "w-3 cursor-col-resize" : "h-3 cursor-row-resize",
        side === undefined
          ? ["relative", isHorizontalDrag ? "h-full" : "w-full"]
          : [
              "absolute",
              ComponentsSelectionPointsInlineStartInlineEndTopConfig[
                side
              ],
            ],
        className,
      )}
    >
      <div
        aria-hidden={true}
        className={npm_clsx_Ea(
          "absolute rounded-full transition-shadow duration-fast group-focus-visible/resize:shadow-focus",
          isHorizontalDrag
            ? "inset-y-0 left-1/2 w-3 -translate-x-1/2 cursor-col-resize"
            : "inset-x-0 top-1/2 h-3 -translate-y-1/2 cursor-row-resize",
        )}
      />
      <div
        aria-hidden={true}
        data-cds-part={"resize-pill"}
        className={npm_clsx_Ea(
          "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current transition-[opacity,color,background-color]",
          isHorizontalDrag
            ? "h-full max-h-12 w-[3px] group-focus-visible/resize:max-h-none"
            : "h-[3px] w-full max-w-12 group-focus-visible/resize:max-w-none",
          isDragging
            ? "text-secondary opacity-100 duration-snap"
            : "text-muted opacity-[var(--cds-resize-pill-force,0)] delay-200 duration-base group-hover/resize:opacity-100",
          "group-focus-visible/resize:bg-fill-accent group-focus-visible/resize:opacity-100 group-focus-visible/resize:delay-0",
        )}
      />
    </div>
  );
});

/** 分段控件与拖拽手柄已提升；依赖初始化保持原调用方的第一次调用时机。 */
export function initializeComponentsSelectionPoints(): void {
  initializeHooksLayoutEffect();
  initializeClassNames();
}

export { reactComponentsSelectionPoints, jsxComponentsSelectionPoints };

/** 保留启动调用，维持依赖模块初始化在原有顺序发生。 */
