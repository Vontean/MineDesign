import { useUiLocale } from '../../ui-locale.ts';
import type { ControlSize } from "@minedesign/cds/contracts/ui";
import type * as React from "react";
import * as reactComponentsSelectionRing from "react";
import * as reactForSelectionPoints from "react";
import * as reactForSelectionRing from "react";
import * as reactForNumberInput from "react";
import * as jsxComponentsSelectionRing from "react/jsx-runtime";
import * as jsxForSelectionPoints from "react/jsx-runtime";
import * as jsxForSelectionRing from "react/jsx-runtime";
import * as jsxForNumberInput from "react/jsx-runtime";
import { ButtonButtonCss, initializeFieldBoxClassNames, inlineInputClassName } from "../button/button";
import { initializeEditorSelectionGeometry, normalizeCollaboratorIndex, normalizeSelectionRotation, normalizeSelectionScale, resolveSelectionPoints, SelectionGrip, SelectionPoint, selectionPointPosition, selectionRingStroke, SelectionRingSvg, type SelectionFrame, type SelectionGrips, type SelectionPointDefinition, type SelectionState } from "../editor/selection-geometry";
import { initializeButtonAnimationReact } from "../button/context";
import { initializeDomOwnerWindow } from "../dom/owner-window";
import { initializeDomRefComposition, useMergedRefs } from "../dom/ref-composition";
import { initializeDomSelectionPrevention } from "../dom/selection-prevention";
import { initializeIconSizeMetrics } from "./icon";
import { initializeFieldContext, useFieldDisabled, useFieldInvalid } from "../field/context";
import { initializeMenuPopupInteractiveSelector, useClickToFocus } from "../menu/popup";
import { initializeSheetMediaQueries, subscribeSheetMedia, usesCoarsePointer } from "../sheets/menu-popup";
import { initializeSwitchContext } from "../switch/context";
import { cn, initializeClassNames } from "../theme/class-names";
import { getSizeAttribute, initializeCdsRoot, useExperimentalSettings } from "../theme/root";
import { initializeTokens, tokens } from "../theme/tokens";
import { hasDisabledReason, initializeTooltipDisabledReason } from "../tooltip/disabled-reason";
import { initializeTooltipTooltip, Tooltip, TooltipGroup } from "../tooltip/tooltip";
import { initializeTooltipTriggerPlaceholder } from "../tooltip/trigger";
import { initializeNpm__base_ui_react_H5, initializeNpm__base_ui_react_jve, initializeNpm__base_ui_react_VJe, initializeNpm__base_ui_react_zve, npm_NumberField_mU } from "../../dependencies";
import { EditorSelectionGeometryFilterValue, EditorSelectionGeometryLeftTopConfig, OutlineFillAccentValue } from "../editor/selection-geometry";

export interface PointXY {
  x: number;
  y: number;
}

export interface SelectionMetricConfig {
  ring: number;
  ringHover: number;
  ringMember: number;
  ringCollaborator: number;
  grip: number;
  gripRadius: number;
  guide: number;
  point: number;
  pointStroke: number;
  gripHit: number;
  gripHitTouch: number;
  edgeHit: number;
  rotateReach: number;
}

export const selectionRingClasses =
  "cds-reset relative z-[1] inline-flex h-full items-center justify-center gap-1.5 select-none border-0 bg-transparent outline-none focus-visible:outline-hidden rounded-[calc(var(--cds-radius)-2px)] text-body font-normal [&:not([data-disabled])]:hover:text-primary data-[checked]:text-primary data-[disabled]:opacity-disabled transition-shadow duration-fast focus-visible:shadow-focus";
export const ComponentsSelectionRingClassNames = "px-md";
export const AspectSquareValue = "aspect-square";
export const HFullValue = "h-full";
export const ComponentsSelectionRingLabel = "grow basis-[calc(var(--cds-pad-md)*2)]";
export const flexGrowClassName = "flex-1";
export const mutedTextClassName = "text-muted";
export const segmentIdleHoverClassName =
  "text-secondary [&:not([data-checked]):not([data-disabled])]:hover:bg-fill-ghost-hover";
export const segmentedThumbClassName =
  "invisible absolute left-0 origin-left rounded-[calc(var(--cds-radius)-1px)] bg-[var(--cds-segmented-control-thumb)]";
