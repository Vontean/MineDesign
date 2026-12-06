import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import type {
  DesignStyle,
  CollisionPadding,
  MenuPopupElementProps,
  MenuPopupProps,
  MobileSheetParts,
  OverlayEventDetails,
  PassiveOpenCell,
  PopupFocus,
  SheetRenderState,
  SheetStackState,
} from "../../contracts/ui";
import * as React from "react";
import * as jsxSheetsMenuPopup from "react/jsx-runtime";
import * as jsxForSheetPopupPresentation from "react/jsx-runtime";
import * as jsxForSheetPopupMotion from "react/jsx-runtime";
import { CollisionPaddingProvider, ComponentsIconContext, Icon, IconRenderer, initializeIconSizeMetrics, initializeIconContext } from "../components/icon";
import { sheetFrameHeight } from "../dom/inert";
import { initializeDomRefComposition, useEventRef } from "../dom/ref-composition";
import { initializeHooksLayoutEffect, useIsomorphicLayoutEffect } from "../hooks/layout-effect";
import { initializeStableCallbackReact, useOptionalStableCallback } from "../hooks/stable-callback";
import { initializeMenuConfiguration, MenuConfigurationContext, MenuItemContext, MenuRootContext, MenuSheetLabelsContext, PopupScrollArea, warnNestedMenuInitialFocus, warnNestedMenuLayerOffset } from "../menu/configuration";
import { initializeMenuItemStyles, initializeParentMenuContext, initializeMenuPopupElementComponent, menuItemVariants, MenuPopupElement, useMenuPopupFocus, usePopupEntryAnimation } from "../menu/item-styles";
import { initializeMenuPassiveOpenGate } from "../menu/passive-open-gate";
import { initializeMenuPopup, MenuPopupCss, PassiveOpenGate, usePassiveOpenCell } from "../menu/popup";
import { initializeOverlaysAndroidCloseWatcher, useAndroidCloseWatcher } from "../overlays/android-close-watcher";
import { initializeOverlaysLayers, LayerBaseContext, useLayer } from "../overlays/layers";
import { ClipPathInset00200vh0Value, initializePlatformReducedMotion, initializeSheetMotionClassNames, transparentBackdropClassName, sheetOverscrollFillClassName, bottomSheetPanelClassName, sheetDrillContentClassName, sheetBackdropClassName, sheetHeaderClassName } from "../platform/reduced-motion";
import { initializeRootFontSizeHooks, PopupSurface } from "../platform/root-font-size";
import { initializeSheetsChrome, initializeSheetDismissalReact, SheetHandle, SheetHeading, sheetMutationIsScrollOnly, sheetNaturalHeight, useCoveredSheetState, useSheetDismissal, useSheetTextFocus } from "./chrome";
import { ComfortableValue, getSheetFixedPosition, getSheetFrameStyle, initializeSheetsLayout, SheetsLayoutConstant, halfHeightFraction, halfHeightViewportCss, SheetsLayoutDisableAnchorTrackingCollisionAvoidanceConfig } from "./layout";
import { getInertPropsValue, initializeSheetsPopupStack, prefersReducedMotion, SheetPopupBridgeContext, SheetPopupContext, SheetStackContext, useIsSheet, useSheetState } from "./popup-stack";
import { CdsSheetPeelingAttribute, CdsSheetTreeClosingAttribute, coveredSheetAttribute, drilledSheetAttribute, initializeSheetsPresentation, sheetContainsTextInput, sheetNeedsScrolling, sheetScrollAttribute } from "./presentation";
import { initializeSheetsScrollArea } from "./scroll-area";
import { clearSheetTransition, initializeSheetsStyles, initializeLabelsProviderContext, useLabel } from "./styles";
import { cn, initializeClassNames } from "../theme/class-names";
import { getSizeAttribute, initializeCdsRoot, useCdsWindow, useOverlayRoot } from "../theme/root";
import { initializeThemeSurfaces, surfaceBackgroundTokens, virtualTriggerAnchor } from "../theme/surfaces";
import { initializeNpm__base_ui_react_jj, initializeNpm__base_ui_react_pge, initializeNpm__base_ui_react_wY, npm_Combobox_Yi, npm_Menu_La, npm_Popover_$f } from "../../dependencies";

const reactSheetsMenuPopup = React;
const reactForUseSheetSiblingsInert = React;
const reactForMenuSheetPopup = React;
const PointerEventsNoneValue: string = "pointer-events-none";
const SheetsMenuPopupLimit: number = 2;
const SheetsMenuPopupLabel: string = "(pointer: coarse), (hover: none)";
const narrowViewportQuery: string = "(width < 40rem)";
const SheetsMenuPopupMediaQuery: string = "(pointer: coarse)";
const electronUserAgentToken: string = " Electron/";
const SheetsMenuPopupSCRIPTSTYLELINKSet: Set<string> = new Set([
  "SCRIPT",
  "STYLE",
  "LINK",
  "TEMPLATE",
  "NOSCRIPT",
]);
const liveRegionSelector: string =
  '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"], [data-cds="Toast"]';
