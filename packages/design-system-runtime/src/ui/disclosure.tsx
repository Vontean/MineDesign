import type {
  BrowserWindow,
  CompactableControlState,
} from "../contracts/overlays";
import type * as React from "react";
import type {
  CollapsiblePanelProps,
  CollapsibleRootProps,
  CollapsibleTriggerProps,
  ForwardComponent,
  SelectionMouseEvent,
} from "../contracts/overlays";
/** Restored application module; prepare first, initialize in original order. */
import { baseCollapsible, clsx, loadJsxNamespace, loadReactDomClientNamespace, loadReactNamespace } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";
import { initializeDisabledReason, initializeDisabledReasonDebug, initializeShortcuts, initializeTooltip, initializeTooltipContext } from "./avatars";
import { initializeElementAccess } from "./foundation";
import { cn, Icon, initializeClassNames, initializeIcons, initializeLayers, initializeMergedRefs, initializeRemScale, useMergedRefs } from "./interactions";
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
const repeatedClickSelectionProps: Readonly<{
  onMouseDown: typeof preventRepeatedClickSelection;
}> = Object.freeze({
  onMouseDown: preventRepeatedClickSelection,
});
const react_k: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const reactXk: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const disclosurePanelClasses: string = "break-words h-[var(--cds-disclosure-panel-height)] transition-[height] duration-base ease-out motion-reduce:transition-none data-[starting-style]:h-0 data-[ending-style]:h-0 data-[starting-style]:[clip-path:inset(-8px_-100vw_0_-100vw)] data-[ending-style]:[clip-path:inset(-8px_-100vw_0_-100vw)] data-[animating]:[clip-path:inset(-8px_-100vw_0_-100vw)] data-[starting-style]:contain-layout data-[ending-style]:contain-layout data-[animating]:contain-layout";
const isHeightTransition: (input: Animation) => boolean = (animation: Animation) =>
  "transitionProperty" in animation && animation.transitionProperty === "height";
const observeDisclosureAnimation: (element: HTMLElement) => () => void = (element: HTMLElement) => {
  let callback = () => {
      let isAnimating =
        element.hasAttribute("data-starting-style") ||
        element.hasAttribute("data-ending-style") ||
        (element.getAnimations?.().some(isHeightTransition) ?? false);
      element.toggleAttribute("data-animating", isAnimating);
    },
    value = new (element.ownerDocument.defaultView?.MutationObserver ??
      MutationObserver)(callback);
  value.observe(element, {
    attributeFilter: ["data-starting-style", "data-ending-style"],
  });
  callback();
  let handleTransitionStart = (event: TransitionEvent) => {
      if (event.target === element && event.propertyName === "height") {
        element.setAttribute("data-animating", "");
      }
    },
    handleTransitionFinish = (event: TransitionEvent) => {
      if (event.target === element && event.propertyName === "height") {
        callback();
      }
    };
  element.addEventListener("transitionrun", handleTransitionStart);
  element.addEventListener("transitionend", handleTransitionFinish);
  element.addEventListener("transitioncancel", handleTransitionFinish);
  return () => {
    value.disconnect();
    element.removeEventListener("transitionrun", handleTransitionStart);
    element.removeEventListener("transitionend", handleTransitionFinish);
    element.removeEventListener("transitioncancel", handleTransitionFinish);
    element.removeAttribute("data-animating");
  };
};
const useDisclosureAnimationRef: () => React.RefCallback<HTMLElement> = () => {
  let ref = reactXk.useRef<(() => void) | null>(null);
  return reactXk.useCallback((element: HTMLElement | null) => {
    ref.current?.();
    ref.current = element ? observeDisclosureAnimation(element) : null;
  }, []);
};
const useDisclosurePanelRef: (
  ref: React.Ref<HTMLElement> | undefined,
) => React.RefCallback<HTMLElement> = (forwardedRef: React.Ref<HTMLElement> | undefined) =>
  useMergedRefs(
    forwardedRef,
    useDisclosureAnimationRef(),
    useHiddenUntilFoundRef(),
  );
