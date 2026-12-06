import { useUiLocale } from '../ui-locale.ts';
import type * as Overlays from "../contracts/overlays";
import type * as React from "react";
import type {
  SafeObserver,
  SafeResizeObserver,
  SafeMutationObserver,
  SheetState,
  SheetParentState,
  TransitionRunner,
} from "../contracts/dom";
/** Restored application module; prepare first, initialize in original order. */
import { loadReactNamespace } from "../dependencies";
import { initializeOnce, toModuleNamespace } from "../module-helpers";
import { initializeCdsRoot } from "./overlays";
import { asElement } from "@minedesign/cds/hooks/stable-callback";

const initializeErrorReporting: () => void = () => {};
const initializeSafeObservers: () => void = initializeOnce(() => {
  initializeErrorReporting();
});
var transitionRunner: TransitionRunner | undefined;
const initializeTransitionRunner: () => void = () => {};
const initializeIconSupport: () => void = () => {};
const initializeElementAccess: () => void = () => {};
const SHEET_SCROLL_ATTRIBUTE: string = "data-cds-sheet-scroll";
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
  initializeCdsRoot();
  initializeOverlayActions();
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
  createSafeMutationObserver,
  createSafeObserver,
  createSafeResizeObserver,
  defaultSheetState,
  initializeAdaptiveSheets,
  initializeElementAccess,
  initializeIconSupport,
  initializeOverlayActions,
  initializeReducedMotion,
  initializeSafeObservers,
  initializeTransitionRunner,
  invokeAndReportError,
  isEditableElement,
  isReducedMotion,
  reactAdaptiveSheets,
  reactOverlayActions,
  reactReducedMotion,
  REDUCED_MOTION_ATTRIBUTE,
  REDUCED_MOTION_QUERY,
  ResetSheetContexts,
  SHEET_SCROLL_ATTRIBUTE,
  sheetCoverContext,
  sheetFrameContext,
  sheetParentContext,
  sheetStateContext,
};