const SheetsMenuPopupElementCache: WeakMap<Element, number> = new WeakMap();
const inertSiblingsBySheet: WeakMap<Element, Set<object>> = new WeakMap();
function browserWindow(windowOverride?: Window): Window | undefined {
  return windowOverride ?? (typeof window === "undefined" ? undefined : window);
}
function windowMatchesMedia(mediaQuery: string, windowOverride?: Window): boolean {
  let targetWindow = browserWindow(windowOverride);
  return (
    typeof targetWindow?.matchMedia == "function" && targetWindow.matchMedia(mediaQuery).matches
  );
}
function usesCoarsePointer(windowOverride?: Window): boolean {
  return windowMatchesMedia(SheetsMenuPopupLabel, windowOverride);
}
function shouldSkipSheetAnimation(windowOverride?: Window): boolean {
  let targetWindow = browserWindow(windowOverride);
  return targetWindow?.navigator?.userAgent?.includes(electronUserAgentToken)
    ? true
    : !(
        windowMatchesMedia(SheetsMenuPopupMediaQuery, targetWindow) &&
        (targetWindow?.navigator?.maxTouchPoints ?? 0) > 0
      );
}
function subscribeSheetMedia(onChange: () => void, windowOverride?: Window): () => void {
  let targetWindow = browserWindow(windowOverride);
  if (typeof targetWindow?.matchMedia != "function") return (): void => {};
  let mediaQueryLists = [
    SheetsMenuPopupLabel,
    narrowViewportQuery,
    SheetsMenuPopupMediaQuery,
  ].map((query: string) => targetWindow.matchMedia(query));
  for (let mediaQueryList of mediaQueryLists)
    mediaQueryList.addEventListener("change", onChange);
  return (): void => {
    for (let mediaQueryList of mediaQueryLists)
      mediaQueryList.removeEventListener("change", onChange);
  };
}
function makeSheetSiblingsInert(element: Element): () => void {
  let items: Element[] = [],
    markInert = (target: Element): void => {
      let refCount = SheetsMenuPopupElementCache.get(target) ?? 0;
      if (refCount === 0) {
        if (target.hasAttribute("inert")) return;
        target.setAttribute("inert", "");
        target.setAttribute("data-cds-sheet-inert", "");
      }
      SheetsMenuPopupElementCache.set(target, refCount + 1);
      items.push(target);
    },
    markSiblingInert = (sibling: Element): void => {
      if (
        !(
          SheetsMenuPopupSCRIPTSTYLELINKSet.has(sibling.tagName) ||
          sibling.matches(liveRegionSelector)
        )
      ) {
        if (sibling.querySelector(liveRegionSelector) === null) {
          markInert(sibling);
          return;
        }
        for (let child of Array.from(sibling.children))
          markSiblingInert(child);
      }
    },
    currentElement: Element | null = element,
    body = element.ownerDocument.body;
  for (; currentElement !== null && currentElement !== body && currentElement.parentElement !== null; ) {
    let parentElement: Element = currentElement.parentElement,
      currentChild: Element = currentElement;
    for (let sibling of Array.from(parentElement.children))
      sibling !== currentChild && markSiblingInert(sibling);
    currentElement = parentElement;
  }
  return (): void => {
    for (let inertElement of items) {
      let remainingCount =
        (SheetsMenuPopupElementCache.get(inertElement) ?? 1) - 1;
      remainingCount <= 0
        ? (SheetsMenuPopupElementCache.delete(inertElement),
          inertElement.hasAttribute("data-cds-sheet-inert") &&
            (inertElement.removeAttribute("inert"),
            inertElement.removeAttribute("data-cds-sheet-inert")))
        : SheetsMenuPopupElementCache.set(inertElement, remainingCount);
    }
  };
}
function useSheetSiblingsInert({
  node,
  open,
  liftOnClose,
}: {
  node: HTMLElement | null;
  open: boolean;
  liftOnClose: () => "now" | "after-paint";
}): () => void {
  let cdsWindow = useCdsWindow(),
    getLiftDelay = useOptionalStableCallback(liftOnClose),
    restoreInertRef = React.useRef<(() => void) | null>(null),
    deferredRemovalRef = React.useRef<(() => void) | null>(null);
  useIsomorphicLayoutEffect((): (() => void) | void => {
    if (!open || node === null || cdsWindow === undefined) return;
    let animationFrameId = cdsWindow.requestAnimationFrame((): void => {
      if (restoreInertRef.current === null) {
        let portalAncestor = sheetPortalAncestor(node);
        portalAncestor !== null && (restoreInertRef.current = makeSheetSiblingsInert(portalAncestor));
      }
    });
    return (): void => {
      cdsWindow.cancelAnimationFrame(animationFrameId);
      let current = restoreInertRef.current;
      restoreInertRef.current = null;
      if (current === null) return;
      if ((getLiftDelay?.() ?? "now") === "now" || !canAnimateSheetUnmount(cdsWindow)) {
        current();
        return;
      }
      let deferredRemoval = deferSheetInertRemoval(
        cdsWindow,
        current,
        (): void => {
          deferredRemovalRef.current === deferredRemoval && (deferredRemovalRef.current = null);
        },
      );
      deferredRemovalRef.current = deferredRemoval;
    };
  }, [node, open, cdsWindow, getLiftDelay]);
  return React.useCallback(
    (): void => deferredRemovalRef.current?.(),
    [],
  );
}
function canAnimateSheetUnmount(targetWindow?: Window): boolean {
  return (
    !!targetWindow &&
    !shouldSkipSheetAnimation(targetWindow) &&
    !prefersReducedMotion() &&
    targetWindow.document.visibilityState !== "hidden"
  );
}
function deferSheetInertRemoval(
  targetWindow: Window,
  restoreInert: () => void,
  onDone: () => void,
): () => void {
  let ownerDocument = targetWindow.document,
    isFinished = false,
    finishRemoval = (): void => {
      isFinished ||
        ((isFinished = true),
        targetWindow.cancelAnimationFrame(animationFrameId),
        targetWindow.removeEventListener("pointerdown", finishRemoval, true),
        targetWindow.removeEventListener("keydown", finishRemoval, true),
        targetWindow.removeEventListener("pagehide", finishRemoval),
        ownerDocument.removeEventListener("visibilitychange", handleVisibilityChange),
        restoreInert(),
        onDone());
    },
    handleVisibilityChange = (): void => {
      ownerDocument.visibilityState === "hidden" && finishRemoval();
    },
    animationFrameId = targetWindow.requestAnimationFrame((): void => {
      animationFrameId = targetWindow.requestAnimationFrame(finishRemoval);
    });
  targetWindow.addEventListener("pointerdown", finishRemoval, true);
  targetWindow.addEventListener("keydown", finishRemoval, true);
  targetWindow.addEventListener("pagehide", finishRemoval);
  ownerDocument.addEventListener("visibilitychange", handleVisibilityChange);
  return finishRemoval;
}
function sheetPortalAncestor(element: Element): Element | null {
  let body = element.ownerDocument.body,
    currentElement: Element | null = element,
    lastElement: Element | null = null;
  for (; currentElement !== null && currentElement !== body; ) {
    if (
      currentElement.hasAttribute("data-base-ui-portal") ||
      currentElement.hasAttribute("data-cds-portal")
    )
      return currentElement;
    lastElement = currentElement;
    currentElement = currentElement.parentElement;
  }
  return lastElement;
}
function preventSheetTab(event: React.KeyboardEvent): void {
  event.key === "Tab" && (event.preventDefault(), event.stopPropagation());
}
function hideCoveredSheet(sheetElement: Element, owner: object): void {
  let entry = inertSiblingsBySheet.get(sheetElement);
  entry === undefined &&
    ((entry = new Set()), inertSiblingsBySheet.set(sheetElement, entry));
  entry.add(owner);
  sheetElement.setAttribute("aria-hidden", "true");
  sheetElement.setAttribute(drilledSheetAttribute, "");
}
function restoreCoveredSheet(sheetElement: Element, owner: object): void {
  let entry = inertSiblingsBySheet.get(sheetElement);
  entry?.delete(owner);
  (entry === undefined || entry.size === 0) &&
    (sheetElement.removeAttribute("aria-hidden"),
    sheetElement.removeAttribute(drilledSheetAttribute));
}
function sheetCloseInertDelay(closeRequest: OverlayEventDetails | null): "now" | "after-paint" {
  if (closeRequest?.reason === "outside-press") return "after-paint";
  let closeEvent = closeRequest?.event;
  if (
    closeRequest?.reason !== "item-press" ||
    closeEvent === undefined ||
    !("detail" in closeEvent) ||
    closeEvent.detail === 0
  )
    return "now";
  let target = closeEvent.target;
  return (target !== null && "closest" in target
    ? (target as Element).closest('[role^="menuitem"]')
    : null
  )?.hasAttribute("data-cds-focuses-nothing") === true
    ? "after-paint"
    : "now";
}
function SheetBackButton({ nested }: { nested: boolean }): React.ReactElement {
  useUiLocale();
  let menuRoot = React.useContext(
      MenuRootContext,
    ),
    { label: itemLabel } = React.useContext(
      MenuItemContext,
    ),
    sheetLabels = React.useContext(
      MenuSheetLabelsContext,
    ),
    defaultBackLabel = useLabel("back", "Back"),
    backLabel = sheetLabels.backLabel ?? defaultBackLabel;
  return (
    <SheetHeading
      title={nested ? (itemLabel) : (sheetLabels.sheetTitle)}
      leading={
        nested ? (
          <npm_Menu_La.Item
            closeOnClick={false}
            onClick={(): void => menuRoot?.close()}
            aria-label={backLabel}
            label={backLabel}
            className={cn(
              menuItemVariants({
                variant: "default",
              }),
              "min-h-control w-auto",
            )}
          >
            <Icon
              name={"ArrowLeft"}
              size={"md"}
              className={"shrink-0 rtl:-scale-x-100"}
            />
          </npm_Menu_La.Item>
        ) : undefined
      }
    />
  );
}
function SheetCloseButton(): React.ReactElement {
  useUiLocale();
  let sheetContext = React.useContext(
      SheetPopupContext,
    ),
    defaultCloseLabel = useLabel("close", "Close"),
    closeLabel =
      React.useContext(MenuSheetLabelsContext)
        .closeLabel ?? defaultCloseLabel;
  return (
    <npm_Menu_La.Item
      closeOnClick={false}
      onClick={(): void => sheetContext?.dismiss()}
      aria-label={closeLabel}
      label={closeLabel}
      data-cds-sheet-control={""}
      className={
        "group/sheet-close cds-reset block w-full rounded outline-none select-none focus-visible:outline-hidden [&:not(:focus-visible):not([data-highlighted]):not([data-cds-sheet-control-held])]:sr-only"
      }
    >
      <span
        className={cn(
          menuItemVariants({
            variant: "default",
          }),
          "group-data-[highlighted]/sheet-close:bg-fill-ghost-hover",
        )}
      >
        <IconRenderer icon={"X"} />
        <span className={"min-w-0 flex-1 truncate"}>{closeLabel}</span>
      </span>
    </npm_Menu_La.Item>
  );
}
function MobileSheetsPopoverSheetBackdrop({
  sheetPopup,
}: {
  sheetPopup: SheetRenderState;
}): React.ReactElement {
  useUiLocale();
  return (
    <npm_Popover_$f.Backdrop
      data-presentation={"sheet"}
      data-sheet-scrim={sheetPopup.frame?.dismiss && "treeId" in sheetPopup.frame ? (sheetPopup.frame as { treeId?: string }).treeId : undefined}
      className={
        (sheetPopup.state?.depth ?? 0) > 0
          ? transparentBackdropClassName
          : sheetBackdropClassName
      }
    />
  );
}
function MobileSheetsPopoverSheetContent({
  sheetPopup,
  className,
  bodyRef,
  bodyClassName,
  closeLabel,
  children,
}: {
  sheetPopup: SheetRenderState;
  className?: string;
  bodyRef: React.Ref<HTMLDivElement>;
  bodyClassName?: string;
  closeLabel?: string;
  children?: React.ReactNode;
}): React.ReactElement {
  useUiLocale();
  let { chrome: value } = sheetPopup;
  return (
    <SheetStackContext.Provider value={sheetPopup.stack as unknown as SheetStackState | null}>
      {value && <value.Handle />}
      {value && (
        <value.Body
          className={cn(
            className,
            "h-auto max-h-none min-h-0 w-full min-w-0 max-w-none flex-auto",
          )}
        >
          <div
            ref={bodyRef}
            tabIndex={-1}
            data-cds-popover-body={""}
            {...{
              [sheetScrollAttribute]: "",
            }}
            className={bodyClassName}
          >
            {children}
          </div>
          {React.createElement(value.DismissButton as React.ElementType, {
            as: npm_Popover_$f.Close,
            label: closeLabel,
          })}
        </value.Body>
      )}
    </SheetStackContext.Provider>
  );
}
function MobileSheetsComboboxSheetBackdrop({
  sheetPopup,
}: {
  sheetPopup: SheetRenderState;
}): React.ReactElement {
  useUiLocale();
  return (
    <npm_Combobox_Yi.Backdrop
      data-presentation={"sheet"}
      data-sheet-scrim={sheetPopup.frame?.dismiss && "treeId" in sheetPopup.frame ? (sheetPopup.frame as { treeId?: string }).treeId : undefined}
      className={
        (sheetPopup.state?.depth ?? 0) > 0
          ? transparentBackdropClassName
          : sheetBackdropClassName
      }
    />
  );
}
const MenuSheetPopup = React.forwardRef<HTMLDivElement, MenuPopupProps>(function (
  {
    side,
    align = "start",
    sideOffset,
    collisionPadding,
    collisionAvoidance,
    anchor,
    container,
    className,
    children,
    header,
    footer,
    maxVisibleItems,
    layerOffset,
    stableWhileOpen = false,
    "data-cds": dataCds = "Menu",
    style,
    initialFocus,
    ...props
  }: MenuPopupProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
): React.ReactElement {
  "use no memo";

  let overlayRoot = useOverlayRoot(),
    menuRoot = React.useContext(
      MenuRootContext,
    ),
    isContextMenu =
      React.useContext(
        MenuConfigurationContext,
      ) && menuRoot === null,
    isSheet = useIsSheet(),
    isNestedSheet = isSheet && menuRoot !== null,
    iconContext = React.useContext(
      ComponentsIconContext,
    ),
    effectiveCollisionPadding =
      collisionPadding ??
      (iconContext as { collisionPadding?: CollisionPadding } | null)?.collisionPadding,
    effectiveAnchor = React.useMemo(
      (): MenuPopupProps["anchor"] =>
        anchor !== undefined || !menuRoot
          ? anchor
          : virtualTriggerAnchor(menuRoot),
      [anchor, menuRoot],
    ),
    effectiveSideOffset =
      sideOffset ??
      (isContextMenu ? undefined : menuRoot && anchor === undefined ? 2 : 6),
    entryAnimation = usePopupEntryAnimation({
      enabled: stableWhileOpen && !isSheet && !isContextMenu,
      side: side,
      align: align,
    }),
    sheetFrame = React.useContext(
      SheetPopupContext,
    ),
    menuItem = React.useContext(
      MenuItemContext,
    ),
    sheetElementRef = React.useRef<HTMLElement | null>(null),
    coveredSheetRef = React.useRef<Element | null>(null),
    restoreCoveredParent = React.useCallback((): void => {
      let coveredSheet = coveredSheetRef.current;
      coveredSheet !== null &&
        (restoreCoveredSheet(coveredSheet, coveredSheetRef),
        (coveredSheetRef.current = null));
    }, []),
    hideParentSheet = React.useCallback(
      (element: HTMLElement): void => {
        if (menuRoot === null) return;
        let parentSheet: Element | null =
          sheetFrame !== null
            ? (menuRoot.triggerRef.current?.closest(
                `[data-sheet-tree="${CSS.escape(sheetFrame.treeId)}"][data-presentation="sheet"]`,
              ) ?? null)
            : null;
        parentSheet !== null &&
          coveredSheetRef.current !== parentSheet &&
          (restoreCoveredParent(),
          hideCoveredSheet(parentSheet, coveredSheetRef),
          (coveredSheetRef.current = parentSheet));
        element.contains(element.ownerDocument.activeElement) ||
          element.focus({
            preventScroll: true,
          });
      },
      [menuRoot, restoreCoveredParent, sheetFrame],
    ),
    [hasTextInput, setHasTextInput] = React.useState(
      false,
    ),
    hasTextInputRef = React.useRef(false),
    updateHasTextInput = React.useCallback(
      (hasInput: boolean): void => {
        hasTextInputRef.current = hasInput;
        setHasTextInput(hasInput);
      },
      [],
    ),
    [inertSheetNode, setInertSheetNode] = React.useState<HTMLElement | null>(
      null,
    ),
    takeCloseRequest = sheetFrame?.takeCloseRequest,
    getCloseInertDelay = React.useCallback(
      (): "now" | "after-paint" => sheetCloseInertDelay(takeCloseRequest?.() ?? null),
      [takeCloseRequest],
    ),
    restoreSiblingsInert = useSheetSiblingsInert({
      node: inertSheetNode,
      open: isSheet && !isNestedSheet && (sheetFrame?.open ?? false),
      liftOnClose: getCloseInertDelay,
    }),
    sheetState = useSheetState(),
    parentStack = React.useContext(
      SheetStackContext,
    ),
    bridgeCover = React.useContext(
      SheetPopupBridgeContext,
    ),
    [sheetElement, setSheetElement] = React.useState<HTMLElement | null>(
      null,
    ),
    setPopupElement = React.useCallback(
      (element: HTMLElement | null): void => {
        sheetElementRef.current = isSheet ? element : null;
        setSheetElement(isSheet ? element : null);
        setInertSheetNode(isSheet && !isNestedSheet ? element : null);
        if (element === null) {
          restoreSiblingsInert();
          restoreCoveredParent();
          updateHasTextInput(false);
          return;
        }
        if (!isSheet) {
          updateHasTextInput(false);
          return;
        }
        if (!isNestedSheet) {
          let containsTextInput = sheetContainsTextInput(
            element,
          );
          containsTextInput &&
            ((element.style.minHeight = halfHeightViewportCss),
            (element.style.maxHeight = halfHeightViewportCss));
          updateHasTextInput(containsTextInput);
          sheetFrame?.pinHeight(
            element.getBoundingClientRect().height,
            sheetNeedsScrolling(element),
          );
          return;
        }
        hideParentSheet(element);
        element.style.transition = "none";
        element.style.translate =
          element.ownerDocument.defaultView?.getComputedStyle(element)
            .direction === "rtl"
            ? "-100% 0"
            : "100% 0";
        element.getBoundingClientRect();
        element.style.transition = "";
        element.style.translate = "";
      },
      [isSheet, isNestedSheet, sheetFrame, restoreCoveredParent, hideParentSheet, updateHasTextInput, restoreSiblingsInert],
    );
  useSheetTextFocus(sheetElement, sheetFrame);
  useCoveredSheetState(sheetElement);
  useSheetDismissal(sheetElement, sheetFrame, sheetState.covered);
  let isCovered = isSheet && sheetState.covered,
    isInert = isSheet && sheetState.inert;
  useAndroidCloseWatcher(
    isSheet && (isNestedSheet ? menuItem.open : (sheetFrame?.open ?? false)),
    isNestedSheet ? menuRoot?.close : sheetFrame?.dismiss,
  );
  let wasNestedOpenRef = React.useRef(false),
    isSheetOpen = sheetFrame?.open ?? false;
  useIsomorphicLayoutEffect((): void => {
    let current = sheetElementRef.current,
      isNestedOpen = isNestedSheet && menuItem.open && current !== null,
      wasNestedOpen = wasNestedOpenRef.current;
    wasNestedOpenRef.current = isNestedOpen;
    isNestedOpen && !wasNestedOpen
      ? hideParentSheet(current as HTMLElement)
      : !isNestedOpen && isSheetOpen && restoreCoveredParent();
  }, [isNestedSheet, menuItem.open, isSheetOpen, hideParentSheet, restoreCoveredParent]);
  let prevNestedOpenRef = React.useRef(false),
    [isPeeling, setIsPeeling] = React.useState(
      false,
    );
  useIsomorphicLayoutEffect((): void => {
    let isNestedOpen = isNestedSheet && menuItem.open,
      current = prevNestedOpenRef.current;
    prevNestedOpenRef.current = isNestedOpen;
    isNestedOpen !== current && setIsPeeling(!isNestedOpen && isSheetOpen);
  }, [isNestedSheet, menuItem.open, isSheetOpen]);
  useIsomorphicLayoutEffect((): void => {
    let current = sheetElementRef.current;
    isNestedSheet &&
      menuItem.open &&
      current !== null &&
      clearSheetTransition(current);
  }, [isNestedSheet, menuItem.open]);
  let pushLevelHeight = sheetFrame?.pushLevelHeight,
    drag = sheetFrame?.drag;
  React.useEffect((): (() => void) | void => {
    if (
      !isNestedSheet ||
      !menuItem.open ||
      sheetElement === null ||
      pushLevelHeight === undefined
    )
      return;
    let defaultView = sheetElement.ownerDocument.defaultView,
      levelHeightHandle: { set(height?: number, grows?: boolean): void; release(): void } | undefined,
      isGrowing = false,
      measureLevel = (): void => {
        let viewportHeight = defaultView?.innerHeight ?? 1 / 0,
          maxHeight = viewportHeight * SheetsLayoutConstant,
          containsTextInput = sheetContainsTextInput(
            sheetElement,
          ),
          naturalHeight = sheetNaturalHeight(sheetElement);
        isGrowing = naturalHeight > maxHeight;
        let levelHeight = containsTextInput
            ? viewportHeight * halfHeightFraction
            : Math.min(naturalHeight, maxHeight),
          grows = containsTextInput || isGrowing;
        levelHeightHandle === undefined
          ? (levelHeightHandle = pushLevelHeight(levelHeight, grows) as unknown as { set(height?: number, grows?: boolean): void; release(): void })
          : levelHeightHandle.set(levelHeight, grows);
      },
      measureWhenIdle = (): void => {
        animationFrameId = undefined;
        if (drag !== undefined && drag.get() !== null) {
          animationFrameId = defaultView?.requestAnimationFrame(measureWhenIdle);
          return;
        }
        measureLevel();
      },
      animationFrameId: number | undefined = defaultView?.requestAnimationFrame(measureWhenIdle),
      mutationObserver: MutationObserver | null =
        defaultView !== null && defaultView !== undefined &&
        typeof defaultView.MutationObserver !== "undefined"
          ? new defaultView.MutationObserver(
              (mutations: MutationRecord[]): void => {
                if (
                  animationFrameId !== undefined ||
                  levelHeightHandle === undefined ||
                  sheetMutationIsScrollOnly(mutations, isGrowing)
                )
                  return;
                let retryMeasure = (): void => {
                  animationFrameId = undefined;
                  if (drag !== undefined && drag.get() !== null) {
                    animationFrameId =
                      defaultView.requestAnimationFrame(retryMeasure);
                    return;
                  }
                  measureLevel();
                };
                animationFrameId = defaultView.requestAnimationFrame(retryMeasure);
              },
            )
          : null;
    mutationObserver?.observe(sheetElement, {
      childList: true,
      subtree: true,
    });
    return (): void => {
      mutationObserver?.disconnect();
      animationFrameId !== undefined &&
        defaultView?.cancelAnimationFrame(animationFrameId);
      levelHeightHandle?.release();
    };
  }, [isNestedSheet, menuItem.open, sheetElement, pushLevelHeight, drag]);
  let repinHeight = sheetFrame?.repinHeight,
    isFrameOpen = sheetFrame?.open ?? false;
  React.useEffect((): (() => void) | void => {
    if (
      !isSheet ||
      isNestedSheet ||
      !isFrameOpen ||
      sheetElement === null ||
      repinHeight === undefined
    )
      return;
    let defaultView = sheetElement.ownerDocument.defaultView;
    if (
      defaultView === null ||
      defaultView === undefined ||
      typeof defaultView.MutationObserver === "undefined"
    )
      return;
    let animationFrameId = 0,
      isGrowing = false,
      mutationObserver = new defaultView.MutationObserver(
        (mutations: MutationRecord[]): void => {
          if (
            animationFrameId !== 0 ||
            sheetMutationIsScrollOnly(mutations, isGrowing)
          )
            return;
          let repinMeasure = (): void => {
            animationFrameId = 0;
            if (drag !== undefined && drag.get() !== null) {
              animationFrameId = defaultView.requestAnimationFrame(repinMeasure);
              return;
            }
            if (sheetContainsTextInput(sheetElement)) {
              hasTextInputRef.current ||
                (updateHasTextInput(true),
                repinHeight(
                  defaultView.innerHeight *
                    halfHeightFraction,
                  true,
                ));
              return;
            }
            let maxHeight =
                defaultView.innerHeight * SheetsLayoutConstant,
              naturalHeight = sheetNaturalHeight(
                sheetElement,
              );
            isGrowing = naturalHeight > maxHeight;
            repinHeight(Math.min(naturalHeight, maxHeight), isGrowing);
          };
          animationFrameId = defaultView.requestAnimationFrame(repinMeasure);
        },
      );
    mutationObserver.observe(sheetElement, {
      childList: true,
      subtree: true,
    });
    return (): void => {
      mutationObserver.disconnect();
      animationFrameId !== 0 && defaultView.cancelAnimationFrame(animationFrameId);
    };
  }, [isSheet, isNestedSheet, isFrameOpen, sheetElement, repinHeight, drag, updateHasTextInput]);
  let frameHeight = sheetFrame?.height,
    pinHeight = sheetFrame?.pinHeight;
  useIsomorphicLayoutEffect((): void => {
    let current = sheetElementRef.current;
    !isSheet ||
      isNestedSheet ||
      frameHeight !== undefined ||
      current === null ||
      (clearSheetTransition(current),
      pinHeight?.(
        current.getBoundingClientRect().height,
        sheetNeedsScrolling(current),
      ));
  }, [isSheet, isNestedSheet, frameHeight, pinHeight]);
  let popupFocusRef = useMenuPopupFocus(
      menuRoot?.triggerRef,
      props.finalFocus,
    ),
    isAnchoredWithoutFinalFocus = isContextMenu
      ? props.finalFocus === undefined || props.finalFocus === null
      : anchor != null &&
        menuRoot === null &&
        props.finalFocus === undefined,
    passiveOpenCells = usePassiveOpenCell(menuRoot === null);
  passiveOpenCells.root?.declareFocusProps(initialFocus, props.finalFocus);
  menuRoot !== null &&
    initialFocus !== undefined &&
    warnNestedMenuInitialFocus();
  let state = {
      ...props,
      onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>): void => {
        props.onKeyDown?.(event as never);
        preventSheetTab(event);
      },
    },
    popupRef = useEventRef<HTMLDivElement>(
      (popupElement): void => {
        entryAnimation.popupRef(popupElement);
        setPopupElement(popupElement);
        popupFocusRef(popupElement);
        passiveOpenCells.root?.registerPopup(popupElement);
      },
      forwardedRef,
    ),
    sheetStyle: DesignStyle | undefined = isSheet
      ? getSheetFrameStyle(sheetFrame, {
          floor: hasTextInput ? "half" : "content",
          parentFrameHeight: isNestedSheet ? undefined : parentStack?.frameHeight,
        })
      : entryAnimation.held !== null
        ? {
            pointerEvents: "auto",
          }
        : undefined,
    mergedStyle: MenuPopupProps["style"] =
      sheetStyle === undefined
        ? style
        : typeof style == "function"
          ? (popupState): React.CSSProperties | undefined => ({
              ...style(popupState),
              ...sheetStyle,
            })
          : {
              ...(style as React.CSSProperties | undefined),
              ...sheetStyle,
            };
  menuRoot !== null &&
    layerOffset !== undefined &&
    warnNestedMenuLayerOffset();
  let layer = useLayer(
      isContextMenu ? "contextmenu" : "menu",
      menuRoot === null ? layerOffset : undefined,
    ),
    cdsWindow = useCdsWindow(),
    frameHeightPx = sheetFrameHeight(
      sheetFrame as unknown as { detent?: "tall" | "default"; height: number } | null,
      cdsWindow,
    ),
    stack: SheetStackState | null = React.useMemo(
      (): SheetStackState | null =>
        isSheet && bridgeCover !== null
          ? {
              depth: sheetState.depth,
              frameHeight: frameHeightPx,
              cover: bridgeCover,
            }
          : null,
      [isSheet, bridgeCover, sheetState.depth, frameHeightPx],
    );
  return (
    <npm_Menu_La.Portal container={container ?? overlayRoot}>
      <PopupSurface
        {...layer.portalProps}
        surface={surfaceBackgroundTokens.popover}
        density={isSheet ? ComfortableValue : undefined}
        companionModalCatcher={!isSheet}
        closeOnActivityHide={true}
      >
        {isSheet && !isNestedSheet && (<npm_Menu_La.Backdrop
            data-presentation={"sheet"}
            data-sheet-scrim={sheetFrame?.treeId}
            className={
              sheetState.depth > 0
                ? "draggable-none fixed inset-0 bg-transparent"
                : sheetBackdropClassName
            }
          />)}
        <CollisionPaddingProvider
          override={effectiveCollisionPadding}
          container={container ?? overlayRoot}
          provideInherit={true}
        >
          {(resolvedCollisionPadding: CollisionPadding): React.ReactElement => (
            <LayerBaseContext.Provider value={layer.base}>
              <npm_Menu_La.Positioner
                ref={entryAnimation.positionerRef}
                data-sheet-tree={isSheet ? sheetFrame?.treeId : undefined}
                style={
                  isSheet
                    ? {
                        ...layer.style,
                        ...getSheetFixedPosition(sheetFrame),
                      }
                    : entryAnimation.held !== null
                      ? {
                          ...layer.style,
                          ...entryAnimation.held.positionerStyle,
                        }
                      : layer.style
                }
                side={entryAnimation.side as React.ComponentProps<typeof npm_Menu_La.Positioner>["side"]}
                align={entryAnimation.align as React.ComponentProps<typeof npm_Menu_La.Positioner>["align"]}
                sideOffset={effectiveSideOffset}
                collisionPadding={resolvedCollisionPadding}
                collisionAvoidance={collisionAvoidance}
                anchor={effectiveAnchor}
                {...(isSheet
                  ? SheetsLayoutDisableAnchorTrackingCollisionAvoidanceConfig
                  : {})}
                className={
                  isSheet
                    ? isNestedSheet
                      ? ClipPathInset00200vh0Value
                      : sheetState.depth === 0
                        ? sheetOverscrollFillClassName
                        : undefined
                    : entryAnimation.held?.positionerClassName
                }
              >
                <PassiveOpenGate
                  cell={isSheet ? null : passiveOpenCells.cell}
                  nested={menuRoot !== null}
                >
                  {(applyPassiveProps): React.ReactNode => (
                    <MenuPopupElement
                      anchoredWithoutFinalFocus={isAnchoredWithoutFinalFocus}
                      cursorAnchored={isContextMenu}
                      data-cds={dataCds}
                      data-presentation={isSheet ? "sheet" : undefined}
                      data-sheet-tree={
                        isSheet ? sheetFrame?.treeId : undefined
                      }
                      data-cds-sheet-depth={
                        isSheet ? String(sheetState.depth) : undefined
                      }
                      {...(isCovered
                        ? {
                            [coveredSheetAttribute]: "",
                          }
                        : {})}
                      {...(isInert ? (getInertPropsValue as { inert?: boolean }) : {})}
                      {...(isNestedSheet && sheetFrame !== null && !sheetFrame.open
                        ? {
                            [CdsSheetTreeClosingAttribute]: "",
                          }
                        : {})}
                      {...(isNestedSheet && isPeeling && !menuItem.open
                        ? {
                            [CdsSheetPeelingAttribute]: "",
                          }
                        : {})}
                      {...(isSheet
                        ? getSizeAttribute("lg")
                        : {})}
                      ref={popupRef}
                      {...(applyPassiveProps(isSheet ? state : props) as unknown as MenuPopupElementProps)}
                      style={mergedStyle}
                      className={cn(
                        MenuPopupCss,
                        isSheet && bottomSheetPanelClassName,
                        isSheet &&
                          (isNestedSheet
                            ? "bg-transparent shadow-none [&[data-ending-style]:not([data-cds-sheet-tree-closing])]:translate-x-full rtl:[&[data-ending-style]:not([data-cds-sheet-tree-closing])]:-translate-x-full [&[data-ending-style][data-cds-sheet-peeling]]:translate-x-full rtl:[&[data-ending-style][data-cds-sheet-peeling]]:-translate-x-full [&[data-ending-style][data-cds-sheet-tree-closing]]:translate-y-[calc(100%+1.5rem)]"
                            : "data-[starting-style]:translate-y-[calc(100%+1.5rem)] data-[ending-style]:translate-y-[calc(100%+1.5rem)]"),
                        isSheet &&
                          "origin-top [&[data-cds-sheet-covered]:not([data-starting-style]):not([data-ending-style])]:-translate-y-3 data-[cds-sheet-covered]:scale-[0.94] after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:bg-backdrop after:opacity-0 after:transition-opacity after:duration-sheet motion-reduce:after:transition-none data-[cds-sheet-covered]:after:opacity-100",
                        className,
                      )}
                    >
                      {isSheet ? (<SheetStackContext.Provider
                          value={stack}
                        >
                          <SheetHandle drawPill={!isNestedSheet} />
                          <div
                            className={
                              sheetDrillContentClassName
                            }
                          >
                            <PopupScrollArea
                              header={header}
                              headerClassName={
                                sheetHeaderClassName
                              }
                              footer={footer}
                              fill={true}
                            >
                              {children}
                              {!isNestedSheet && (<SheetCloseButton />)}
                            </PopupScrollArea>
                            <SheetBackButton nested={isNestedSheet} />
                          </div>
                        </SheetStackContext.Provider>) : (<PopupScrollArea
                          header={header}
                          footer={footer}
                          maxVisibleItems={maxVisibleItems}
                        >
                          {children}
                        </PopupScrollArea>)}
                    </MenuPopupElement>
                  )}
                </PassiveOpenGate>
              </npm_Menu_La.Positioner>
            </LayerBaseContext.Provider>
          )}
        </CollisionPaddingProvider>
      </PopupSurface>
    </npm_Menu_La.Portal>
  );
});
MenuSheetPopup.displayName = "MenuSheetPopup";
/** 保留给调用方在各自初始化阶段调用。 */
function initializeSheetsMenuPopup(): void {}
/** 保留给调用方在各自初始化阶段调用；这里已无初始化工作。 */
function initializeSheetMediaQueries(): void {}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeSheetSiblingsInert(): void {
  initializeHooksLayoutEffect();
  initializeCdsRoot();
  initializeSheetMediaQueries();
  initializeStableCallbackReact();
  initializePlatformReducedMotion();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeMenuSheetPopupComponent(): void {
  initializeHooksLayoutEffect();
  initializeClassNames();
  initializeLabelsProviderContext();
  initializeCdsRoot();
  initializeOverlaysLayers();
  initializeOverlaysAndroidCloseWatcher();
  initializeDomRefComposition();
  initializeRootFontSizeHooks();
  initializeIconSizeMetrics();
  initializeIconContext();
  initializeThemeSurfaces();
  initializeSheetsLayout();
  initializeSheetsPresentation();
  initializeSheetsPopupStack();
  initializeSheetMotionClassNames();
  initializeMenuConfiguration();
  initializeSheetsScrollArea();
  initializeMenuPopup();
  initializeMenuPassiveOpenGate();
  initializeMenuItemStyles();
  initializeParentMenuContext();
  initializeMenuPopupElementComponent();
  initializeSheetsMenuPopup();
  initializeSheetsStyles();
  initializeSheetsChrome();
  initializeSheetDismissalReact();
  initializeSheetSiblingsInert();
  initializeNpm__base_ui_react_jj();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeSheetPopupPresentationJsx(): void {
  initializeClassNames();
  initializeSheetsPresentation();
  initializeSheetsPopupStack();
  initializeSheetMotionClassNames();
  initializeNpm__base_ui_react_pge();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeSheetPopupMotionJsx(): void {
  initializeSheetMotionClassNames();
  initializeNpm__base_ui_react_wY();
}
export {
  browserWindow,
  canAnimateSheetUnmount,
  deferSheetInertRemoval,
  hideCoveredSheet,
  initializeSheetsMenuPopup,
  initializeSheetMediaQueries,
  initializeSheetSiblingsInert,
  initializeMenuSheetPopupComponent,
  initializeSheetPopupPresentationJsx,
  initializeSheetPopupMotionJsx,
  jsxSheetsMenuPopup,
  jsxForSheetPopupPresentation,
  jsxForSheetPopupMotion,
  makeSheetSiblingsInert,
  MenuSheetPopup,
  MobileSheetsComboboxSheetBackdrop,
  MobileSheetsPopoverSheetBackdrop,
  MobileSheetsPopoverSheetContent,
  PointerEventsNoneValue,
  preventSheetTab,
  reactSheetsMenuPopup,
  reactForUseSheetSiblingsInert,
  reactForMenuSheetPopup,
  restoreCoveredSheet,
  SheetBackButton,
  SheetCloseButton,
  sheetCloseInertDelay,
  sheetPortalAncestor,
  SheetsMenuPopupElementCache,
  inertSiblingsBySheet,
  SheetsMenuPopupLabel,
  SheetsMenuPopupLimit,
  SheetsMenuPopupMediaQuery,
  SheetsMenuPopupSCRIPTSTYLELINKSet,
  shouldSkipSheetAnimation,
  subscribeSheetMedia,
  usesCoarsePointer,
  useSheetSiblingsInert,
  windowMatchesMedia,
};
