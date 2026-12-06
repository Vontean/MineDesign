import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
import type * as I from "../contracts/interactions";
import type * as C from "../contracts/controls";
import type * as O from "../contracts/overlays";
import type * as D from "../contracts/dom";
import type * as React from "react";
import type {
  CallbackRef,
  RefCleanup,
  OverlayKind,
  LayerProps,
  LayerValue,
  LayerRenderProps,
  CustomStyle,
} from "../contracts/dom";
/** Restored application module; prepare first, initialize in original order. */
import { cn, initializeClassNames } from "@minedesign/cds/theme/class-names";
import { clsx, initializeNpmDependency, loadJsxNamespace, loadReactNamespace } from "../dependencies";
import { initializeOnce, toModuleNamespace } from "../module-helpers";
import { asElement, useStableCallback } from "@minedesign/cds/hooks/stable-callback";
import { ensureDocumentInputObserver } from "@minedesign/cds/dom/input-observation";
import { useIsomorphicLayoutEffect } from "@minedesign/cds/hooks/layout-effect";
import { createSafeMutationObserver, initializeElementAccess, SHEET_SCROLL_ATTRIBUTE } from "./foundation";
import { initializeCdsRoot, MAX_OVERLAY_OWNER_DEPTH, overlayOwnerResolvers } from "./overlays";

