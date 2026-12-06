import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
import type * as Layers from "../contracts/layers";
import type * as Dom from "../contracts/dom";
import type * as Overlays from "../contracts/overlays";
import type {
  CollisionPadding,
  FocusableElement,
  ForwardComponent,
  InitialPopupFocus,
  MenuChange,
  MenuPopupProps,
  PassiveGateProps,
  PassiveOpenCell,
  PassiveOpenGateState,
  PassiveOpenLevel,
  PassivePopupProps,
  PopupFocus,
  PopupInputKind,
  PassivePopupTransform,
  MenuPopupElementProps,
  PopupAnimationInput,
  PopupAnimationState,
  PopupPlacement,
  ColorMode,
  ControlSize,
  Density,
  DesignStyle,
} from "../contracts/layers";
import type * as React from "react";
import type {
  SheetFrame,
  InnerOverlay,
  OverlayStack,
  OverlayCloseDetails,
  OverlayEvent,
  OverlayFocusOptions,
  OverlayFocusReturn,
  ClickToFocusOptions,
  HrefOrigin,
} from "../contracts/dom";
/** Restored application module; prepare first, initialize in original order. */
import { baseCombobox, baseContextMenu, baseMenu, basePopover, baseUseRender, cva, initializeNpmDependency, loadJsxNamespace, loadReactDomNamespace, loadReactNamespace } from "../dependencies";
import { accentColorNames, initializeOnce, toModuleNamespace } from "../module-helpers";
import { asElement, useOptionalStableCallback, useStableCallback } from "@minedesign/cds/hooks/stable-callback";
import { observeDocumentInput } from "@minedesign/cds/dom/input-observation";
import { useIsomorphicLayoutEffect } from "@minedesign/cds/hooks/layout-effect";
import { initializeAdaptiveSheets, initializeElementAccess, initializeReducedMotion, isEditableElement, isReducedMotion, sheetFrameContext } from "./foundation";
import { LinkRouterContext, useLinkRouter } from "@minedesign/cds/links";
import { ColorModeContext as colorModeStoreContext, createColorModeStore, useCdsRootElement, useCdsWindow, useColorMode, type ColorModeStore } from "@minedesign/cds/theme/root";
import { blurWithSafeRelatedTarget, cn, getOverlayOwnerAncestors, initializeClassNames, initializeExperimentalTheme, initializeKeyboardContextMenuFocus, initializeMenuContexts, initializeMenuScrollContent, initializeMergedRefs, initializeSafeBlur, initializeTextEntrySelector, initializeTranslations, menuRootIdentityContext, MenuScrollContent, registerOverlayOwner, TEXT_ENTRY_SELECTOR, themeStoreContext, translationContext, useExperimentalThemeStore, useKeyboardContextMenuInitialFocus, useMergedRefs } from "./interactions";

var overlayOwnerResolvers: WeakMap<Element, () => FocusableElement | null>;
const MAX_OVERLAY_OWNER_DEPTH: number = 8;
const initializeOverlayOwners: () => void = initializeOnce(() => {
  overlayOwnerResolvers = new WeakMap();
});
var reactOverlayFocus: typeof React;
const initializeOverlayFocus: () => void = initializeOnce(() => {
  initializeCdsRoot();
  initializeElementAccess();
  initializeTextEntrySelector();
  initializeSafeBlur();
  initializeOverlayOwners();
  reactOverlayFocus = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
});
const OVERLAY_ATTRIBUTE: "data-cds-overlay" = "data-cds-overlay";
var OPEN_OVERLAY_SELECTOR_VQ5: string;
const initializeOverlaySelector: () => void = initializeOnce(() => {
      OPEN_OVERLAY_SELECTOR_VQ5 = `[${OVERLAY_ATTRIBUTE}][data-open]`;
    });
var reactOverlayStack: typeof React;
var overlayStackContext: React.Context<OverlayStack | null>;
const DOCUMENT_NODE_TYPE: number = 9;
const initializeOverlayStack: () => void = initializeOnce(() => {
  reactOverlayStack = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  overlayStackContext =
    reactOverlayStack.createContext<OverlayStack | null>(null);
});
var reactMenuOverlayRegistration: typeof React;
var menuOverlayAttributes: {
  "data-cds-overlay": string;
};
const initializeMenuOverlayRegistration: () => void = initializeOnce(() => {
  initializeOverlaySelector();
  initializeMenuContexts();
  initializeOverlayStack();
  reactMenuOverlayRegistration = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  menuOverlayAttributes = {
    [OVERLAY_ATTRIBUTE]: "",
  };
});
var reactClickToFocus: typeof React;
var INTERACTIVE_CLICK_TARGET_SELECTOR: string;
const initializeClickToFocus: () => void = initializeOnce(() => {
      initializeTextEntrySelector();
      reactClickToFocus = toModuleNamespace(
        loadReactNamespace(),
        1,
      );
      INTERACTIVE_CLICK_TARGET_SELECTOR = `button,a[href],label,[role="button"],select,[tabindex]:not([tabindex="-1"]),${TEXT_ENTRY_SELECTOR}`;
    });
const FORM_POINTER_FOCUS_SELECTOR: string = 'input[type="range"], select, input[readonly], textarea[readonly]';
const SELECT_ELEMENT_SELECTOR: string = "select";
const DRAGGABLE_ELEMENT_SELECTOR: string = '[draggable="true"]';
const initializePopupPointerFocus: () => void = initializeOnce(() => {
  initializeElementAccess();
  initializeClickToFocus();
});
var reactPassiveOpen: typeof React;
var jsxPassiveOpen: typeof import("react/jsx-runtime");
var reactDomPassiveOpen: typeof import("react-dom");
const PASSIVE_HOVER_OPEN_REASON: string = "trigger-hover";
const PASSIVE_FOCUS_OUT_REASON: string = "focus-out";
var passiveOpenStateContext: React.Context<PassiveOpenCell | null>;
var passiveFocusDeclinedContext: React.Context<boolean>;
var passiveDeclinedFocusProps: Pick<PassivePopupProps, "tabIndex">;
var passiveDefaultFocusProps: Pick<PassivePopupProps, "tabIndex">;
var passiveOpenEngagementKeys: Set<string>;
var passiveOpenModifierKeys: Set<string>;
const subscribePassiveOpenNoop: (listener: () => void) => () => void = () => () => {
  return;
};
const getPassiveOffSnapshot: () => "off" = () => "off";
const unchangedPopupProps: PassivePopupTransform = (popupProps: PassivePopupProps) => popupProps;
const initializePassiveOpen: () => void = initializeOnce(() => {
  initializeElementAccess();
  initializeSafeBlur();
  initializePopupPointerFocus();
  reactPassiveOpen = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  jsxPassiveOpen = toModuleNamespace(
    loadJsxNamespace(),
    1,
  );
  reactDomPassiveOpen = toModuleNamespace(
    loadReactDomNamespace(),
    1,
  );
  passiveOpenStateContext =
    reactPassiveOpen.createContext<PassiveOpenCell | null>(null);
  passiveFocusDeclinedContext =
    reactPassiveOpen.createContext<boolean>(false);
  passiveDeclinedFocusProps = {
    tabIndex: undefined,
  };
  passiveDefaultFocusProps = {};
  passiveOpenEngagementKeys = new Set([
    "ArrowDown",
    "ArrowUp",
    "Home",
    "End",
  ]);
  (PassiveOpenGate as React.FC<PassiveGateProps>).displayName =
    "PassiveOpenGate";
  passiveOpenModifierKeys = new Set([
    "Shift",
    "Control",
    "Alt",
    "Meta",
    "AltGraph",
    "CapsLock",
    "NumLock",
    "ScrollLock",
    "Fn",
    "FnLock",
    "Hyper",
    "Super",
    "Symbol",
    "SymbolLock",
  ]);
});
var menuItemVariants: (props?: { variant?: "default" | "danger" }) => string;
const menuItemDescriptionPaddingClass: string = "pb-[calc((var(--cds-h-control)-var(--cds-font-size-body)-var(--cds-leading-footnote)+var(--cds-font-size-footnote))/2)]";
const initializeMenuItemVariants: () => void = initializeOnce(() => {
  initializeNpmDependency();
  menuItemVariants = cva(
    "cds-reset flex w-full items-center gap-xs compact:px-2 comfortable:px-2.5 py-[calc((var(--cds-h-control)-var(--cds-leading-body))/2)] rounded text-body font-normal [--cds-shortcut-cap-ink:var(--cds-text-muted)] select-none outline-none focus-visible:outline-hidden data-[disabled]:opacity-disabled data-[disabled]:pointer-events-none",
    {
      variants: {
        variant: {
          default: "text-primary data-[highlighted]:bg-fill-ghost-hover",
          danger:
            "group/menu-danger text-danger data-[highlighted]:bg-fill-danger data-[highlighted]:text-on-danger data-[highlighted]:[--cds-shortcut-cap-ink:currentColor]",
        },
      },
      defaultVariants: {
        variant: "default",
      },
    },
  );
});
var reactMenuOpener: typeof React;
var menuOpenerRefContext: React.Context<
  React.RefObject<HTMLElement | null> | undefined
