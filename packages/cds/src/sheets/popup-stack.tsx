import { useUiLocale } from "../hooks/use-ui-locale";
import type {
  MobileSheetParts,
  OverlayActions,
  OverlayChangeDetails,
  OverlayEventDetails,
  OverlayOpenProps,
  PublicOverlayActions,
  SheetFrameContext,
  SheetPopupOptions,
  SheetPopupResult,
  SheetRenderState,
  SheetStackState,
} from "../contracts/ui";
import * as React from "react";
import * as jsxSheetsPopupStack from "react/jsx-runtime";
import type { KeyboardInset } from "../contracts/ui";
import { createSheetMutableCell, getInertProps, initializeDomInert, sheetFrameHeight, sheetStackMaxHeight } from "../dom/inert";
import { initializeHooksLayoutEffect, useIsomorphicLayoutEffect } from "../hooks/layout-effect";
import { initializeStableCallbackReact, useOptionalStableCallback } from "../hooks/stable-callback";
import { initializeOverlaysAndroidCloseWatcher, useAndroidCloseWatcher } from "../overlays/android-close-watcher";
import { initializeOverlaysImperativeHandle, useOverlayImperativeHandle } from "../overlays/imperative-handle";
import { reducedMotionAttribute, reducedMotionMediaQuery } from "../platform/reduced-motion";
import { initializeSheetsKeyboardViewport, useKeyboardViewport } from "./keyboard-viewport";
import { initializeSheetsLayout } from "./layout";
import { areMobileSheetsLoaded, initializeMobileSheetLoader, preloadMobileSheets, useMobileSheetComponents, useMobileSheetsLoaded, useMobileSheetsUnavailable } from "./lazy-loader";
import { initializeSheetsPresentation, shouldUseSheet, useFrozenSheetMode, useMobileSheets, useOverlayPresentation, useSheetPendingUnmount, useTouchOverlay } from "./presentation";
import { initializeCdsRoot, useCdsWindow } from "../theme/root";

interface SheetStackEntry {
  height: number;
  grows: boolean;
}
type SheetStateValue = SheetPopupResult<OverlayChangeDetails>["state"];
type SheetStackFrame = Omit<
  SheetFrameContext,
  "refusesAmbientClose" | "takeCloseRequest"
>;
interface SheetStackHookResult {
  showing: boolean;
  frame: SheetStackFrame;
  actionsRef: React.RefObject<OverlayActions | null>;
  onOpenChangeComplete: (open: boolean) => void;
}
type OmitChangeDetails<T> = T extends unknown ? Omit<T, "reason" | "event"> : never;
const reactSheetsPopupStack = React;
const SheetPopupContext: React.Context<SheetFrameContext | null> =
  React.createContext<SheetFrameContext | null>(null);
const SheetStackContext: React.Context<SheetStackState | null> =
  React.createContext<SheetStackState | null>(null);
const SheetsPopupStackSheetPendingCoveredConfig: SheetStateValue = {
  sheet: false,
  pending: false,
  covered: false,
  inert: false,
  depth: 0,
};
const SheetStateContext: React.Context<SheetStateValue> =
  React.createContext<SheetStateValue>(SheetsPopupStackSheetPendingCoveredConfig);
const SheetPopupBridgeContext: React.Context<((token: object) => () => void) | null> =
  React.createContext<((token: object) => () => void) | null>(null);
let getInertPropsValue: ReturnType<typeof getInertProps>;
const SheetsPopupStackDelayMs: number = 600;
let sheetActivityListenersInstalled: boolean = false;
const SheetsPopupStackSubscribers: Set<() => void> = new Set();
const SheetsPopupStackOutsidePressFocusOutEscapeKeySet: Set<string> = new Set([
  "outside-press",
  "focus-out",
  "escape-key",
]);
const SheetsPopupStackLimit: number = 120;
const SheetsPopupStackLabel: string =
  '[data-cds="Toast"], [aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"]';
