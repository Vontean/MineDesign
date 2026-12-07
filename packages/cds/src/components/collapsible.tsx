import { uiMessage } from '@minedesign/contracts/ui-messages';
import type {
  CollapsiblePanelProps,
  CollapsibleRootProps,
  CollapsibleTriggerProps,
  ForwardComponent,
} from "../contracts/ui";
import type * as React from "react";
import * as reactComponentsCollapsible from "react";
import * as jsxComponentsCollapsible from "react/jsx-runtime";
/** Restored application module; prepare first, initialize in original order. */
import { Icon, initializeIconSizeMetrics } from "./icon";
import { initializeDomSelectionPrevention, withSelectionPrevention } from "../dom/selection-prevention";
import { useMergedRefs } from "../dom/ref-composition";
import { cn, initializeClassNames } from "../theme/class-names";
import { clsx as npm_clsx_Ea } from "clsx";
import { Collapsible as npm_Collapsible_a1 } from "@base-ui/react";

const CollapsibleRoot: ForwardComponent<HTMLDivElement, CollapsibleRootProps> = (0, reactComponentsCollapsible.forwardRef)<
  HTMLDivElement,
  CollapsibleRootProps
>(
  (
    rootProps: CollapsibleRootProps,
    forwardedRef: React.ForwardedRef<HTMLDivElement>,
  ): React.ReactElement => (
    <npm_Collapsible_a1.Root
      ref={forwardedRef}
      data-cds={"Collapsible"}
      {...rootProps}
    />
  ),
);
CollapsibleRoot.displayName = "Collapsible.Root";
const collapsibleTriggerClasses: string =
  "cds-reset group/clp inline-flex w-fit items-center gap-1.5 border-0 select-none outline-none focus-visible:outline-hidden font-sans text-body font-normal text-secondary hover:text-primary transition-shadow duration-fast focus-visible:shadow-focus rounded data-[disabled]:opacity-disabled data-[disabled]:pointer-events-none";
const ComponentsCollapsibleLabel: string =
  "shrink-0 transition-transform group-data-[panel-open]/clp:rotate-90";
const CollapsibleTrigger: ForwardComponent<HTMLButtonElement, CollapsibleTriggerProps> = (0, reactComponentsCollapsible.forwardRef)<
  HTMLButtonElement,
  CollapsibleTriggerProps
>(
  (
    {
      className: className,
      children: children,
      caretPosition: caretPosition,
      hideCaret: hideCaret,
      caretClassName: caretClassName,
      render: render,
      ...props
    }: CollapsibleTriggerProps,
    forwardedRef: React.ForwardedRef<HTMLButtonElement>,
  ): React.ReactElement => {
    let onMouseDownWithPrevention = withSelectionPrevention(props.onMouseDown),
      caretIcon = hideCaret ? null : (
        <Icon
          name={"CaretRight"}
          size={"sm"}
          className={cn(
            ComponentsCollapsibleLabel,
            caretClassName,
            caretPosition === "end" && "ms-auto",
          )}
        />
      );
    return render ? (
      <npm_Collapsible_a1.Trigger
        ref={forwardedRef}
        render={render}
        className={className}
        {...props}
        onMouseDown={onMouseDownWithPrevention}
      />
    ) : (
      <npm_Collapsible_a1.Trigger
        ref={forwardedRef}
        {...props}
        className={cn(collapsibleTriggerClasses, className)}
        onMouseDown={onMouseDownWithPrevention}
      >
        {caretPosition !== "end" && (caretIcon)}
        {children}
        {caretPosition === "end" && (caretIcon)}
      </npm_Collapsible_a1.Trigger>
    );
  },
);
CollapsibleTrigger.displayName = "Collapsible.Trigger";
const collapsiblePanelClasses: string =
  "overflow-hidden h-[var(--collapsible-panel-height)] transition-[height] duration-base ease-out motion-reduce:transition-none data-[starting-style]:h-0 data-[ending-style]:h-0";
const collapsiblePanelClipClasses: string =
  "break-words data-[starting-style]:[clip-path:inset(-8px_-100vw_0_-100vw)] data-[ending-style]:[clip-path:inset(-8px_-100vw_0_-100vw)] data-[animating]:[clip-path:inset(-8px_-100vw_0_-100vw)] data-[starting-style]:contain-layout data-[ending-style]:contain-layout data-[animating]:contain-layout";