export const thumbShadowClasses =
  "top-px bottom-px [box-shadow:inset_0_0_0_1px_var(--cds-border),0_1px_2px_0_rgb(0_0_0/0.05)]";
export const segmentedOutlineClassName =
  "inset-y-0 [box-shadow:inset_0_0_0_1px_var(--cds-border)]";
export const ComponentsSelectionRingConstant = 30;
export const unscaledStillFrames = 2;
export const ComponentsSelectionRingLimit = 600;
export const ComponentsSelectionRingPointPointStrokeGripHitConfig: SelectionMetricConfig = {
  ring: 2,
  ringHover: 1.5,
  ringMember: 1,
  ringCollaborator: 1.5,
  grip: 12,
  gripRadius: 1,
  guide: 1,
  point: 10,
  pointStroke: 1.5,
  gripHit: 24,
  gripHitTouch: 40,
  edgeHit: 8,
  rotateReach: 16,
};
export const ComponentsSelectionRingNwNeSeValues = ["nw", "ne", "se", "sw"];
export const ComponentsSelectionRingEwResizeNwseResizeNsResizeValues = [
  "ew-resize",
  "nwse-resize",
  "ns-resize",
  "nesw-resize",
];
export const ComponentsSelectionRingNeSeSwConfig: Record<string, number> = {
  ne: 0,
  se: 90,
  sw: 180,
  nw: 270,
};
export const ImageSvgXmlValue = "image/svg+xml";
export const rotationCursorSvgHead =
  "%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%2724%27%20height=%2724%27%20viewBox=%270%200%2024%2024%27%3E%3Cg%20transform=%27rotate%28";
export const rotationCursorBodySvg =
  "%20d=%27M%204.5%2010.7%20L%205.4%2010.4%20A%206.5%206.5%200%200%201%2013.6%2018.6%20L%2013.3%2019.5%20M%206.3%207.8%20L%204.5%2010.7%20L%207.7%2012.0%20M%2012.0%2016.3%20L%2013.3%2019.5%20L%2016.2%2017.7%27";
export const ComponentsSelectionRingResolvedValue =
  "%2012%2012%29%27%20fill=%27none%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E" +
  ("%3Cpath" +
    rotationCursorBodySvg +
    "%20stroke=%27white%27%20stroke-width=%273.5%27/%3E") +
  ("%3Cpath" +
    rotationCursorBodySvg +
    "%20stroke=%27black%27%20stroke-width=%271.5%27/%3E") +
  "%3C/g%3E%3C/svg%3E";
export const ComponentsSelectionRingSGDAUDNZDSet = new Set(["SGD", "AUD", "NZD"]);
export const ComponentsSelectionRingIntegerGroupDecimalSet = new Set([
  "integer",
  "group",
  "decimal",
  "fraction",
  "minusSign",
  "plusSign",
  "nan",
  "infinity",
]);
export const ComponentsSelectionRingHandler = (): void => {};
export const subscribeNoopNumberHydration = (): (() => void) => ComponentsSelectionRingHandler;
export const subscribeNoopIconInset = (): (() => void) => () => {};

export function selectionGripHitSize(
  frame: SelectionFrame,
  scale: number,
  isCoarsePointer?: boolean,
): number {
  if (isCoarsePointer)
    return ComponentsSelectionRingPointPointStrokeGripHitConfig.gripHitTouch;
  let scaledMinSide = Math.min(frame.w, frame.h) * scale;
  return Math.max(
    ComponentsSelectionRingPointPointStrokeGripHitConfig.grip,
    Math.min(
      ComponentsSelectionRingPointPointStrokeGripHitConfig.gripHit,
      scaledMinSide / 2,
    ),
  );
}

export function SelectionPointGlyph(): React.ReactElement {
  useUiLocale();
  let point =
      ComponentsSelectionRingPointPointStrokeGripHitConfig.point,
    pointStroke =
      ComponentsSelectionRingPointPointStrokeGripHitConfig.pointStroke;
  return (
    <span
      data-selection-grip={""}
      className={cn(
        "absolute top-1/2 left-1/2 box-border block -translate-x-1/2 -translate-y-1/2 rounded-full",
        OutlineFillAccentValue,
      )}
      style={{
        width: point,
        height: point,
        backgroundColor: tokens.on.accent.cssVar,
        outlineStyle: "solid",
        outlineWidth: pointStroke,
        outlineOffset: -pointStroke,
        pointerEvents: "none",
      }}
    />
  );
}