const SheetsPopupStackHandler = (): void => {};
const SheetsPopupStackSheetConcealedChromeConfig: SheetRenderState = {
  sheet: false,
  concealed: false,
  chrome: null,
  ref: SheetsPopupStackHandler,
  style: undefined,
  positionerStyle: undefined,
  attrs: {},
  frame: null as unknown as SheetRenderState["frame"],
  state: SheetsPopupStackSheetPendingCoveredConfig,
  stack: null as unknown as SheetRenderState["stack"],
};
const SheetsPopupStackConcealedConfig: SheetRenderState = {
  ...SheetsPopupStackSheetConcealedChromeConfig,
  concealed: true,
};
const SheetsPopupStackAt = (heightStack?: SheetStackEntry[]): boolean =>
  heightStack!.at(-1)?.grows ?? true;
function useSheetStack(
  isOpen: boolean,
  actionsHandle?: React.Ref<PublicOverlayActions>,
  onOpenChangeComplete?: (open: boolean) => void,
  close?: () => void,
): SheetStackHookResult {
  let actionsRef = React.useRef<OverlayActions | null>(null);
  useOverlayImperativeHandle(actionsRef, actionsHandle);
  let treeId = React.useId(),
    [height, setHeight] = React.useState<number | undefined>(),
    [canGrow, setCanGrow] = React.useState(true),
    heightStackRef = React.useRef<SheetStackEntry[]>([]),
    [detent, setDetent] = React.useState<"default" | "tall">(
      "default",
    ),
    textEntryHoldersRef = React.useRef(new Set<object>()),
    [hasTextEntryFocus, setHasTextEntryFocus] = React.useState(false),
    [keyboard, setKeyboard] = React.useState<KeyboardInset | null>(null),
    [previousOpen, setPreviousOpen] = React.useState(isOpen);
  isOpen !== previousOpen &&
    (setPreviousOpen(isOpen),
    isOpen &&
      (setHeight(undefined), setCanGrow(true), setDetent("default"), setHasTextEntryFocus(false)));
  useIsomorphicLayoutEffect((): void => {
    isOpen || ((heightStackRef.current = []), (textEntryHoldersRef.current = new Set()));
  }, [isOpen]);
  useKeyboardViewport(isOpen && hasTextEntryFocus, setKeyboard, {
    unpan: true,
  });
  let { showing: showing, onOpenChangeComplete: completePendingUnmount } = useSheetPendingUnmount(isOpen),
    onOpenChangeCompleteStable = useOptionalStableCallback(onOpenChangeComplete),
    lastCompletedOpenRef = React.useRef<boolean | null>(null);
  React.useEffect((): void => {
    lastCompletedOpenRef.current = null;
  }, [isOpen]);
  let handleOpenChangeComplete = React.useCallback(
      (nextOpen: boolean): void => {
        completePendingUnmount(nextOpen);
        lastCompletedOpenRef.current !== nextOpen &&
          ((lastCompletedOpenRef.current = nextOpen), onOpenChangeCompleteStable?.(nextOpen));
      },
      [completePendingUnmount, onOpenChangeCompleteStable],
    ),
    pinHeight = React.useCallback(
      (measuredHeight: number, grows: boolean = true): void => {
        heightStackRef.current.length > 0 ||
          !(measuredHeight > 0) ||
          ((heightStackRef.current = [
            {
              height: Math.round(measuredHeight),
              grows: grows,
            },
          ]),
          setHeight(Math.round(measuredHeight)),
          setCanGrow(grows));
      },
      [],
    ),
    repinHeight = React.useCallback(
      (measuredHeight: number, grows?: boolean): void => {
        let current = heightStackRef.current,
          firstEntry = current[0];
        firstEntry === undefined ||
          !(measuredHeight > 0) ||
          ((firstEntry.height = Math.round(measuredHeight)),
          grows !== undefined && (firstEntry.grows = grows),
          setHeight(sheetStackMaxHeight(current)),
          setCanGrow(SheetsPopupStackAt(current)));
      },
      [],
    ),
    pushLevelHeight = React.useCallback(
      (measuredHeight: number, grows: boolean = true): { set(height?: number, grows?: boolean): void; release(): void } => {
        let state: SheetStackEntry = {
            height: Math.round(measuredHeight),
            grows: grows,
          },
          current = heightStackRef.current;
        current.push(state);
        setHeight(sheetStackMaxHeight(current));
        setCanGrow(SheetsPopupStackAt(current));
        let flag = false,
          callback = (): boolean =>
            !flag && current === heightStackRef.current;
        return {
          set: (nextHeight?: number, nextGrows?: boolean): void => {
            callback() &&
              ((state.height = Math.round(nextHeight as number)),
              nextGrows !== undefined && (state.grows = nextGrows),
              setHeight(sheetStackMaxHeight(current)),
              setCanGrow(SheetsPopupStackAt(current)));
          },
          release: (): void => {
            if (flag) return;
            let entryIndex = current.indexOf(state);
            flag = true;
            entryIndex >= 0 && current.splice(entryIndex, 1);
            current === heightStackRef.current &&
              (setHeight(sheetStackMaxHeight(current)),
              setCanGrow(SheetsPopupStackAt(current)));
          },
        };
      },
      [],
    ),
    holdTextEntryFocus = React.useCallback((): (() => void) => {
      let state: object = {},
        current = textEntryHoldersRef.current;
      current.add(state);
      setHasTextEntryFocus(true);
      return (): void => {
        current.delete(state);
        current === textEntryHoldersRef.current && setHasTextEntryFocus(current.size > 0);
      };
    }, []),
    closeStable = useOptionalStableCallback(close),
    dismiss = React.useCallback((): void => {
      closeStable !== undefined ? closeStable() : actionsRef.current?.close?.();
    }, [closeStable]),
    [dragCell] = React.useState(
      createSheetMutableCell,
    );
  return {
    showing: showing,
    frame: React.useMemo(
      (): SheetStackFrame => ({
        treeId: treeId,
        open: isOpen,
        showing: showing,
        height: height,
        pinHeight: pinHeight,
        repinHeight: repinHeight,
        pushLevelHeight: pushLevelHeight as unknown as SheetFrameContext["pushLevelHeight"],
        canGrow: canGrow,
        detent: detent,
        setDetent: setDetent,
        holdTextEntryFocus: holdTextEntryFocus,
        keyboard: keyboard,
        dismiss: dismiss,
        drag: dragCell as unknown as SheetFrameContext["drag"],
      }),
      [
        treeId,
        isOpen,
        showing,
        height,
        canGrow,
        pinHeight,
        repinHeight,
        pushLevelHeight,
        detent,
        holdTextEntryFocus,
        keyboard,
        dismiss,
        dragCell,
      ],
    ),
    actionsRef: actionsRef,
    onOpenChangeComplete: handleOpenChangeComplete,
  };
}
function useIsSheet(): boolean {
  return React.useContext(SheetStateContext).sheet;
}
function useSheetState(): SheetStateValue {
  return React.useContext(SheetStateContext);
}
function isSheetAnnouncementTarget(event?: Event): boolean {
  let value = event?.target;
  return (
    value instanceof Element && value.closest(SheetsPopupStackLabel) !== null
  );
}
function useSheetPopup<Details extends OverlayEventDetails>(
  popupOptions: SheetPopupOptions<Details>,
): SheetPopupResult<Details> {
  let {
      open: value,
      actionsRef: actionsRef,
      close: close,
      onOpenChange: onOpenChange,
      onOpenChangeComplete: onOpenChangeComplete,
      structurallyAnchored: structurallyAnchored = false,
      closable: closable = true,
      refuseClose: refuseClose,
    } = popupOptions,
    parentStack = React.useContext(
      SheetStackContext,
    ),
    overlayPresentation = useOverlayPresentation(),
    mobileSheetsEnabled = useMobileSheets(),
    sheetStack = useSheetStack(value, actionsRef, onOpenChangeComplete, close),
    mobileSheetsLoaded = useMobileSheetsLoaded(),
    mobileSheetsUnavailable = useMobileSheetsUnavailable(),
    isTouchOverlay = useTouchOverlay();
  React.useEffect((): void => {
    isTouchOverlay && !mobileSheetsLoaded && !mobileSheetsUnavailable && preloadMobileSheets();
  }, [isTouchOverlay, mobileSheetsLoaded, mobileSheetsUnavailable, value]);
  let usesSheetMode: boolean = useFrozenSheetMode(
      shouldUseSheet(overlayPresentation, false, mobileSheetsEnabled) &&
        (closable || overlayPresentation === "sheet"),
      value,
      sheetStack.showing,
    ),
    [loadRequested, setLoadRequested] = React.useState(
      (): boolean => (sheetActivityListenersInstalled || mobileSheetsUnavailable) && !mobileSheetsLoaded,
    ),
    [previousOpen, setPreviousOpen] = React.useState(value);
  if (value !== previousOpen) {
    setPreviousOpen(value);
    let loadRequestedNow: boolean =
      (sheetActivityListenersInstalled || mobileSheetsUnavailable) && !mobileSheetsLoaded;
    value && loadRequested !== loadRequestedNow && setLoadRequested(loadRequestedNow);
  }
  value && mobileSheetsUnavailable && !mobileSheetsLoaded && !loadRequested && setLoadRequested(true);
  let shouldDeferLoad: boolean = usesSheetMode && !structurallyAnchored && !mobileSheetsLoaded && !loadRequested;
  React.useEffect((): (() => void) | void => {
    if (!shouldDeferLoad || !value) return;
    let callback = (): void => {
      areMobileSheetsLoaded() ||
        ((sheetActivityListenersInstalled = true), setLoadRequested(true));
    };
    SheetsPopupStackSubscribers.add(callback);
    let loadTimerId = setTimeout(callback, SheetsPopupStackDelayMs);
    return (): void => {
      SheetsPopupStackSubscribers.delete(callback);
      clearTimeout(loadTimerId);
    };
  }, [shouldDeferLoad, value]);
  let isSheet: boolean = usesSheetMode && !structurallyAnchored && !loadRequested;
  useAndroidCloseWatcher(
    value && usesSheetMode && !structurallyAnchored && loadRequested,
    sheetStack.frame.dismiss,
  );
  let isPending: boolean = isSheet && sheetStack.showing && (!mobileSheetsLoaded || !value),
    depth: number = isSheet && parentStack !== null ? parentStack.depth + 1 : 0,
    coverHoldersRef = React.useRef(new Set<object>()),
    lastCoverReleaseRef = React.useRef(0),
    [isCovered, setIsCovered] = React.useState(false),
    registerCover = React.useCallback(
      (coverKey: object): (() => void) => (
        coverHoldersRef.current.add(coverKey),
        setIsCovered(true),
        (): void => {
          coverHoldersRef.current.delete(coverKey);
          lastCoverReleaseRef.current = Date.now();
          setIsCovered(coverHoldersRef.current.size > 0);
        }
      ),
      [],
    ),
    [coverToken] = React.useState(
      (): object => ({}),
    );
  useIsomorphicLayoutEffect((): (() => void) | void => {
    if (!(!isSheet || !value || parentStack === null))
      return parentStack.cover(coverToken);
  }, [isSheet, value, parentStack, coverToken]);
  let cdsWindow = useCdsWindow(),
    treeId = sheetStack.frame.treeId,
    [coverSettled, setCoverSettled] = React.useState(false);
  useIsomorphicLayoutEffect((): (() => void) | void => {
    if (!isCovered || cdsWindow === undefined) return;
    let index = 0,
      callback = (): void => {
        let activeElement = cdsWindow.document.activeElement;
        if (
          activeElement !== null &&
          activeElement.closest(
            `[data-sheet-tree="${CSS.escape(treeId)}"]`,
          ) !== null
        ) {
          index = cdsWindow.requestAnimationFrame(callback);
          return;
        }
        setCoverSettled(true);
      };
    index = cdsWindow.requestAnimationFrame(callback);
    return (): void => {
      cdsWindow.cancelAnimationFrame(index);
      setCoverSettled(false);
    };
  }, [isCovered, treeId, cdsWindow]);
  let isInert: boolean = isCovered && coverSettled,
    onOpenChangeStable = useOptionalStableCallback(onOpenChange),
    refuseCloseStable = useOptionalStableCallback(refuseClose),
    isSheetRef = React.useRef(isSheet);
  useIsomorphicLayoutEffect((): void => {
    isSheetRef.current = isSheet;
  }, [isSheet]);
  let refusesAmbientClose = React.useCallback(
      (closeDetails: OverlayEventDetails): boolean => {
        let reason = closeDetails.reason;
        return reason === undefined
          ? false
          : (coverHoldersRef.current.size > 0 ||
                Date.now() - lastCoverReleaseRef.current < SheetsPopupStackLimit) &&
              SheetsPopupStackOutsidePressFocusOutEscapeKeySet.has(
                reason,
              )
            ? true
            : isSheetRef.current &&
              reason === "outside-press" &&
              isSheetAnnouncementTarget(closeDetails.event);
      },
      [],
    ),
    pendingCloseRequestRef = React.useRef<OverlayEventDetails | null>(null),
    takeCloseRequest = React.useCallback((): OverlayEventDetails | null => {
      let current = pendingCloseRequestRef.current;
      pendingCloseRequestRef.current = null;
      return current?.isCanceled === true ? null : current;
    }, []),
    handleOpenChange = React.useCallback(
      (nextOpen: boolean, eventDetails: Details): void => {
        let closeRequest = eventDetails;
        if (!nextOpen && refusesAmbientClose(closeRequest)) {
          closeRequest.cancel?.();
          return;
        }
        if (
          !nextOpen &&
          isSheetRef.current &&
          refuseCloseStable?.(eventDetails, treeId) === true
        ) {
          closeRequest.cancel?.();
          return;
        }
        pendingCloseRequestRef.current = nextOpen ? null : closeRequest;
        nextOpen ||
          cdsWindow?.requestAnimationFrame((): void => {
            pendingCloseRequestRef.current === closeRequest && (pendingCloseRequestRef.current = null);
          });
        nextOpen && isTouchOverlay && preloadMobileSheets();
        onOpenChangeStable?.(nextOpen, eventDetails);
      },
      [onOpenChangeStable, refuseCloseStable, refusesAmbientClose, treeId, isTouchOverlay, cdsWindow],
    ),
    sheetState: SheetStateValue = React.useMemo(
      (): SheetStateValue => ({
        sheet: isSheet,
        pending: isPending,
        covered: isCovered,
        inert: isInert,
        depth: depth,
      }),
      [isSheet, isPending, isCovered, isInert, depth],
    ),
    parentFrameHeight = parentStack?.frameHeight,
    mergedFrame = React.useMemo((): SheetStackFrame => {
      let mergedHeight: number | undefined =
        sheetStack.frame.height !== undefined && parentFrameHeight !== undefined
          ? Math.max(sheetStack.frame.height, parentFrameHeight)
          : sheetStack.frame.height;
      return mergedHeight !== sheetStack.frame.height
        ? {
            ...sheetStack.frame,
            height: mergedHeight,
          }
        : sheetStack.frame;
    }, [sheetStack.frame, parentFrameHeight]),
    frameWithClose: SheetFrameContext = React.useMemo(
      (): SheetFrameContext => ({
        ...mergedFrame,
        refusesAmbientClose: refusesAmbientClose,
        takeCloseRequest: takeCloseRequest,
      }),
      [mergedFrame, refusesAmbientClose, takeCloseRequest],
    ),
    ownFrameHeight = sheetFrameHeight(
      mergedFrame as unknown as { detent?: "tall" | "default"; height: number },
      cdsWindow,
    ),
    stackValue: SheetStackState = React.useMemo(
      (): SheetStackState => ({
        depth: depth,
        frameHeight: ownFrameHeight,
        cover: registerCover,
      }),
      [depth, ownFrameHeight, registerCover],
    );
  return {
    sheet: isSheet,
    showing: sheetStack.showing,
    frame: frameWithClose,
    actionsRef: sheetStack.actionsRef,
    onOpenChange: handleOpenChange,
    onOpenChangeComplete: sheetStack.onOpenChangeComplete,
    modal: isSheet ? true : undefined,
    state: sheetState,
    stack: stackValue,
  };
}
function ResetSheetContext({ children }: React.PropsWithChildren): React.ReactElement {
  useUiLocale();
  return (
    <SheetStateContext.Provider
      value={SheetsPopupStackSheetPendingCoveredConfig}
    >
      <SheetStackContext.Provider value={null}>
        <SheetPopupBridgeContext.Provider value={null}>
          <SheetPopupContext.Provider value={null}>
            {children}
          </SheetPopupContext.Provider>
        </SheetPopupBridgeContext.Provider>
      </SheetStackContext.Provider>
    </SheetStateContext.Provider>
  );
}
function SheetPopupRender<Details extends OverlayEventDetails>(
  props: SheetPopupOptions<Details> & {
    children: (popup: SheetPopupResult<Details>) => React.ReactNode;
  },
): React.ReactElement {
  useUiLocale();
  let { children: value, ...popupOptions } = props,
    popup = useSheetPopup(popupOptions);
  return (
    <SheetPopupProvider value={popup}>{value(popup)}</SheetPopupProvider>
  );
}
function SheetPopupProvider<Details extends OverlayEventDetails>({
  value: popup,
  children,
}: {
  value: SheetPopupResult<Details>;
  children: React.ReactNode;
}): React.ReactElement {
  useUiLocale();
  return (
    <SheetStateContext.Provider value={popup.state}>
      <SheetPopupBridgeContext.Provider value={popup.stack.cover}>
        <SheetPopupContext.Provider value={popup.frame}>
          {children}
        </SheetPopupContext.Provider>
      </SheetPopupBridgeContext.Provider>
    </SheetStateContext.Provider>
  );
}
function useOverlayOpenState<Details extends OverlayEventDetails>(
  props: OverlayOpenProps<Details>,
): { open: boolean; onOpenChange: (open: boolean, details: Details) => void } {
  let [value, setUncontrolledOpen] = React.useState(
      props.defaultOpen ?? false,
    ),
    isOpen: boolean = props.open ?? value,
    onOpenChangeStable = useOptionalStableCallback(
      props.onOpenChange,
    );
  return {
    open: isOpen,
    onOpenChange: React.useCallback(
      (nextOpen: boolean, eventDetails: Details): void => {
        onOpenChangeStable?.(nextOpen, eventDetails);
        eventDetails.isCanceled || setUncontrolledOpen(nextOpen);
      },
      [onOpenChangeStable],
    ),
  };
}
function isInsideSheetPopup(): boolean {
  return React.useContext(SheetPopupContext) !== null;
}
function useSheetInteractionMode(): boolean {
  let value = useTouchOverlay(),
    isInsideSheet: boolean =
      React.useContext(SheetPopupContext) !== null;
  return value || isInsideSheet;
}
function useAvailableSheetParts(): MobileSheetParts | null {
  let value = useMobileSheetComponents(),
    sheetPopup = React.useContext(
      SheetPopupContext,
    ),
    isShowing: boolean = sheetPopup?.showing ?? false,
    isOpen: boolean = sheetPopup?.open ?? false,
    { sheet: isSheet } = useSheetState(),
    canUseParts: boolean = !isShowing || (isSheet && isOpen),
    [availableParts, setAvailableParts] = React.useState<MobileSheetParts | null>(
      (): MobileSheetParts | null => (value !== null && canUseParts ? value : null),
    );
  return availableParts === null && value !== null && canUseParts
    ? (setAvailableParts(value), value)
    : availableParts;
}
function prefersReducedMotion(): boolean {
  return typeof window === "undefined" || typeof document === "undefined"
    ? false
    : (typeof window.matchMedia == "function" &&
        window.matchMedia(reducedMotionMediaQuery)
          .matches) ||
        document.documentElement.getAttribute(
          reducedMotionAttribute,
        ) === "true";
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeSheetsPopupStack(): void {
  initializeMobileSheetLoader();
  initializeHooksLayoutEffect();
  initializeCdsRoot();
  initializeOverlaysAndroidCloseWatcher();
  initializeStableCallbackReact();
  initializeOverlaysImperativeHandle();
  initializeDomInert();
  initializeSheetsKeyboardViewport();
  initializeSheetsLayout();
  initializeSheetsPresentation();
  getInertPropsValue = getInertProps(true);
}
export {
  getInertPropsValue,
  initializeSheetsPopupStack,
  isInsideSheetPopup,
  isSheetAnnouncementTarget,
  jsxSheetsPopupStack,
  prefersReducedMotion,
  reactSheetsPopupStack,
  ResetSheetContext,
  sheetActivityListenersInstalled,
  SheetPopupBridgeContext,
  SheetPopupContext,
  SheetPopupProvider,
  SheetPopupRender,
  SheetsPopupStackAt,
  SheetsPopupStackConcealedConfig,
  SheetsPopupStackDelayMs,
  SheetsPopupStackHandler,
  SheetsPopupStackLabel,
  SheetsPopupStackLimit,
  SheetsPopupStackOutsidePressFocusOutEscapeKeySet,
  SheetsPopupStackSheetConcealedChromeConfig,
  SheetsPopupStackSheetPendingCoveredConfig,
  SheetsPopupStackSubscribers,
  SheetStackContext,
  SheetStateContext,
  useAvailableSheetParts,
  useIsSheet,
  useOverlayOpenState,
  useSheetInteractionMode,
  useSheetPopup,
  useSheetStack,
  useSheetState,
};
