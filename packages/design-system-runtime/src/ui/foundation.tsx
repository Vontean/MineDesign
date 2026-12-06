import { useUiLocale } from '../ui-locale.ts';
import type * as Overlays from "../contracts/overlays";
import type * as React from "react";
import type {
  MediaQueryWindow,
  ExternalStore,
  CoarsePointerStore,
  SafeObserver,
  SafeResizeObserver,
  SafeMutationObserver,
  DocumentInputState,
  InputFocusEvent,
  DocumentFont,
  CustomStyle,
  KeyboardInset,
  SheetFrame,
  SheetBounds,
  SheetDragGeometry,
  SheetDragRelease,
  SheetRelease,
  SheetDragSettings,
  BrowserWindow,
  CloseWatcherHandle,
  SheetState,
  OverlayPresentation,
  MutableCell,
  SheetLevel,
  SheetLevelHandle,
  SheetGestureSession,
  OverlayActions,
  PublicOverlayActions,
  SheetRuntimeFrame,
  SheetFrameResult,
  SheetDetent,
  SheetParentState,
  ThemeClassGroup,
  ThemeTokenManifest,
  TransitionRunner,
} from "../contracts/dom";
/** Restored application module; prepare first, initialize in original order. */
import { loadJsxNamespace, loadReactNamespace } from "../dependencies";
import { initializeOnce, toModuleNamespace } from "../module-helpers";
import { initializeCdsRoot, useRootWindow } from "./overlays";

import { set_accentColorNames } from "../module-helpers";
const initializeAccentColors: () => void = initializeOnce(() => {
  set_accentColorNames([
    "red",
    "orange",
    "yellow",
    "green",
    "aqua",
    "blue",
    "violet",
    "magenta",
  ]);
});
var reactMediaQuery: typeof React;
var mediaQueryStores: WeakMap<
  MediaQueryWindow,
  Map<string, ExternalStore<boolean>>