export function selectionResizeCursor(
  point: SelectionPointDefinition,
  rotation = 0,
): string {
  let directionX = point.x === "left" ? -1 : point.x === "right" ? 1 : 0,
    directionY = point.y === "top" ? -1 : point.y === "bottom" ? 1 : 0;
  return (
    ComponentsSelectionRingEwResizeNwseResizeNsResizeValues[
      ((Math.round((Math.atan2(directionY, directionX) + rotation) / (Math.PI / 4)) %
        4) +
        4) %
        4
    ] ?? "ew-resize"
  );
}

export function selectionRotationCursor(
  corner?: string,
  rotation = 0,
): string {
  let angleDegrees = Math.round(
    ComponentsSelectionRingNeSeSwConfig[corner as string] + (rotation * 180) / Math.PI,
  );
  return `url("data:${ImageSvgXmlValue},${rotationCursorSvgHead}${String(angleDegrees)}${ComponentsSelectionRingResolvedValue}") 12 12, grab`;
}

export function preventSelectionHandleEvent(
  event: Pick<React.SyntheticEvent, "preventDefault" | "stopPropagation">,
): void {
  event.preventDefault();
  event.stopPropagation();
}

interface SelectionHandleTooltipInput {
  content?: React.ReactNode;
  reason?: boolean;
  followPointer?: boolean;
}

export function selectionHandleTooltip(
  tooltipKey: string,
  tooltip: SelectionHandleTooltipInput,
  trigger: React.ReactElement,
): React.ReactNode {
  return hasDisabledReason(tooltip.content) ? (
    <Tooltip
      key={tooltipKey}
      lazy={true}
      content={tooltip.content}
      multiline={tooltip.reason}
      hoverable={false}
      closeOnClick={tooltip.reason ? false : undefined}
      trackCursorAxis={tooltip.followPointer ? "both" : undefined}
    >
      {trigger}
    </Tooltip>
  ) : (
    (0, reactForSelectionRing.cloneElement)(trigger, {
      key: tooltipKey,
    })
  );
}

export function isOutsideSelectionGrip(
  event: Pick<React.MouseEvent<HTMLElement>, "currentTarget" | "clientX" | "clientY">,
  halfWidth: number,
  halfHeight: number,
  rotation: number,
): boolean {
  let gripRect =
    event.currentTarget.parentElement?.getBoundingClientRect();
  if (gripRect === undefined) return false;
  let offsetX = event.clientX - (gripRect.left + gripRect.width / 2),
    offsetY = event.clientY - (gripRect.top + gripRect.height / 2),
    localX = offsetX * Math.cos(rotation) + offsetY * Math.sin(rotation),
    localY = offsetY * Math.cos(rotation) - offsetX * Math.sin(rotation);
  return Math.abs(localX) <= halfWidth && Math.abs(localY) <= halfHeight;
}

export function selectionPointKey(point: SelectionPointDefinition): string {
  return `${point.x ?? "mid"}-${point.y ?? "mid"}`;
}

export interface CurrencyAffix {
  symbol: string;
  side: "start" | "end";
}

export function currencySymbol(
  currencyCode: string,
  locale?: string,
): CurrencyAffix {
  let upperCode = currencyCode.toUpperCase();
  try {
    let parts = new Intl.NumberFormat(locale, {
        style: "currency",
        currency: upperCode,
        currencyDisplay: ComponentsSelectionRingSGDAUDNZDSet.has(upperCode)
          ? "code"
          : "symbol",
      }).formatToParts(1),
      currencyIndex = parts.findIndex(
        (part) => part.type === "currency",
      ),
      currencyPart = parts[currencyIndex];
    if (currencyPart === undefined)
      return {
        symbol: upperCode,
        side: "start",
      };
    let side: "start" | "end" = parts
      .slice(0, currencyIndex)
      .some(
        (part) =>
          ComponentsSelectionRingIntegerGroupDecimalSet.has(part.type),
      )
      ? "end"
      : "start";
    return {
      symbol: currencyPart.value,
      side: side,
    };
  } catch {
    return {
      symbol: upperCode,
      side: "start",
    };
  }
}

