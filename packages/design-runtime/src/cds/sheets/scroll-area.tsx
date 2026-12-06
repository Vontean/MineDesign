import type { InnerOverlay, InnerOverlayStack, OverlayActions, OverlayChangeDetails } from "../../contracts/ui";
import * as React from "react";
import * as jsxSheetsScrollArea from "react/jsx-runtime";
import { asElement, initializeHooksStableCallback } from "../hooks/stable-callback";
import { initializeMenuConfiguration, MenuTriggerContext } from "../menu/configuration";
import { initializeSheetsPresentation } from "./presentation";
import { initializeClassNames } from "../theme/class-names";
import { initializeCdsRoot, useCdsRootElement } from "../theme/root";
import { initializeNpm_clsx_xh } from "../../dependencies";

interface OpenerReturn {
  finalFocus: () => boolean | HTMLElement | null;
  popupRef: React.RefObject<HTMLDivElement | null>;
}
interface OpenerReturnOptions {
  skipRestoreOnOutsideFocus?: boolean;
  registerOpenerReturn?: boolean;
  triggerRef?: React.RefObject<HTMLElement | null>;
  open?: boolean;
}
interface FocusCaptureOptions {
  isOpen?: boolean;
  shouldRestoreFocus?: boolean;
  fallbackFocusRef?: React.RefObject<HTMLElement | null>;
}
const reactSheetsScrollArea = React;
const reactForUseFinalFocus = React;
const reactForUseInnerOverlayRegistration = React;
const reactForUseMenuInnerOverlay = React;
const SheetsScrollAreaClassNames: string =
  "min-h-0 overflow-y-auto scroll-fade-y rounded-[inherit] border-b-[length:var(--cds-ring-inner)] border-transparent p-1";
const scrollAreaBodyClassName: string =
  "min-h-0 flex-1 overflow-y-auto scroll-fade-y border-b-[length:var(--cds-ring-inner)] border-transparent p-1";
const scrollAreaHeaderClassName: string = "shrink-0 px-1 pt-1";
const scrollAreaFooterClassName: string = "-mt-1 shrink-0 px-1 pb-1";
const SheetsScrollAreaLabel: string =
  "max(var(--cds-h-control), var(--cds-leading-body))";
const SheetsScrollAreaElementCache: WeakMap<object, boolean> = new WeakMap();
const openerResolverByPopup: WeakMap<Element, () => HTMLElement | null> =
  new WeakMap();
const SheetsScrollAreaLimit: number = 8;
const editableElementSelector: string =
  "input:not([type='hidden']):not([disabled]),[contenteditable]:not([contenteditable='false']),textarea:not([disabled])";
const overlayAttribute: string = "data-cds-overlay";
const openOverlaySelector: string = `[${overlayAttribute}][data-open]`;
const SheetsScrollAreaConstant: number = 9;
const InnerOverlaysContext: React.Context<InnerOverlayStack | null> =
  React.createContext<InnerOverlayStack | null>(null);