var reactTranslations: typeof React;
var translationContext: React.Context<I.TranslationResolver | undefined>;
const initializeTranslations: () => void = initializeOnce(() => {
  reactTranslations = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  translationContext = reactTranslations.createContext<
    I.TranslationResolver | undefined
  >(undefined);
});
var reactMergedRefs: typeof React;
const initializeMergedRefs: () => void = initializeOnce(() => {
  reactMergedRefs = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
});
var reactExperimentalTheme: typeof React;
const createResolvedThemeSnapshot: (
  configuration?: I.ThemeConfiguration | null,
  previous?: I.ThemeSnapshot,
) => I.ThemeSnapshot | undefined = (
  configuration?: I.ThemeConfiguration | null,
  previousSnapshot?: I.ThemeSnapshot,
) => {
  if (
    configuration === null ||
    configuration === undefined ||
    configuration.theme === undefined ||
    configuration.theme === null
  ) {
    return;
  }
  let value = resolveExperimentalTheme(configuration);
  if (
    previousSnapshot !== undefined &&
    previousSnapshot.theme === configuration.theme &&
    previousSnapshot.resolved === value
  ) {
    return previousSnapshot;
  } else {
    return {
      theme: configuration.theme,
      resolved: value,
    };
  }
};
var themeStoreContext: React.Context<I.ThemeStore | undefined>;
var defaultThemeStore: I.ThemeStore;
var reportedThemeErrors: Set<string>;
const initializeExperimentalTheme: () => void = initializeOnce(() => {
  reactExperimentalTheme = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  themeStoreContext = reactExperimentalTheme.createContext<
    I.ThemeStore | undefined
  >(undefined);
  defaultThemeStore = createThemeStore(undefined);
  reportedThemeErrors = new Set();
});
const HTML_NAMESPACE: string = "http://www.w3.org/1999/xhtml";
const SVG_NAMESPACE_GE0: string = "http://www.w3.org/2000/svg";
const initializeElementNamespaces: () => void = () => {};
var reactMenuContexts: typeof React;
var menuTriggerContext: React.Context<O.MenuRootState | null>;
var defaultSubmenuState: O.MenuItemState;
var submenuStateContext: React.Context<O.MenuItemState>;
const FOCUSES_NOTHING_ATTRIBUTE: string = "data-cds-focuses-nothing";
var contextMenuContext: React.Context<boolean>;
var menuBarContext: React.Context<boolean>;
const MENU_ANCHOR_SELECTOR: string = '[data-cds="Menu"], [data-cds="ContextMenu"], [data-cds="DropdownButton"], [data-cds="SplitDropdownButton"], [data-cds="ModelSelector"]';
var menuRootIdentityContext: React.Context<React.RefObject<O.OverlayActions | null> | null>;
var menuIsOpenContext: React.Context<React.RefObject<O.OverlayActions | null> | null>;
const initializeMenuContexts: () => void = initializeOnce(() => {
  reactMenuContexts = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  menuTriggerContext =
    reactMenuContexts.createContext<O.MenuRootState | null>(null);
  defaultSubmenuState = {
    label: null,
    open: false,
  };
  submenuStateContext =
    reactMenuContexts.createContext(defaultSubmenuState);
  contextMenuContext = reactMenuContexts.createContext(false);
  menuBarContext = reactMenuContexts.createContext(false);
  menuRootIdentityContext =
    reactMenuContexts.createContext<React.RefObject<O.OverlayActions | null> | null>(
      null,
    );
  menuIsOpenContext =
    reactMenuContexts.createContext<React.RefObject<O.OverlayActions | null> | null>(
      null,
    );
});
var jsxMenuScrollContent: typeof import("react/jsx-runtime");
const menuScrollClasses: string = "min-h-0 overflow-y-auto scroll-fade-y rounded-[inherit] border-b-[length:var(--cds-ring-inner)] border-transparent p-1";
const menuBodyScrollClasses: string = "min-h-0 flex-1 overflow-y-auto scroll-fade-y border-b-[length:var(--cds-ring-inner)] border-transparent p-1";
const menuHeaderClasses: string = "shrink-0 px-1 pt-1";
const menuFooterClasses: string = "-mt-1 shrink-0 px-1 pb-1";
const MENU_ITEM_HEIGHT_CSS: string = "max(var(--cds-h-control), var(--cds-leading-body))";
const initializeMenuScrollContent: () => void = initializeOnce(() => {
  initializeClassNames();
  initializeNpmDependency();
  jsxMenuScrollContent = toModuleNamespace(
    loadJsxNamespace(),
    1,
  );
});
var reactKeyboardContextMenuFocus: typeof React;
var keyboardContextMenuRoots: WeakMap<object, boolean>;
const initializeKeyboardContextMenuFocus: () => void = initializeOnce(() => {
  initializeMenuContexts();
  reactKeyboardContextMenuFocus = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  keyboardContextMenuRoots = new WeakMap();
});
const TEXT_ENTRY_SELECTOR: string = "input:not([type='hidden']):not([disabled]),[contenteditable]:not([contenteditable='false']),textarea:not([disabled])";
const initializeTextEntrySelector: () => void = () => {};
const initializeSafeBlur: () => void = initializeOnce(() => {
  initializeElementAccess();
});
function interpolateTranslation(
  template: string,
  values?: I.TranslationValues,
) {
  if (!values) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (placeholder: string, messageKey: string) =>
    messageKey in values ? String(values[messageKey]) : placeholder,
  );
}
function translateWithFallback(
  translate: I.TranslationResolver | undefined,
  key: string,
  fallback: string,
  values?: I.TranslationValues,
) {
  return (
    translate?.(key, fallback, values) ||
    interpolateTranslation(fallback, values)
  );
}
function useTranslation(
  key: string,
  fallback: string,
  values?: I.TranslationValues,
) {
  return translateWithFallback(
    reactTranslations.useContext(translationContext),
    key,
    fallback,
    values,
  );
}
function setReactRef<Value>(
  ref: CallbackRef<Value>,
  node: Value | null,
): void | RefCleanup {
  if (typeof ref === "function") {
    return ref(node);
  }
  if (ref) {
    ref.current = node;
  }
}
function mergeRefs<Value>(
  ...refs: CallbackRef<Value>[]
): React.RefCallback<Value> {
  return (node: Value | null) => {
    let value = refs.map((ref) => setReactRef(ref, node));
    if (!value.some((cleanup) => typeof cleanup === "function")) {
      return;
    }
    return () => {
      refs.forEach((ref, index) => {
        let cleanup = value[index];
        if (typeof cleanup === "function") {
          cleanup();
        } else {
          setReactRef(ref, null);
        }
      });
    };
  };
}
function useMergedRefs<Value>(
  firstRef?: CallbackRef<Value>,
  secondRef?: CallbackRef<Value>,
  thirdRef?: CallbackRef<Value>,
): React.RefCallback<Value> {
  return reactMergedRefs.useMemo(
    () => mergeRefs(firstRef, secondRef, thirdRef),
    [firstRef, secondRef, thirdRef],
  );
}
function useStableMergedRef<Value>(
  firstRef: React.RefCallback<Value>,
  secondRef?: CallbackRef<Value>,
): React.RefCallback<Value> {
  let stableFirstRef: React.RefCallback<Value> = useStableCallback(firstRef);
  return useStableCallback((node: Value | null) =>
    mergeRefs(stableFirstRef, secondRef)(node),
  );
}
function resolveExperimentalTheme(
  configuration: I.ThemeConfiguration,
): unknown {
  try {
    return configuration.resolve?.(configuration.theme);
  } catch (value: unknown) {
    reportThemeErrorOnce(
      '<CdsRoot experimental.theme> could not resolve the theme "' +
        String(configuration.theme.id) +
        '", so useTokenValue returns unthemed values. ' +
        (value instanceof Error ? value.message : String(value)),
    );
    return;
  }
}
function createThemeStore(
  configuration?: I.ThemeConfiguration | null,
): I.ThemeStore {
  let listeners = new Set<() => void>(),
    snapshot = createResolvedThemeSnapshot(configuration),
    serverSnapshot = snapshot,
    notify = () => {
      for (let value of listeners) {
        value();
      }
    };
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    getServerSnapshot: () => serverSnapshot,
    getId: () => snapshot?.theme.id,
    set: (nextConfiguration: I.ThemeConfiguration | null | undefined) => {
      let value = createResolvedThemeSnapshot(nextConfiguration, snapshot);
      if (value !== snapshot) {
        snapshot = value;
        notify();
      }
    },
  };
}
function useCdsThemeId(): string | undefined {
  let value =
    reactExperimentalTheme.useContext(themeStoreContext) ?? defaultThemeStore;
  return reactExperimentalTheme.useSyncExternalStore(
    value.subscribe,
    value.getId,
    () => value.getServerSnapshot()?.theme.id,
  );
}
function reportThemeErrorOnce(message: string): void {
  if (reportedThemeErrors.has(message)) {
    return;
  }
  reportedThemeErrors.add(message);
  console.error("cds: " + message);
}
function reportThemeApplicationError(themeId: string, error: unknown) {
  reportThemeErrorOnce(
    '<CdsRoot experimental.theme> could not put the theme "' +
      themeId +
      '" on the page, so the page keeps what it had (no theme, or the previous one) while useTokenValue and useCdsTheme answer for "' +
      themeId +
      '". ' +
      (error instanceof Error ? error.message : String(error)),
  );
}
function disposeThemeApplication(
  cleanupRef: React.RefObject<(() => void) | void>,
): void {
  let cleanup = cleanupRef.current;
  cleanupRef.current = undefined;
  try {
    cleanup?.();
  } catch {}
}
function useExperimentalThemeStore(
  configuration: I.ThemeConfiguration | null | undefined,
  targetRef: React.RefObject<HTMLElement | null>,
) {
  let parentStore = reactExperimentalTheme.useContext(themeStoreContext),
    [ownStore] = reactExperimentalTheme.useState(() =>
      parentStore === undefined
        ? createThemeStore(configuration)
        : defaultThemeStore,
    ),
    isRoot = parentStore === undefined,
    theme = configuration?.theme ?? undefined,
    resolve = configuration?.resolve,
    apply = configuration?.apply,
    applyRef = reactExperimentalTheme.useRef(apply);
  useIsomorphicLayoutEffect(() => {
    applyRef.current = apply;
  }, [apply]);
  let hasApply = apply !== undefined,
    cleanupRef = reactExperimentalTheme.useRef<(() => void) | void>(
      undefined,
    );
  useIsomorphicLayoutEffect(() => {
    if (isRoot) {
      ownStore.set(
        theme === undefined
          ? undefined
          : {
              theme: theme,
              resolve: resolve,
            },
      );
    }
  }, [isRoot, ownStore, theme, resolve]);
  useIsomorphicLayoutEffect(() => {
    let current = targetRef.current,
      applyTheme = applyRef.current;
    if (
      isRoot &&
      theme !== undefined &&
      applyTheme !== undefined &&
      current !== null
    ) {
      try {
        cleanupRef.current = applyTheme(theme, {
          target: current,
        });
      } catch (value: unknown) {
        reportThemeApplicationError(theme.id, value);
      }
    } else {
      disposeThemeApplication(cleanupRef);
    }
  }, [isRoot, theme, hasApply, targetRef]);
  useIsomorphicLayoutEffect(
    () => () => disposeThemeApplication(cleanupRef),
    [],
  );
  reactExperimentalTheme.useEffect(() => {}, [
    configuration === null,
    theme,
    hasApply,
    parentStore,
    targetRef,
  ]);
  return parentStore ?? ownStore;
}
function getElementNamespace(node?: unknown): string | null | undefined {
  let value = node as Element | null | undefined;
  if (value?.nodeType === 1) {
    return value.namespaceURI;
  } else {
    return undefined;
  }
}
function isHtmlElement(node?: unknown): node is HTMLElement {
  return getElementNamespace(node) === HTML_NAMESPACE;
}
function isSvgElement(node?: unknown): node is SVGElement {
  return getElementNamespace(node) === SVG_NAMESPACE_GE0;
}
function createMenuVirtualAnchor(
  menuState: Pick<O.MenuRootState, "triggerRef">,
): {
  readonly contextElement: HTMLElement | undefined;
  getBoundingClientRect(): Omit<DOMRectReadOnly, "toJSON">;
} {
  return {
    get contextElement() {
      return menuState.triggerRef.current ?? undefined;
    },
    getBoundingClientRect: () => {
      let value = menuState.triggerRef.current?.getBoundingClientRect(),
        anchorBounds = menuState.triggerRef.current
          ?.closest(MENU_ANCHOR_SELECTOR)
          ?.getBoundingClientRect(),
        anchorX = anchorBounds?.x ?? value?.x ?? 0,
        triggerY = value?.y ?? 0,
        anchorWidth = anchorBounds?.width ?? value?.width ?? 0,
        triggerHeight = value?.height ?? 0;
      return {
        x: anchorX,
        y: triggerY,
        width: anchorWidth,
        height: triggerHeight,
        top: triggerY,
        left: anchorX,
        right: anchorX + anchorWidth,
        bottom: triggerY + triggerHeight,
      };
    },
  };
}
function warnNestedMenuLayerOffset() {
  console.warn(
    "cds: layerOffset is ignored on nested `Menu.Popup` / `ContextMenu.SubmenuPopup` — a submenu's parent band is the root menu's own band, where the root's click shield sits; joining it would interleave the submenu with the root's own popup and shield — below them at low offsets. Set layerOffset on the root popup instead.",
  );
}
function warnNestedMenuInitialFocus() {
  console.warn(
    "cds: initialFocus is ignored on nested `Menu.Popup` / `ContextMenu.SubmenuPopup` — whether an open moves focus is the root popup's decision and its submenus follow it. Set initialFocus on the root Menu.Popup instead.",
  );
}
function useStableObjectRef<
  Value = HTMLElement,