>;
var MenuOpenerProvider: React.Provider<
  React.RefObject<HTMLElement | null> | undefined
>;
const initializeMenuOpener: () => void = initializeOnce(() => {
  initializeOverlayOwners();
  reactMenuOpener = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  menuOpenerRefContext = reactMenuOpener.createContext<
    React.RefObject<HTMLElement | null> | undefined
  >(undefined);
  MenuOpenerProvider = menuOpenerRefContext.Provider;
});
var reactMenuPopupElement: typeof React;
var jsxMenuPopupElement: typeof import("react/jsx-runtime");
var MenuPopupElement: ForwardComponent<HTMLDivElement, MenuPopupElementProps>;
const initializeMenuPopupElement: () => void = initializeOnce(() => {
  initializeMergedRefs();
  initializeAdaptiveSheets();
  initializeOverlayFocus();
  initializeMenuOverlayRegistration();
  initializeMenuOpener();
  initializeNpmDependency();
  reactMenuPopupElement = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  jsxMenuPopupElement = toModuleNamespace(
    loadJsxNamespace(),
    1,
  );
  MenuPopupElement = reactMenuPopupElement.forwardRef(
    (
      {
        anchoredWithoutFinalFocus: anchoredWithoutFinalFocus,
        cursorAnchored = false,
        finalFocus: finalFocus,
        ...props
      }: MenuPopupElementProps,
      forwardedRef: React.ForwardedRef<HTMLDivElement>,
    ): React.ReactElement => {
      let value =
          reactMenuPopupElement.useContext(
            sheetFrameContext as React.Context<
              | (SheetFrame & {
                  open: boolean;
                })
              | null
            >,
          )?.open ?? true,
        { elementRef: overlayElementRef, overlayAttrs: overlayAttributes } =
          useMenuOverlayRegistration(),
        focusReturn = useOverlayFocusReturn({
          open: value,
          skipRestoreOnOutsideFocus: !cursorAnchored,
          registerOpenerReturn: anchoredWithoutFinalFocus,
          triggerRef: useMenuOpenerRef(),
        }),
        mergedRef = useMergedRefs(
          forwardedRef,
          overlayElementRef,
          anchoredWithoutFinalFocus ? focusReturn.popupRef : undefined,
        );
      return (
        <baseMenu.Popup
          {...overlayAttributes}
          ref={mergedRef}
          finalFocus={
            ((finalFocus === undefined ||
              (cursorAnchored && finalFocus === null)) &&
            anchoredWithoutFinalFocus
              ? focusReturn.finalFocus
              : finalFocus) as import("../contracts/overlays").BaseUIPopupFocus
          }
          {...props}
        />
      );
    },
  );
  MenuPopupElement.displayName = "MenuPopupElement";
});
var reactStablePopupPlacement: typeof React;
const heldPositionerClasses: string = "pointer-events-none";
const heldPopupClasses: string = "pointer-events-auto";
const POPUP_PLACEMENT_SETTLE_FRAMES: number = 2;
const initializeStablePopupPlacement: () => void = initializeOnce(() => {
  reactStablePopupPlacement = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
});
const TOUCH_DEVICE_QUERY: string = "(pointer: coarse)";
const ELECTRON_USER_AGENT_TOKEN: string = " Electron/";
const initializeModalReleasePlatform: () => void = () => {};
var reactModalPortalInert: typeof React;
var inertExcludedTags: Set<string>;
const MODAL_INERT_LIVE_REGION_SELECTOR: string = '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"], [data-cds="Toast"]';
var modalInertRefCounts: Layers.InertRefCounts;
const initializeModalPortalInert: () => void = initializeOnce(() => {
  initializeCdsRoot();
  initializeModalReleasePlatform();
  initializeReducedMotion();
  reactModalPortalInert = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  inertExcludedTags = new Set([
    "SCRIPT",
    "STYLE",
    "LINK",
    "TEMPLATE",
    "NOSCRIPT",
  ]);
  modalInertRefCounts = new WeakMap();
});
var desktopPlatformUserAgentPattern: RegExp;
const initializeCdsPlatform: () => void = initializeOnce(() => {
  // MineDesign: the desktop app is told apart by Electron alone.
  desktopPlatformUserAgentPattern = /\bElectron\//i;
});
// 链接净化与路由已移至共享 cds/links；保留空初始化供既有调用方沿用原调用时机。
const initializeCdsLink: () => void = () => {};
const initializeHrefWhitespace: () => void = () => {};
const initializeLinkTargets: () => void = () => {};
const initializeElementWindow: () => void = () => {};
const initializeCdsRoot: () => void = initializeOnce(() => {
      initializeExperimentalTheme();
      initializeClassNames();
      initializeTranslations();
      initializeCdsPlatform();
      initializeCdsLink();
      initializeElementWindow();
      initializeNpmDependency();
    });
