import type { OverlayPresentation } from "@minedesign/cds/contracts/ui";
import * as React from "react";
import { initializeHooksLayoutEffect, useIsomorphicLayoutEffect } from "../hooks/layout-effect";
import { getMediaQueryStore, HooksMediaQueryHandler, getMediaQueryFallbackSnapshot, initializeHooksMediaQuery, mobileSheetMediaQuery, useWindowMediaQuery } from "../hooks/media-query";
import { initializeSheetsKeyboardViewport, textInputSelector } from "./keyboard-viewport";
import { initializeCdsRoot, useCdsWindow } from "../theme/root";

const reactSheetsPresentation = React;
const OverlayPresentationContext: React.Context<OverlayPresentation> =
  React.createContext<OverlayPresentation>("auto");
const drilledSheetAttribute: string = "data-cds-sheet-drilled";
const coveredSheetAttribute: string = "data-cds-sheet-covered";
const CdsSheetPeelingAttribute: string = "data-cds-sheet-peeling";
const CdsSheetTreeClosingAttribute: string = "data-cds-sheet-tree-closing";
const sheetScrollAttribute: string = "data-cds-sheet-scroll";
const CdsSheetPressedAttribute: string = "data-cds-sheet-pressed";
const CdsSheetControlHeldAttribute: string = "data-cds-sheet-control-held";
const SheetsPresentationDelayMs: number = 1e3;
/** 保留给调用方在各自初始化阶段调用。 */
function initializeSheetsPresentation(): void {
  initializeHooksMediaQuery();
  initializeHooksLayoutEffect();
  initializeCdsRoot();
  initializeSheetsKeyboardViewport();
}
function useMobileSheets(): boolean {
  return useWindowMediaQuery(
    useCdsWindow(),
    mobileSheetMediaQuery,
  );
}
function useOverlayPresentation(): OverlayPresentation {
  return React.useContext(OverlayPresentationContext);
}
function useTouchOverlay(): boolean {
  "use no memo";

  let value = useOverlayPresentation(),
    cdsWindow = useCdsWindow(),
    isCoarsePointer = React.useSyncExternalStore(
      HooksMediaQueryHandler,
      () =>
        cdsWindow !== undefined &&
        (getMediaQueryStore(
          cdsWindow,
          "(pointer: coarse)",
        )?.getSnapshot() ??
          false),
      getMediaQueryFallbackSnapshot,
    );
  return value === "sheet" || isCoarsePointer;
}
function sheetNeedsScrolling(sheetElement: Element): boolean {
  if (sheetContainsTextInput(sheetElement)) return true;
  for (let value of Array.from(
    sheetElement.querySelectorAll<HTMLElement>(`[${sheetScrollAttribute}]`),
  ))
    if (value.scrollHeight > value.clientHeight + 1) return true;
  return false;
}
function sheetContainsTextInput(element: Element): boolean {
  return element.querySelector(textInputSelector) !== null;
}
function shouldUseSheet(
  presentation: OverlayPresentation,
  isSheetDisabled: boolean,
  prefersMobileSheet: boolean,
): boolean {
  return isSheetDisabled ? false : presentation !== "auto" ? presentation === "sheet" : prefersMobileSheet;
}
function useFrozenSheetMode(
  wantsSheet: boolean,
  isOpen: boolean,
  isShowing: boolean,
): boolean {
  let [value, setFrozenSheetMode] = React.useState(wantsSheet),
    [previousOpen, setPreviousOpen] = React.useState(isOpen);
  return isOpen !== previousOpen && (setPreviousOpen(isOpen), isOpen)
    ? (setFrozenSheetMode(wantsSheet), wantsSheet)
    : isShowing
      ? value
      : wantsSheet;
}
function useSheetPendingUnmount(isOpen: boolean): {
  showing: boolean;
  onOpenChangeComplete: (open: boolean) => void;
} {
  let [value, setIsLingering] = React.useState(isOpen);
  isOpen && !value && setIsLingering(true);
  let handleOpenChangeComplete = React.useCallback(
    (nextOpen: boolean): void => {
      nextOpen || setIsLingering(false);
    },
    [],
  );
  React.useEffect(() => {
    if (isOpen || !value) return;
    let unmountTimerId = setTimeout(() => {
      setIsLingering(false);
    }, SheetsPresentationDelayMs);
    return () => {
      clearTimeout(unmountTimerId);
    };
  }, [isOpen, value]);
  return {
    showing: isOpen || value,
    onOpenChangeComplete: handleOpenChangeComplete,
  };
}
function useOpenSnapshot<Value>(
  isOpen: boolean,
  readValue: () => Value,
  initialValue: Value,
): Value {
  let [value, setSnapshot] = React.useState(() => ({
      wasOpen: isOpen,
      value: isOpen ? readValue() : initialValue,
    })),
    readValueRef = React.useRef(readValue);
  useIsomorphicLayoutEffect(() => {
    readValueRef.current = readValue;
  });
  useIsomorphicLayoutEffect(() => {
    if (!isOpen) return;
    let latestValue = readValueRef.current();
    setSnapshot((previousSnapshot) =>
      previousSnapshot.wasOpen && Object.is(previousSnapshot.value, latestValue)
        ? previousSnapshot
        : {
            wasOpen: true,
            value: latestValue,
          },
    );
  }, [isOpen]);
  if (isOpen !== value.wasOpen) {
    let nextValue = isOpen ? readValue() : value.value;
    setSnapshot({
      wasOpen: isOpen,
      value: nextValue,
    });
    return nextValue;
  }
  return value.value;
}
export {
  CdsSheetControlHeldAttribute,
  CdsSheetPeelingAttribute,
  CdsSheetPressedAttribute,
  CdsSheetTreeClosingAttribute,
  coveredSheetAttribute,
  drilledSheetAttribute,
  initializeSheetsPresentation,
  OverlayPresentationContext,
  reactSheetsPresentation,
  sheetContainsTextInput,
  sheetNeedsScrolling,
  sheetScrollAttribute,
  SheetsPresentationDelayMs,
  shouldUseSheet,
  useFrozenSheetMode,
  useMobileSheets,
  useOpenSnapshot,
  useOverlayPresentation,
  useSheetPendingUnmount,
  useTouchOverlay,
};
