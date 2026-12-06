import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
import type {
  BrowserWindow,
} from "../contracts/overlays";
import type * as React from "react";
import type {
  DeferredTooltipLoad,
  DeferredTooltipNode,
  DeferredTooltipScope,
  DeferredTooltipState,
  DisabledTooltipProps,
  TooltipImplementation,
  TooltipPointerEvent,
  TooltipProps,
  TooltipTriggerProps,
  CollapsiblePanelProps,
  CollapsibleTriggerProps,
  ForwardComponent,
} from "../contracts/overlays";
/** Restored application module; prepare first, initialize in original order. */
import { loadJsxNamespace, loadReactDomClientNamespace, loadReactNamespace } from "../dependencies";
import { CollapsiblePanel as CdsCollapsiblePanel, CollapsibleRoot as CdsCollapsibleRoot, CollapsibleTrigger as CdsCollapsibleTrigger } from "@minedesign/cds/components/collapsible";
import { designSystemCollapsibleVariants } from "@minedesign/cds/editor-variants/collapsible";
import { toModuleNamespace } from "../module-helpers";
import { DisabledReasonAnnouncement, getDisabledReasonWrapperProps, initializeDisabledReason, initializeDisabledReasonDebug, initializeShortcuts, initializeTooltip, initializeTooltipContext, tooltipExports, tooltipImplementationContext } from "./avatars";
import { asElement, initializeElementAccess } from "./foundation";
import { initializeClassNames, initializeIcons, initializeLayers, initializeMergedRefs, initializeRemScale } from "./interactions";
import { initializeCdsLink, initializeCdsRoot } from "./overlays";

const reactDOMClientForUiDisclosure: typeof import("react-dom/client") = toModuleNamespace(
  loadReactDomClientNamespace(),
  1,
);
const reactArtifactRoot: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const reactForUiDisclosure: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const reactCollapsible: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const CollapsibleTrigger: ForwardComponent<
  HTMLButtonElement,
  CollapsibleTriggerProps
> = reactCollapsible.forwardRef(
  (
    props: CollapsibleTriggerProps,
    forwardedRef: React.ForwardedRef<HTMLButtonElement>,
  ): React.ReactElement => (
    <CdsCollapsibleTrigger
      ref={forwardedRef}
      caretClassName={designSystemCollapsibleVariants.caretClassName}
      {...props}
    />
  ),
);
const CollapsiblePanel: ForwardComponent<
  HTMLDivElement,
  CollapsiblePanelProps