function useCaptureOverlayOpener(
  open: boolean | undefined,
  openerRef: React.RefObject<HTMLElement | null>,
  rootRef: React.RefObject<HTMLElement | null>,
  onCaptured?: () => void,
  ownerAncestorsRef?: React.RefObject<FocusableElement[]>,
): void {
  let rootElement: HTMLElement | undefined = useCdsRootElement(),
    capturedRef = reactOverlayFocus.useRef(false);
  reactOverlayFocus.useInsertionEffect(() => {
    if (!open) {
      capturedRef.current = false;
      return;
    }
    if (capturedRef.current) {
      return;
    }
    capturedRef.current = true;
    openerRef.current = null;
    rootRef.current = rootElement ?? null;
    let value = rootElement?.ownerDocument ?? document,
      activeElement = value.activeElement,
      opener =
        activeElement && activeElement !== value.body
          ? (activeElement as HTMLElement)
          : null;
    openerRef.current = opener;
    if (ownerAncestorsRef) {
      ownerAncestorsRef.current = getOverlayOwnerAncestors(
        opener,
      );
    }
    onCaptured?.();
  }, [open, rootElement, openerRef, rootRef, onCaptured, ownerAncestorsRef]);
}
function useOverlayFocusReturn(
  options?: OverlayFocusOptions,
): OverlayFocusReturn {
  let skipRestoreOnOutsideFocus = options?.skipRestoreOnOutsideFocus ?? false,
    registerOpenerReturn = options?.registerOpenerReturn ?? true,
    triggerRef = options?.triggerRef,
    openerRef = reactOverlayFocus.useRef<HTMLElement | null>(null),
    popupRef = reactOverlayFocus.useRef<HTMLElement | null>(null),
    rootRef = reactOverlayFocus.useRef<HTMLElement | null>(null);
  useCaptureOverlayOpener(options?.open ?? true, openerRef, rootRef);
  let shouldRegisterRef = reactOverlayFocus.useRef(registerOpenerReturn);
  reactOverlayFocus.useLayoutEffect(() => {
    shouldRegisterRef.current = registerOpenerReturn;
  }, [registerOpenerReturn]);
  reactOverlayFocus.useLayoutEffect(() => {
    if (popupRef.current) {
      registerOverlayOwner(popupRef.current, () => {
        if (!shouldRegisterRef.current) {
          return null;
        }
        return resolveConnectedRefElement(triggerRef) ?? openerRef.current;
      });
    }
  }, [triggerRef]);
  let finalFocus = reactOverlayFocus.useCallback(() => {
    if (skipRestoreOnOutsideFocus) {
      let current = popupRef.current,
        value = rootRef.current?.ownerDocument ?? document,
        activeElement = value.activeElement;
      if (
        activeElement &&
        activeElement !== value.body &&
        !current?.contains(activeElement)
      ) {
        return false;
      }
    }
    if (resolveConnectedRefElement(triggerRef) !== null) {
      return null;
    }
    return resolveFinalFocusTarget(openerRef.current, popupRef.current);
  }, [skipRestoreOnOutsideFocus, triggerRef]);
  return reactOverlayFocus.useMemo(
    () => ({
      finalFocus: finalFocus,
      popupRef: popupRef,
    }),
    [finalFocus],
  );
}
function resolveConnectedRefElement(
  elementRef: React.RefObject<HTMLElement | null> | null | undefined,
): HTMLElement | null {
  let value = elementRef?.current ?? null;
  if (value?.isConnected) {
    return value;
  } else {
    return null;
  }
}
function useOverlayFinalFocus(
  open: boolean | undefined,
  takeFocus: boolean = true,
  fallbackTriggerRef?: React.RefObject<HTMLElement | null> | null,
): OverlayFocusReturn {
  let rootElement: HTMLElement | undefined = useCdsRootElement(),
    fallbackOpenerRef = reactOverlayFocus.useRef<HTMLElement | null>(null),
    needsFocusCheckRef = reactOverlayFocus.useRef(false),
    onCaptured = reactOverlayFocus.useCallback(() => {
      fallbackOpenerRef.current = null;
      needsFocusCheckRef.current = true;
    }, []),
    openerRef = reactOverlayFocus.useRef<HTMLElement | null>(null),
    ownerAncestorsRef = reactOverlayFocus.useRef<FocusableElement[]>([]),
    popupRef = reactOverlayFocus.useRef<HTMLElement | null>(null),
    rootRef = reactOverlayFocus.useRef<HTMLElement | null>(null);
  useCaptureOverlayOpener(
    open,
    openerRef,
    rootRef,
    onCaptured,
    ownerAncestorsRef,
  );
  reactOverlayFocus.useLayoutEffect(() => {
    if (!needsFocusCheckRef.current) {
      return;
    }
    needsFocusCheckRef.current = false;
    if (!takeFocus && !fallbackTriggerRef) {
      return;
    }
    let value = rootElement?.ownerDocument ?? document;
    if (!openerRef.current) {
      let fallbackTrigger = fallbackTriggerRef?.current ?? null;
      fallbackOpenerRef.current =
        fallbackTrigger !== null &&
        fallbackTrigger.isConnected &&
        !popupRef.current?.contains(fallbackTrigger)
          ? fallbackTrigger
          : null;
    }
    if (!takeFocus) {
      return;
    }
    let activeNode = asElement(value.activeElement),
      activeTarget = activeNode && activeNode !== value.body ? activeNode : null;
    if (!activeTarget || popupRef.current?.contains(activeTarget)) {
      return;
    }
    blurWithSafeRelatedTarget(activeTarget as FocusableElement);
  }, [open, takeFocus, fallbackTriggerRef, rootElement]);
  let skipRestoreOnOutsideFocus = !takeFocus,
    finalFocus = reactOverlayFocus.useCallback(() => {
      if (skipRestoreOnOutsideFocus) {
        let current = popupRef.current,
          value = rootRef.current?.ownerDocument ?? document,
          activeElement = value.activeElement;
        if (
          activeElement &&
          activeElement !== value.body &&
          !current?.contains(activeElement)
        ) {
          return false;
        }
      }
      if (openerRef.current) {
        if (!openerRef.current.isConnected) {
          let value = ownerAncestorsRef.current.find(
            (ancestor) => ancestor.isConnected,
          );
          if (value) {
            return resolveFinalFocusTarget(value, popupRef.current);
          }
        }
        return resolveFinalFocusTarget(openerRef.current, popupRef.current);
      }
      if (fallbackOpenerRef.current) {
        let current = popupRef.current,
          activeElement = (rootRef.current?.ownerDocument ?? document)
            .activeElement;
        if (
          activeElement &&
          isTextEntryTarget(activeElement) &&
          !current?.contains(activeElement)
        ) {
          return false;
        }
        if (!fallbackOpenerRef.current.isConnected) {
          return false;
        }
        return null;
      }
      return false;
    }, [skipRestoreOnOutsideFocus]);
  return reactOverlayFocus.useMemo(
    () => ({
      finalFocus: finalFocus,
      popupRef: popupRef,
    }),
    [finalFocus, popupRef],
  );
}
function resolveFinalFocusTarget(
  opener: FocusableElement | null | undefined,
  popup: HTMLElement | null | undefined,
): FocusableElement | false {
  if (!opener?.isConnected) {
    return false;
  }
  let activeElement = opener.ownerDocument.activeElement;
  if (
    activeElement &&
    isTextEntryTarget(activeElement) &&
    !popup?.contains(activeElement)
  ) {
    return false;
  }
  let focusTarget = opener;
  if (focusTarget.tabIndex < 0) {
    focusTarget.focus({
      preventScroll: true,
    });
    return false;
  }
  return focusTarget;
}
function isTextEntryTarget(element: Element): boolean {
  return element.matches(TEXT_ENTRY_SELECTOR);
}
function createOverlayStack(): OverlayStack {
  let overlays: InnerOverlay[] = [];
  return {
    register: (overlay: InnerOverlay) => {
      overlays.push(overlay);
      return () => {
        let value = overlays.lastIndexOf(overlay);
        if (value !== -1) {
          overlays.splice(value, 1);
        }
      };
    },
    topmostOpen: () => {
      for (let value = overlays.length - 1; value >= 0; value -= 1) {
        let overlay = overlays[value];
        if (overlay?.isOpen()) {
          return overlay;
        }
      }
    },
  };
}
function useRegisterInnerOverlay(overlay: InnerOverlay): void {
  let stack = reactOverlayStack.useContext(overlayStackContext),
    overlayRef = reactOverlayStack.useRef(overlay);
  reactOverlayStack.useEffect(() => {
    overlayRef.current = overlay;
  }, [overlay]);
  reactOverlayStack.useEffect(() => {
    if (stack === null) {
      return;
    }
    return stack.register({
      isOpen: () => overlayRef.current.isOpen(),
      close: () => overlayRef.current.close(),
    });
  }, [stack]);
}
function isDocumentCurrentTarget(event: OverlayEvent | undefined): boolean {
  return (
    (event?.currentTarget as Node | null | undefined)?.nodeType ===
    DOCUMENT_NODE_TYPE
  );
}
function interceptEscapeForInnerOverlay(
  stack: OverlayStack,
  open: boolean,
  details: OverlayCloseDetails,
): boolean {
  let closeDetails = details;
  if (open || closeDetails.reason !== "escape-key") {
    return false;
  }
  let topmostOverlay = stack.topmostOpen();
  if (topmostOverlay === undefined) {
    return false;
  }
  closeDetails.cancel?.();
  let event = closeDetails.event;
  if (isDocumentCurrentTarget(event)) {
    (
      (event?.currentTarget as Document | null | undefined)?.defaultView ??
      globalThis
    ).setTimeout(() => {
      if (topmostOverlay.isOpen()) {
        topmostOverlay.close();
      }
    }, 0);
  } else {
    event?.preventDefault();
    topmostOverlay.close();
  }
  return true;
}
function useMenuOverlayRegistration(): {
  elementRef: React.RefObject<HTMLElement | null>;
  overlayAttrs: {
    "data-cds-overlay": string;
  };
} {
  let ref = reactMenuOverlayRegistration.useRef<HTMLElement | null>(null),
    value =
      reactMenuOverlayRegistration.useContext<React.RefObject<Dom.OverlayActions | null> | null>(
        menuRootIdentityContext,
      );
  useRegisterInnerOverlay({
    isOpen: () =>
      value !== null && ref.current?.hasAttribute("data-open") === true,
    close: () => value?.current?.close?.(),
  });
  return {
    elementRef: ref,
    overlayAttrs: menuOverlayAttributes,
  };
}
function calculateScrollbarThickness(
  offsetSize: number,
  clientSize: number,
  borderSize: number,
): number {
  return offsetSize - clientSize - (borderSize || 0);
}
function isScrollbarPointerPosition(
  offsetX: number,
  offsetY: number,
  targetElement: HTMLElement,
): boolean {
  let style = getComputedStyle(targetElement);
  if (style.display === "inline") {
    return false;
  }
  let verticalScrollbarWidth = calculateScrollbarThickness(
      targetElement.offsetWidth,
      targetElement.clientWidth,
      parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth),
    ),
    horizontalScrollbarHeight = calculateScrollbarThickness(
      targetElement.offsetHeight,
      targetElement.clientHeight,
      parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth),
    ),
    overVerticalScrollbar =
      verticalScrollbarWidth >= 1 &&
      (style.direction === "rtl"
        ? offsetX < verticalScrollbarWidth
        : offsetX >= targetElement.clientWidth),
    overHorizontalScrollbar =
      horizontalScrollbarHeight >= 1 && offsetY >= targetElement.clientHeight;
  return overVerticalScrollbar || overHorizontalScrollbar;
}
function useClickToFocus(
  focus: (() => void) | undefined,
  options: ClickToFocusOptions = {},
): {
  clickToFocusProps: {
    onMouseDown: React.MouseEventHandler<HTMLElement>;
  };
} {
  let {
      disabled = false,
      readOnly = false,
      shouldIgnoreTarget: shouldIgnoreTarget,
    } = options,
    focusCallback = useOptionalStableCallback(focus),
    ignoreTargetCallback = useOptionalStableCallback(
      shouldIgnoreTarget,
    );
  return {
    clickToFocusProps: {
      onMouseDown: reactClickToFocus.useCallback(
        (event: React.MouseEvent<HTMLElement>) => {
          if (event.button !== 0 || readOnly || disabled) {
            return;
          }
          let { target: value, currentTarget: focusRegion } =
            event as React.MouseEvent<HTMLElement> & {
              target: HTMLElement;
            };
          if (!focusRegion.contains(value)) {
            return;
          }
          if (value !== focusRegion) {
            if (ignoreTargetCallback?.(value)) {
              return;
            }
            let ancestor = value.closest(INTERACTIVE_CLICK_TARGET_SELECTOR);
            if (
              ancestor &&
              ancestor !== focusRegion &&
              focusRegion.contains(ancestor)
            ) {
              return;
            }
          }
          let { offsetX: nativeEvent, offsetY: offsetY } =
            event.nativeEvent;
          if (isScrollbarPointerPosition(nativeEvent, offsetY, value)) {
            return;
          }
          event.preventDefault();
          focusCallback?.();
        },
        [disabled, readOnly, focusCallback, ignoreTargetCallback],
      ),
    },
  };
}
function shouldAllowPopupPointerFocus(
  event: React.MouseEvent<HTMLElement>,
  {
    draggable = false,
  }: {
    draggable?: boolean;
  } = {},
): boolean {
  let targetElement = asElement(event.target);
  if (targetElement === null) {
    return false;
  }
  return (
    isEditableElement(targetElement) ||
    targetElement.matches(FORM_POINTER_FOCUS_SELECTOR) ||
    closestWithinElement(
      targetElement,
      SELECT_ELEMENT_SELECTOR,
      event.currentTarget,
    ) ||
    (draggable &&
      closestWithinElement(
        targetElement,
        DRAGGABLE_ELEMENT_SELECTOR,
        event.currentTarget,
      )) ||
    isScrollbarPointerPosition(
      event.nativeEvent.offsetX,
      event.nativeEvent.offsetY,
      targetElement as HTMLElement,
    )
  );
}
function closestWithinElement(
  targetElement: Element,
  selector: string,
  matchingAncestor: Element,
): boolean {
  let ancestor = targetElement.closest(selector);
  return ancestor !== null && matchingAncestor.contains(ancestor);
}
function usePassiveOpenState(
  onOpenChange: MenuChange | undefined,
  open: boolean | undefined,
  allowHover: boolean = true,
): PassiveOpenGateState {
  let [state] = reactPassiveOpen.useState(createPassiveOpenState);
  state.renderedWith(open, onOpenChange, allowHover);
  return state;
}
function createPassiveOpenState(): PassiveOpenGateState {
  let value: MenuChange | undefined,
    flag = true,
    text: PassiveOpenLevel = "off",
    popup: HTMLElement | null = null,
    pendingFocusReturn: FocusableElement | null = null,
    captureOpenerOnMount = false,
    finalFocus: PopupFocus | null | undefined = undefined,
    initialFocus: InitialPopupFocus | undefined = undefined,
    shouldRestoreOpener = false,
    opener: HTMLElement | null = null,
    trigger: HTMLElement | null = null,
    openInput: Layers.PassiveOpenInput | null = null,
    previousControlledOpen: boolean | undefined = undefined,
    openedThroughChangeEvent = false,
    isOpen = false,
    values = new Set<() => void>(),
    callback = (nextLevel: PassiveOpenLevel, notify: boolean) => {
      if (nextLevel === text) {
        return;
      }
      text = nextLevel;
      if (notify) {
        values.forEach((listener: () => void) => {
          listener();
        });
      }
    },
    resetOpenerState = () => {
      shouldRestoreOpener = false;
      opener = null;
      trigger = null;
      openInput = null;
      captureOpenerOnMount = false;
    };
  return {
    cell: {
      getLevel: () => text,
      subscribe(listener: () => void): () => void {
        values.add(listener);
        return () => {
          values.delete(listener);
        };
      },
      engage(): void {
        if (text === "declared") {
          shouldRestoreOpener = false;
        }
        callback("off", true);
      },
      registerPopup(element: HTMLElement | null): void {
        popup = element;
        if (element !== null) {
          if (captureOpenerOnMount) {
            captureOpenerOnMount = false;
            opener = getFocusedElement(element.ownerDocument);
          }
        } else if (!isOpen) {
          callback("off", false);
          if (pendingFocusReturn !== null) {
            let focusTarget = pendingFocusReturn;
            pendingFocusReturn = null;
            restorePassiveOverlayFocus(
              focusTarget.ownerDocument,
              null,
              focusTarget,
              false,
            );
          }
        }
      },
      declareFocusProps(
        nextInitialFocus: InitialPopupFocus | undefined,
        nextFinalFocus: PopupFocus | null | undefined,
      ): void {
        finalFocus = nextFinalFocus;
        let initialFocusChanged = nextInitialFocus !== initialFocus;
        initialFocus = nextInitialFocus;
        if (!initialFocusChanged || !isOpen || popup !== null || openInput === null) {
          return;
        }
        let declinesFocus = declinesInitialFocus(nextInitialFocus, openInput.type);
        if (declinesFocus === (text === "declared")) {
          return;
        }
        let nextLevel: PassiveOpenLevel = declinesFocus
          ? "declared"
          : openInput.byHover
            ? "hover"
            : "off";
        shouldRestoreOpener = nextLevel !== "off";
        callback(nextLevel, false);
      },
      getPopup: () => popup,
      getTrigger: () => trigger,
    },
    renderedWith(
      controlledOpen: boolean | undefined,
      notifyOpenChange: MenuChange | undefined,
      allowPassiveHover: boolean,
    ): void {
      value = notifyOpenChange;
      flag = allowPassiveHover;
      if (previousControlledOpen !== true && controlledOpen === true && !openedThroughChangeEvent) {
        isOpen = true;
        pendingFocusReturn = null;
        if (popup !== null) {
          opener = getFocusedElement(popup.ownerDocument);
        } else {
          opener = null;
          captureOpenerOnMount = true;
        }
        trigger = null;
        openInput = {
          type: "",
          byHover: false,
        };
        shouldRestoreOpener = declinesInitialFocus(initialFocus, "");
        callback(shouldRestoreOpener ? "declared" : "off", false);
      } else if (previousControlledOpen === true && controlledOpen === false) {
        isOpen = false;
        openedThroughChangeEvent = false;
        pendingFocusReturn =
          text === "declared" && shouldRestoreOpener
            ? resolvePassiveFinalFocus(finalFocus, opener)
            : null;
        resetOpenerState();
        if (text === "hover") {
          callback("off", false);
        }
      }
      previousControlledOpen = controlledOpen;
    },
    onOpenChange(
      nextOpen: boolean,
      changeDetails: import("@base-ui/react/menu").Menu.Root.ChangeEventDetails,
    ): void {
      value?.(nextOpen, changeDetails);
      if (changeDetails.isCanceled === true) {
        return;
      }
      captureOpenerOnMount = false;
      let byHover = flag && changeDetails.reason === PASSIVE_HOVER_OPEN_REASON,
        ownerDocument =
          changeDetails.trigger?.ownerDocument ??
          popup?.ownerDocument ??
          getDocumentIfAvailable();
      if (!nextOpen) {
        isOpen = false;
        openedThroughChangeEvent = false;
        if (shouldRestoreOpener && ownerDocument !== undefined) {
          let focusTarget = resolvePassiveFinalFocus(
            finalFocus,
            changeDetails.reason === PASSIVE_FOCUS_OUT_REASON && trigger !== null
              ? trigger
              : opener,
          );
          if (focusTarget !== null) {
            restorePassiveOverlayFocus(ownerDocument, popup, focusTarget, !byHover);
          }
        }
        resetOpenerState();
        if (text === "hover") {
          callback("off", true);
        }
        return;
      }
      isOpen = true;
      openedThroughChangeEvent = true;
      pendingFocusReturn = null;
      let focusInsidePopup =
          ownerDocument !== undefined &&
          elementIsWithin(ownerDocument.activeElement, popup),
        inputType = classifyOpenInputType(changeDetails.event),
        nextLevel: PassiveOpenLevel = focusInsidePopup
          ? "off"
          : declinesInitialFocus(initialFocus, inputType)
            ? "declared"
            : byHover
              ? "hover"
              : "off";
      if (!(byHover && focusInsidePopup)) {
        opener = getFocusedElement(ownerDocument);
        trigger = asElement(
          changeDetails.trigger ?? null,
        ) as HTMLElement | null;
        openInput = focusInsidePopup
          ? null
          : {
              type: inputType,
              byHover: byHover,
            };
        shouldRestoreOpener = nextLevel !== "off";
      }
      callback(nextLevel, true);
    },
  };
}
function classifyOpenInputType(event?: Event): PopupInputKind {
  if (event === undefined) {
    return "";
  }
  if ("key" in event) {
    return "keyboard";
  }
  let { type: value } = event;
  if (value === "click" && (event as MouseEvent).detail === 0) {
    return "keyboard";
  }
  if (
    value === "click" ||
    value === "contextmenu" ||
    value.startsWith("mouse") ||
    value.startsWith("pointer") ||
    value.startsWith("touch")
  ) {
    return "mouse";
  }
  return "";
}
function declinesInitialFocus(
  initialFocus: InitialPopupFocus | undefined,
  interactionType: PopupInputKind,
): boolean {
  if (initialFocus === undefined || initialFocus === true) {
    return false;
  }
  if (initialFocus === false) {
    return true;
  }
  let resolvedFocus = initialFocus(interactionType);
  return resolvedFocus === false || resolvedFocus === undefined;
}
function getDocumentIfAvailable(): Document | undefined {
  if (typeof document === "undefined") {
    return undefined;
  } else {
    return document;
  }
}
function resolvePassiveFinalFocus(
  finalFocus: PopupFocus | null | undefined,
  fallbackElement: FocusableElement | null,
): FocusableElement | null {
  if (finalFocus === false) {
    return null;
  }
  if (
    finalFocus === undefined ||
    finalFocus === true ||
    finalFocus === null ||
    typeof finalFocus === "function"
  ) {
    return fallbackElement;
  }
  return finalFocus.current ?? fallbackElement;
}
function getFocusedElement(ownerDocument: Document | undefined): HTMLElement | null {
  let value = asElement(
    ownerDocument?.activeElement ?? null,
  ) as HTMLElement | null;
  if (value === null || value === ownerDocument?.body) {
    return null;
  } else {
    return value;
  }
}
function elementIsWithin(node: Node | null, container: Node | null): boolean {
  return node !== null && container !== null && container.contains(node);
}
function restorePassiveOverlayFocus(
  documentObject: Document,
  popup: HTMLElement | null,
  opener: FocusableElement,
  blurBeforeRestore: boolean,
): void {
  queueMicrotask(() => {
    let activeElement = documentObject.activeElement,
      value = elementIsWithin(activeElement, popup);
    if (
      (activeElement === null ||
        activeElement === documentObject.body ||
        value) &&
      opener.isConnected &&
      opener !== activeElement
    ) {
      let elementToBlur =
        blurBeforeRestore && value
          ? asElement(activeElement)
          : null;
      if (elementToBlur !== null) {
        blurWithSafeRelatedTarget(elementToBlur as FocusableElement);
      }
      opener.focus({
        preventScroll: true,
      });
    }
  });
}
function usePassiveOpenContext(isRoot: boolean): {
  cell: PassiveOpenCell | null;
  root: PassiveOpenCell | null;
} {
  let value = reactPassiveOpen.useContext(passiveOpenStateContext);
  if (isRoot) {
    return {
      cell: value,
      root: value,
    };
  } else {
    return {
      cell: value,
      root: null,
    };
  }
}
function useMenuPassiveFocusProps(): Pick<PassivePopupProps, "tabIndex"> {
  if (reactPassiveOpen.useContext(passiveFocusDeclinedContext)) {
    return passiveDeclinedFocusProps;
  } else {
    return passiveDefaultFocusProps;
  }
}
function PassiveOpenGate({
  cell: cell,
  nested: nested,
  children: children,
}: PassiveGateProps): React.ReactElement {
  useUiLocale();
  let value = reactPassiveOpen.useSyncExternalStore(
      cell === null ? subscribePassiveOpenNoop : cell.subscribe,
      cell === null ? getPassiveOffSnapshot : cell.getLevel,
      getPassiveOffSnapshot,
    ),
    effectiveLevel =
      cell === null ? "off" : nested && value === "hover" ? "off" : value;
  return (
    <passiveFocusDeclinedContext.Provider value={effectiveLevel === "declared"}>
      {[effectiveLevel === "declared" && !nested && cell !== null ? (
          <PassiveOpenKeyboardBridge cell={cell} />
        ) : null, children(
          cell === null || effectiveLevel === "off"
            ? unchangedPopupProps
            : effectiveLevel === "hover"
              ? (popupProps: PassivePopupProps) => ({
                  ...popupProps,
                  tabIndex: undefined,
                  onFocus(
                    focusEvent: Parameters<
                      NonNullable<PassivePopupProps["onFocus"]>
                    >[0],
                  ): void {
                    popupProps.onFocus?.(focusEvent);
                    cell.engage();
                  },
                })
              : (popupProps: PassivePopupProps) => ({
                  ...popupProps,
                  tabIndex: undefined,
                  finalFocus: false,
                  onMouseDown(
                    event: Parameters<
                      NonNullable<PassivePopupProps["onMouseDown"]>
                    >[0],
                  ): void {
                    popupProps.onMouseDown?.(event);
                    if (!shouldAllowPopupPointerFocus(event)) {
                      event.preventDefault();
                    }
                  },
                  onKeyDown(
                    event: Parameters<
                      NonNullable<PassivePopupProps["onKeyDown"]>
                    >[0],
                  ): void {
                    popupProps.onKeyDown?.(event);
                    if (
                      !event.nativeEvent.isComposing &&
                      passiveOpenEngagementKeys.has(event.key)
                    ) {
                      cell.engage();
                    }
                  },
                }),
        )]}
    </passiveFocusDeclinedContext.Provider>
  );
}
function PassiveOpenKeyboardBridge({
  cell: cell,
}: {
  cell: PassiveOpenCell;
}): null {
  reactPassiveOpen.useEffect(() => {
    let value = cell.getTrigger();
    if (value === null) {
      return;
    }
    let callback = (event: KeyboardEvent): void => {
      if (
        event.isComposing ||
        event.key === "Tab" ||
        passiveOpenModifierKeys.has(event.key)
      ) {
        return;
      }
      reactDomPassiveOpen.flushSync(() => {
        cell.engage();
      });
      if (
        (event.key !== "ArrowDown" && event.key !== "ArrowUp") ||
        value.ownerDocument.activeElement !== value
      ) {
        return;
      }
      let popup = cell.getPopup(),
        enabledItems =
          popup === null
            ? []
            : Array.from(
                popup.querySelectorAll(
                  '[role^="menuitem"]:not([data-disabled])',
                ),
              ),
        selectedItem =
          event.key === "ArrowDown" ? enabledItems[0] : enabledItems[enabledItems.length - 1],
        focusTarget = asElement(selectedItem ?? null) as HTMLElement | null;
      if (focusTarget !== null && focusTarget.hasAttribute("data-highlighted")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        focusTarget.focus({
          preventScroll: true,
        });
      }
    };
    value.addEventListener("keydown", callback);
    return () => {
      value.removeEventListener("keydown", callback);
    };
  }, [cell]);
  return null;
}
function isCanceledOpenWithinTrigger(
  changeDetails: import("@base-ui/react/menu").Menu.Root.ChangeEventDetails,
): boolean {
  if (changeDetails.reason !== "cancel-open") {
    return false;
  }
  let value = changeDetails.trigger ?? null,
    eventTarget = changeDetails.event?.target ?? null;
  if (value === null || eventTarget === null || !("nodeType" in eventTarget)) {
    return false;
  }
  let targetNode = eventTarget as Node;
  if (value.contains(targetNode)) {
    return true;
  }
  let attribute = value.getAttribute("aria-controls");
  return (
    (attribute
      ? value.ownerDocument.getElementById(attribute)
      : null
    )?.contains(targetNode) ?? false
  );
}
function useTrackedMenuTrigger(
  onOpenChange: MenuChange | undefined,
  refuseCanceledTriggerOpen: boolean = false,
): {
  triggerRef: React.RefObject<HTMLElement | null>;
  onOpenChange: MenuChange;
} {
  let triggerRef = reactMenuOpener.useRef<HTMLElement | null>(null);
  return {
    triggerRef: triggerRef,
    onOpenChange: useStableCallback(
      (
        nextOpen: boolean,
        changeDetails: import("@base-ui/react/menu").Menu.Root.ChangeEventDetails,
      ) => {
        if (
          !nextOpen &&
          refuseCanceledTriggerOpen &&
          isCanceledOpenWithinTrigger(changeDetails)
        ) {
          changeDetails.cancel?.();
          return;
        }
        triggerRef.current =
          (changeDetails.trigger as HTMLElement | undefined) ?? null;
        onOpenChange?.(nextOpen, changeDetails);
      },
    ),
  };
}
function useMenuOpenerRef(): React.RefObject<HTMLElement | null> | undefined {
  return reactMenuOpener.useContext(menuOpenerRefContext);
}
function useMenuOwnerRef(
  triggerRef: React.RefObject<HTMLElement | null> | undefined,
  finalFocus: PopupFocus | null | undefined,
): React.RefCallback<HTMLElement> {
  let value = reactMenuOpener.useContext(menuOpenerRefContext),
    ref = reactMenuOpener.useRef(finalFocus);
  useIsomorphicLayoutEffect(() => {
    ref.current = finalFocus;
  }, [finalFocus]);
  let callback = reactMenuOpener.useCallback(() => {
    let fallbackOwner =
        triggerRef !== undefined ? triggerRef.current : (value?.current ?? null),
      current = ref.current;
    if (current === false || typeof current === "function") {
      return null;
    }
    if (current === undefined || current === true || current === null) {
      return fallbackOwner;
    }
    return current.current ?? fallbackOwner;
  }, [triggerRef, value]);
  return reactMenuOpener.useCallback(
    (popup: HTMLElement | null) => {
      if (popup !== null) {
        registerOverlayOwner(popup, callback);
      }
    },
    [callback],
  );
}
function readPopupPlacement(element: Element): PopupPlacement {
  return {
    side: (element.getAttribute("data-side") || undefined) as PopupPlacement["side"],
    align: (element.getAttribute("data-align") || undefined) as PopupPlacement["align"],
  };
}
function arePopupPlacementsEqual(
  previousPlacement: PopupPlacement | null,
  nextPlacement: PopupPlacement,
): boolean {
  return (
    previousPlacement !== null &&
    previousPlacement.side === nextPlacement.side &&
    previousPlacement.align === nextPlacement.align
  );
}
function placementNeedsBottomHold(placement: PopupPlacement | null): boolean {
  return (
    placement?.side === "top" ||
    (placement?.side !== undefined &&
      placement.side !== "bottom" &&
      placement.align === "end")
  );
}
function useStablePopupPlacement({
  enabled: enabled,
  side: side,
  align: align,
}: PopupAnimationInput): Layers.StablePopupPlacement {
  let [value, setSettledPlacement] =
      reactStablePopupPlacement.useState<PopupPlacement | null>(null),
    [observedPlacement, setObservedPlacement] =
      reactStablePopupPlacement.useState<PopupPlacement | null>(null),
    [heldHeight, setHeldHeight] = reactStablePopupPlacement.useState<
      number | undefined
    >(),
    ref = reactStablePopupPlacement.useRef<HTMLElement | null>(null),
    holdBottomRef = reactStablePopupPlacement.useRef(false),
    stopPositionerObservationRef = reactStablePopupPlacement.useRef<(() => void) | null>(null),
    callback = reactStablePopupPlacement.useCallback(
      (element: HTMLElement | null): void => {
        stopPositionerObservationRef.current?.();
        stopPositionerObservationRef.current = null;
        if (!element) {
          setSettledPlacement(null);
          setObservedPlacement(null);
          holdBottomRef.current = false;
          return;
        }
        let ownerWindow = element.ownerDocument.defaultView ?? window,
          canScheduleFrame = typeof ownerWindow.requestAnimationFrame === "function",
          index = 0,
          elapsedFrames = 0,
          settlePlacement = () => {
            elapsedFrames += 1;
            if (elapsedFrames < POPUP_PLACEMENT_SETTLE_FRAMES) {
              index = ownerWindow.requestAnimationFrame(settlePlacement);
              return;
            }
            index = 0;
            let measuredPlacement = readPopupPlacement(element);
            setSettledPlacement((previousPlacement: PopupPlacement | null) =>
              arePopupPlacementsEqual(previousPlacement, measuredPlacement) ? previousPlacement : measuredPlacement,
            );
          },
          observePlacement = () => {
            let measuredPlacement = readPopupPlacement(element);
            setObservedPlacement((previousPlacement: PopupPlacement | null) =>
              arePopupPlacementsEqual(previousPlacement, measuredPlacement) ? previousPlacement : measuredPlacement,
            );
            holdBottomRef.current = placementNeedsBottomHold(measuredPlacement);
            if (!holdBottomRef.current) {
              let popupHeight = ref.current?.getBoundingClientRect().height;
              setHeldHeight(
                popupHeight !== undefined && popupHeight > 0 ? popupHeight : undefined,
              );
            }
            elapsedFrames = 0;
            if (canScheduleFrame && index === 0) {
              index = ownerWindow.requestAnimationFrame(settlePlacement);
            }
          };
        observePlacement();
        let observer = new MutationObserver(observePlacement);
        observer.observe(element, {
          attributes: true,
          attributeFilter: ["data-side", "data-align"],
        });
        stopPositionerObservationRef.current = () => {
          observer.disconnect();
          if (index !== 0) {
            ownerWindow.cancelAnimationFrame(index);
          }
        };
      },
      [],
    ),
    resizeObserverRef = reactStablePopupPlacement.useRef<ResizeObserver | null>(null),
    attachPopup = reactStablePopupPlacement.useCallback(
      (popup: HTMLElement | null): void => {
        resizeObserverRef.current?.disconnect();
        resizeObserverRef.current = null;
        ref.current = popup;
        if (!popup) {
          setHeldHeight(undefined);
          return;
        }
        if (!enabled) {
          return;
        }
        let measurePopupHeight = () => {
          let height = popup.getBoundingClientRect().height;
          if (height > 0) {
            setHeldHeight((previousHeight: number | undefined) =>
              holdBottomRef.current && previousHeight !== undefined && height <= previousHeight
                ? previousHeight
                : height,
            );
          }
        };
        measurePopupHeight();
        if (typeof ResizeObserver !== "undefined") {
          let observer = new ResizeObserver(measurePopupHeight);
          observer.observe(popup);
          resizeObserverRef.current = observer;
        }
      },
      [enabled],
    ),
    heldPlacement: Layers.PopupHeldPlacement | null =
      enabled && placementNeedsBottomHold(observedPlacement) && heldHeight !== undefined
        ? {
            positionerStyle: {
              minHeight: `min(${Math.floor(heldHeight)}px, var(--available-height))`,
              display: "flex",
              flexDirection: "column",
              justifyContent: "flex-end",
            },
            positionerClassName: heldPositionerClasses,
            popupClassName: heldPopupClasses,
          }
        : null;
  return {
    positionerRef: enabled ? callback : undefined,
    popupRef: attachPopup,
    side: enabled ? (value?.side ?? side) : side,
    align: enabled ? (value?.align ?? align) : align,
    held: heldPlacement,
  };
}
function resolvePlatformWindow(ownerWindow?: Window): Window | undefined {
  return ownerWindow ?? (typeof window === "undefined" ? undefined : window);
}
function matchesWindowMediaQuery(mediaQuery: string, ownerWindow?: Window): boolean {
  let value = resolvePlatformWindow(ownerWindow);
  return (
    typeof value?.matchMedia === "function" && value.matchMedia(mediaQuery).matches
  );
}
function usesImmediateModalRelease(ownerWindow?: Window): boolean {
  let value = resolvePlatformWindow(ownerWindow);
  if (value?.navigator?.userAgent?.includes(ELECTRON_USER_AGENT_TOKEN)) {
    return true;
  }
  return !(
    matchesWindowMediaQuery(TOUCH_DEVICE_QUERY, value) &&
    (value?.navigator?.maxTouchPoints ?? 0) > 0
  );
}
function makeOutsidePortalInert(element: HTMLElement): () => void {
  let items: Element[] = [],
    callback = (target: Element) => {
      let referenceCount = modalInertRefCounts.get(target) ?? 0;
      if (referenceCount === 0) {
        if (target.hasAttribute("inert")) {
          return;
        }
        target.setAttribute("inert", "");
        target.setAttribute("data-cds-sheet-inert", "");
      }
      modalInertRefCounts.set(target, referenceCount + 1);
      items.push(target);
    },
    makeTreeInert = (subtree: Element) => {
      if (
        inertExcludedTags.has(subtree.tagName) ||
        subtree.matches(MODAL_INERT_LIVE_REGION_SELECTOR)
      ) {
        return;
      }
      if (subtree.querySelector(MODAL_INERT_LIVE_REGION_SELECTOR) === null) {
        callback(subtree);
        return;
      }
      for (let child of Array.from(subtree.children)) {
        makeTreeInert(child);
      }
    },
    value = element,
    body = element.ownerDocument.body;
  while (value !== null && value !== body && value.parentElement !== null) {
    let parentElement = value.parentElement,
      portalAncestor = value;
    for (let sibling of Array.from(parentElement.children)) {
      if (sibling !== portalAncestor) {
        makeTreeInert(sibling);
      }
    }
    value = parentElement;
  }
  return () => {
    for (let target of items) {
      let remainingReferences = (modalInertRefCounts.get(target) ?? 1) - 1;
      if (remainingReferences <= 0) {
        modalInertRefCounts.delete(target);
        if (target.hasAttribute("data-cds-sheet-inert")) {
          target.removeAttribute("inert");
          target.removeAttribute("data-cds-sheet-inert");
        }
      } else {
        modalInertRefCounts.set(target, remainingReferences);
      }
    }
  };
}
function useModalPortalInert({
  node: node,
  open: open,
  liftOnClose: liftOnClose,
}: Layers.ModalPortalInertOptions): () => void {
  let value = useCdsWindow(),
    getReleaseTiming = useOptionalStableCallback(liftOnClose),
    ref = reactModalPortalInert.useRef<(() => void) | null>(null),
    finishDeferredReleaseRef = reactModalPortalInert.useRef<(() => void) | null>(null);
  useIsomorphicLayoutEffect(() => {
    if (!open || node === null || value === undefined) {
      return;
    }
    let inertFrame = value.requestAnimationFrame(() => {
      if (ref.current === null) {
        let portalContainer = findOverlayPortalContainer(node);
        if (portalContainer !== null) {
          ref.current = makeOutsidePortalInert(portalContainer);
        }
      }
    });
    return () => {
      value.cancelAnimationFrame(inertFrame);
      let current = ref.current;
      ref.current = null;
      if (current === null) {
        return;
      }
      if (
        (getReleaseTiming?.() ?? "now") === "now" ||
        !canDelayModalInertRelease(value)
      ) {
        current();
        return;
      }
      let finishDeferredRelease = releaseInertAfterPaint(value, current, () => {
        if (finishDeferredReleaseRef.current === finishDeferredRelease) {
          finishDeferredReleaseRef.current = null;
        }
      });
      finishDeferredReleaseRef.current = finishDeferredRelease;
    };
  }, [node, open, value, getReleaseTiming]);
  return reactModalPortalInert.useCallback(() => finishDeferredReleaseRef.current?.(), []);
}
function canDelayModalInertRelease(ownerWindow: Window): boolean {
  return (
    !usesImmediateModalRelease(ownerWindow) &&
    !isReducedMotion() &&
    ownerWindow.document.visibilityState !== "hidden"
  );
}
function releaseInertAfterPaint(
  ownerWindow: Window,
  release: () => void,
  onReleased: () => void,
): () => void {
  let ownerDocument = ownerWindow.document,
    flag = false,
    callback = () => {
      if (flag) {
        return;
      }
      flag = true;
      ownerWindow.cancelAnimationFrame(value);
      ownerWindow.removeEventListener("pointerdown", callback, true);
      ownerWindow.removeEventListener("keydown", callback, true);
      ownerWindow.removeEventListener("pagehide", callback);
      ownerDocument.removeEventListener("visibilitychange", handleVisibilityChange);
      release();
      onReleased();
    },
    handleVisibilityChange = () => {
      if (ownerDocument.visibilityState === "hidden") {
        callback();
      }
    },
    value = ownerWindow.requestAnimationFrame(() => {
      value = ownerWindow.requestAnimationFrame(callback);
    });
  ownerWindow.addEventListener("pointerdown", callback, true);
  ownerWindow.addEventListener("keydown", callback, true);
  ownerWindow.addEventListener("pagehide", callback);
  ownerDocument.addEventListener("visibilitychange", handleVisibilityChange);
  return callback;
}
function findOverlayPortalContainer(
  element: HTMLElement,
): HTMLElement | null {
  let body = element.ownerDocument.body,
    value: HTMLElement | null = element,
    topmostAncestor: HTMLElement | null = null;
  while (value !== null && value !== body) {
    if (
      value.hasAttribute("data-base-ui-portal") ||
      value.hasAttribute("data-cds-portal")
    ) {
      return value;
    }
    topmostAncestor = value;
    value = value.parentElement;
  }
  return topmostAncestor;
}
function preventModalTabNavigation(
  event: React.KeyboardEvent<HTMLElement>,
): void {
  if (event.key === "Tab") {
    event.preventDefault();
    event.stopPropagation();
  }
}
export {
  arePopupPlacementsEqual,
  calculateScrollbarThickness,
  canDelayModalInertRelease,
  classifyOpenInputType,
  closestWithinElement,
  createOverlayStack,
  createPassiveOpenState,
  declinesInitialFocus,
  desktopPlatformUserAgentPattern,
  DOCUMENT_NODE_TYPE,
  DRAGGABLE_ELEMENT_SELECTOR,
  ELECTRON_USER_AGENT_TOKEN,
  elementIsWithin,
  findOverlayPortalContainer,
  FORM_POINTER_FOCUS_SELECTOR,
  getDocumentIfAvailable,
  getFocusedElement,
  getPassiveOffSnapshot,
  heldPopupClasses,
  heldPositionerClasses,
  inertExcludedTags,
  initializeCdsLink,
  initializeCdsPlatform,
  initializeCdsRoot,
  initializeClickToFocus,
  initializeElementWindow,
  initializeHrefWhitespace,
  initializeLinkTargets,
  initializeMenuItemVariants,
  initializeMenuOpener,
  initializeMenuOverlayRegistration,
  initializeMenuPopupElement,
  initializeModalPortalInert,
  initializeModalReleasePlatform,
  initializeOverlayFocus,
  initializeOverlayOwners,
  initializeOverlaySelector,
  initializeOverlayStack,
  initializePassiveOpen,
  initializePopupPointerFocus,
  initializeStablePopupPlacement,
  INTERACTIVE_CLICK_TARGET_SELECTOR,
  interceptEscapeForInnerOverlay,
  isCanceledOpenWithinTrigger,
  isDocumentCurrentTarget,
  isScrollbarPointerPosition,
  isTextEntryTarget,
  jsxMenuPopupElement,
  jsxPassiveOpen,
  makeOutsidePortalInert,
  matchesWindowMediaQuery,
  MAX_OVERLAY_OWNER_DEPTH,
  menuItemDescriptionPaddingClass,
  menuItemVariants,
  MenuOpenerProvider,
  menuOpenerRefContext,
  menuOverlayAttributes,
  MenuPopupElement,
  MODAL_INERT_LIVE_REGION_SELECTOR,
  modalInertRefCounts,
  OPEN_OVERLAY_SELECTOR_VQ5,
  OVERLAY_ATTRIBUTE,
  overlayOwnerResolvers,
  overlayStackContext,
  PASSIVE_FOCUS_OUT_REASON,
  PASSIVE_HOVER_OPEN_REASON,
  passiveDeclinedFocusProps,
  passiveDefaultFocusProps,
  passiveFocusDeclinedContext,
  passiveOpenEngagementKeys,
  PassiveOpenGate,
  PassiveOpenKeyboardBridge,
  passiveOpenModifierKeys,
  passiveOpenStateContext,
  placementNeedsBottomHold,
  POPUP_PLACEMENT_SETTLE_FRAMES,
  preventModalTabNavigation,
  reactClickToFocus,
  reactDomPassiveOpen,
  reactMenuOpener,
  reactMenuOverlayRegistration,
  reactMenuPopupElement,
  reactModalPortalInert,
  reactOverlayFocus,
  reactOverlayStack,
  reactPassiveOpen,
  reactStablePopupPlacement,
  readPopupPlacement,
  releaseInertAfterPaint,
  resolveConnectedRefElement,
  resolveFinalFocusTarget,
  resolvePassiveFinalFocus,
  resolvePlatformWindow,
  restorePassiveOverlayFocus,
  SELECT_ELEMENT_SELECTOR,
  shouldAllowPopupPointerFocus,
  subscribePassiveOpenNoop,
  TOUCH_DEVICE_QUERY,
  unchangedPopupProps,
  useCaptureOverlayOpener,
  useClickToFocus,
  useMenuOpenerRef,
  useMenuOverlayRegistration,
  useMenuOwnerRef,
  useMenuPassiveFocusProps,
  useModalPortalInert,
  useOverlayFinalFocus,
  useOverlayFocusReturn,
  usePassiveOpenContext,
  usePassiveOpenState,
  useRegisterInnerOverlay,
  usesImmediateModalRelease,
  useStablePopupPlacement,
  useTrackedMenuTrigger,
};