>;
const subscribeNoop: ExternalStore<boolean>["subscribe"] = () => () => {
  return;
};
const getFalseSnapshot: () => boolean = () => false;
const COARSE_POINTER_QUERY_rG: string = "(pointer: coarse)";
const initializeMediaQueryStores: () => void = initializeOnce(() => {
  reactMediaQuery = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  mediaQueryStores = new WeakMap();
});
var coarsePointerStores: WeakMap<MediaQueryWindow, CoarsePointerStore>;
const initializeCoarsePointerStores: () => void = initializeOnce(() => {
  initializeMediaQueryStores();
  coarsePointerStores = new WeakMap();
});
const initializeErrorReporting: () => void = () => {};
const initializeSafeObservers: () => void = initializeOnce(() => {
  initializeErrorReporting();
});
var reactDocumentFont: typeof React;
var supportedFonts: Record<DocumentFont, boolean>;
function isSupportedFont(font: string): font is DocumentFont {
  return Object.hasOwn(supportedFonts, font);
}
function readDocumentFont(): DocumentFont | undefined {
  if (typeof document === "undefined") {
    return;
  }
  let attribute = document.documentElement.getAttribute("data-font");
  if (attribute !== null && isSupportedFont(attribute)) {
    return attribute;
  } else {
    return undefined;
  }
}
const subscribeFontNoop: ExternalStore<DocumentFont | undefined>["subscribe"] = () => () => {
  return;
};
const getUndefinedFontSnapshot: () => undefined = () => {
  return;
};
const initializeDocumentFont: () => void = initializeOnce(() => {
  initializeSafeObservers();
  reactDocumentFont = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  supportedFonts = {
    anthropic: true,
    system: true,
  };
});
var reactFeatureFlags: typeof React;
var featureFlagContext: React.Context<string | undefined>;
const initializeFeatureFlags: () => void = initializeOnce(() => {
  reactFeatureFlags = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  featureFlagContext = reactFeatureFlags.createContext<
    string | undefined
  >(undefined);
});
var inputDismissalStates: WeakMap<Document, DocumentInputState>;
var dismissalKeys: Set<string>;
const initializeInputDismissalTracking: () => void = initializeOnce(() => {
  inputDismissalStates = new WeakMap();
  dismissalKeys = new Set(["Escape", "Enter", " "]);
});
var transitionRunner: TransitionRunner | undefined;
const initializeTransitionRunner: () => void = () => {};
var reactIsomorphicLayoutEffect: typeof React;
var useIsomorphicLayoutEffect: typeof React.useLayoutEffect;
const initializeIsomorphicLayoutEffect: () => void = initializeOnce(() => {
  reactIsomorphicLayoutEffect = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  useIsomorphicLayoutEffect =
    typeof window !== "undefined"
      ? reactIsomorphicLayoutEffect.useLayoutEffect
      : reactIsomorphicLayoutEffect.useEffect;
});
const initializeIconSupport: () => void = () => {};
var reactAndroidCloseWatcher: typeof React;
const initializeAndroidCloseWatcher: () => void = initializeOnce(() => {
  initializeCdsRoot();
  reactAndroidCloseWatcher = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
});
const initializeElementAccess: () => void = () => {};
var reactEventCallbacks: typeof React;
const initializeEventCallbacks: () => void = initializeOnce(() => {
  reactEventCallbacks = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
});
var reactVisualKeyboard: typeof React;
const EDITABLE_ELEMENT_SELECTOR: string = 'input:not([type=button],[type=checkbox],[type=radio],[type=range],[type=submit],[type=reset],[type=color],[type=file],[type=image],[type=hidden],[readonly]), textarea:not([readonly]), [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';
const KEYBOARD_MINIMUM_HEIGHT: number = 120;
const VIEWPORT_SCALE_TOLERANCE: number = 0.01;
const initializeVisualKeyboard: () => void = initializeOnce(() => {
  initializeCdsRoot();
  initializeElementAccess();
  initializeEventCallbacks();
  reactVisualKeyboard = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
});
var reactPresentationMode: typeof React;
var presentationModeContext: React.Context<OverlayPresentation>;
const SHEET_SCROLL_ATTRIBUTE: string = "data-cds-sheet-scroll";
const initializePresentationMode: () => void = initializeOnce(() => {
  initializeMediaQueryStores();
  initializeIsomorphicLayoutEffect();
  initializeCdsRoot();
  initializeVisualKeyboard();
  reactPresentationMode = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  presentationModeContext =
    reactPresentationMode.createContext<OverlayPresentation>("auto");
});
var reactOverlayActions: typeof React;
const initializeOverlayActions: () => void = initializeOnce(() => {
  reactOverlayActions = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
});
var reactAdaptiveSheets: typeof React;
var sheetFrameContext: React.Context<Overlays.SheetFrameContext | null>;
var sheetParentContext: React.Context<SheetParentState | null>;
var sheetStateContext: React.Context<SheetState>;
var defaultSheetState: SheetState;
var sheetCoverContext: React.Context<((token: object) => () => void) | null>;
const initializeAdaptiveSheets: () => void = initializeOnce(() => {
  initializeIsomorphicLayoutEffect();
  initializeCdsRoot();
  initializeAndroidCloseWatcher();
  initializeEventCallbacks();
  initializeOverlayActions();
  initializeVisualKeyboard();
  initializePresentationMode();
  reactAdaptiveSheets = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
  sheetFrameContext =
    reactAdaptiveSheets.createContext<Overlays.SheetFrameContext | null>(
      null,
    );
  sheetParentContext =
    reactAdaptiveSheets.createContext<SheetParentState | null>(null);
  sheetStateContext = reactAdaptiveSheets.createContext<SheetState>({
    sheet: false,
    pending: false,
    covered: false,
    inert: false,
    depth: 0,
  });
  defaultSheetState = {
    sheet: false,
    pending: false,
    covered: false,
    inert: false,
    depth: 0,
  };
  sheetCoverContext = reactAdaptiveSheets.createContext<
    ((token: object) => () => void) | null
  >(null);
});
var reactReducedMotion: typeof React;
const REDUCED_MOTION_QUERY: string = "(prefers-reduced-motion: reduce)";
const REDUCED_MOTION_ATTRIBUTE: string = "data-reduce-motion";
const initializeReducedMotion: () => void = initializeOnce(() => {
  reactReducedMotion = toModuleNamespace(
    loadReactNamespace(),
    1,
  );
});
const SHEET_DURATION_CLASS: string = "duration-sheet";
var sheetTransitionClasses: string;
var sheetBackdropClasses: string;
const initializeSheetClassNames: () => void = initializeOnce(() => {
      sheetTransitionClasses = `${SHEET_DURATION_CLASS} ease-out motion-reduce:transition-none`;
      sheetBackdropClasses = `draggable-none fixed inset-0 bg-backdrop transition-opacity ${sheetTransitionClasses} data-[starting-style]:opacity-0 data-[ending-style]:opacity-0`;
    });