export function useHydratedNumberInput(): boolean {
  return (0, reactForNumberInput.useSyncExternalStore)(
    subscribeNoopNumberHydration,
    (): boolean => true,
    (): boolean => false,
  );
}

export interface SelectionPointsProps extends Omit<React.ComponentPropsWithoutRef<"div">, "children"> {
  points: readonly PointXY[];
  scale?: number;
  shaft?: readonly PointXY[];
  shape?: "round" | "square";
  onPointDragStart?: (index: number, event: React.PointerEvent<HTMLElement>) => void;
  cursor?: string;
}

export const SelectionPoints = reactForSelectionPoints.forwardRef<
  HTMLDivElement,
  SelectionPointsProps
>(function SelectionPoints(
  {
    points,
    scale = 1,
    shaft,
    shape = "round",
    onPointDragStart,
    cursor = "move",
    className,
    ...props
  },
  forwardedRef,
): React.ReactElement {
  let isCoarsePointer = (0,
    reactForSelectionPoints.useSyncExternalStore)(
      subscribeSheetMedia,
      usesCoarsePointer,
      (): boolean => false,
    ),
    pointScale = normalizeSelectionScale(scale),
    maxPointSpan = 0;
  for (let pointA of points)
    for (let pointB of points)
      maxPointSpan = Math.max(
        maxPointSpan,
        Math.abs(pointA.x - pointB.x),
        Math.abs(pointA.y - pointB.y),
      );
  let handleSize = isCoarsePointer
      ? ComponentsSelectionRingPointPointStrokeGripHitConfig.gripHitTouch
      : Math.max(
          ComponentsSelectionRingPointPointStrokeGripHitConfig.grip,
          Math.min(
            ComponentsSelectionRingPointPointStrokeGripHitConfig.gripHit,
            (maxPointSpan * pointScale) / 2,
          ),
        ),
    isDraggable = onPointDragStart !== undefined;
  return (
    <div
      {...props}
      ref={forwardedRef}
      data-cds={"SelectionPoints"}
      aria-hidden={"true"}
      className={cn(
        "pointer-events-none absolute top-0 left-0",
        className,
      )}
    >
      {shaft !== undefined && shaft.length > 1 ? (<svg
          data-selection-shaft={""}
          className={
            "pointer-events-none absolute top-0 left-0 overflow-visible"
          }
          width={1}
          height={1}
        >
          <polyline
            points={shaft
              .map(
                (point) => `${point.x},${point.y}`,
              )
              .join(" ")}
            fill={"none"}
            stroke={tokens.fill.accent.cssVar}
            strokeWidth={1 / pointScale}
          />
        </svg>) : (null)}
      {points.map(
        (point, pointIndex) => (
          <div
            key={pointIndex}
            className={"absolute top-0 left-0 size-0"}
            style={{
              transform: `translate(${point.x}px, ${point.y}px) scale(${1 / pointScale})`,
            }}
          >
            <div
              data-resize-handle={isDraggable ? "" : undefined}
              data-point-handle={pointIndex}
              className={"absolute touch-none"}
              style={{
                left: -handleSize / 2,
                top: -handleSize / 2,
                width: handleSize,
                height: handleSize,
                cursor: isDraggable ? cursor : undefined,
                pointerEvents: isDraggable ? "auto" : "none",
              }}
              onPointerDown={
                isDraggable
                  ? (event): void =>
                      onPointDragStart?.(pointIndex, event)
                  : undefined
              }
            >
              {shape === "square" ? (<SelectionGrip />) : (<SelectionPointGlyph />)}
            </div>
          </div>
        ),
      )}
    </div>
  );
});
SelectionPoints.displayName = "SelectionPoints";

