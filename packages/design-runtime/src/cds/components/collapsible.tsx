import { uiMessage } from '@minedesign/contracts/ui-messages';
import type {
  CollapsiblePanelProps,
  CollapsibleRootProps,
  CollapsibleTriggerProps,
  ForwardComponent,
} from "../../contracts/ui";
import type * as React from "react";
import * as reactComponentsCollapsible from "react";
import * as jsxComponentsCollapsible from "react/jsx-runtime";
/** Restored application module; prepare first, initialize in original order. */
import { Icon, initializeIconSizeMetrics } from "./icon";
import { initializeDomSelectionPrevention, withSelectionPrevention } from "../dom/selection-prevention";
import { cn, initializeClassNames } from "../theme/class-names";
import { initializeNpm__base_ui_react_iqe, initializeNpm_clsx_xh, npm_clsx_Ea, npm_Collapsible_a1 } from "../../dependencies";
import { initializeOnce } from "../../module-helpers";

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
          className={npm_clsx_Ea(
            ComponentsCollapsibleLabel,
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
const CollapsiblePanel: ForwardComponent<HTMLDivElement, CollapsiblePanelProps> = (0, reactComponentsCollapsible.forwardRef)<
  HTMLDivElement,
  CollapsiblePanelProps
>(
  (
    { className: className, ...props }: CollapsiblePanelProps,
    forwardedRef: React.ForwardedRef<HTMLDivElement>,
  ): React.ReactElement => (
    <npm_Collapsible_a1.Panel
      ref={forwardedRef}
      {...props}
      className={cn(collapsiblePanelClasses, className)}
    />
  ),
);
CollapsiblePanel.displayName = "Collapsible.Panel";
const ComponentsCollapsibleRootTriggerPanelConfig: { Root: typeof CollapsibleRoot; Trigger: typeof CollapsibleTrigger; Panel: typeof CollapsiblePanel; } = {
  Root: CollapsibleRoot,
  Trigger: CollapsibleTrigger,
  Panel: CollapsiblePanel,
};
/** 组件与样式常量已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeComponentsCollapsible(): void {}

export {
  CollapsiblePanel,
  collapsiblePanelClasses,
  CollapsibleRoot,
  CollapsibleTrigger,
  collapsibleTriggerClasses,
  ComponentsCollapsibleLabel,
  ComponentsCollapsibleRootTriggerPanelConfig,
  jsxComponentsCollapsible,
  reactComponentsCollapsible,
};
export function installCdsComponentsCollapsible(): () => void {
  return () => {
    initializeClassNames();
    initializeDomSelectionPrevention();
    initializeIconSizeMetrics();
    initializeNpm_clsx_xh();
    initializeNpm__base_ui_react_iqe();
  };
}