const SheetsScrollAreaSAConfig: Record<string, string> = {
  [overlayAttribute]: "",
};
const SheetsScrollAreaRegistry: Record<string, unknown> = {};
function isKeyboardContextMenu(event?: Event): boolean {
  if (event === undefined || event.type !== "contextmenu") return false;
  let { button: value, pointerType: pointerType } = event as MouseEvent & {
    pointerType?: string;
  };
  return value === -1 && pointerType !== "touch" && pointerType !== "pen";
}
function recordKeyboardContextMenu(
  trigger?: object,
  isOpen?: boolean,
  eventDetails?: OverlayChangeDetails,
): void {
  if (eventDetails === undefined || trigger === undefined) return;
  eventDetails.isCanceled ||
    (isOpen && isKeyboardContextMenu(eventDetails.event)
      ? SheetsScrollAreaElementCache.set(trigger, true)
      : SheetsScrollAreaElementCache.delete(trigger));
}
function useKeyboardContextMenuFocus(
  popupRef?: React.RefObject<HTMLElement | null>,
): void {
  let value = React.useContext(MenuTriggerContext);
  React.useEffect((): (() => void) | void => {
    if (value === null || !SheetsScrollAreaElementCache.has(value)) return;
    let index = 0,
      count = 3,
      callback = (): void => {
        let current = popupRef?.current,
          activeElement = current?.ownerDocument.activeElement ?? null;
        if (
          current !== null &&
          current !== undefined &&
          activeElement !== null &&
          !current.contains(activeElement) &&
          count > 0
        ) {
          count -= 1;
          index = requestAnimationFrame(callback);
          return;
        }
        SheetsScrollAreaElementCache.delete(value);
        current !== null &&
          current !== undefined &&
          activeElement === current &&
          current
            .querySelector<HTMLElement>('[role^="menuitem"]:not([data-disabled])')
            ?.focus({
              preventScroll: true,
            });
      };
    index = requestAnimationFrame(callback);
    return (): void => {
      cancelAnimationFrame(index);
    };
  }, [value, popupRef]);
}
function normalizeFocusRelatedTarget(element: HTMLElement): void {
  let callback = (event: FocusEvent): void => {
    let relatedTarget = event.relatedTarget;
    relatedTarget != null &&
      asElement(relatedTarget) === null &&
      Object.defineProperty(event, "relatedTarget", {
        value: null,
        configurable: true,
      });
  };
  element.addEventListener("focusout", callback, true);
  try {
    element.blur();
  } finally {
    element.removeEventListener("focusout", callback, true);
  }
}
function registerOpenerReturn(
  popupElement?: Element | null,
  resolveOpener?: () => HTMLElement | null,
): void {
  popupElement !== null &&
    popupElement !== undefined &&
    resolveOpener !== undefined &&
    openerResolverByPopup.set(popupElement, resolveOpener);
}
function openerReturnChain(startElement?: Element | null): HTMLElement[] {
  let items: HTMLElement[] = [],
    value: Element | null | undefined = startElement;
  for (; value !== null && value !== undefined && items.length < SheetsScrollAreaLimit; ) {
    let entry = openerResolverByPopup.get(value);
    if (entry === undefined) {
      value = value.parentElement;
      continue;
    }
    let opener = entry();
    if (opener === null || opener === value || items.includes(opener)) break;
    items.push(opener);
    value = opener;
  }
  return items;
}
function useInitialFocusGuard(
  isOpen?: boolean,
  openerRef?: React.RefObject<HTMLElement | null>,
  rootRef?: React.RefObject<HTMLElement | null>,
  onCapture?: () => void,
  openerChainRef?: React.RefObject<HTMLElement[]>,
): void {
  let rootElement = useCdsRootElement(),
    hasCapturedRef = React.useRef(false);
  React.useInsertionEffect((): void => {
    if (!isOpen) {
      hasCapturedRef.current = false;
      return;
    }
    if (hasCapturedRef.current) return;
    hasCapturedRef.current = true;
    if (openerRef) openerRef.current = null;
    if (rootRef) rootRef.current = rootElement ?? null;
    let doc = rootElement?.ownerDocument ?? document,
      activeElement = doc.activeElement,
      previousFocus: HTMLElement | null =
        activeElement && activeElement !== doc.body ? (activeElement as HTMLElement) : null;
    if (openerRef) openerRef.current = previousFocus;
    openerChainRef && (openerChainRef.current = openerReturnChain(previousFocus));
    onCapture?.();
  }, [isOpen, rootElement, openerRef, rootRef, onCapture, openerChainRef]);
}
function useOpenerReturn(props?: OpenerReturnOptions): OpenerReturn {
  let value = props?.skipRestoreOnOutsideFocus ?? false,
    registerOpenerEnabled = props?.registerOpenerReturn ?? true,
    triggerRef = props?.triggerRef,
    openerRef = React.useRef<HTMLElement | null>(null),
    popupRef = React.useRef<HTMLDivElement | null>(null),
    rootRef = React.useRef<HTMLElement | null>(null);
  useInitialFocusGuard(props?.open ?? true, openerRef, rootRef);
  let registerOpenerEnabledRef = React.useRef(registerOpenerEnabled);
  React.useLayoutEffect((): void => {
    registerOpenerEnabledRef.current = registerOpenerEnabled;
  }, [registerOpenerEnabled]);
  React.useLayoutEffect((): void => {
    popupRef.current &&
      registerOpenerReturn(
        popupRef.current,
        (): HTMLElement | null =>
          registerOpenerEnabledRef.current
            ? (connectedRefElement(triggerRef) ?? openerRef.current)
            : null,
      );
  }, [triggerRef]);
  let finalFocus = React.useCallback((): boolean | HTMLElement | null => {
    if (value) {
      let current = popupRef.current,
        doc = rootRef.current?.ownerDocument ?? document,
        activeElement = doc.activeElement;
      if (
        activeElement &&
        activeElement !== doc.body &&
        !current?.contains(activeElement)
      )
        return false;
    }
    return connectedRefElement(triggerRef) !== null
      ? null
      : restoreElementFocus(openerRef.current, popupRef.current);
  }, [value, triggerRef]);
  return React.useMemo(
    (): OpenerReturn => ({
      finalFocus: finalFocus,
      popupRef: popupRef,
    }),
    [finalFocus],
  );
}
function connectedRefElement(
  ref?: React.RefObject<HTMLElement | null>,
): HTMLElement | null {
  let value = ref?.current ?? null;
  return value?.isConnected ? value : null;
}
function useFinalFocus(
  isOpen?: boolean,
  shouldRestoreFocus: boolean = true,
  fallbackFocusRef?: React.RefObject<HTMLElement | null>,
): FocusCaptureOptions & OpenerReturn {
  let value = useCdsRootElement(),
    fallbackElementRef = React.useRef<HTMLElement | null>(null),
    pendingRestoreRef = React.useRef(false),
    markRestorePending = React.useCallback((): void => {
      fallbackElementRef.current = null;
      pendingRestoreRef.current = true;
    }, []),
    openerRef = React.useRef<HTMLElement | null>(null),
    openerChainRef = React.useRef<HTMLElement[]>([]),
    popupRef = React.useRef<HTMLDivElement | null>(null),
    rootRef = React.useRef<HTMLElement | null>(null);
  useInitialFocusGuard(isOpen, openerRef, rootRef, markRestorePending, openerChainRef);
  React.useLayoutEffect((): void => {
    if (!pendingRestoreRef.current || ((pendingRestoreRef.current = false), !shouldRestoreFocus && !fallbackFocusRef))
      return;
    let doc = value?.ownerDocument ?? document;
    if (!openerRef.current) {
      let fallbackElement = fallbackFocusRef?.current ?? null;
      fallbackElementRef.current =
        fallbackElement !== null &&
        fallbackElement.isConnected &&
        !popupRef.current?.contains(fallbackElement)
          ? fallbackElement
          : null;
    }
    if (!shouldRestoreFocus) return;
    let activeElement = asElement(doc.activeElement),
      focusedElement = activeElement && activeElement !== doc.body ? activeElement : null;
    !focusedElement ||
      popupRef.current?.contains(focusedElement) ||
      normalizeFocusRelatedTarget(focusedElement as HTMLElement);
  }, [isOpen, shouldRestoreFocus, fallbackFocusRef, value]);
  let skipIfFocusElsewhere = !shouldRestoreFocus,
    finalFocus = React.useCallback((): boolean | HTMLElement | null => {
      if (skipIfFocusElsewhere) {
        let current = popupRef.current,
          doc = rootRef.current?.ownerDocument ?? document,
          activeElement = doc.activeElement;
        if (
          activeElement &&
          activeElement !== doc.body &&
          !current?.contains(activeElement)
        )
          return false;
      }
      if (openerRef.current) {
        if (!openerRef.current.isConnected) {
          let connectedOpener = openerChainRef.current.find(
            (element) => element.isConnected,
          );
          if (connectedOpener) return restoreElementFocus(connectedOpener, popupRef.current);
        }
        return restoreElementFocus(openerRef.current, popupRef.current);
      }
      if (fallbackElementRef.current) {
        let current = popupRef.current,
          activeElement = (rootRef.current?.ownerDocument ?? document)
            .activeElement;
        return (activeElement &&
          isFocusableElement(activeElement) &&
          !current?.contains(activeElement)) ||
          !fallbackElementRef.current.isConnected
          ? false
          : null;
      }
      return false;
    }, [skipIfFocusElsewhere]);
  return React.useMemo(
    (): FocusCaptureOptions & OpenerReturn => ({
      finalFocus: finalFocus,
      popupRef: popupRef,
    }),
    [finalFocus, popupRef],
  );
}
function restoreElementFocus(
  element?: Element | null,
  popupElement?: Element | null,
): false | HTMLElement {
  if (!element?.isConnected) return false;
  let activeElement = element.ownerDocument.activeElement;
  if (
    activeElement &&
    isFocusableElement(activeElement) &&
    !popupElement?.contains(activeElement)
  )
    return false;
  let value = element as HTMLElement;
  return value.tabIndex < 0
    ? (value.focus({
        preventScroll: true,
      }),
      false)
    : value;
}
function isFocusableElement(element: Element): boolean {
  return element.matches(editableElementSelector);
}
function createInnerOverlayStack(): InnerOverlayStack {
  let items: InnerOverlay[] = [];
  return {
    register: (overlay: InnerOverlay): (() => void) => (
      items.push(overlay),
      (): void => {
        let value = items.lastIndexOf(overlay);
        value !== -1 && items.splice(value, 1);
      }
    ),
    topmostOpen: (): InnerOverlay | undefined => {
      for (let value = items.length - 1; value >= 0; value -= 1) {
        let candidate = items[value];
        if (candidate?.isOpen()) return candidate;
      }
    },
  };
}
function useInnerOverlayRegistration(overlay?: InnerOverlay): void {
  let value = React.useContext(InnerOverlaysContext),
    overlayRef = React.useRef(overlay);
  React.useEffect((): void => {
    overlayRef.current = overlay;
  }, [overlay]);
  React.useEffect((): (() => void) | void => {
    if (value !== null && overlayRef.current)
      return value.register({
        isOpen: (): boolean => overlayRef.current?.isOpen() ?? false,
        close: (): void => overlayRef.current?.close(),
      });
  }, [value]);
}
function closeInnerOverlayOnEscape(
  stack: InnerOverlayStack,
  shouldSkip: boolean,
  details: OverlayChangeDetails,
): boolean {
  let value = details;
  if (shouldSkip || value.reason !== "escape-key") return false;
  let topmost = stack.topmostOpen();
  if (topmost === undefined) return false;
  value.cancel?.();
  let event = value.event;
  (event?.currentTarget as Node | undefined)?.nodeType === SheetsScrollAreaConstant
    ? ((event?.currentTarget as Node).ownerDocument?.defaultView ?? globalThis).setTimeout(
        (): void => {
          topmost.isOpen() && topmost.close();
        },
        0,
      )
    : (event?.preventDefault(), topmost.close());
  return true;
}
function useMenuInnerOverlay(): {
  elementRef: React.RefObject<HTMLDivElement | null>;
  overlayAttrs: Record<string, string>;
} {
  let value = React.useRef<HTMLDivElement | null>(null),
    menuTrigger = React.useContext(MenuTriggerContext);
  useInnerOverlayRegistration({
    isOpen: (): boolean =>
      menuTrigger !== null && value.current?.hasAttribute("data-open") === true,
    close: (): void => menuTrigger?.current?.close?.(),
  });
  return {
    elementRef: value,
    overlayAttrs: SheetsScrollAreaSAConfig,
  };
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeSheetsScrollArea(): void {
  initializeClassNames();
  initializeSheetsPresentation();
  initializeNpm_clsx_xh();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeScrollAreaElementCache(): void {
  initializeMenuConfiguration();
}
/** 保留给调用方在各自初始化阶段调用；这里已无初始化工作。 */
function initializeEditableElementSelector(): void {}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeScrollAreaStableCallback(): void {
  initializeHooksStableCallback();
}
/** 保留给调用方在各自初始化阶段调用；这里已无初始化工作。 */
function initializeOpenerResolverCache(): void {}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeFocusHooks(): void {
  initializeCdsRoot();
  initializeHooksStableCallback();
  initializeEditableElementSelector();
  initializeScrollAreaStableCallback();
  initializeOpenerResolverCache();
}
/** 保留给调用方在各自初始化阶段调用；这里已无初始化工作。 */
function initializeOverlayAttributes(): void {}
/** 保留给调用方在各自初始化阶段调用；这里已无初始化工作。 */
function initializeInnerOverlaysContext(): void {}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeMenuInnerOverlay(): void {
  initializeOverlayAttributes();
  initializeMenuConfiguration();
  initializeInnerOverlaysContext();
}
export {
  closeInnerOverlayOnEscape,
  connectedRefElement,
  createInnerOverlayStack,
  initializeOverlayAttributes,
  initializeSheetsScrollArea,
  initializeScrollAreaElementCache,
  initializeEditableElementSelector,
  initializeScrollAreaStableCallback,
  initializeOpenerResolverCache,
  initializeFocusHooks,
  initializeInnerOverlaysContext,
  initializeMenuInnerOverlay,
  InnerOverlaysContext,
  isFocusableElement,
  isKeyboardContextMenu,
  jsxSheetsScrollArea,
  normalizeFocusRelatedTarget,
  openerReturnChain,
  openOverlaySelector,
  overlayAttribute,
  reactSheetsScrollArea,
  reactForUseFinalFocus,
  reactForUseInnerOverlayRegistration,
  reactForUseMenuInnerOverlay,
  recordKeyboardContextMenu,
  registerOpenerReturn,
  restoreElementFocus,
  SheetsScrollAreaClassNames,
  scrollAreaBodyClassName,
  scrollAreaHeaderClassName,
  scrollAreaFooterClassName,
  SheetsScrollAreaConstant,
  SheetsScrollAreaElementCache,
  openerResolverByPopup,
  SheetsScrollAreaLabel,
  editableElementSelector,
  SheetsScrollAreaLimit,
  SheetsScrollAreaRegistry,
  SheetsScrollAreaSAConfig,
  useFinalFocus,
  useInitialFocusGuard,
  useInnerOverlayRegistration,
  useKeyboardContextMenuFocus,
  useMenuInnerOverlay,
  useOpenerReturn,
};