export interface SelectionRingProps extends Omit<React.ComponentPropsWithoutRef<"div">, "children"> {
  frame: SelectionFrame;
  scale?: number;
  rotation?: number;
  state?: SelectionState;
  variant?: "object" | "component" | string;
  grips?: SelectionGrips;
  angleLabel?: React.ReactNode;
  collaborator?: number;
  onResizeStart?: (point: SelectionPointDefinition, event: React.PointerEvent<HTMLElement>) => void;
  edgeStrips?: boolean;
  onGripDoubleClick?: (point: SelectionPointDefinition) => void;
  onRotateStart?: (corner: string, event: React.PointerEvent<HTMLElement>) => void;
  resizeDisabledReason?: React.ReactNode;
  rotateDisabledReason?: React.ReactNode;
  gripLabel?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

export const SelectionRing = reactForSelectionRing.forwardRef<
  HTMLDivElement,
  SelectionRingProps
>(function SelectionRing(
  {
    frame,
    scale = 1,
    rotation,
    state = "selected",
    variant = "object",
    grips,
    angleLabel,
    collaborator,
    onResizeStart,
    edgeStrips = true,
    onGripDoubleClick,
    onRotateStart,
    resizeDisabledReason,
    rotateDisabledReason,
    gripLabel,
    className,
    style,
    ...props
  },
  forwardedRef,
): React.ReactElement | null {
  let isCoarsePointer = (0,
    reactForSelectionRing.useSyncExternalStore)(
      subscribeSheetMedia,
      usesCoarsePointer,
      (): boolean => false,
    ),
    frameScale = normalizeSelectionScale(scale),
    collaboratorIndex = normalizeCollaboratorIndex(collaborator);
  if (collaborator !== undefined && collaboratorIndex === undefined) return null;
  let ringStroke = selectionRingStroke(
      state,
      collaboratorIndex,
    ),
    gripPoints = resolveSelectionPoints(
      grips,
      state,
      collaboratorIndex,
    ),
    rotationRad = normalizeSelectionRotation(rotation),
    isResizeDisabled = hasDisabledReason(
      resizeDisabledReason,
    ),
    isRotateDisabled = hasDisabledReason(
      rotateDisabledReason,
    ),
    isOwnSelection = collaboratorIndex === undefined && state === "selected",
    canResize =
      isOwnSelection && (isResizeDisabled ? !isCoarsePointer : onResizeStart !== undefined),
    scaledWidth = frame.w * frameScale,
    scaledHeight = frame.h * frameScale,
    gripHitSize = selectionGripHitSize(frame, frameScale, isCoarsePointer),
    edgeHit =
      ComponentsSelectionRingPointPointStrokeGripHitConfig.edgeHit,
    requestedStripPoints =
      typeof grips == "object"
        ? EditorSelectionGeometryFilterValue.filter(
            (candidate) =>
              grips.some(
                (grip) =>
                  grip.x === candidate.x && grip.y === candidate.y,
              ),
          )
        : [],
    stripCandidates =
      !canResize ||
      isCoarsePointer ||
      isResizeDisabled ||
      !edgeStrips ||
      gripPoints.length === 0
        ? []
        : requestedStripPoints.length > 0
          ? requestedStripPoints
          : EditorSelectionGeometryFilterValue,
    isLongEnoughForStrip = (length: number): boolean =>
      length >=
      3 *
        ComponentsSelectionRingPointPointStrokeGripHitConfig.edgeHit,
    edgeStripPoints = stripCandidates.filter(
      (stripPoint) =>
        stripPoint.x === null
          ? stripPoint.y !== null && isLongEnoughForStrip(scaledHeight)
          : stripPoint.y === null && isLongEnoughForStrip(scaledWidth),
    ),
    rotateCorners =
      !isOwnSelection || isCoarsePointer || (onRotateStart === undefined && !isRotateDisabled)
        ? []
        : ComponentsSelectionRingNwNeSeValues,
    rotateHandleSize =
      gripHitSize / 2 +
      ComponentsSelectionRingPointPointStrokeGripHitConfig.rotateReach,
    resizeTooltip = isResizeDisabled
      ? {
          content: resizeDisabledReason,
          reason: true,
        }
      : {
          content: gripLabel,
          reason: false,
        };
  return (
    <div
      {...props}
      ref={forwardedRef}
      data-cds={"SelectionRing"}
      data-state={collaboratorIndex === undefined ? state : undefined}
      data-variant={collaboratorIndex === undefined ? variant : undefined}
      data-collaborator={collaboratorIndex}
      aria-hidden={"true"}
      className={cn(
        OutlineFillAccentValue,
        className,
      )}
      style={{
        ...style,
        ...SelectionRingSvg({
          frame: frame,
          scale: frameScale,
          rotation: rotation,
          stroke: ringStroke,
          collaborator: collaboratorIndex,
          variant: variant,
        }),
      }}
    >
      <TooltipGroup>
        {rotateCorners.map((corner) => {
          let rotateHandleStyle: React.CSSProperties = {
            position: "absolute",
            left:
              corner === "nw" || corner === "sw" ? -rotateHandleSize : scaledWidth,
            top:
              corner === "nw" || corner === "ne" ? -rotateHandleSize : scaledHeight,
            width: rotateHandleSize,
            height: rotateHandleSize,
            pointerEvents: "auto",
            cursor: isRotateDisabled
              ? "default"
              : selectionRotationCursor(corner, rotationRad),
          };
          return selectionHandleTooltip(
            `rotate-${corner}`,
            {
              content: rotateDisabledReason,
              reason: true,
            },
            <div
              data-resize-handle={""}
              data-rotate-handle={corner}
              className={"touch-none"}
              data-disabled={isRotateDisabled ? "" : undefined}
              style={rotateHandleStyle}
              onPointerDown={
                isRotateDisabled
                  ? preventSelectionHandleEvent
                  : (event): void =>
                      onRotateStart?.(corner, event)
              }
            />,
          );
        })}
        {edgeStripPoints.map((stripPoint) => {
          let isHorizontalStrip = stripPoint.x === null,
            gripInsetAt = (
              gripX: string | null,
              gripY: string | null,
            ): number =>
              gripPoints.some(
                (grip) =>
                  grip.x === gripX && grip.y === gripY,
              )
                ? gripHitSize / 2
                : 0,
            startInset = isHorizontalStrip
              ? gripInsetAt("left", stripPoint.y)
              : gripInsetAt(stripPoint.x, "top"),
            endInset = isHorizontalStrip
              ? gripInsetAt("right", stripPoint.y)
              : gripInsetAt(stripPoint.x, "bottom"),
            stripStyle: React.CSSProperties = {
              position: "absolute",
              pointerEvents: "auto",
              cursor: selectionResizeCursor(stripPoint, rotationRad),
              ...(isHorizontalStrip
                ? {
                    left: startInset,
                    width: Math.max(0, scaledWidth - startInset - endInset),
                    top:
                      (stripPoint.y === "top" ? 0 : scaledHeight) - edgeHit / 2,
                    height: edgeHit,
                  }
                : {
                    top: startInset,
                    height: Math.max(0, scaledHeight - startInset - endInset),
                    left:
                      (stripPoint.x === "left" ? 0 : scaledWidth) -
                      edgeHit / 2,
                    width: edgeHit,
                  }),
            };
          return selectionHandleTooltip(
            `strip-${selectionPointKey(stripPoint)}`,
            {
              content: gripLabel,
              reason: false,
              followPointer: true,
            },
            <div
              data-resize-handle={""}
              data-resize-strip={""}
              className={"touch-none"}
              style={stripStyle}
              onPointerDown={(event): void =>
                onResizeStart?.(stripPoint, event)
              }
              onDoubleClick={
                onGripDoubleClick === undefined
                  ? undefined
                  : (event): void => {
                      event.stopPropagation();
                      onGripDoubleClick(stripPoint);
                    }
              }
            />,
          );
        })}
        {gripPoints.map((point) => {
          let gripPosition = selectionPointPosition(
            point,
          );
          if (!canResize)
            return (() => {
              const _Component = "span";
              const _props = {
                className: "absolute block size-0",
                style: gripPosition,
                children: (
                  <SelectionGrip
                    stroke={ringStroke}
                    disabled={isOwnSelection && isResizeDisabled}
                    variant={variant}
                  />
                ),
              } as const;
              const _key = selectionPointKey(point);
              return <_Component key={_key} {..._props} />;
            })();
          let handleStyle: React.CSSProperties = {
            position: "absolute",
            left: `calc(${gripPosition.left} - ${gripHitSize / 2}px)`,
            top: `calc(${gripPosition.top} - ${gripHitSize / 2}px)`,
            width: gripHitSize,
            height: gripHitSize,
            pointerEvents: "auto",
            cursor: isResizeDisabled
              ? "default"
              : selectionResizeCursor(point, rotationRad),
          };
          return selectionHandleTooltip(
            selectionPointKey(point),
            resizeTooltip,
            <div
              data-resize-handle={""}
              data-disabled={isResizeDisabled ? "" : undefined}
              className={"touch-none"}
              style={handleStyle}
              onPointerDown={
                isResizeDisabled
                  ? preventSelectionHandleEvent
                  : (event): void =>
                      onResizeStart?.(point, event)
              }
              onDoubleClick={
                onGripDoubleClick === undefined || isResizeDisabled
                  ? undefined
                  : (event): void => {
                      (isCoarsePointer &&
                        isOutsideSelectionGrip(
                          event,
                          scaledWidth / 2,
                          scaledHeight / 2,
                          rotationRad,
                        )) ||
                        (event.stopPropagation(),
                        onGripDoubleClick(point));
                    }
              }
            >
              <SelectionGrip
                stroke={ringStroke}
                disabled={isResizeDisabled}
                variant={variant}
              />
            </div>,
          );
        })}
      </TooltipGroup>
      {angleLabel !== undefined && collaboratorIndex === undefined ? (<SelectionPoint
          data-selection-angle={""}
          scale={1}
          rotation={rotation}
          anchor={"center"}
          at={EditorSelectionGeometryLeftTopConfig}
          variant={variant}
        >
          {angleLabel}
        </SelectionPoint>) : (null)}
    </div>
  );
});
SelectionRing.displayName = "SelectionRing";

export interface NumberInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "size" | "value" | "defaultValue" | "min" | "max" | "step" | "name" | "form" | "required" | "disabled" | "readOnly"
  > {
  size?: ControlSize;
  fullWidth?: boolean;
  currency?: string;
  slotStart?: React.ReactNode;
  slotEnd?: React.ReactNode;
  value?: number | null;
  defaultValue?: number;
  onValueChange?: (value: number | null, event: unknown) => void;
  onValueCommitted?: (value: number | null, event: unknown) => void;
  format?: Intl.NumberFormatOptions;
  locale?: string;
  min?: number;
  max?: number;
  step?: number;
  smallStep?: number;
  largeStep?: number;
  snapOnStep?: boolean;
  allowOutOfRange?: boolean;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  name?: string;
  form?: string;
  id?: string;
  "aria-invalid"?: boolean | "true" | "false";
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
}

export const NumberInput = reactForNumberInput.forwardRef<
  HTMLInputElement,
  NumberInputProps
>(function NumberInput(
  {
    className,
    size,
    fullWidth = true,
    currency,
    slotStart,
    slotEnd,
    value,
    defaultValue,
    onValueChange,
    onValueCommitted,
    format,
    locale,
    min: minValue,
    max,
    step,
    smallStep,
    largeStep,
    snapOnStep,
    allowOutOfRange,
    required,
    disabled: disabledProp,
    readOnly,
    name,
    form,
    ...props
  },
  forwardedRef,
): React.ReactElement {
  "use no memo";

  let { id: inputId, ...inputProps } = props,
    contextLocale: string | undefined = useExperimentalSettings(),
    preferredLocale = locale ?? contextLocale,
    isHydrated = useHydratedNumberInput(),
    formatLocale = preferredLocale ?? (isHydrated ? undefined : "en-US"),
    currencyAffix = (0, reactForNumberInput.useMemo)(
      (): CurrencyAffix | null =>
        currency !== undefined &&
        slotStart === undefined &&
        slotEnd === undefined
          ? currencySymbol(currency, formatLocale)
          : null,
      [currency, formatLocale, slotStart, slotEnd],
    ),
    startContent: React.ReactNode =
      slotStart ?? (currencyAffix?.side === "start" ? currencyAffix.symbol : null),
    endContent: React.ReactNode =
      slotEnd ?? (currencyAffix?.side === "end" ? currencyAffix.symbol : null),
    affixAriaHidden = currencyAffix !== null || undefined,
    isFieldInvalid = useFieldInvalid(),
    isFieldDisabled = useFieldDisabled(),
    widthClass = fullWidth ? "w-full" : "",
    inputRef = (0, reactForNumberInput.useRef)<HTMLInputElement | null>(
      null,
    ),
    { clickToFocusProps: clickToFocusHandlers } = useClickToFocus(
      (): void => inputRef.current?.focus(),
      {
        disabled: disabledProp || isFieldDisabled,
        readOnly: readOnly,
      },
    ),
    [, forceRerender] = (0,
    reactForNumberInput.useReducer)(
      (renderCount: number): number => renderCount + 1,
      0,
    ),
    handleBlur = (event: React.FocusEvent<HTMLInputElement>): void => {
      inputProps.onBlur?.(event);
      forceRerender();
    },
    mergedInputRef = useMergedRefs(inputRef, forwardedRef);
  return (
    <npm_NumberField_mU.Root
      data-cds={"NumberInput"}
      {...getSizeAttribute(size)}
      data-invalid={isFieldInvalid || undefined}
      id={inputId}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      onValueCommitted={onValueCommitted}
      format={format}
      locale={preferredLocale}
      min={minValue}
      max={max}
      step={step}
      smallStep={smallStep}
      largeStep={largeStep}
      snapOnStep={snapOnStep}
      allowOutOfRange={allowOutOfRange}
      required={required}
      disabled={disabledProp}
      readOnly={readOnly}
      name={name}
      form={form}
      onMouseDown={clickToFocusHandlers.onMouseDown}
      className={cn(
        ButtonButtonCss,
        "pr-md",
        "inline-flex",
        widthClass,
        "cursor-text items-center gap-[var(--cds-pad-sm,6px)] has-[:focus-visible]:shadow-focus",
        "data-[disabled]:opacity-disabled",
        !disabledProp &&
          "[&:hover:not(:focus-visible):not(:has(:focus-visible)):not([data-invalid]):not([data-disabled])]:shadow-field-hover",
        className,
      )}
    >
      {startContent ? (<span
          aria-hidden={affixAriaHidden}
          className={"flex shrink-0 items-center text-muted"}
        >
          {startContent}
        </span>) : (null)}
      <npm_NumberField_mU.Input
        ref={mergedInputRef}
        aria-invalid={
          inputProps["aria-invalid"] ?? (isFieldInvalid || undefined)
        }
        {...inputProps}
        onBlur={handleBlur}
        className={cn(
          inlineInputClassName,
          "disabled:opacity-100",
        )}
      />
      {endContent ? (<span
          aria-hidden={affixAriaHidden}
          className={"flex shrink-0 items-center text-muted"}
        >
          {endContent}
        </span>) : (null)}
    </npm_NumberField_mU.Root>
  );
});
NumberInput.displayName = "NumberInput";

/** 选区环、点位与数字输入常量已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeComponentsSelectionRing(): void {
  initializeClassNames();
  initializeDomOwnerWindow();
  initializeCdsRoot();
  initializeDomSelectionPrevention();
  initializeIconSizeMetrics();
  initializeTooltipTriggerPlaceholder();
  initializeTooltipTooltip();
  initializeButtonAnimationReact();
  initializeFieldContext();
  initializeSwitchContext();
  initializeNpm__base_ui_react_H5();
  initializeNpm__base_ui_react_zve();
  initializeNpm__base_ui_react_jve();
}
export function initializeSelectionPointMetrics(): void {
  initializeEditorSelectionGeometry();
}
export function initializeSelectionPoints(): void {
  initializeClassNames();
  initializeTokens();
  initializeSheetMediaQueries();
  initializeEditorSelectionGeometry();
  initializeSelectionPointMetrics();
}
export function initializeRotationCursor(): void {}
export function initializeSelectionRingComponent(): void {
  initializeClassNames();
  initializeSheetMediaQueries();
  initializeEditorSelectionGeometry();
  initializeTooltipDisabledReason();
  initializeTooltipTooltip();
  initializeSelectionPointMetrics();
  initializeRotationCursor();
}
export function initializeNumberFormatParts(): void {}
export function initializeNumberInput(): void {
  initializeClassNames();
  initializeCdsRoot();
  initializeMenuPopupInteractiveSelector();
  initializeDomRefComposition();
  initializeFieldBoxClassNames();
  initializeFieldContext();
  initializeNumberFormatParts();
  initializeNpm__base_ui_react_VJe();
}

export { reactComponentsSelectionRing, reactForSelectionPoints, reactForSelectionRing, reactForNumberInput, jsxComponentsSelectionRing, jsxForSelectionPoints, jsxForSelectionRing, jsxForNumberInput };

/** 保留启动调用，维持依赖模块初始化在原有顺序发生。 */