> = reactCollapsible.forwardRef(
  (
    props: CollapsiblePanelProps,
    forwardedRef: React.ForwardedRef<HTMLDivElement>,
  ): React.ReactElement => (
    <CdsCollapsiblePanel
      ref={forwardedRef}
      clipDuringTransition={
        designSystemCollapsibleVariants.clipDuringTransition
      }
      recoverHiddenUntilFound={
        designSystemCollapsibleVariants.recoverHiddenUntilFound
      }
      {...props}
    />
  ),
);
/** 折叠控件本体来自共享 cds；这里只补设计系统的折叠箭头与面板动画取值。 */
const Collapsible = {
  Root: CdsCollapsibleRoot,
  Trigger: CollapsibleTrigger,
  Panel: CollapsiblePanel,
};
const reactcK: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const jsxEq: typeof import("react/jsx-runtime") = toModuleNamespace(loadJsxNamespace(), 1);
const reactDeferredTooltip: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const jsxForUiDisclosure: typeof import("react/jsx-runtime") = toModuleNamespace(
  loadJsxNamespace(),
  1,
);
var loadedTooltipImplementation: TooltipImplementation | null = null;
var tooltipImplementationPromise: Promise<TooltipImplementation> | null = null;
const tooltipImplementationListeners: Set<() => void> = new Set();
var tooltipBatchTimer: ReturnType<typeof setTimeout> | null = null;
const tooltipBatchCallbacks: Set<() => void> = new Set();
const tooltipPreloadEvents: string[] = ["pointermove", "keydown", "touchstart"];
var tooltipPreloadStarted: boolean = false;
const pendingTooltipProps: {
  "data-cds-tooltip-pending": string;
} = {
  "data-cds-tooltip-pending": "",
};
const TOUCH_TOOLTIP_HOLD_MS: number = 700;
const deferredTooltipImplementationContext: React.Context<DeferredTooltipScope | null> = reactDeferredTooltip.createContext<DeferredTooltipScope | null>(null);
function scheduleTooltipUpdate(update: () => void): void {
  tooltipBatchCallbacks.add(update);
  tooltipBatchTimer ??= setTimeout(() => {
    tooltipBatchTimer = null;
    let items = [...tooltipBatchCallbacks];
    tooltipBatchCallbacks.clear();
    for (let value of items) {
      value();
    }
  }, 0);
}
function cancelTooltipUpdate(update: () => void): void {
  tooltipBatchCallbacks.delete(update);
}
function loadTooltipImplementation(): Promise<TooltipImplementation> {
  tooltipImplementationPromise ??= Promise.resolve()
    .then(() => {
      initializeTooltip();
      return tooltipExports;
    })
    .then(
      (implementation: TooltipImplementation) => {
        loadedTooltipImplementation = implementation;
        for (let value of tooltipImplementationListeners) {
          value();
        }
        return implementation;
      },
      (error: unknown) => {
        throw ((tooltipImplementationPromise = null), error);
      },
    );
  return tooltipImplementationPromise;
}
function preloadTooltipsOnInteraction(): void {
  if (tooltipPreloadStarted || loadedTooltipImplementation !== null) {
    return;
  }
  if (typeof document === "undefined") {
    return;
  }
  tooltipPreloadStarted = true;
  for (let value of tooltipPreloadEvents) {
    document.addEventListener(value, requestTooltipPreload, {
      capture: true,
      passive: true,
      once: true,
    });
  }
}
function requestTooltipPreload(): void {
  loadTooltipImplementation().catch(() => {
    return;
  });
}
function adoptTooltipTrigger(
  triggerState: DeferredTooltipNode,
  triggerElement: HTMLElement | null,
): void {
  triggerState.node = triggerElement;
  if (triggerElement === null) {
    return;
  }
  triggerState.adopted = true;
  if (triggerState.handBack) {
    triggerState.handBack = false;
    queueMicrotask(() => restoreDeferredTooltipFocus(triggerState, triggerElement));
  }
}
function restoreDeferredTooltipFocus(
  triggerState: DeferredTooltipNode,
  element: HTMLElement,
): void {
  if (!element.isConnected || !triggerState.focus) {
    return;
  }
  let activeElement = element.ownerDocument.activeElement;
  if (
    activeElement !== null &&
    activeElement !== element.ownerDocument.body
  ) {
    return;
  }
  element.focus({
    preventScroll: true,
  });
}
function cancelTooltipTouchHold(triggerState: DeferredTooltipNode): void {
  if (triggerState.tapHold !== null) {
    clearTimeout(triggerState.tapHold);
    triggerState.tapHold = null;
  }
}
function releaseTooltipTouchHold(
  triggerState: DeferredTooltipNode,
  pointerEvent: TooltipPointerEvent,
  scheduleUpdate: () => void,
): void {
  cancelTooltipTouchHold(triggerState);
  if (
    triggerState.down &&
    pointerEvent.type === "pointerup" &&
    (pointerEvent.pointerType === "touch" || pointerEvent.pointerType === "pen")
  ) {
    triggerState.tapHold = setTimeout(() => {
      triggerState.tapHold = null;
      triggerState.down = false;
      scheduleUpdate();
    }, TOUCH_TOOLTIP_HOLD_MS);
    return;
  }
  triggerState.down = false;
  scheduleUpdate();
}
function resolveTooltipImplementation(
  deferredScope: DeferredTooltipScope | null,
): TooltipImplementation | null {
  if (loadedTooltipImplementation !== null) {
    return loadedTooltipImplementation;
  }
  if (deferredScope === null) {
    return null;
  } else {
    return deferredScope.ambientImpl();
  }
}
function hasNonVisibleFocus(element: Element): boolean {
  if (element.ownerDocument.activeElement !== element) {
    return false;
  }
  try {
    return !element.matches(":focus-visible");
  } catch {
    return false;
  }
}
function useDeferredTooltipImplementation(
  shouldTrackTrigger: boolean,
): DeferredTooltipState {
  let value = reactDeferredTooltip.useContext<TooltipImplementation | null>(
      tooltipImplementationContext,
    ),
    deferredScope = reactDeferredTooltip.useContext(
      deferredTooltipImplementationContext,
    ),
    [loadedTooltip, setLoadedTooltip] =
      reactDeferredTooltip.useState<DeferredTooltipLoad | null>(() => {
        let availableImplementation =
          value ??
          (deferredScope !== null && deferredScope.isDeferred()
            ? null
            : resolveTooltipImplementation(deferredScope));
        if (availableImplementation === null) {
          return null;
        } else {
          return {
            impl: availableImplementation,
            track: undefined,
          };
        }
      }),
    tooltipImplementation = loadedTooltip === null ? null : loadedTooltip.impl,
    [wasCold] = reactDeferredTooltip.useState(tooltipImplementation === null),
    ref = reactDeferredTooltip.useRef<DeferredTooltipNode>({
      hover: false,
      focus: false,
      down: false,
      node: null,
      adopted: false,
      handBack: false,
      tapHold: null,
    }),
    shouldAdoptWhileHoveredRef = reactDeferredTooltip.useRef(false),
    callback = reactDeferredTooltip.useCallback(() => {
      if (ref.current.adopted || (deferredScope !== null && deferredScope.isDeferred())) {
        return;
      }
      let {
        hover: current,
        focus: hasFocus,
        down: isPointerDown,
        node: triggerElement,
      } = ref.current;
      if (isPointerDown) {
        return;
      }
      let shouldAdoptWhileHovered = shouldAdoptWhileHoveredRef.current;
      shouldAdoptWhileHoveredRef.current = false;
      let shouldRestoreFocus =
        hasFocus &&
        shouldTrackTrigger &&
        triggerElement !== null &&
        hasNonVisibleFocus(triggerElement);
      if (hasFocus && !shouldRestoreFocus) {
        return;
      }
      let availableImplementation = resolveTooltipImplementation(deferredScope);
      if (availableImplementation !== null && (!current || shouldAdoptWhileHovered)) {
        let triggerState = ref.current;
        triggerState.handBack = shouldRestoreFocus;
        setLoadedTooltip(
          (previousLoad: DeferredTooltipLoad | null) =>
            previousLoad ?? {
              impl: availableImplementation,
              track: shouldTrackTrigger
                ? (element: HTMLElement | null) =>
                    adoptTooltipTrigger(triggerState, element)
                : undefined,
            },
        );
      }
    }, [deferredScope, shouldTrackTrigger]),
    scheduleAdoption = reactDeferredTooltip.useCallback(() => {
      if (resolveTooltipImplementation(deferredScope) === null) {
        return;
      }
      scheduleTooltipUpdate(callback);
    }, [deferredScope, callback]),
    handleScopeReady = reactDeferredTooltip.useCallback(() => {
      shouldAdoptWhileHoveredRef.current = resolveTooltipImplementation(deferredScope) !== null;
      scheduleAdoption();
    }, [scheduleAdoption, deferredScope]),
    pointerReleaseListenerRef = reactDeferredTooltip.useRef<{
      doc: Document;
      release(event: PointerEvent): void;
    } | null>(null),
    removePointerReleaseListeners = reactDeferredTooltip.useCallback(() => {
      let current = pointerReleaseListenerRef.current;
      if (current === null) {
        return;
      }
      pointerReleaseListenerRef.current = null;
      current.doc.removeEventListener("pointerup", current.release, true);
      current.doc.removeEventListener("pointercancel", current.release, true);
    }, []),
    listenForPointerRelease = reactDeferredTooltip.useCallback(
      (ownerDocument: Document, trackedPointerId?: number) => {
        if (pointerReleaseListenerRef.current !== null) {
          return;
        }
        let handlePointerRelease = (pointerEvent: PointerEvent): void => {
          let pointerId = pointerEvent.pointerId;
          if (
            trackedPointerId !== undefined &&
            pointerId !== undefined &&
            pointerId !== trackedPointerId
          ) {
            return;
          }
          removePointerReleaseListeners();
          releaseTooltipTouchHold(ref.current, pointerEvent, scheduleAdoption);
        };
        pointerReleaseListenerRef.current = {
          doc: ownerDocument,
          release: handlePointerRelease,
        };
        ownerDocument.addEventListener("pointerup", handlePointerRelease, {
          capture: true,
        });
        ownerDocument.addEventListener("pointercancel", handlePointerRelease, {
          capture: true,
        });
      },
      [scheduleAdoption, removePointerReleaseListeners],
    );
  reactDeferredTooltip.useEffect(() => {
    if (!wasCold) {
      return;
    }
    preloadTooltipsOnInteraction();
    let current = ref.current,
      cleanupDeferredTooltip = (): void => {
        cancelTooltipUpdate(callback);
        if (current.tapHold !== null) {
          cancelTooltipTouchHold(current);
          current.down = false;
        }
        removePointerReleaseListeners();
      },
      items = [],
      isScopeDeferred = deferredScope !== null && deferredScope.isDeferred();
    if (isScopeDeferred) {
      items.push(deferredScope!.subscribe(handleScopeReady));
    }
    if (loadedTooltipImplementation === null) {
      tooltipImplementationListeners.add(scheduleAdoption);
      items.push(() => tooltipImplementationListeners.delete(scheduleAdoption));
    }
    if (!isScopeDeferred && resolveTooltipImplementation(deferredScope) !== null) {
      if (deferredScope !== null) {
        shouldAdoptWhileHoveredRef.current = true;
      }
      scheduleAdoption();
    }
    return () => {
      for (let unsubscribe of items) {
        unsubscribe();
      }
      cleanupDeferredTooltip();
    };
  }, [scheduleAdoption, handleScopeReady, deferredScope, removePointerReleaseListeners, callback, wasCold]);
  let requestImplementation = reactDeferredTooltip.useCallback(() => {
    loadTooltipImplementation().catch(() => {
      return;
    });
  }, []);
  return {
    impl: tooltipImplementation,
    wasCold: wasCold,
    interceptors: reactDeferredTooltip.useCallback(
      (triggerProps: TooltipTriggerProps) => {
        let withTriggerHandler =
          <Event extends React.SyntheticEvent<HTMLElement>>(
            interceptor: (event: Event) => void,
            originalHandler: ((event: Event) => void) | undefined,
          ): ((event: Event) => void) =>
          (triggerEvent: Event) => {
            interceptor(triggerEvent);
            originalHandler?.(triggerEvent);
          };
        return {
          onPointerEnter: withTriggerHandler(() => {
            ref.current.hover = true;
            requestImplementation();
          }, triggerProps.onPointerEnter),
          onPointerLeave: withTriggerHandler(() => {
            ref.current.hover = false;
            scheduleAdoption();
          }, triggerProps.onPointerLeave),
          onPointerDown: withTriggerHandler(
            (pointerEvent: React.PointerEvent<HTMLElement>) => {
              if (pointerEvent.isPrimary !== false && pointerEvent.button === 0) {
                cancelTooltipTouchHold(ref.current);
                ref.current.down = true;
                listenForPointerRelease(
                  pointerEvent.currentTarget.ownerDocument,
                  pointerEvent.pointerId,
                );
              }
            },
            triggerProps.onPointerDown,
          ),
          onPointerUp: withTriggerHandler(
            (pointerEvent: React.PointerEvent<HTMLElement>) => {
              if (pointerEvent.isPrimary !== false) {
                releaseTooltipTouchHold(ref.current, pointerEvent, scheduleAdoption);
              }
            },
            triggerProps.onPointerUp,
          ),
          onPointerCancel: withTriggerHandler(
            (pointerEvent: React.PointerEvent<HTMLElement>) => {
              if (pointerEvent.isPrimary !== false) {
                releaseTooltipTouchHold(ref.current, pointerEvent, scheduleAdoption);
              }
            },
            triggerProps.onPointerCancel,
          ),
          onClick: withTriggerHandler((mouseEvent: React.MouseEvent<HTMLElement>) => {
            if (ref.current.tapHold !== null) {
              releaseTooltipTouchHold(ref.current, mouseEvent, scheduleAdoption);
            }
          }, triggerProps.onClick),
          onFocus: withTriggerHandler((focusEvent: React.FocusEvent<HTMLElement>) => {
            ref.current.focus = true;
            ref.current.node = asElement(
              focusEvent.currentTarget,
            ) as HTMLElement | null;
            requestImplementation();
          }, triggerProps.onFocus),
          onBlur: withTriggerHandler(() => {
            ref.current.focus = false;
            scheduleAdoption();
          }, triggerProps.onBlur),
        };
      },
      [scheduleAdoption, listenForPointerRelease, requestImplementation],
    ),
    trackTrigger: loadedTooltip?.track,
  };
}
function disableElementAutofocus(element: React.ReactNode): React.ReactNode {
  if (reactDeferredTooltip.isValidElement(element)) {
    return reactDeferredTooltip.cloneElement(
      element as React.ReactElement<{
        autoFocus?: boolean;
      }>,
      {
        autoFocus: false,
      },
    );
  } else {
    return element;
  }
}
function DeferredTooltip(tooltipProps: TooltipProps): React.ReactElement {
  useUiLocale();
  let {
      impl: value,
      wasCold: wasCold,
      interceptors: interceptors,
      trackTrigger: trackTrigger,
    } = useDeferredTooltipImplementation(true),
    disableAutofocus = tooltipProps.autoFocus === false;
  if (value !== null) {
    if (wasCold || disableAutofocus) {
      return (
        <value.Tooltip {...tooltipProps} triggerRef={trackTrigger}>
          {disableElementAutofocus(tooltipProps.children)}
        </value.Tooltip>
      );
    } else {
      return <value.Tooltip {...tooltipProps} />;
    }
  }
  let { children: children } = tooltipProps;
  if (!reactDeferredTooltip.isValidElement(children)) {
    return (
      <jsxForUiDisclosure.Fragment>{children}</jsxForUiDisclosure.Fragment>
    );
  }
  let trigger = children as React.ReactElement<TooltipTriggerProps>;
  return reactDeferredTooltip.cloneElement(trigger, {
    ...interceptors(trigger.props),
    ...pendingTooltipProps,
  });
}
function DeferredDisabledReasonTooltip(
  tooltipProps: DisabledTooltipProps,
): React.ReactElement {
  useUiLocale();
  let {
      impl: value,
      wasCold: wasCold,
      interceptors: interceptors,
    } = useDeferredTooltipImplementation(false),
    announcementId = reactDeferredTooltip.useId();
  if (value !== null) {
    if (wasCold) {
      return (
        <value.DisabledReasonTooltip {...tooltipProps}>
          {disableElementAutofocus(tooltipProps.children)}
        </value.DisabledReasonTooltip>
      );
    } else {
      return <value.DisabledReasonTooltip {...tooltipProps} />;
    }
  }
  let { reason: reason, wrapperClassName: wrapperClassName, children: children } = tooltipProps;
  return (
    <span
      {...getDisabledReasonWrapperProps(reason, announcementId, wrapperClassName)}
      title={typeof reason === "string" ? (reason) : (undefined)}
      {...interceptors({})}
      {...pendingTooltipProps}
    >
      {[children, <DisabledReasonAnnouncement id={announcementId} reason={reason} />]}
    </span>
  );
}
export {
  adoptTooltipTrigger,
  cancelTooltipTouchHold,
  cancelTooltipUpdate,
  Collapsible,
  DeferredDisabledReasonTooltip,
  DeferredTooltip,
  deferredTooltipImplementationContext,
  disableElementAutofocus,
  hasNonVisibleFocus,
  jsxEq,
  jsxForUiDisclosure,
  loadedTooltipImplementation,
  loadTooltipImplementation,
  pendingTooltipProps,
  preloadTooltipsOnInteraction,
  reactArtifactRoot,
  reactcK,
  reactDOMClientForUiDisclosure,
  reactForUiDisclosure,
  reactDeferredTooltip,
  releaseTooltipTouchHold,
  requestTooltipPreload,
  resolveTooltipImplementation,
  restoreDeferredTooltipFocus,
  scheduleTooltipUpdate,
  tooltipBatchCallbacks,
  tooltipBatchTimer,
  tooltipImplementationListeners,
  tooltipImplementationPromise,
  tooltipPreloadEvents,
  tooltipPreloadStarted,
  TOUCH_TOOLTIP_HOLD_MS,
  useDeferredTooltipImplementation,
};
export function installUiDisclosure(): () => void {
  return () => {
    initializeCdsRoot();
    initializeLayers();
    initializeIcons();
    initializeShortcuts();
    initializeTooltip();
    initializeClassNames();
    initializeMergedRefs();
    initializeIcons();
    initializeClassNames();
    initializeRemScale();
    initializeClassNames();
    initializeCdsLink();
    initializeCdsRoot();
    initializeRemScale();
    initializeIcons();
    initializeShortcuts();
    initializeDisabledReasonDebug();
    initializeTooltipContext();
    initializeElementAccess();
    initializeDisabledReason();
    initializeTooltipContext();
  };
}