function isHeightTransition(animation: Animation): boolean {
  return "transitionProperty" in animation && animation.transitionProperty === "height";
}
function observeCollapsiblePanelAnimation(element: HTMLElement): () => void {
  let callback = (): void => {
      let isAnimating =
        element.hasAttribute("data-starting-style") ||
        element.hasAttribute("data-ending-style") ||
        (element.getAnimations?.().some(isHeightTransition) ?? false);
      element.toggleAttribute("data-animating", isAnimating);
    },
    observer = new (element.ownerDocument.defaultView?.MutationObserver ??
      MutationObserver)(callback);
  observer.observe(element, {
    attributeFilter: ["data-starting-style", "data-ending-style"],
  });
  callback();
  let handleTransitionStart = (event: TransitionEvent): void => {
      if (event.target === element && event.propertyName === "height") {
        element.setAttribute("data-animating", "");
      }
    },
    handleTransitionFinish = (event: TransitionEvent): void => {
      if (event.target === element && event.propertyName === "height") {
        callback();
      }
    };
  element.addEventListener("transitionrun", handleTransitionStart);
  element.addEventListener("transitionend", handleTransitionFinish);
  element.addEventListener("transitioncancel", handleTransitionFinish);
  return () => {
    observer.disconnect();
    element.removeEventListener("transitionrun", handleTransitionStart);
    element.removeEventListener("transitionend", handleTransitionFinish);
    element.removeEventListener("transitioncancel", handleTransitionFinish);
    element.removeAttribute("data-animating");
  };
}
function usePanelAnimationRef(enabled: boolean): React.RefCallback<HTMLElement> {
  let ref = reactComponentsCollapsible.useRef<(() => void) | null>(null);
  return reactComponentsCollapsible.useCallback(
    (element: HTMLElement | null) => {
      ref.current?.();
      ref.current =
        enabled && element !== null
          ? observeCollapsiblePanelAnimation(element)
          : null;
    },
    [enabled],
  );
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
  for (let [property, cssValue] of Object.entries(styles)) {
    element.style.setProperty(property, cssValue);
  }
  return () => {
    for (let [property, previousValue, previousPriority] of previousStyles) {
      if (previousValue) {
        element.style.setProperty(property, previousValue, previousPriority);
      } else {
        element.style.removeProperty(property);
      }
    }
  };
}
function attachBeforeMatchStyleRecovery(element: HTMLElement): () => void {
  let restoreStyles: (() => void) | undefined,
    openAttributeObserver: MutationObserver | undefined,
    settle = (): void => {
      openAttributeObserver?.disconnect();
      openAttributeObserver = undefined;
      restoreStyles?.();
      restoreStyles = undefined;
    },
    handleBeforeMatch = (event: Event): void => {
      if (event.target !== element || restoreStyles) {
        return;
      }
      restoreStyles = overrideInlineStyles(element, {
        height: "auto",
        "transition-property": "none",
      });
      openAttributeObserver = new (element.ownerDocument.defaultView
        ?.MutationObserver ?? MutationObserver)(() => {
        if (element.hasAttribute("data-open")) {
          settle();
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
    settle();
  };
}
function useHiddenUntilFoundRef(
  enabled: boolean,
): React.RefCallback<HTMLElement> {
  let ref = reactComponentsCollapsible.useRef<{
    node: HTMLElement;
    detach(): void;
  } | null>(null);
  return reactComponentsCollapsible.useCallback(
    (element: HTMLElement | null) => {
      if (!enabled) {
        ref.current?.detach();
        ref.current = null;
        return;
      }
      if (!element || element === ref.current?.node) {
        return;
      }
      ref.current?.detach();
      ref.current = {
        node: element,
        detach: attachBeforeMatchStyleRecovery(element),
      };
    },
    [enabled],
  );
}
const CollapsiblePanel: ForwardComponent<HTMLDivElement, CollapsiblePanelProps> = (0, reactComponentsCollapsible.forwardRef)<
  HTMLDivElement,
  CollapsiblePanelProps
>(
  (
    {
      className: className,
      clipDuringTransition = false,
      recoverHiddenUntilFound = false,
      ...props
    }: CollapsiblePanelProps,
    forwardedRef: React.ForwardedRef<HTMLDivElement>,
  ): React.ReactElement => {
    let animationRef = usePanelAnimationRef(clipDuringTransition),
      hiddenUntilFoundRef = useHiddenUntilFoundRef(recoverHiddenUntilFound),
      ref = useMergedRefs(forwardedRef, animationRef, hiddenUntilFoundRef);
    return (
      <npm_Collapsible_a1.Panel
        ref={ref}
        {...props}
        className={cn(
          collapsiblePanelClasses,
          clipDuringTransition && collapsiblePanelClipClasses,
          className,
        )}
      />
    );
  },
);
CollapsiblePanel.displayName = "Collapsible.Panel";
const ComponentsCollapsibleRootTriggerPanelConfig: { Root: typeof CollapsibleRoot; Trigger: typeof CollapsibleTrigger; Panel: typeof CollapsiblePanel; } = {
  Root: CollapsibleRoot,
  Trigger: CollapsibleTrigger,
  Panel: CollapsiblePanel,
};
/** 组件与样式常量已提升；依赖初始化保持原调用方的第一次调用时机。 */
export function initializeComponentsCollapsible(): void {
  initializeClassNames();
  initializeDomSelectionPrevention();
  initializeIconSizeMetrics();
}

export {
  CollapsiblePanel,
  collapsiblePanelClasses,
  collapsiblePanelClipClasses,
  CollapsibleRoot,
  CollapsibleTrigger,
  collapsibleTriggerClasses,
  ComponentsCollapsibleLabel,
  ComponentsCollapsibleRootTriggerPanelConfig,
  jsxComponentsCollapsible,
  reactComponentsCollapsible,
};