>(): React.RefObject<Value | null> {
  let [value] = reactMenuContexts.useState<React.RefObject<Value | null>>(
    () => ({
      current: null,
    }),
  );
  return value;
}
function MenuScrollContent({
  header: header,
  headerClassName: headerClassName,
  footer: footer,
  maxVisibleItems: maxVisibleItems,
  fill = false,
  children: children,
}: O.PopupScrollAreaProps) {
  useUiLocale();
  let value =
    maxVisibleItems !== undefined
      ? `calc(${maxVisibleItems} * ${MENU_ITEM_HEIGHT_CSS} + 0.5rem)`
      : undefined;
  if (header || footer) {
    return (
      <div
        className={clsx(
          "flex min-h-0 flex-col overflow-hidden rounded-[inherit]",
          fill && "flex-1",
        )}
      >
        {[header && (
            <div className={cn(menuHeaderClasses, headerClassName)}>
              {header}
            </div>
          ), <div
            style={{
              maxHeight: value,
            }}
            className={`${menuBodyScrollClasses}${header ? " pt-0" : ""}`}
            {...{
              [SHEET_SCROLL_ATTRIBUTE]: "",
            }}
          >
            {children}
          </div>, footer && <div className={menuFooterClasses}>{footer}</div>]}
      </div>
    );
  }
  return (
    <div
      style={{
        maxHeight: value,
      }}
      className={clsx(menuScrollClasses, fill && "flex-1")}
      {...{
        [SHEET_SCROLL_ATTRIBUTE]: "",
      }}
    >
      {children}
    </div>
  );
}
function isKeyboardContextMenuEvent(
  event?: I.ContextMenuInputEvent,
): boolean {
  if (event === undefined || event.type !== "contextmenu") {
    return false;
  }
  let { button: value, pointerType: pointerType } = event;
  return value === -1 && pointerType !== "touch" && pointerType !== "pen";
}
function recordKeyboardContextMenuOpen(
  rootIdentity: object,
  open: boolean,
  changeDetails: I.ContextMenuChange,
): void {
  if (changeDetails.isCanceled) {
    return;
  }
  if (open && isKeyboardContextMenuEvent(changeDetails.event)) {
    keyboardContextMenuRoots.set(rootIdentity, true);
  } else {
    keyboardContextMenuRoots.delete(rootIdentity);
  }
}
function useKeyboardContextMenuInitialFocus(
  popupRef: React.RefObject<HTMLElement | null>,
): void {
  let value = reactKeyboardContextMenuFocus.useContext(
    menuRootIdentityContext,
  );
  reactKeyboardContextMenuFocus.useEffect(() => {
    if (value === null || !keyboardContextMenuRoots.has(value)) {
      return;
    }
    let index = 0,
      count = 3,
      callback = () => {
        let current = popupRef.current,
          activeElement = current?.ownerDocument.activeElement ?? null;
        if (
          current !== null &&
          activeElement !== null &&
          !current.contains(activeElement) &&
          count > 0
        ) {
          count -= 1;
          index = requestAnimationFrame(callback);
          return;
        }
        keyboardContextMenuRoots.delete(value);
        if (current !== null && activeElement === current) {
          current
            .querySelector<HTMLElement>(
              '[role^="menuitem"]:not([data-disabled])',
            )
            ?.focus({
              preventScroll: true,
            });
        }
      };
    index = requestAnimationFrame(callback);
    return () => {
      cancelAnimationFrame(index);
    };
  }, [value, popupRef]);
}
function blurWithSafeRelatedTarget(focusableElement: O.FocusableElement): void {
  let callback = (focusEvent: Event) => {
    let relatedTarget = (focusEvent as FocusEvent).relatedTarget;
    if (
      relatedTarget !== null &&
      relatedTarget !== undefined &&
      asElement(relatedTarget) === null
    ) {
      Object.defineProperty(focusEvent, "relatedTarget", {
        value: null,
        configurable: true,
      });
    }
  };
  focusableElement.addEventListener("focusout", callback, true);
  try {
    focusableElement.blur();
  } finally {
    focusableElement.removeEventListener("focusout", callback, true);
  }
}
function registerOverlayOwner(
  overlayElement: Element,
  resolveOwner: () => O.FocusableElement | null,
): void {
  overlayOwnerResolvers.set(overlayElement, resolveOwner);
}
function getOverlayOwnerAncestors(
  element: Element | null,
): O.FocusableElement[] {
  let items: O.FocusableElement[] = [],
    value: Element | null | undefined = element;
  while (value !== null && items.length < MAX_OVERLAY_OWNER_DEPTH) {
    let entry: (() => O.FocusableElement | null) | undefined =
      overlayOwnerResolvers.get(value);
    if (entry === undefined) {
      value = value.parentElement;
      continue;
    }
    let ownerElement: O.FocusableElement | null = entry();
    if (ownerElement === null || ownerElement === value || items.includes(ownerElement)) {
      break;
    }
    items.push(ownerElement);
    value = ownerElement;
  }
  return items;
}
export {
  blurWithSafeRelatedTarget,
  contextMenuContext,
  createMenuVirtualAnchor,
  createResolvedThemeSnapshot,
  createThemeStore,
  defaultSubmenuState,
  defaultThemeStore,
  disposeThemeApplication,
  FOCUSES_NOTHING_ATTRIBUTE,
  getElementNamespace,
  getOverlayOwnerAncestors,
  HTML_NAMESPACE,
  initializeElementNamespaces,
  initializeExperimentalTheme,
  initializeKeyboardContextMenuFocus,
  initializeMenuContexts,
  initializeMenuScrollContent,
  initializeMergedRefs,
  initializeSafeBlur,
  initializeTextEntrySelector,
  initializeTranslations,
  interpolateTranslation,
  isHtmlElement,
  isKeyboardContextMenuEvent,
  isSvgElement,
  jsxMenuScrollContent,
  keyboardContextMenuRoots,
  MENU_ANCHOR_SELECTOR,
  MENU_ITEM_HEIGHT_CSS,
  menuBarContext,
  menuBodyScrollClasses,
  menuFooterClasses,
  menuHeaderClasses,
  menuIsOpenContext,
  menuRootIdentityContext,
  menuScrollClasses,
  MenuScrollContent,
  menuTriggerContext,
  mergeRefs,
  reactExperimentalTheme,
  reactKeyboardContextMenuFocus,
  reactMenuContexts,
  reactMergedRefs,
  reactTranslations,
  recordKeyboardContextMenuOpen,
  registerOverlayOwner,
  reportedThemeErrors,
  reportThemeApplicationError,
  reportThemeErrorOnce,
  resolveExperimentalTheme,
  setReactRef,
  submenuStateContext,
  SVG_NAMESPACE_GE0,
  TEXT_ENTRY_SELECTOR,
  themeStoreContext,
  translateWithFallback,
  translationContext,
  useCdsThemeId,
  useExperimentalThemeStore,
  useKeyboardContextMenuInitialFocus,
  useMergedRefs,
  useStableMergedRef,
  useStableObjectRef,
  useTranslation,
  warnNestedMenuInitialFocus,
  warnNestedMenuLayerOffset,
};
