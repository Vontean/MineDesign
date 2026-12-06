import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import * as jsxEditorSelectionGeometry from "react/jsx-runtime";
import { cn } from "../theme/class-names";
import { tokens } from "../theme/tokens";

export interface SelectionPointDefinition {
  x: "left" | "right" | null;
  y: "top" | "bottom" | null;
}

export interface SelectionFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SelectionMetrics {
  ring: number;
  ringHover: number;
  ringMember: number;
  ringCollaborator: number;
  grip: number;
  gripRadius: number;
  guide: number;
}

export const selectionMetrics: SelectionMetrics = {
  ring: 2,
  ringHover: 1.5,
  ringMember: 1,
  ringCollaborator: 1.5,
  grip: 12,
  gripRadius: 1,
  guide: 1,
};

export const allSelectionPoints: SelectionPointDefinition[] = [
  { x: "left", y: "top" },
  { x: null, y: "top" },
  { x: "right", y: "top" },
  { x: "right", y: null },
  { x: "right", y: "bottom" },
  { x: null, y: "bottom" },
  { x: "left", y: "bottom" },
  { x: "left", y: null },
];
export const cornerSelectionPoints = allSelectionPoints.filter(
  (point) => point.x !== null && point.y !== null,
);
export const EditorSelectionGeometryFilterValue = allSelectionPoints.filter(
  (point) => (point.x === null) != (point.y === null),
);
export const OutlineFillAccentValue = "outline-fill-accent";
export const EditorSelectionGeometryLeftTopConfig = {
  left: "50%",
  top: "calc(100% + 20.5px)",
};

export function sameSelectionPoint(
  pointA: SelectionPointDefinition,
  pointB: SelectionPointDefinition,
): boolean {
  return pointA.x === pointB.x && pointA.y === pointB.y;
}

export type SelectionGrips =
  | "corners"
  | "all"
  | "none"
  | readonly SelectionPointDefinition[];
export type SelectionState = "selected" | "hover" | "member";

export function resolveSelectionPoints(
  grips?: SelectionGrips,
  state?: SelectionState,
  collaboratorIndex?: number,
): readonly SelectionPointDefinition[] {
  return collaboratorIndex !== undefined
    ? []
    : grips === undefined
      ? state === "selected"
        ? cornerSelectionPoints
        : []
      : grips === "corners"
        ? cornerSelectionPoints
        : grips === "all"
          ? allSelectionPoints
          : grips === "none"
            ? []
            : allSelectionPoints.filter(
                (point) =>
                  grips.some(
                    (grip) => sameSelectionPoint(grip, point),
                  ),
              );
}

export function normalizeSelectionScale(scale?: number): number {
  return Number.isFinite(scale) && scale !== undefined && scale > 0 ? scale : 1;
}

export function selectionPointPosition(
  point: SelectionPointDefinition,
): { left: string; top: string } {
  return {
    left: point.x === "left" ? "0%" : point.x === "right" ? "100%" : "50%",
    top: point.y === "top" ? "0%" : point.y === "bottom" ? "100%" : "50%",
  };
}

export function normalizeSelectionRotation(rotation?: number): number {
  return rotation !== undefined && Number.isFinite(rotation) ? rotation : 0;
}

export function selectionRingStroke(
  state?: SelectionState,
  collaboratorIndex?: number,
): number {
  return collaboratorIndex !== undefined
    ? selectionMetrics.ringCollaborator
    : state === "hover"
      ? selectionMetrics.ringHover
      : state === "member"
        ? selectionMetrics.ringMember
        : selectionMetrics.ring;
}

export function normalizeCollaboratorIndex(
  collaborator?: number,
): number | undefined {
  return collaborator !== undefined &&
    Number.isInteger(collaborator) &&
    collaborator >= 1 &&
    collaborator <= 6
    ? collaborator
    : undefined;
}

export function collaboratorColor(collaborator?: number): string | undefined {
  let collaboratorIndex = normalizeCollaboratorIndex(collaborator);
  return collaboratorIndex === undefined
    ? undefined
    : tokens.editor.collaborator[collaboratorIndex].cssVar;
}

interface SelectionRingSvgProps {
  frame: SelectionFrame;
  scale: number;
  rotation?: number;
  stroke: number;
  collaborator?: number;
  variant?: "component" | string;
}