const THEME_TOKEN_SCHEMA_DESCRIPTION: string = "GENERATED by `yarn gen:tokens` from tokens/theme.ts (key names of theme-extend.json sections, for src/utils/cn.ts)";
var typographyScaleNames: string[];
var typographyWeightNames: string[];
var themeTokenKeys: Record<ThemeClassGroup, string[]>;
var themeTokenManifest: ThemeTokenManifest;
const initializeThemeTokenManifest: () => void = initializeOnce(() => {
  typographyScaleNames = [
    "caption",
    "footnote",
    "code",
    "body",
    "prose",
    "heading",
    "title",
  ];
  typographyWeightNames = ["regular", "medium", "semibold", "bold"];
  themeTokenKeys = {
    borderRadius: ["composer", "card", "chip"],
    boxShadow: [
      "sm",
      "md",
      "lg",
      "popover",
      "drop-ring",
      "drop-ring-danger",
      "drop-glow",
      "drop-glow-danger",
      "focus",
      "focus-danger",
      "field",
      "field-pressed",
      "field-drop",
      "field-ring",
      "field-hover",
      "field-invalid",
      "panel",
      "panel-sm",
      "panel-md",
      "panel-lg",
      "card-ring",
      "composer",
      "composer-hover",
      "composer-focus",
      "ring-accent",
      "ring-pro",
      "ring-warning",
      "ring-danger",
      "ring-success",
    ],
    cursor: ["interactive"],
    fontFamily: ["mono", "mono-ui", "sans", "sans-display", "voice"],
    fontWeight: ["medium", "semibold", "bold", "normal"],
    gap: ["xs", "sm", "md", "lg", "xl"],
    height: ["control", "control-nested", "icon"],
    margin: [
      "pad-xs",
      "pad-sm",
      "pad-md",
      "pad-lg",
      "pad-xl",
      "xs",
      "sm",
      "md",
      "lg",
      "xl",
    ],
    minHeight: ["control"],
    opacity: ["disabled", "icon-secondary"],
    padding: ["xs", "sm", "md", "lg", "xl"],
    size: ["control", "control-nested", "icon"],
    transitionDuration: ["fast", "snap", "base", "sheet", "slow"],
    transitionTimingFunction: ["out", "snap", "overshoot"],
    width: ["control", "control-nested", "icon"],
    zIndex: ["modal", "coachmark", "popover", "tooltip", "toast"],
  };
  themeTokenManifest = {
    $schema: THEME_TOKEN_SCHEMA_DESCRIPTION,
    TYPE_SCALE: typographyScaleNames,
    TYPE_WEIGHT_NAMES: typographyWeightNames,
    themeKeys: themeTokenKeys,
  };
});
function getMediaQueryStore(
  windowObject: MediaQueryWindow,
  query: string,
): ExternalStore<boolean> | null {
  if (typeof windowObject.matchMedia !== "function") {
    return null;
  }
  let windowStores = mediaQueryStores.get(windowObject);
  if (windowStores === undefined) {
    windowStores = new Map();
    mediaQueryStores.set(windowObject, windowStores);
  }
  let store = windowStores.get(query);
  if (store === undefined) {
    let value = windowObject.matchMedia(query);
    store = {
      subscribe: (listener: () => void) => {
        value.addEventListener("change", listener);
        return () => value.removeEventListener("change", listener);
      },
      getSnapshot: () => value.matches,
    };
    windowStores.set(query, store);
  }
  return store;
}
function useMediaQuery__U(
  windowObject: MediaQueryWindow | null | undefined,
  query: string,
): boolean {
  let store =
    windowObject === null || windowObject === undefined
      ? null
      : getMediaQueryStore(windowObject, query);
  return reactMediaQuery.useSyncExternalStore(
    store === null ? subscribeNoop : store.subscribe,
    store === null ? getFalseSnapshot : store.getSnapshot,
    getFalseSnapshot,
  );
}
function resolveWindow(
  windowOverride?: MediaQueryWindow,
): MediaQueryWindow | undefined {
  return (
    windowOverride ?? (typeof window === "undefined" ? undefined : window)
  );
}
function addMediaQueryListener(
  mediaQuery: MediaQueryList,
  listener: () => void,
): void {
  mediaQuery.addEventListener?.("change", listener);
}
function removeMediaQueryListener(
  mediaQuery: MediaQueryList,
  listener: () => void,
): void {
  mediaQuery.removeEventListener?.("change", listener);
}
function notifySubscribers(subscribers: Set<() => void>): void {
  let errors: unknown[] = [];
  for (let value of Array.from(subscribers)) {
    try {
      if (subscribers.has(value)) {
        value();
      }
    } catch (error: unknown) {
      errors.push(error);
    }
  }
  if (errors.length > 0) {
    throw errors[0];
  }
}
function createCoarsePointerStore(
  windowObject: MediaQueryWindow,
  previousStore: CoarsePointerStore | undefined,
): CoarsePointerStore {
  let subscribers = previousStore?.subscribers ?? new Set(),
    mediaQuery = windowObject.matchMedia(COARSE_POINTER_QUERY_rG),
    store: CoarsePointerStore = {
      source: windowObject.matchMedia,
      list: mediaQuery,
      coarse: mediaQuery.matches,
      subscribers: subscribers,
      onListChange: () => {
        store.coarse = mediaQuery.matches;
        notifySubscribers(subscribers);
      },
    };
  if (subscribers.size > 0) {
    if (previousStore !== undefined) {
      removeMediaQueryListener(
        previousStore.list,
        previousStore.onListChange,
      );
    }
    addMediaQueryListener(mediaQuery, store.onListChange);
    if (
      previousStore !== undefined &&
      previousStore.coarse !== store.coarse
    ) {
      queueMicrotask(() => notifySubscribers(subscribers));
    }
  } else {
    queueMicrotask(() => {
      if (
        subscribers.size === 0 &&
        coarsePointerStores.get(windowObject) === store
      ) {
        coarsePointerStores.delete(windowObject);
      }
    });
  }
  coarsePointerStores.set(windowObject, store);
  return store;
}
function getCoarsePointerSnapshot(
  windowOverride?: MediaQueryWindow,
): boolean {
  let windowObject = resolveWindow(windowOverride);
  if (typeof windowObject?.matchMedia !== "function") {
    return false;
  }
  let store = coarsePointerStores.get(windowObject);
  if (store === undefined || store.source !== windowObject.matchMedia) {
    return createCoarsePointerStore(windowObject, store).coarse;
  }
  if (store.subscribers.size === 0) {
    store.coarse = store.list.matches;
  }
  return store.coarse;
}
function subscribeCoarsePointer(
  listener: () => void,
  windowOverride?: MediaQueryWindow,
): () => void {
  let windowObject = resolveWindow(windowOverride);
  if (typeof windowObject?.matchMedia !== "function") {
    return () => {
      return;
    };
  }
  let previousStore = coarsePointerStores.get(windowObject),
    store =
      previousStore !== undefined &&
      previousStore.source === windowObject.matchMedia
        ? previousStore
        : createCoarsePointerStore(windowObject, previousStore),
    { subscribers: subscribers } = store;
  if (subscribers.size === 0) {
    addMediaQueryListener(store.list, store.onListChange);
    store.coarse = store.list.matches;
  }
  let notify = () => listener();
  subscribers.add(notify);
  return () => {
    if (!subscribers.delete(notify) || subscribers.size > 0) {
      return;
    }
    let entry = coarsePointerStores.get(windowObject);
    if (entry?.subscribers === subscribers) {
      removeMediaQueryListener(entry.list, entry.onListChange);
      coarsePointerStores.delete(windowObject);
    }
  };
}
function reportAsyncError(error: unknown): void {
  if (typeof reportError === "function") {
    reportError(error);
  } else {
    queueMicrotask(() => {
      throw error;
    });
  }
}
function invokeAndReportError(operation: () => void): void {
  try {
    operation();
  } catch (value: unknown) {
    reportAsyncError(value);
  }
}
function createSafeObserver<Observer>(
  constructObserver: () => Observer,
): SafeObserver<Observer> {
  let reported: boolean = false,
    reportOnce = (error: unknown): void => {
      if (!reported) {
        reported = true;
        reportAsyncError(error);
      }
    },
    observer: Observer | null = null;
  try {
    observer = constructObserver();
  } catch (value: unknown) {
    reportOnce(value);
  }
  return {
    observer: observer,
    attempt(observeTarget: (observer: Observer) => void): boolean {
      if (observer === null) {
        return false;
      }
      try {
        observeTarget(observer);
        return true;
      } catch (value: unknown) {
        reportOnce(value);
        return false;
      }
    },
  };
}
function createSafeResizeObserver(
  ObserverConstructor: typeof ResizeObserver,
  onResize: ResizeObserverCallback,
): SafeResizeObserver {
  let safeObserver = createSafeObserver(
    () => new ObserverConstructor(onResize),
  );
  return {
    observe: (element: Element, resizeOptions?: ResizeObserverOptions) =>
      safeObserver.attempt((observer) =>
        resizeOptions === undefined
          ? observer.observe(element)
          : observer.observe(element, resizeOptions),
      ),
    unobserve: (element: Element) => safeObserver.observer?.unobserve(element),
    disconnect: () => safeObserver.observer?.disconnect(),
  };
}
function createSafeMutationObserver(
  ObserverConstructor: typeof MutationObserver,
  onMutation: MutationCallback,
): SafeMutationObserver {
  let safeObserver = createSafeObserver(
    () => new ObserverConstructor(onMutation),
  );
  return {
    observe: (node: Node, mutationOptions?: MutationObserverInit) =>
      safeObserver.attempt((observer) => observer.observe(node, mutationOptions)),
    disconnect: () => safeObserver.observer?.disconnect(),
    takeRecords: () => safeObserver.observer?.takeRecords() ?? [],
  };
}
function createFontAttributeStore(): ExternalStore<DocumentFont | undefined> {
  let value: DocumentFont | undefined,
    flag = false,
    callback = () => {
      let previousFont = value;
      value = readDocumentFont();
      flag = true;
      return value !== previousFont;
    };
  return {
    subscribe: (listener: () => void) => {
      if (typeof MutationObserver === "undefined") {
        return () => {
          return;
        };
      }
      let fontObserver = createSafeMutationObserver(MutationObserver, () => {
        if (callback()) {
          listener();
        }
      });
      fontObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-font"],
      });
      if (callback()) {
        queueMicrotask(listener);
      }
      return () => {
        fontObserver.disconnect();
        flag = false;
      };
    },
    getSnapshot: () => {
      if (!flag) {
        callback();
      }
      return value;
    },
  };
}
function useDocumentFont(enabled?: boolean): DocumentFont | undefined {
  let [store] = reactDocumentFont.useState(createFontAttributeStore);
  return reactDocumentFont.useSyncExternalStore(
    enabled ? store.subscribe : subscribeFontNoop,
    enabled ? store.getSnapshot : getUndefinedFontSnapshot,
    getUndefinedFontSnapshot,
  );
}
function useFeatureFlagAttribute(): string | undefined {
  return reactFeatureFlags.useContext(featureFlagContext);
}
function mergeFeatureFlagNames(
  existingNames: string | undefined,
  additionalNames: readonly string[] | undefined,
): string | undefined {
  if (!additionalNames?.length) {
    return existingNames;
  }
  let names = new Set(existingNames?.split(" "));
  for (let value of additionalNames) {
    names.add(value);
  }
  return [...names].sort().join(" ");
}
function registerInputDismissalTracking(documentObject?: Document): void {
  if (
    documentObject === undefined ||
    inputDismissalStates.has(documentObject)
  ) {
    return;
  }
  let inputState = {
    observedInput: false,
    lastInputDismissing: false,
  };
  inputDismissalStates.set(documentObject, inputState);
  let eventTarget: Pick<Document, "addEventListener"> =
    documentObject.defaultView ?? documentObject;
  eventTarget.addEventListener(
    "keydown",
    (keyEvent) => {
      if (!keyEvent.isTrusted) {
        return;
      }
      inputState.observedInput = true;
      inputState.lastInputDismissing =
        !keyEvent.isComposing && dismissalKeys.has(keyEvent.key);
    },
    true,
  );
  eventTarget.addEventListener(
    "pointerdown",
    (pointerEvent) => {
      if (!pointerEvent.isTrusted) {
        return;
      }
      inputState.observedInput = true;
      inputState.lastInputDismissing = true;
    },
    true,
  );
  documentObject.defaultView?.addEventListener("blur", () => {
    inputState.observedInput = false;
    inputState.lastInputDismissing = false;
  });
}
function trackInputForElement(element?: Element | null): void {
  registerInputDismissalTracking(element?.ownerDocument);
}
function isInputTriggeredBlur(event: InputFocusEvent): boolean {
  if (event.relatedTarget !== null && event.relatedTarget !== undefined) {
    return false;
  }
  let ownerDocument = event.target?.ownerDocument ?? undefined,
    inputState =
      ownerDocument === undefined || ownerDocument === null
        ? undefined
        : inputDismissalStates.get(ownerDocument);
  if (inputState === undefined || !inputState.observedInput) {
    return false;
  }
  return inputState.lastInputDismissing;
}
function runWithTransition<Value>(
  transitionName: string,
  operation: () => Promise<Value>,
): Promise<Value> {
  try {
    if (transitionRunner) {
      return Promise.resolve(transitionRunner(transitionName, operation));
    } else {
      return operation();
    }
  } catch (value: unknown) {
    return Promise.reject(
      value instanceof Error ? value : Error(String(value)),
    );
  }
}
function getResizeObserverConstructor(
  element?: Element | null,
): typeof ResizeObserver | undefined {
  return (
    element?.ownerDocument.defaultView as BrowserWindow | null | undefined
  )?.ResizeObserver;
}
function isAndroidWindow(windowObject: BrowserWindow): boolean {
  let windowNavigator = windowObject.navigator,
    platform = windowNavigator.userAgentData?.platform ?? "";
  return (
    /android/i.test(platform) || /android/i.test(windowNavigator.userAgent ?? "")
  );
}
function useAndroidCloseWatcher(
  enabled: boolean | undefined,
  onClose: (() => void) | undefined,
): void {
  let windowObject = useRootWindow() as
    | BrowserWindow
    | undefined;
  reactAndroidCloseWatcher.useEffect(() => {
    if (!enabled || windowObject === undefined || onClose === undefined) {
      return;
    }
    let CloseWatcher = windowObject.CloseWatcher;
    if (CloseWatcher === undefined || !isAndroidWindow(windowObject)) {
      return;
    }
    let value: CloseWatcherHandle | null = null,
      flag = false,
      callback = () => {
        try {
          value = new CloseWatcher();
        } catch {
          value = null;
          return;
        }
        value.onclose = () => {
          onClose();
          windowObject.addEventListener("pointerup", rearmCloseWatcher, {
            capture: true,
            once: true,
          });
          windowObject.addEventListener("keydown", rearmCloseWatcher, {
            capture: true,
            once: true,
          });
        };
      },
      rearmCloseWatcher = () => {
        windowObject.removeEventListener("pointerup", rearmCloseWatcher, {
          capture: true,
        });
        windowObject.removeEventListener("keydown", rearmCloseWatcher, {
          capture: true,
        });
        if (!flag) {
          value?.destroy();
          callback();
        }
      };
    callback();
    return () => {
      flag = true;
      windowObject.removeEventListener("pointerup", rearmCloseWatcher, {
        capture: true,
      });
      windowObject.removeEventListener("keydown", rearmCloseWatcher, {
        capture: true,
      });
      value?.destroy();
    };
  }, [enabled, windowObject, onClose]);
}
function asElement(node: EventTarget | null | undefined): Element | null {
  if ((node as Node | null | undefined)?.nodeType === 1) {
    return node as Element;
  } else {
    return null;
  }
}
function createRequiredRefCallback<Args extends unknown[], Result>(
  callbackRef: React.RefObject<(...args: Args) => Result>,
): (...args: Args) => Result {
  return (...args: Args): Result => callbackRef.current(...args);
}
function createOptionalRefCallback<Args extends unknown[], Result>(
  callbackRef: React.RefObject<((...args: Args) => Result) | undefined>,
): (...args: Args) => Result | undefined {
  return (...args: Args): Result | undefined => callbackRef.current?.(...args);
}
function useOptionalEventCallback<Args extends unknown[], Result>(
  callback: (...args: Args) => Result,
): (...args: Args) => Result | undefined;
function useOptionalEventCallback<Args extends unknown[], Result>(
  callback: ((...args: Args) => Result) | undefined,
): ((...args: Args) => Result | undefined) | undefined;
function useOptionalEventCallback<Args extends unknown[], Result>(
  callback: ((...args: Args) => Result) | undefined,
): ((...args: Args) => Result | undefined) | undefined {
  let callbackRef = reactEventCallbacks.useRef(callback);
  reactEventCallbacks.useInsertionEffect(() => {
    callbackRef.current = callback;
  }, [callback]);
  let [stableCallback] = reactEventCallbacks.useState(() =>
    createOptionalRefCallback(callbackRef),
  );
  if (callback === undefined) {
    return undefined;
  } else {
    return stableCallback;
  }
}
function useEventCallback<Args extends unknown[], Result>(
  callback: (...args: Args) => Result,
): (...args: Args) => Result {
  let callbackRef = reactEventCallbacks.useRef(callback);
  reactEventCallbacks.useInsertionEffect(() => {
    callbackRef.current = callback;
  }, [callback]);
  let [stableCallback] = reactEventCallbacks.useState(() =>
    createRequiredRefCallback(callbackRef),
  );
  return stableCallback;
}
function isEditableElement(element: Element | null | undefined): boolean {
  if (element === null || element === undefined) {
    return false;
  }
  if (
    element.matches(
      'input:not([type=button],[type=checkbox],[type=radio],[type=range],[type=submit],[type=reset],[type=color],[type=file],[type=image],[type=hidden],[readonly]), textarea:not([readonly]), [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]',
    )
  ) {
    return true;
  }
  return (
    (asElement(element) as HTMLElement | null)?.isContentEditable === true
  );
}
function measureVisualKeyboard(
  windowObject: Pick<Window, "visualViewport" | "document">,
): KeyboardInset | null {
  let viewport = windowObject.visualViewport;
  if (viewport === undefined || viewport === null) {
    return null;
  }
  if (Math.abs((viewport.scale ?? 1) - 1) > VIEWPORT_SCALE_TOLERANCE) {
    return null;
  }
  let documentHeight = windowObject.document.documentElement.clientHeight;
  return {
    inset: Math.max(
      0,
      Math.round(documentHeight - (viewport.offsetTop + viewport.height)),
    ),
    visible: Math.round(viewport.height),
    offset: Math.max(0, Math.round(viewport.offsetTop)),
  };
}
function useVisualKeyboard(
  enabled: boolean | undefined,
  onKeyboardChange: (keyboard: KeyboardInset | null) => void,
  {
    unpan = false,
  }: {
    unpan?: boolean;
  } = {},
): void {
  let windowObject: Window | undefined = useRootWindow(),
    notifyKeyboardChange = useEventCallback(onKeyboardChange);
  reactVisualKeyboard.useEffect(() => {
    if (!enabled || windowObject === undefined) {
      return;
    }
    let visualViewport = windowObject.visualViewport;
    if (visualViewport === undefined || visualViewport === null) {
      return;
    }
    let value: KeyboardInset | null = null,
      flag = false,
      index = 0,
      callback = () => {
        index = 0;
        let measuredKeyboard = measureVisualKeyboard(windowObject),
          clientHeight = windowObject.document.documentElement.clientHeight,
          isKeyboardVisible =
            measuredKeyboard !== null &&
            measuredKeyboard.visible < clientHeight - KEYBOARD_MINIMUM_HEIGHT,
          visibleKeyboard = isKeyboardVisible ? measuredKeyboard : null;
        if (
          visibleKeyboard?.inset !== value?.inset ||
          visibleKeyboard?.visible !== value?.visible ||
          visibleKeyboard?.offset !== value?.offset
        ) {
          value = visibleKeyboard;
          notifyKeyboardChange(visibleKeyboard);
        }
        if (unpan && isKeyboardVisible && !flag && visualViewport.offsetTop > 0) {
          flag = true;
          windowObject.document.documentElement.scrollIntoView({
            block: "start",
            inline: "start",
            behavior: "instant",
          });
          windowObject.scrollTo({
            top: 0,
            left: 0,
            behavior: "instant",
          });
        }
        if (!isKeyboardVisible) {
          flag = false;
        }
      },
      scheduleKeyboardMeasurement = () => {
        if (index === 0) {
          index = windowObject.requestAnimationFrame(callback);
        }
      };
    callback();
    visualViewport.addEventListener("resize", scheduleKeyboardMeasurement);
    visualViewport.addEventListener("scroll", scheduleKeyboardMeasurement);
    return () => {
      visualViewport.removeEventListener("resize", scheduleKeyboardMeasurement);
      visualViewport.removeEventListener("scroll", scheduleKeyboardMeasurement);
      if (index !== 0) {
        windowObject.cancelAnimationFrame(index);
      }
      notifyKeyboardChange(null);
    };
  }, [enabled, windowObject, notifyKeyboardChange, unpan]);
}
function ResetSheetContexts({
  children: children,
}: React.PropsWithChildren): React.ReactElement {
  useUiLocale();
  return (
    <sheetStateContext.Provider value={defaultSheetState}>
      <sheetParentContext.Provider value={null}>
        <sheetCoverContext.Provider value={null}>
          <sheetFrameContext.Provider value={null}>
            {children}
          </sheetFrameContext.Provider>
        </sheetCoverContext.Provider>
      </sheetParentContext.Provider>
    </sheetStateContext.Provider>
  );
}
function isReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  return (
    (typeof window.matchMedia === "function" &&
      window.matchMedia(REDUCED_MOTION_QUERY).matches) ||
    document.documentElement.getAttribute(REDUCED_MOTION_ATTRIBUTE) === "true"
  );
}
export {
  addMediaQueryListener,

  asElement,



  COARSE_POINTER_QUERY_rG,
  coarsePointerStores,

  createCoarsePointerStore,
  createFontAttributeStore,

  createOptionalRefCallback,
  createRequiredRefCallback,
  createSafeMutationObserver,
  createSafeObserver,
  createSafeResizeObserver,

  defaultSheetState,

  dismissalKeys,
  EDITABLE_ELEMENT_SELECTOR,

  featureFlagContext,

  getCoarsePointerSnapshot,
  getFalseSnapshot,

  getMediaQueryStore,
  getResizeObserverConstructor,







  getUndefinedFontSnapshot,



  initializeAccentColors,
  initializeAdaptiveSheets,
  initializeAndroidCloseWatcher,
  initializeCoarsePointerStores,
  initializeDocumentFont,
  initializeElementAccess,
  initializeErrorReporting,
  initializeEventCallbacks,
  initializeFeatureFlags,
  initializeIconSupport,

  initializeInputDismissalTracking,
  initializeIsomorphicLayoutEffect,
  initializeMediaQueryStores,
  initializeOverlayActions,
  initializePresentationMode,
  initializeReducedMotion,
  initializeSafeObservers,
  initializeSheetClassNames,



  initializeThemeTokenManifest,
  initializeTransitionRunner,
  initializeVisualKeyboard,
  inputDismissalStates,

  invokeAndReportError,
  isAndroidWindow,
  isEditableElement,
  isInputTriggeredBlur,

  isReducedMotion,
  isSupportedFont,

  KEYBOARD_MINIMUM_HEIGHT,




  measureVisualKeyboard,
  mediaQueryStores,
  mergeFeatureFlagNames,



  notifySubscribers,

  reactFeatureFlags,
  presentationModeContext,
  reactAdaptiveSheets,
  reactAndroidCloseWatcher,
  reactDocumentFont,
  reactEventCallbacks,

  reactIsomorphicLayoutEffect,

  reactMediaQuery,
  reactOverlayActions,
  reactPresentationMode,
  reactReducedMotion,

  reactVisualKeyboard,
  readDocumentFont,

  REDUCED_MOTION_ATTRIBUTE,
  REDUCED_MOTION_QUERY,
  registerInputDismissalTracking,
  removeMediaQueryListener,
  reportAsyncError,
  ResetSheetContexts,

  resolveWindow,

  runWithTransition,






  SHEET_DURATION_CLASS,



  SHEET_SCROLL_ATTRIBUTE,


  sheetBackdropClasses,



  sheetCoverContext,


  sheetFrameContext,



  sheetParentContext,




  sheetStateContext,
  sheetTransitionClasses,

  subscribeCoarsePointer,
  subscribeFontNoop,
  subscribeNoop,
  supportedFonts,

  THEME_TOKEN_SCHEMA_DESCRIPTION,
  themeTokenKeys,
  themeTokenManifest,
  trackInputForElement,
  transitionRunner,

  typographyScaleNames,
  typographyWeightNames,

  useAndroidCloseWatcher,


  useDocumentFont,
  useEventCallback,
  useFeatureFlagAttribute,


  useIsomorphicLayoutEffect,

  useMediaQuery__U,

  useOptionalEventCallback,









  useVisualKeyboard,

  VIEWPORT_SCALE_TOLERANCE,
};
