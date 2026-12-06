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
import {
  lucideIcons,
  lucideRotations,
} from "@minedesign/cds/components/lucide-icons";
import {
  ComponentsIconAnimationDurations,
  ComponentsIconAnimationDurationsOut,
  ComponentsIconAnimationEasings,
  ComponentsIconIconsValue,
  ComponentsIconLoopSubscribers,
  ComponentsIconResolvedValue,
  ComponentsIconSubscribers,
  ComponentsIconWghtValue,
  maxIconFontWeight,
  minIconFontWeight,
} from "@minedesign/cds/components/icon";
import { scaleCssPixels } from "@minedesign/cds/platform/root-font-size";
import { cn, initializeClassNames } from "@minedesign/cds/theme/class-names";
import { clsx, initializeNpmDependency, loadJsxNamespace, loadReactNamespace } from "../dependencies";
import { initializeOnce, toModuleNamespace } from "../module-helpers";
import { asElement, createSafeMutationObserver, initializeDocumentFont, initializeElementAccess, initializeEventCallbacks, initializeFeatureFlags, initializeInputDismissalTracking, initializeIsomorphicLayoutEffect, initializeSafeObservers, SHEET_SCROLL_ATTRIBUTE, trackInputForElement, useDocumentFont, useEventCallback, useFeatureFlagAttribute, useIsomorphicLayoutEffect } from "./foundation";
import { getControlSizeAttributes, getMonospaceOverrideStyle, getSurfaceBackgroundStyle, initializeCdsRoot, isPortalRootContext, MAX_OVERLAY_OWNER_DEPTH, overlayOwnerResolvers, portalDensityContext, surfaceBackgroundContext, useColorMode, useDensity, useFont, useMonospaceFont, usePageBackground, usePlatform, useRootElement, useRootWindow, useSurfaceBackground } from "./overlays";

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
var reactLayers: typeof React;
var jsxLayers: typeof import("react/jsx-runtime");
const LAYER_BAND_SIZE: number = 100;
const TOAST_LAYER_BASE: number = 9000;
var layerBaseContext: React.Context<number>;
var overlayLayerOffsets: Record<OverlayKind, number>;
const portalLayerClasses: string = "[&>*]:z-[var(--cds-portal-z)]";
const initializeLayers: () => void = initializeOnce(() => {
  initializeClassNames();
  reactLayers = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  jsxLayers = toModuleNamespace(
    loadJsxNamespace(),
    1,
  );
  layerBaseContext = reactLayers.createContext(0);
  (CdsLayer as React.FunctionComponent<LayerProps>).displayName =
    "CdsLayer";
  overlayLayerOffsets = {
    modal: 40,
    tooltip: 30,
    contextmenu: 30,
    popover: 20,
    menu: 20,
    combobox: 20,
    coachmark: 10,
  };
  (
    CdsLayerVarBridge as React.FunctionComponent<
      React.PropsWithChildren<{
        className?: string;
      }>
    >
  ).displayName = "CdsLayerVarBridge";
});
var reactMergedRefs: typeof React;
const initializeMergedRefs: () => void = initializeOnce(() => {
  initializeEventCallbacks();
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
  initializeIsomorphicLayoutEffect();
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
var reactActivityHide: typeof React;
var jsxActivityHide: typeof import("react/jsx-runtime");
var activityHideElementsContext: React.Context<Set<Element> | null>;
const initializeCloseOnActivityHide: () => void = initializeOnce(() => {
  initializeElementNamespaces();
  reactActivityHide = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  jsxActivityHide = toModuleNamespace(
    loadJsxNamespace(),
    1,
  );
  activityHideElementsContext =
    reactActivityHide.createContext<Set<Element> | null>(null);
});
var modalCatcherDragSession: I.ModalCatcherDragSession | null = null;
var modalCatcherDragEndEvents: string[];
const initializeModalCatcher: () => void = initializeOnce(() => {
  initializeElementAccess();
  modalCatcherDragEndEvents = ["dragend", "drop", "pointerdown"];
});
var reactPointerDismissal: typeof React;
var jsxPointerDismissal: typeof import("react/jsx-runtime");
var pointerDismissalContext: React.Context<boolean>;
const initializePointerDismissal: () => void = initializeOnce(() => {
  reactPointerDismissal = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  jsxPointerDismissal = toModuleNamespace(
    loadJsxNamespace(),
    1,
  );
  pointerDismissalContext = reactPointerDismissal.createContext(false);
});
var reactSkeletonContexts: typeof React;
var jsxSkeletonContexts: typeof import("react/jsx-runtime");
var skeletonActiveContext: React.Context<boolean>;
var skeletonElementContext: React.Context<C.SkeletonTag>;
var skeletonGroupContext: React.Context<number | null>;
var skeletonShownStoreContext: React.Context<C.SkeletonShownStore | null>;
const initializeSkeletonContexts: () => void = initializeOnce(() => {
  reactSkeletonContexts = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  jsxSkeletonContexts = toModuleNamespace(
    loadJsxNamespace(),
    1,
  );
  skeletonActiveContext = reactSkeletonContexts.createContext(false);
  skeletonElementContext =
    reactSkeletonContexts.createContext<C.SkeletonTag>("div");
  skeletonGroupContext = reactSkeletonContexts.createContext<number | null>(
    null,
  );
  skeletonShownStoreContext =
    reactSkeletonContexts.createContext<C.SkeletonShownStore | null>(null);
});
var jsxPortalRoot: typeof import("react/jsx-runtime");
const initializePortalRoot: () => void = initializeOnce(() => {
  initializeDocumentFont();
  initializeFeatureFlags();
  initializeInputDismissalTracking();
  initializeExperimentalTheme();
  initializeClassNames();
  initializeCdsRoot();
  initializeCloseOnActivityHide();
  initializeModalCatcher();
  initializePointerDismissal();
  initializeMergedRefs();
  initializeSkeletonContexts();
  jsxPortalRoot = toModuleNamespace(
    loadJsxNamespace(),
    1,
  );
});
var jsxIcons: typeof import("react/jsx-runtime");
var iconSizeMetrics: Record<C.ResolvedIconSize, I.IconSizeMetric>;
var iconSizes: C.ResolvedIconSize[];
const DEFAULT_ICON_SIZE: C.IconSize = "md";
var primaryIconGlyphs: Readonly<Record<string, number>>;
var secondaryIconGlyphs: Readonly<Record<string, number>>;
var animatedIcons: Set<string>;
var loopingIcons: Set<string>;
var animationDurations: Readonly<Record<string, number>>;
var animationExitDurations: Readonly<Record<string, number>>;
var animationEasings: Readonly<Record<string, string>>;
var iconWeightBounds: Record<string, I.IconWeightBounds>;
var MIN_ICON_FONT_WEIGHT: number;
var MAX_ICON_FONT_WEIGHT: number;
var customIconBaseStyle: React.CSSProperties;
var iconFontStyles: Readonly<Record<C.ResolvedIconSize, I.IconSizeStyles>>;
const initializeIcons: () => void = initializeOnce(() => {
  initializeCdsRoot();
  jsxIcons = toModuleNamespace(
    loadJsxNamespace(),
    1,
  );
  iconSizeMetrics = {
    xs: {
      px: 12,
      master: "small",
      stroke: {
        regular: 0.8,
      },
    },
    sm: {
      px: 16,
      master: "small",
      stroke: {
        regular: 1,
        strong: 1.25,
      },
    },
    md: {
      px: 20,
      master: "base",
      stroke: {
        regular: 1.2,
        strong: 1.5,
      },
    },
    lg: {
      px: 24,
      master: "base",
      stroke: {
        regular: 1.4,
      },
    },
    xl: {
      px: 28,
      master: "base",
      stroke: {
        regular: 1.6,
      },
    },
    xxl: {
      px: 32,
      master: "base",
      stroke: {
        regular: 1.8,
      },
    },
  };
  iconSizes = ["xs", "sm", "md", "lg", "xl", "xxl"];
  primaryIconGlyphs = ComponentsIconIconsValue;
  secondaryIconGlyphs = ComponentsIconResolvedValue;
  animatedIcons = ComponentsIconSubscribers;
  loopingIcons = ComponentsIconLoopSubscribers;
  animationDurations = ComponentsIconAnimationDurations;
  animationExitDurations = ComponentsIconAnimationDurationsOut;
  animationEasings = ComponentsIconAnimationEasings;
  iconWeightBounds = ComponentsIconWghtValue;
  [MIN_ICON_FONT_WEIGHT, MAX_ICON_FONT_WEIGHT] = [minIconFontWeight, maxIconFontWeight];
  customIconBaseStyle = {
    flexShrink: 0,
  };
  iconFontStyles = Object.freeze({
    xs: createIconSizeStyles("xs"),
    sm: createIconSizeStyles("sm"),
    md: createIconSizeStyles("md"),
    lg: createIconSizeStyles("lg"),
    xl: createIconSizeStyles("xl"),
    xxl: createIconSizeStyles("xxl"),
  });
});
var reactCollisionPadding: typeof React;
var jsxCollisionPadding: typeof import("react/jsx-runtime");
const DEFAULT_COLLISION_PADDING: number = 5;
var desktopTitlebarStores: WeakMap<Document, D.ExternalStore<number>>;
const getZeroInsetSnapshot: () => number = () => 0;
const subscribeInsetNoop: (listener: () => void) => () => void = () => () => {
  return;
};
var collisionPaddingContext: React.Context<I.CollisionPaddingContext | null>;
const initializeCollisionPadding: () => void = initializeOnce(() => {
  initializeSafeObservers();
  initializeIsomorphicLayoutEffect();
  initializeCdsRoot();
  reactCollisionPadding = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  jsxCollisionPadding = toModuleNamespace(
    loadJsxNamespace(),
    1,
  );
  desktopTitlebarStores = new WeakMap();
  collisionPaddingContext =
    reactCollisionPadding.createContext<I.CollisionPaddingContext | null>(
      null,
    );
});
var elevationSurfaceNames: Record<
  C.SurfaceProps["elevation"],
  C.SurfaceBackground
>;
var elevationShadowClasses: Record<C.SurfaceProps["elevation"], string>;
var surfaceBackgroundClasses: Record<C.SurfaceBackground, string>;
var focusShadowByMode: Record<"light" | "dark", string>;
var dangerFocusShadowByMode: Record<"light" | "dark", string>;
const initializeSurfaces: () => void = initializeOnce(() => {
  elevationSurfaceNames = {
    panel: "surface-2",
    popover: "surface-3",
  };
  elevationShadowClasses = {
    panel: "shadow-panel-sm",
    popover: "shadow-panel",
  };
  surfaceBackgroundClasses = {
    "surface-2": "bg-surface-2",
    "surface-3": "bg-surface-3",
  };
  focusShadowByMode = {
    light:
      "inset 0 0 0 1px var(--cds-page-bg), 0 0 0 1px var(--cds-fill-accent), 0 0 6px 1px var(--cds-bg-accent)",
    dark: "inset 0 0 0 1px var(--cds-page-bg), 0 0 0 1px var(--cds-fill-accent), 0 0 6px 1px hsl(from var(--cds-role-accent-600) h s l / 60%)",
  };
  dangerFocusShadowByMode = {
    light:
      "inset 0 0 0 1px var(--cds-page-bg), 0 0 0 1px var(--cds-fill-danger), 0 0 6px 1px var(--cds-bg-danger)",
    dark: "inset 0 0 0 1px var(--cds-page-bg), 0 0 0 1px var(--cds-fill-danger), 0 0 6px 1px hsl(from var(--cds-role-danger-600) h s l / 60%)",
  };
});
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
function checkLayerBase(nextLayerBase: number, parentLayerBase: number): void {
  return;
}
function CdsLayer({
  children: children,
  base: base,
  render: render,
}: LayerProps): React.ReactElement {
  useUiLocale();
  let value = reactLayers.useContext(layerBaseContext),
    layerBase = base ?? value + LAYER_BAND_SIZE;
  if (base === undefined) {
    checkLayerBase(layerBase, value);
  }
  let renderedLayer =
    render === undefined
      ? null
      : reactLayers.cloneElement(
          render,
          {
            "data-cds": render.props["data-cds"] ?? "CdsLayer",
            style: {
              ...render.props.style,
              zIndex: layerBase,
              "--cds-layer-base": layerBase,
            },
          },
          children,
        );
  return (
    <layerBaseContext.Provider value={layerBase}>
      {renderedLayer ?? (children)}
    </layerBaseContext.Provider>
  );
}
function warnInvalidLayerOffset(source: string, layerOffset: number): void {
  if (
    Number.isInteger(layerOffset) &&
    layerOffset >= 0 &&
    layerOffset < LAYER_BAND_SIZE
  ) {
    return;
  }
  let warning = `cds: ${source} — value must be an integer in [0, ${LAYER_BAND_SIZE}). A non-integer is silently invalid as a z-index (the declaration is dropped and the element falls to z-auto); anything outside the range escapes its band and stacks unpredictably against other overlays.`;
  console.warn(warning);
}
function useDefaultOverlayLayer(overlayKind: OverlayKind): LayerValue {
  return useOverlayLayer(overlayKind);
}
function useOverlayLayer(
  parentBase: OverlayKind,
  layerOffset?: number,
): LayerValue {
  let zIndex = reactLayers.useContext(layerBaseContext);
  if (layerOffset === undefined) {
    let layerBase = zIndex + LAYER_BAND_SIZE;
    checkLayerBase(layerBase, zIndex);
    let overlayZIndex = layerBase + overlayLayerOffsets[parentBase];
    return {
      base: layerBase,
      style: {
        zIndex: overlayZIndex,
        "--cds-layer-base": layerBase,
      },
      portalProps: {
        className: portalLayerClasses,
        style: {
          "--cds-portal-z": overlayZIndex,
          "--cds-layer-base": layerBase,
        },
      },
    };
  }
  warnInvalidLayerOffset(`layerOffset=${layerOffset}`, layerOffset);
  let value = zIndex + layerOffset;
  return {
    base: zIndex,
    style: {
      zIndex: value,
      "--cds-layer-base": zIndex,
    },
    portalProps: {
      className: portalLayerClasses,
      style: {
        "--cds-portal-z": value,
        "--cds-layer-base": zIndex,
      },
    },
  };
}
function useCdsLayerAwareZIndex(layerOffset: number): number {
  let inheritedLayer = reactLayers.useContext(layerBaseContext);
  warnInvalidLayerOffset(
    `useCdsLayerAwareZIndex(${layerOffset})`,
    layerOffset,
  );
  return inheritedLayer + layerOffset;
}
function CdsLayerVarBridge({
  children: children,
  className: className,
}: React.PropsWithChildren<{
  className?: string;
}>): React.ReactElement {
  useUiLocale();
  let value = reactLayers.useContext(layerBaseContext);
  return (
    <div
      className={cn("contents", className)}
      data-cds={"CdsLayerVarBridge"}
      data-cds-layer-var-bridge={""}
      style={
        {
          "--cds-layer-base": value,
        } as CustomStyle
      }
    >
      {children}
    </div>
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
  let stableFirstRef: React.RefCallback<Value> = useEventCallback(firstRef);
  return useEventCallback((node: Value | null) =>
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
function isHiddenByInlineDisplay(element: Element): boolean {
  if (!element.isConnected) {
    return false;
  }
  for (
    let value: Element | null = element;
    value !== null;
    value = value.parentElement
  ) {
    if (isHtmlElement(value) && value.style.display === "none") {
      return true;
    }
  }
  return false;
}
function hasOpenChild(element: Element): boolean {
  for (let value of element.children) {
    if (value.hasAttribute("data-open")) {
      return true;
    }
  }
  return false;
}
function CloseOnActivityHideProvider({
  actionsRef: actionsRef,
  children: children,
}: I.ActivityHideProviderProps) {
  useUiLocale();
  let [value] = reactActivityHide.useState(() => new Set<Element>()),
    ref = reactActivityHide.useRef(false);
  reactActivityHide.useEffect(() => {
    if (ref.current) {
      ref.current = false;
      actionsRef.current?.close?.();
    }
    return () => {
      ref.current = false;
      for (let element of value) {
        if (isHiddenByInlineDisplay(element) && hasOpenChild(element)) {
          ref.current = true;
        }
      }
    };
  }, [actionsRef, value]);
  return (
    <activityHideElementsContext.Provider value={value}>
      {children}
    </activityHideElementsContext.Provider>
  );
}
function useCloseOnActivityHideRef(
  enabled: boolean,
): React.RefObject<HTMLElement | null> {
  let value = reactActivityHide.useContext(activityHideElementsContext),
    ref = reactActivityHide.useRef<HTMLElement>(null);
  reactActivityHide.useEffect(() => {
    let current = ref.current;
    if (!enabled || value === null || current === null) {
      return;
    }
    value.add(current);
    return () => {
      value.delete(current);
    };
  }, [value, enabled]);
  return ref;
}
function getCompanionModalCatcher(
  overlayElement: HTMLElement,
  target: EventTarget | null,
): HTMLElement | null {
  let value = asElement(target) as HTMLElement | null;
  if (value === null || value.parentElement !== overlayElement) {
    return null;
  }
  if (value.childElementCount === 0 && value.style.position === "fixed") {
    return value;
  } else {
    return null;
  }
}
function shouldSuppressModalCatcherFocus(
  overlayElement: HTMLElement,
  target: EventTarget | null,
) {
  let value = getCompanionModalCatcher(overlayElement, target);
  if (value === null) {
    return false;
  }
  let activeElement = asElement(value.ownerDocument.activeElement),
    focusBoundary = overlayElement.parentElement ?? overlayElement;
  return activeElement === null || !focusBoundary.contains(activeElement);
}
function handleModalCatcherPointerDown(
  event: React.PointerEvent<HTMLElement>,
): void {
  if (
    event.pointerType !== "touch" &&
    shouldSuppressModalCatcherFocus(event.currentTarget, event.target)
  ) {
    event.preventDefault();
  }
}
function handleModalCatcherMouseDown(
  event: React.MouseEvent<HTMLElement>,
): void {
  if (shouldSuppressModalCatcherFocus(event.currentTarget, event.target)) {
    event.preventDefault();
  }
}
function handleModalCatcherDragStart(
  event: React.DragEvent<HTMLElement>,
): void {
  let currentTarget = event.currentTarget,
    value: HTMLElement | null = null;
  for (let child of currentTarget.children) {
    if (
      ((value = getCompanionModalCatcher(currentTarget, child)),
      value !== null)
    ) {
      break;
    }
  }
  if (value === null) {
    return;
  }
  let modalCatcher = value;
  if (
    modalCatcherDragSession !== null &&
    modalCatcherDragSession.event === event.nativeEvent
  ) {
    modalCatcher.style.pointerEvents = "none";
    let restoreAll = modalCatcherDragSession.restoreAll;
    modalCatcherDragSession.restoreAll = () => {
      modalCatcher.style.pointerEvents = "";
      restoreAll();
    };
    return;
  }
  modalCatcherDragSession?.restoreAll();
  modalCatcher.style.pointerEvents = "none";
  let ownerDocument = modalCatcher.ownerDocument,
    state = {
      event: event.nativeEvent,
      restoreAll: () => {
        modalCatcher.style.pointerEvents = "";
        for (let eventName of modalCatcherDragEndEvents) {
          ownerDocument.removeEventListener(eventName, callback, true);
        }
        if (modalCatcherDragSession === state) {
          modalCatcherDragSession = null;
        }
      },
    },
    callback = () => state.restoreAll();
  modalCatcherDragSession = state;
  for (let eventName of modalCatcherDragEndEvents) {
    ownerDocument.addEventListener(eventName, callback, true);
  }
}
function ResetSkeletonContexts({
  children: children,
}: React.PropsWithChildren) {
  useUiLocale();
  return (
    <skeletonActiveContext.Provider value={false}>
      <skeletonElementContext.Provider value={"div"}>
        <skeletonShownStoreContext.Provider value={null}>
          <skeletonGroupContext.Provider value={null}>
            {children}
          </skeletonGroupContext.Provider>
        </skeletonShownStoreContext.Provider>
      </skeletonElementContext.Provider>
    </skeletonActiveContext.Provider>
  );
}
function PortalRoot({
  children: children,
  className: className,
  style: style,
  surface: surface,
  density: density,
  companionModalCatcher = false,
  closeOnActivityHide = false,
}: I.PortalRootProps) {
  useUiLocale();
  let value = useCloseOnActivityHideRef(closeOnActivityHide),
    portalRef = useMergedRefs(trackInputForElement, value),
    inheritedDensity = useDensity(),
    resolvedDensity = density ?? inheritedDensity,
    colorMode: "light" | "dark" | undefined = useColorMode(),
    themeId = useCdsThemeId(),
    platform: string | undefined = usePlatform(),
    inheritedFont: string | undefined = useFont(),
    resolvedFont: string | undefined =
      useDocumentFont(inheritedFont === undefined) ?? inheritedFont,
    monospaceFont: string | null | undefined = useMonospaceFont(),
    featureFlagAttribute: string | undefined = useFeatureFlagAttribute(),
    pageBackground: string | undefined = usePageBackground(),
    inheritedSurface: string | undefined = useSurfaceBackground(),
    resolvedSurface = surface ?? inheritedSurface,
    portalStyle: C.DesignStyle | undefined =
      resolvedSurface || monospaceFont !== undefined || style
        ? {
            ...getSurfaceBackgroundStyle(resolvedSurface),
            ...getMonospaceOverrideStyle(monospaceFont),
            ...style,
          }
        : undefined;
  return (
    <div
      ref={portalRef}
      className={cn("cds-root pointer-events-auto", className)}
      data-cds-portal={""}
      data-density={resolvedDensity}
      data-mode={colorMode}
      data-cds-theme={themeId}
      data-platform={platform}
      data-font={resolvedFont}
      data-cds-fizzy-lake={featureFlagAttribute}
      data-page-bg={pageBackground}
      style={portalStyle}
      onPointerDown={
        companionModalCatcher ? handleModalCatcherPointerDown : undefined
      }
      onMouseDown={
        companionModalCatcher ? handleModalCatcherMouseDown : undefined
      }
      onDragStart={
        companionModalCatcher ? handleModalCatcherDragStart : undefined
      }
    >
      <portalDensityContext.Provider value={resolvedDensity}>
        <surfaceBackgroundContext.Provider value={resolvedSurface}>
          <isPortalRootContext.Provider value={true}>
            <pointerDismissalContext.Provider value={false}>
              <ResetSkeletonContexts>{children}</ResetSkeletonContexts>
            </pointerDismissalContext.Provider>
          </isPortalRootContext.Provider>
        </surfaceBackgroundContext.Provider>
      </portalDensityContext.Provider>
    </div>
  );
}
function resolveIconSize(
  size: C.IconSize,
  densitySize: C.ResolvedIconSize,
): C.ResolvedIconSize {
  if (size === "auto") {
    return densitySize;
  }
  if (size === "auto-sm" || size === "auto-lg") {
    return (
      iconSizes[
        iconSizes.indexOf(densitySize) + (size === "auto-lg" ? 1 : -1)
      ] ?? densitySize
    );
  }
  return size;
}
function useDensityIconSize(): C.ResolvedIconSize {
  if (useDensity() === "comfortable") {
    return "md";
  } else {
    return "sm";
  }
}
function useIconSize(size: C.IconSize = DEFAULT_ICON_SIZE) {
  return resolveIconSize(size, useDensityIconSize());
}
function getClosestIconSize(pixels: number): C.ResolvedIconSize {
  let closestSize = iconSizes[0],
    minimumDistance = 1 / 0;
  for (let value of iconSizes) {
    let distance = Math.abs(iconSizeMetrics[value].px - pixels);
    if (distance <= minimumDistance) {
      minimumDistance = distance;
      closestSize = value;
    }
  }
  return closestSize;
}
function calculateIconFontWeight(
  strokeWidth: number,
  masterSize: I.IconMasterSize,
  pixels: number,
) {
  let normalizedWeight = (strokeWidth * masterSize) / pixels,
    { lo: minimumMasterWeight, hi: maximumMasterWeight } =
      iconWeightBounds[`${masterSize}`],
    weightFraction =
      (normalizedWeight - minimumMasterWeight) /
      (maximumMasterWeight - minimumMasterWeight),
    fontWeight =
      MIN_ICON_FONT_WEIGHT +
      (MAX_ICON_FONT_WEIGHT - MIN_ICON_FONT_WEIGHT) * weightFraction;
  return (
    Math.round(
      Math.max(
        MIN_ICON_FONT_WEIGHT,
        Math.min(MAX_ICON_FONT_WEIGHT, fontWeight),
      ) * 10,
    ) / 10
  );
}
function validateIconAccessibility(
  alt: string | undefined,
  ariaProps: React.AriaAttributes,
): void {}
function getCustomIconFontStyle(pixels: number, strokeWidth: number) {
  let masterSize: I.IconMasterSize = pixels <= 18 ? 16 : 20;
  return {
    fontSize: scaleCssPixels(pixels),
    fontWeight: calculateIconFontWeight(strokeWidth, masterSize, pixels),
  };
}
function createIconSizeStyles(size: C.ResolvedIconSize): I.IconSizeStyles {
  let { px: pixels, stroke: stroke } = iconSizeMetrics[size];
  return Object.freeze({
    regular: Object.freeze(getCustomIconFontStyle(pixels, stroke.regular)),
    ...("strong" in stroke && {
      strong: Object.freeze(getCustomIconFontStyle(pixels, stroke.strong)),
    }),
  });
}
function Icon(props: I.IconProps): React.ReactElement {
  useUiLocale();
  let value = useDensityIconSize();
  if (props.customIcon) {
    let {
      customIcon: customSvg,
      size: customSvgSize = DEFAULT_ICON_SIZE,
      alt: customSvgAlt,
      className: customSvgClassName,
      style: customSvgStyle,
      name: unusedIconName,
      icon: unusedIcon,
      animated: unusedAnimated,
      ...svgProps
    } = props;
    validateIconAccessibility(customSvgAlt, svgProps);
    let px2 = iconSizeMetrics[resolveIconSize(customSvgSize, value)].px,
      fontSize = scaleCssPixels(px2);
    return (
      <svg
        data-cds={"Icon"}
        width={"1em"}
        height={"1em"}
        viewBox={`0 0 ${customSvg.viewBox} ${customSvg.viewBox}`}
        fill={"currentColor"}
        fillRule={"evenodd"}
        stroke={"none"}
        strokeLinecap={"round"}
        strokeLinejoin={"round"}
        xmlns={"http://www.w3.org/2000/svg"}
        style={{
          ...customIconBaseStyle,
          fontSize: fontSize,
          ...customSvgStyle,
        }}
        className={customSvgClassName}
        {...svgProps}
        role={svgProps.role ?? (customSvgAlt ? "img" : undefined)}
        aria-hidden={svgProps["aria-hidden"] ?? (customSvgAlt ? undefined : true)}
        aria-label={svgProps["aria-label"] ?? (customSvgAlt || (undefined))}
      >
        {customSvg.paths.map(
          (path: string | I.CustomIconStrokePath, pathIndex: number) =>
            typeof path === "string"
              ? (() => {
                  const _Element = "path";
                  const _elementProps = {
                    d: path,
                  };
                  const _elementKey = pathIndex;
                  return <_Element key={_elementKey} {..._elementProps} />;
                })()
              : (() => {
                  const StrokePath = "path";
                  const strokePathProps = {
                    d: path.d,
                    fill: "none",
                    stroke: "currentColor",
                    strokeWidth: path.strokeWidth,
                    vectorEffect: "non-scaling-stroke",
                  };
                  const strokePathKey = pathIndex;
                  return <StrokePath key={strokePathKey} {...strokePathProps} />;
                })(),
        )}
      </svg>
    );
  }
  let {
    bold: bold = false,
    animated: animated = false,
    alt: alt,
    className: className,
    style: style,
    name: name,
    icon: icon,
    size: size,
    customSize: customSize,
    customIcon: customIcon,
    ...ariaProps
  } = props;
  validateIconAccessibility(alt, ariaProps);
  let iconName = props.name ?? props.icon.name,
    iconPixels: number,
    resolvedSize: C.ResolvedIconSize;
  if (customSize !== undefined) {
    iconPixels = customSize;
    resolvedSize = getClosestIconSize(iconPixels);
  } else {
    resolvedSize = resolveIconSize(size ?? DEFAULT_ICON_SIZE, value);
    iconPixels = iconSizeMetrics[resolvedSize].px;
  }
  let stroke = iconSizeMetrics[resolvedSize].stroke,
    usesAutomaticSize =
      size === "auto" || size === "auto-sm" || size === "auto-lg",
    needsSyntheticBold = bold && !("strong" in stroke) && !usesAutomaticSize,
    primaryGlyph = primaryIconGlyphs[iconName],
    secondaryGlyph =
      primaryGlyph === undefined ? undefined : secondaryIconGlyphs[iconName],
    sizeFontStyles = iconFontStyles[resolvedSize],
    fontStyle =
      customSize === undefined
        ? bold && sizeFontStyles.strong !== undefined
          ? sizeFontStyles.strong
          : sizeFontStyles.regular
        : getCustomIconFontStyle(
            iconPixels,
            bold && "strong" in stroke ? stroke.strong : stroke.regular,
          ),
    shouldAnimate = animated && animatedIcons.has(iconName),
    enterDuration = shouldAnimate ? animationDurations[iconName] : undefined,
    exitDuration = shouldAnimate ? animationExitDurations[iconName] : undefined,
    animationEasing = shouldAnimate ? animationEasings[iconName] : undefined,
    renderedFontStyle = shouldAnimate
      ? {
          ...fontStyle,
          "--cds-opsz": iconPixels,
          "--cds-wght": fontStyle.fontWeight,
          ...(enterDuration !== undefined && {
            "--cds-anim-dur": `${enterDuration}ms`,
          }),
          ...(exitDuration !== undefined && {
            "--cds-anim-dur-out": `${exitDuration}ms`,
          }),
          ...(animationEasing !== undefined && {
            "--cds-anim-ease": animationEasing,
          }),
        }
      : fontStyle;
  // MineDesign：有 Lucide 对照的字形改画 SVG；动画图标保留字体的分层动画
  let lucideNode = shouldAnimate ? undefined : lucideIcons[iconName];
  if (lucideNode) {
    let rotation = lucideRotations[iconName];
    return (
      <svg
        data-cds={"Icon"}
        data-mdn-icon={""}
        data-mdn-bold={bold ? "" : undefined}
        width={"1em"}
        height={"1em"}
        viewBox={"0 0 24 24"}
        fill={"none"}
        stroke={"currentColor"}
        strokeLinecap={"round"}
        strokeLinejoin={"round"}
        xmlns={"http://www.w3.org/2000/svg"}
        style={{
          ...customIconBaseStyle,
          fontSize: fontStyle.fontSize,
          ...(rotation ? { transform: `rotate(${rotation}deg)` } : null),
          ...style,
        }}
        className={className}
        {...ariaProps}
        role={ariaProps.role ?? (alt ? "img" : undefined)}
        aria-hidden={ariaProps["aria-hidden"] ?? (alt ? undefined : true)}
        aria-label={ariaProps["aria-label"] ?? (alt || (undefined))}
      >
        {lucideNode.map(([Tag, attrs], index) => (
          <Tag key={index} {...attrs} />
        ))}
      </svg>
    );
  }
  return (
    <span
      data-cds={"Icon"}
      data-cds-anim={shouldAnimate ? "" : undefined}
      data-cds-anim-loop={
        shouldAnimate && loopingIcons.has(iconName) ? "" : undefined
      }
      style={
        style
          ? {
              ...renderedFontStyle,
              ...style,
            }
          : renderedFontStyle
      }
      className={className}
      {...ariaProps}
      role={ariaProps.role ?? (alt ? "img" : undefined)}
      aria-hidden={ariaProps["aria-hidden"] ?? (alt ? undefined : true)}
      aria-label={ariaProps["aria-label"] ?? (alt || (undefined))}
    >
      {[secondaryGlyph !== undefined && (
          <span data-cds-icon-layer={"secondary"} aria-hidden={"true"}>
            {String.fromCodePoint(secondaryGlyph)}
          </span>
        ), primaryGlyph !== undefined ? String.fromCodePoint(primaryGlyph) : null]}
    </span>
  );
}
function isIconName(icon: unknown): icon is string {
  return typeof icon === "string";
}
function IconSlot({ icon: icon }: { icon?: React.ReactNode }) {
  useUiLocale();
  return (
    <span className={"flex size-icon shrink-0 items-center justify-center"}>
      {isIconName(icon) ? (<Icon name={icon} size={"auto"} />) : (icon)}
    </span>
  );
}
function readDesktopTitlebarInset(doc: Document): number {
  let documentElement = doc.documentElement,
    value =
      doc.defaultView
        ?.getComputedStyle(documentElement)
        .getPropertyValue("--desktop-titlebar-inset") ||
      documentElement.style.getPropertyValue("--desktop-titlebar-inset"),
    insetPixels = Number.parseFloat(value);
  if (Number.isFinite(insetPixels) && insetPixels > 0) {
    return insetPixels;
  } else {
    return 0;
  }
}
function getDesktopTitlebarStore(doc: Document): D.ExternalStore<number> {
  let entry = desktopTitlebarStores.get(doc);
  if (entry === undefined) {
    let values = new Set<() => void>(),
      value: D.SafeMutationObserver | null = null,
      flag = false,
      cachedInset: number,
      needsRefresh = false,
      callback = () => {
        needsRefresh = false;
        cachedInset = readDesktopTitlebarInset(doc);
        return cachedInset;
      };
    entry = {
      subscribe(subscriber: () => void) {
        values.add(subscriber);
        if (value === null && !flag) {
          let styleObserver = createSafeMutationObserver(
            MutationObserver,
            () => {
              if (values.size === 0) {
                needsRefresh = true;
                return;
              }
              let previousInset = cachedInset;
              if (callback() !== previousInset) {
                for (let listener of values) {
                  listener();
                }
              }
            },
          );
          if (
            styleObserver.observe(doc.documentElement, {
              attributes: true,
              attributeFilter: ["style"],
            })
          ) {
            callback();
            value = styleObserver;
          } else {
            flag = true;
          }
        }
        return () => {
          values.delete(subscriber);
        };
      },
      getSnapshot: () => {
        if (value === null) {
          return readDesktopTitlebarInset(doc);
        }
        let hasPendingStyleChanges = values.size === 0 && value.takeRecords().length > 0;
        if (needsRefresh || hasPendingStyleChanges) {
          callback();
        }
        return cachedInset;
      },
    };
    desktopTitlebarStores.set(doc, entry);
  }
  return entry;
}
function resolveContainerElement(
  container?: I.ContainerInput,
): I.ContainerElement | null {
  let callback = (candidate: I.ContainerInput): candidate is I.ContainerElement =>
    typeof candidate === "object" &&
    candidate !== null &&
    ((candidate as Node).nodeType === 1 || (candidate as Node).nodeType === 11) &&
    "ownerDocument" in candidate;
  if (callback(container)) {
    return container;
  }
  if (typeof container === "object" && container !== null && "current" in container) {
    let current = container.current;
    if (callback(current)) {
      return current;
    } else {
      return null;
    }
  }
  return null;
}
function useDesktopTitlebarInset(container?: I.ContainerInput): number {
  let value: HTMLElement | undefined = useRootElement(),
    callback = reactCollisionPadding.useCallback(
      () =>
        (resolveContainerElement(container) ?? value)?.ownerDocument ??
        (typeof document === "undefined" ? null : document),
      [container, value],
    ),
    [ownerDocument, setOwnerDocument] = reactCollisionPadding.useState(callback);
  useIsomorphicLayoutEffect(() => {
    setOwnerDocument(callback());
  });
  let memo = reactCollisionPadding.useMemo(
    () => (ownerDocument === null ? null : getDesktopTitlebarStore(ownerDocument)),
    [ownerDocument],
  );
  return reactCollisionPadding.useSyncExternalStore(
    memo === null ? subscribeInsetNoop : memo.subscribe,
    memo === null ? getZeroInsetSnapshot : memo.getSnapshot,
    getZeroInsetSnapshot,
  );
}
function useCollisionPadding(
  override?: O.CollisionPadding,
  container?: I.ContainerInput,
): O.CollisionPadding | undefined {
  let value = useDesktopTitlebarInset(container);
  return reactCollisionPadding.useMemo(() => {
    if (override !== undefined) {
      return override;
    }
    if (value <= 0) {
      return;
    }
    return {
      top: DEFAULT_COLLISION_PADDING + value,
      right: DEFAULT_COLLISION_PADDING,
      bottom: DEFAULT_COLLISION_PADDING,
      left: DEFAULT_COLLISION_PADDING,
    };
  }, [override, value]);
}
function CollisionPaddingProvider({
  override: override,
  container: container,
  provideInherit = false,
  children: children,
}: I.CollisionPaddingProviderProps) {
  useUiLocale();
  let value = useCollisionPadding(override, container),
    memo = reactCollisionPadding.useMemo(
      () => ({
        collisionPadding: value,
      }),
      [value],
    ),
    content = children(value);
  if (provideInherit) {
    return (
      <collisionPaddingContext.Provider value={memo}>
        {content}
      </collisionPaddingContext.Provider>
    );
  } else {
    return content;
  }
}
function getSurfaceClasses(elevation: C.SurfaceProps["elevation"]): string {
  return `rounded-card ${surfaceBackgroundClasses[elevationSurfaceNames[elevation]]} ${elevationShadowClasses[elevation]}`;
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
  activityHideElementsContext,
  animatedIcons,
  animationDurations,
  animationEasings,
  animationExitDurations,
  blurWithSafeRelatedTarget,
  calculateIconFontWeight,
  CdsLayer,
  CdsLayerVarBridge,
  checkLayerBase,
  CloseOnActivityHideProvider,
  collisionPaddingContext,
  CollisionPaddingProvider,
  contextMenuContext,
  createIconSizeStyles,
  createMenuVirtualAnchor,
  createResolvedThemeSnapshot,
  createThemeStore,
  customIconBaseStyle,
  dangerFocusShadowByMode,
  DEFAULT_COLLISION_PADDING,
  DEFAULT_ICON_SIZE,
  defaultSubmenuState,
  defaultThemeStore,
  desktopTitlebarStores,
  disposeThemeApplication,
  elevationShadowClasses,
  elevationSurfaceNames,
  FOCUSES_NOTHING_ATTRIBUTE,
  focusShadowByMode,
  getClosestIconSize,
  getCompanionModalCatcher,
  getCustomIconFontStyle,
  getDesktopTitlebarStore,
  getElementNamespace,
  getOverlayOwnerAncestors,
  getSurfaceClasses,
  getZeroInsetSnapshot,
  handleModalCatcherDragStart,
  handleModalCatcherMouseDown,
  handleModalCatcherPointerDown,
  hasOpenChild,
  HTML_NAMESPACE,
  Icon,
  iconFontStyles,
  iconSizeMetrics,
  iconSizes,
  IconSlot,
  iconWeightBounds,
  initializeCloseOnActivityHide,
  initializeCollisionPadding,
  initializeElementNamespaces,
  initializeExperimentalTheme,
  initializeIcons,
  initializeKeyboardContextMenuFocus,
  initializeLayers,
  initializeMenuContexts,
  initializeMenuScrollContent,
  initializeMergedRefs,
  initializeModalCatcher,
  initializePointerDismissal,
  initializePortalRoot,
  initializeSafeBlur,
  initializeSkeletonContexts,
  initializeSurfaces,
  initializeTextEntrySelector,
  initializeTranslations,
  interpolateTranslation,
  isHiddenByInlineDisplay,
  isHtmlElement,
  isIconName,
  isKeyboardContextMenuEvent,
  isSvgElement,
  jsxActivityHide,
  jsxCollisionPadding,
  jsxIcons,
  jsxLayers,
  jsxMenuScrollContent,
  jsxPointerDismissal,
  jsxPortalRoot,
  jsxSkeletonContexts,
  keyboardContextMenuRoots,
  LAYER_BAND_SIZE,
  layerBaseContext,
  loopingIcons,
  MAX_ICON_FONT_WEIGHT,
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
  MIN_ICON_FONT_WEIGHT,
  modalCatcherDragEndEvents,
  modalCatcherDragSession,
  overlayLayerOffsets,
  pointerDismissalContext,
  portalLayerClasses,
  PortalRoot,
  primaryIconGlyphs,
  reactActivityHide,
  reactCollisionPadding,
  reactExperimentalTheme,
  reactKeyboardContextMenuFocus,
  reactLayers,
  reactMenuContexts,
  reactMergedRefs,
  reactPointerDismissal,
  reactSkeletonContexts,
  reactTranslations,
  readDesktopTitlebarInset,
  recordKeyboardContextMenuOpen,
  registerOverlayOwner,
  reportedThemeErrors,
  reportThemeApplicationError,
  reportThemeErrorOnce,
  ResetSkeletonContexts,
  resolveContainerElement,
  resolveExperimentalTheme,
  resolveIconSize,
  secondaryIconGlyphs,
  setReactRef,
  shouldSuppressModalCatcherFocus,
  skeletonActiveContext,
  skeletonElementContext,
  skeletonGroupContext,
  skeletonShownStoreContext,
  submenuStateContext,
  subscribeInsetNoop,
  surfaceBackgroundClasses,
  SVG_NAMESPACE_GE0,
  TEXT_ENTRY_SELECTOR,
  themeStoreContext,
  TOAST_LAYER_BASE,
  translateWithFallback,
  translationContext,
  useCdsLayerAwareZIndex,
  useCdsThemeId,
  useCloseOnActivityHideRef,
  useCollisionPadding,
  useDefaultOverlayLayer,
  useDensityIconSize,
  useDesktopTitlebarInset,
  useExperimentalThemeStore,
  useIconSize,
  useKeyboardContextMenuInitialFocus,
  useMergedRefs,
  useOverlayLayer,
  useStableMergedRef,
  useStableObjectRef,
  useTranslation,
  validateIconAccessibility,
  warnInvalidLayerOffset,
  warnNestedMenuInitialFocus,
  warnNestedMenuLayerOffset,
};
