import type { LabelResolver, LabelValues, MutableCell, SheetDetent, SheetDetents, SheetFrameContext, SheetPosition } from "@minedesign/cds/contracts/ui";
import * as React from "react";
import { createSheetMutableCell } from "../dom/inert";
import { initializeHooksLayoutEffect, useIsomorphicLayoutEffect } from "../hooks/layout-effect";
import { initializePlatformReducedMotion, initializeSheetMotionClassNames, PlatformReducedMotionLabel } from "../platform/reduced-motion";
import { calculateSheetDetents, calculateSheetPosition, initializeSheetsGesturePhysics, settleSheetGesture, sheetPositionToRawHeight } from "./gesture-physics";
import { initializeSheetsLayout, SheetsLayoutConstant, SheetsLayoutCss } from "./layout";
import { initializeSheetsPopupStack, prefersReducedMotion, SheetPopupContext } from "./popup-stack";

interface SheetDragSnapshot {
  el: HTMLElement;
  height: string;
}
interface SheetDragState extends SheetDetents {
  owner: object;
  pointerId: number;
  startY: number;
  lastY: number;
  lastT: number;
  velocity: number;
  detent: SheetDetent;
  raw: number;
  caughtSlide: number;
  sheets: SheetDragSnapshot[];
  doc: Document;
  scrims: HTMLElement[];
}
type SheetDragCell = MutableCell<SheetDragState>;
interface SheetPartProps {
  onPointerDown: React.PointerEventHandler<HTMLElement>;
  onPointerMove: React.PointerEventHandler<HTMLElement>;
  onPointerUp: React.PointerEventHandler<HTMLElement>;
  onPointerCancel: React.PointerEventHandler<HTMLElement>;
  onLostPointerCapture: React.PointerEventHandler<HTMLElement>;
}
const reactSheetsStyles = React;
const reactForUseLabel = React;
const LabelsProviderContext: React.Context<LabelResolver | undefined> =
  React.createContext<LabelResolver | undefined>(undefined);