export function SelectionRingSvg({
  frame,
  scale,
  rotation,
  stroke,
  collaborator,
  variant,
}: SelectionRingSvgProps): React.CSSProperties {
  let rotationRad = normalizeSelectionRotation(rotation),
    rotationTransform =
      rotationRad === 0
        ? ""
        : `translate(${frame.w / 2}px, ${frame.h / 2}px) rotate(${rotationRad}rad) translate(${-frame.w / 2}px, ${-frame.h / 2}px) `,
    ringStyle: React.CSSProperties & { outlineColor?: string } = {
      position: "absolute",
      left: 0,
      top: 0,
      width: frame.w * scale,
      height: frame.h * scale,
      transformOrigin: "0 0",
      transform: `translate(${frame.x}px, ${frame.y}px) ${rotationTransform}scale(${1 / scale})`,
      outlineWidth: stroke,
      outlineStyle: "solid",
      outlineOffset: 0,
      pointerEvents: "none",
    },
    collaboratorOutline = collaboratorColor(collaborator);
  collaboratorOutline !== undefined
    ? (ringStyle.outlineColor = collaboratorOutline)
    : variant === "component" &&
      (ringStyle.outlineColor = tokens.fill.pro.cssVar);
  return ringStyle;
}

interface SelectionGripProps {
  stroke?: number;
  disabled?: boolean;
  variant?: "component" | string;
}

export function SelectionGrip({
  stroke = selectionMetrics.ring,
  disabled: disabledProp,
  variant,
}: SelectionGripProps): React.ReactElement {
  useUiLocale();
  let grip = selectionMetrics.grip,
    isComponent = variant === "component",
    gripBackground = isComponent
      ? tokens.on.pro.cssVar
      : tokens.on.accent.cssVar,
    gripOutline = isComponent
      ? tokens.fill.pro.cssVar
      : tokens.fill.accent.cssVar;
  return (
    <span
      data-selection-grip={""}
      data-disabled={disabledProp ? "" : undefined}
      className={cn(
        "absolute left-1/2 top-1/2 box-border block -translate-x-1/2 -translate-y-1/2",
        OutlineFillAccentValue,
      )}
      style={{
        width: grip,
        height: grip,
        borderRadius: selectionMetrics.gripRadius,
        backgroundColor: gripBackground,
        outlineStyle: "solid",
        outlineWidth: stroke,
        outlineOffset: -stroke,
        outlineColor: disabledProp
          ? `color-mix(in srgb, ${gripOutline} calc(${tokens.opacity.disabled.cssVar} * 100%), ${gripBackground})`
          : isComponent
            ? gripOutline
            : undefined,
        pointerEvents: "none",
      }}
    />
  );
}

interface SelectionPointProps extends React.ComponentPropsWithoutRef<"span"> {
  scale: number;
  rotation?: number;
  at: { left: number | string; top: number | string };
  anchor?: "center" | "start";
  variant?: "component" | string;
  children?: React.ReactNode;
}

export function SelectionPoint({
  scale,
  rotation = 0,
  at,
  anchor,
  variant,
  children,
  ...props
}: SelectionPointProps): React.ReactElement {
  useUiLocale();
  let inverseScale = 1 / scale,
    rotationRad = normalizeSelectionRotation(rotation),
    isPixelPosition = typeof at.left == "number" && typeof at.top == "number",
    translateTransform = isPixelPosition ? `translate(${at.left}px, ${at.top}px) ` : "";
  return (
    <span
      {...props}
      data-variant={variant}
      className={cn(
        "absolute block whitespace-nowrap rounded-full font-sans text-caption font-medium",
        variant === "component"
          ? "bg-fill-pro text-on-pro"
          : "bg-fill-accent text-on-accent",
      )}
      style={{
        left: isPixelPosition ? 0 : at.left,
        top: isPixelPosition ? 0 : at.top,
        padding: "0 6px",
        pointerEvents: "none",
        transformOrigin: anchor === "center" ? "50% 50%" : "0 0",
        transform:
          anchor === "center"
            ? `${translateTransform}translate(-50%, -50%) rotate(${-rotationRad}rad) scale(${inverseScale})`
            : `${translateTransform}scale(${inverseScale})`,
      }}
    >
      {children}
    </span>
  );
}

/** 选区几何常量已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeEditorSelectionGeometry(): void {}

export { jsxEditorSelectionGeometry };