const reactCollapsible: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const reactDOMForUiDisclosure: typeof import("react/jsx-runtime") = toModuleNamespace(
  loadJsxNamespace(),
  1,
);
const CollapsibleRoot: ForwardComponent<HTMLDivElement, CollapsibleRootProps> = reactCollapsible.forwardRef(
  (
    rootProps: CollapsibleRootProps,
    forwardedRef: React.ForwardedRef<HTMLDivElement>,
  ): React.ReactElement => (
    <baseCollapsible.Root
      ref={forwardedRef}
      data-cds={"Collapsible"}
      {...rootProps}
    />
  ),
);
const collapsibleTriggerClasses: string = "cds-reset group/clp inline-flex w-fit items-center gap-1.5 border-0 select-none outline-none focus-visible:outline-hidden font-sans text-body font-normal text-secondary hover:text-primary transition-shadow duration-fast focus-visible:shadow-focus rounded data-[disabled]:opacity-disabled data-[disabled]:pointer-events-none";
const collapsibleIconClasses: string = "shrink-0 transition-transform rtl:rotate-180 group-data-[panel-open]/clp:rotate-90";
const CollapsibleTrigger: ForwardComponent<
  HTMLButtonElement,
  CollapsibleTriggerProps
> = reactCollapsible.forwardRef(
  (
    {
      className: className,
      children: children,
      caretPosition: caretPosition,
      hideCaret: hideCaret,
      render: render,
      ...props
    }: CollapsibleTriggerProps,
    forwardedRef: React.ForwardedRef<HTMLButtonElement>,
  ): React.ReactElement => {
    let value = withRepeatedClickSelectionPrevention(props.onMouseDown),
      caretIcon = hideCaret ? null : (
        <Icon
          name={"CaretRight"}
          size={"sm"}
          className={clsx(
            collapsibleIconClasses,
            caretPosition === "end" && "ms-auto",
          )}
        />
      );
    if (render) {
      return (
        <baseCollapsible.Trigger
          ref={forwardedRef}
          render={render}
          className={className}
          {...props}
          onMouseDown={value}
        />
      );
    } else {
      return (
        <baseCollapsible.Trigger
          ref={forwardedRef}
          {...props}
          className={cn(collapsibleTriggerClasses, className)}
          onMouseDown={value}
        >
          {[caretPosition !== "end" && caretIcon, children, caretPosition === "end" && caretIcon]}
        </baseCollapsible.Trigger>
      );
    }
  },
);
const collapsiblePanelClasses: string = `${disclosurePanelClasses} [--cds-disclosure-panel-height:var(--collapsible-panel-height)]`;
const CollapsiblePanel: ForwardComponent<HTMLDivElement, CollapsiblePanelProps> = reactCollapsible.forwardRef(
  (
    { className: className, ...props }: CollapsiblePanelProps,
    forwardedRef: React.ForwardedRef<HTMLDivElement>,
  ): React.ReactElement => {
    let value = useDisclosurePanelRef(forwardedRef);
    return (
      <baseCollapsible.Panel
        ref={value}
        {...props}
        className={cn(collapsiblePanelClasses, className)}
      />
    );
  },
);
const Collapsible: {
  Root: typeof CollapsibleRoot;
  Trigger: typeof CollapsibleTrigger;
  Panel: typeof CollapsiblePanel;
} = {
  Root: CollapsibleRoot,
  Trigger: CollapsibleTrigger,
  Panel: CollapsiblePanel,
};
const reactcK: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const jsxEq: typeof import("react/jsx-runtime") = toModuleNamespace(loadJsxNamespace(), 1);
const reactfk: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const compactableControlContext: React.Context<CompactableControlState> = reactfk.createContext<CompactableControlState>({
  compact: false,
});
const COMPACTABLE_ATTRIBUTE: string = "data-cds-compactable";
const reactCompactableDebug: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const jsxForUiDisclosure: typeof import("react/jsx-runtime") = toModuleNamespace(
  loadJsxNamespace(),
  1,
);
function preventRepeatedClickSelection(event: SelectionMouseEvent): void {
  if (event.detail <= 1 || event.button !== 0) {
    return;
  }
  if (
    (event.target as Element).closest?.(
      "input:not([type='hidden']):not([disabled]),[contenteditable]:not([contenteditable='false']),textarea:not([disabled])",
    )
  ) {
    return;
  }
  event.preventDefault();
}
function withRepeatedClickSelectionPrevention<
  Event extends SelectionMouseEvent,