function clearSheetTransition(sheetElement: HTMLElement): void {
  sheetElement.style.transition = "";
  sheetElement.style.translate = "";
}
function useSheetPartProps(): SheetPartProps {
  let value = React.useContext(SheetPopupContext) as SheetFrameContext | null,
    [ownerToken] = React.useState((): object => ({})),
    [fallbackDragCell] = React.useState(createSheetMutableCell<SheetDragState>),
    dragCell: SheetDragCell = (value?.drag ?? fallbackDragCell) as SheetDragCell,
    callback = (element: Element): HTMLElement[] =>
      value === null
        ? []
        : (Array.from(
            element.ownerDocument.querySelectorAll(
              `[data-presentation="sheet"][data-sheet-tree="${CSS.escape(value.treeId)}"]:not([data-ending-style])`,
            ),
          ) as HTMLElement[]),
    applyDragFrame = (dragState: SheetDragState, dragDelta: number): void => {
      let {
        height: sheetHeight,
        slide: slideOffset,
        shown: shownRatio,
      }: SheetPosition = calculateSheetPosition(
        dragState,
        dragState.raw - dragDelta,
      );
      for (let { el: sheetElement } of dragState.sheets) {
        sheetElement.style.height = `${sheetHeight}px`;
        sheetElement.style.translate = slideOffset > 0 ? `0 ${slideOffset}px` : "";
      }
      let scrimOpacity: string = shownRatio < 1 ? shownRatio.toFixed(3) : "";
      for (let scrim of dragState.scrims)
        scrim.style.opacity !== scrimOpacity &&
          (scrim.style.opacity = scrimOpacity);
    },
    handlePointerDown: React.PointerEventHandler<HTMLElement> = (event) => {
      if (
        value === null ||
        !value.open ||
        event.button !== 0 ||
        dragCell.get() !== null ||
        value.keyboard !== null ||
        (event.target instanceof Element &&
          event.target.closest(
            'button, a, input, textarea, [role="menuitem"], [role="option"], [data-cds-sheet-control]',
          ) !== null) ||
        event.currentTarget.closest("[data-cds-sheet-covered]") !== null
      )
        return;
      let ancestor = event.currentTarget.closest<HTMLElement>(
        '[data-presentation="sheet"]',
      );
      if (ancestor === null) return;
      let bounds = ancestor.getBoundingClientRect(),
        height = bounds.height,
        parentBottom = ancestor.parentElement?.getBoundingClientRect().bottom,
        bottomInset = Math.max(
          0,
          bounds.bottom - (parentBottom ?? bounds.bottom),
        ),
        viewportHeight = ancestor.ownerDocument.defaultView?.innerHeight ?? height;
      event.currentTarget.setPointerCapture(event.pointerId);
      let sheetSnapshots = callback(ancestor).map(
          (sheetElement): SheetDragSnapshot => {
            let originalHeight = sheetElement.style.height;
            sheetElement.style.transition = "none";
            sheetElement.style.height = `${height}px`;
            return {
              el: sheetElement,
              height: originalHeight,
            };
          },
        ),
        canGrow = value.canGrow || value.detent === "tall",
        detents = calculateSheetDetents(
          Math.min(value.height ?? height, height),
          viewportHeight,
          SheetsLayoutConstant,
          canGrow,
        ),
        effectiveDetents =
          prefersReducedMotion() || !canGrow
            ? {
                ...detents,
                room: 0,
              }
            : detents,
        scrims = Array.from(
          ancestor.ownerDocument.querySelectorAll(
            `[data-presentation="sheet"][data-sheet-scrim="${CSS.escape(value.treeId)}"]`,
          ),
        ) as HTMLElement[];
      for (let scrim of scrims) scrim.style.transition = "none";
      let state: SheetDragState = {
        owner: ownerToken,
        pointerId: event.pointerId,
        startY: event.clientY,
        lastY: event.clientY,
        lastT: event.timeStamp,
        velocity: 0,
        detent: value.detent,
        raw: sheetPositionToRawHeight(effectiveDetents, height, bottomInset),
        caughtSlide: bottomInset,
        ...effectiveDetents,
        sheets: sheetSnapshots,
        doc: ancestor.ownerDocument,
        scrims: scrims,
      };
      dragCell.set(state);
      applyDragFrame(state, 0);
    },
    handlePointerMove: React.PointerEventHandler<HTMLElement> = (event) => {
      let entry = dragCell.get();
      if (
        entry === null ||
        entry.owner !== ownerToken ||
        event.pointerId !== entry.pointerId
      )
        return;
      let elapsed = event.timeStamp - entry.lastT;
      elapsed > 0 && (entry.velocity = (event.clientY - entry.lastY) / elapsed);
      entry.lastY = event.clientY;
      entry.lastT = event.timeStamp;
      applyDragFrame(entry, event.clientY - entry.startY);
    },
    restoreDragStyles = (
      dragState: SheetDragState,
      isDismissing: boolean,
    ): void => {
      for (let { el: sheetElement, height: originalHeight } of dragState.sheets) {
        sheetElement.style.transition = "";
        isDismissing
          ? (sheetElement.style.translate = `0 ${PlatformReducedMotionLabel}`)
          : ((sheetElement.style.height = originalHeight), (sheetElement.style.translate = ""));
      }
      for (let scrim of dragState.scrims) {
        scrim.style.transition = "";
        scrim.style.opacity = "";
      }
    },
    isOpen = value?.open ?? false;
  useIsomorphicLayoutEffect((): void => {
    let entry = dragCell.get();
    !isOpen &&
      entry !== null &&
      entry.owner === ownerToken &&
      (dragCell.set(null), restoreDragStyles(entry, false));
  }, [isOpen, dragCell, ownerToken]);
  let latestStateRef = React.useRef<{
    open: boolean;
    height?: number;
    detent: SheetDetent;
  }>({
    open: false,
    height: undefined,
    detent: "default",
  });
  useIsomorphicLayoutEffect((): void => {
    latestStateRef.current = {
      open: value?.open ?? false,
      height: value?.height,
      detent: value?.detent ?? "default",
    };
  }, [value]);
  React.useEffect(
    (): (() => void) => (): void => {
      let entry = dragCell.get();
      entry !== null &&
        entry.owner === ownerToken &&
        (dragCell.set(null), restoreDragStyles(entry, false));
    },
    [dragCell, ownerToken],
  );
  let finishDrag = (
    event: React.PointerEvent<HTMLElement>,
    shouldCommit: boolean,
  ): void => {
    let entry = dragCell.get();
    if (
      entry === null ||
      entry.owner !== ownerToken ||
      value === null ||
      event.pointerId !== entry.pointerId
    )
      return;
    dragCell.set(null);
    event.currentTarget.hasPointerCapture(event.pointerId) &&
      event.currentTarget.releasePointerCapture(event.pointerId);
    let totalDrag = entry.lastY - entry.startY,
      releaseVelocity =
        event.timeStamp - entry.lastT > 100 ? 0 : entry.velocity,
      { dismiss: dismissed, detent: nextDetent } = settleSheetGesture(entry, {
        detent: entry.detent,
        rawAtGrab: entry.raw,
        rawAtRelease: entry.raw - totalDrag,
        caughtSlide: entry.caughtSlide,
        velocity: releaseVelocity,
        commit: shouldCommit,
      });
    restoreDragStyles(entry, dismissed);
    if (dismissed) {
      value.dismiss();
      let { doc: doc } = entry;
      doc.defaultView?.requestAnimationFrame((): void => {
        let current = latestStateRef.current;
        if (!current.open) return;
        let restoredHeight =
          current.detent === "tall"
            ? SheetsLayoutCss
            : current.height !== undefined
              ? `${current.height}px`
              : "";
        for (let sheetElement of doc.querySelectorAll(
          `[data-sheet-tree="${CSS.escape(value.treeId)}"][data-presentation="sheet"]`,
        ) as NodeListOf<HTMLElement>) {
          clearSheetTransition(sheetElement);
          sheetElement.style.height = restoredHeight;
        }
      });
    } else nextDetent !== entry.detent && value.setDetent(nextDetent);
  };
  return {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: (event): void => finishDrag(event, true),
    onPointerCancel: (event): void => finishDrag(event, false),
    onLostPointerCapture: (event): void => finishDrag(event, false),
  };
}
function interpolateLabel(template: string, values?: LabelValues): string {
  return values
    ? template.replace(/\{(\w+)\}/g, (match, key) =>
        key in values ? String(values[key]) : match,
      )
    : template;
}
function resolveLabel(
  resolver: LabelResolver | undefined,
  key: string,
  fallback: string,
  values?: LabelValues,
): string {
  return resolver?.(key, fallback, values) || interpolateLabel(fallback, values);
}
function useLabel(
  key: string,
  fallback: string,
  values?: LabelValues,
): string {
  return resolveLabel(
    React.useContext(LabelsProviderContext),
    key,
    fallback,
    values,
  );
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeSheetsStyles(): void {
  initializeHooksLayoutEffect();
  initializePlatformReducedMotion();
  initializeSheetsGesturePhysics();
  initializeSheetsLayout();
  initializeSheetsPopupStack();
  initializeSheetMotionClassNames();
}
/** 保留给调用方在各自初始化阶段调用；这里已无初始化工作。 */
function initializeLabelsProviderContext(): void {}
export {
  clearSheetTransition,
  initializeSheetsStyles,
  initializeLabelsProviderContext,
  interpolateLabel,
  LabelsProviderContext,
  reactSheetsStyles,
  reactForUseLabel,
  resolveLabel,
  useLabel,
  useSheetPartProps,
};