>(onMouseDown?: (event: Event) => void): (event: Event) => void {
  if (!onMouseDown) {
    return preventRepeatedClickSelection;
  }
  return (mouseEvent: Event) => {
    onMouseDown(mouseEvent);
    preventRepeatedClickSelection(mouseEvent);
  };
}
function useHiddenUntilFoundRef(): React.RefCallback<HTMLElement> {
  let ref = react_k.useRef<{
    node: HTMLElement;
    detach(): void;
  } | null>(null);
  return react_k.useCallback((element: HTMLElement | null) => {
    if (!element || element === ref.current?.node) {
      return;
    }
    ref.current?.detach();
    ref.current = {
      node: element,
      detach: attachBeforeMatchStyleRecovery(element),
    };
  }, []);
}
function attachBeforeMatchStyleRecovery(element: HTMLElement): () => void {
  let value: (() => void) | undefined,
    openAttributeObserver: MutationObserver | undefined,
    callback = () => {
      openAttributeObserver?.disconnect();
      openAttributeObserver = undefined;
      value?.();
      value = undefined;
    },
    handleBeforeMatch = (event: Event) => {
      if (event.target !== element || value) {
        return;
      }
      value = overrideInlineStyles(element, {
        height: "auto",
        "transition-property": "none",
      });
      openAttributeObserver = new (element.ownerDocument.defaultView?.MutationObserver ??
        MutationObserver)(() => {
        if (element.hasAttribute("data-open")) {
          callback();
        }
      });
      openAttributeObserver.observe(element, {
        attributes: true,
        attributeFilter: ["data-open"],
      });
    };
  element.addEventListener("beforematch", handleBeforeMatch);
  return () => {
    element.removeEventListener("beforematch", handleBeforeMatch);
    callback();
  };
}
function overrideInlineStyles(
  element: HTMLElement,
  styles: Readonly<Record<string, string>>,
): () => void {
  let previousStyles = Object.keys(styles).map(
    (property: string): [string, string, string] => [
      property,
      element.style.getPropertyValue(property),
      element.style.getPropertyPriority(property),
    ],
  );
  for (let [value, cssValue] of Object.entries(styles)) {
    element.style.setProperty(value, cssValue);
  }
  return () => {
    for (let [value, previousValue, previousPriority] of previousStyles) {
      if (previousValue) {
        element.style.setProperty(value, previousValue, previousPriority);
      } else {
        element.style.removeProperty(value);
      }
    }
  };
}
function useCompactableControl(): CompactableControlState {
  return reactfk.useContext(compactableControlContext);
}
function useCompactableControlDebug(
  controlRef: React.RefObject<Element | null>,
  controlName: string,
): void {
  reactCompactableDebug.useEffect(() => {
    return;
  }, [controlRef, controlName]);
}
export {
  attachBeforeMatchStyleRecovery,
  Collapsible,
  collapsibleIconClasses,
  CollapsiblePanel,
  collapsiblePanelClasses,
  CollapsibleRoot,
  CollapsibleTrigger,
  collapsibleTriggerClasses,
  COMPACTABLE_ATTRIBUTE,
  compactableControlContext,
  disclosurePanelClasses,
  isHeightTransition,
  jsxEq,
  jsxForUiDisclosure,
  observeDisclosureAnimation,
  overrideInlineStyles,
  preventRepeatedClickSelection,
  react_k,
  reactArtifactRoot,
  reactcK,
  reactDOMClientForUiDisclosure,
  reactDOMForUiDisclosure,
  reactfk,
  reactForUiDisclosure,
  reactCollapsible,
  reactCompactableDebug,
  reactXk,
  repeatedClickSelectionProps,
  useCompactableControl,
  useCompactableControlDebug,
  useDisclosureAnimationRef,
  useDisclosurePanelRef,
  useHiddenUntilFoundRef,
  withRepeatedClickSelectionPrevention,
};
// 过渡：ui/buttons.tsx 仍从这里取延迟提示组件，e4-c1 迁移 Button 后删除。
export { DeferredDisabledReasonTooltip, DeferredTooltip } from "@minedesign/cds/tooltip/deferred-provider";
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
    CollapsibleRoot.displayName = "Collapsible.Root";
    CollapsibleTrigger.displayName = "Collapsible.Trigger";
    CollapsiblePanel.displayName = "Collapsible.Panel";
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
