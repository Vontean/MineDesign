/** 设计系统 Button：控件本体引用共享 cds 实现，tooltip 保持设计系统的延迟实现。 */
import { Button as CdsButton } from "@minedesign/cds/button/button";
import type * as React from "react";
import type * as C from "../contracts/controls";
import { loadReactNamespace } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";
import { useTooltipsDisabled } from "./avatars";
import { DeferredDisabledReasonTooltip, DeferredTooltip } from "./disclosure";

const reactForUiButtons: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
/**
 * 共享 Button 只负责控件本体；提示气泡仍由设计系统的 DeferredTooltip 渲染。
 * 设计系统的 tooltip 禁用上下文（提示气泡内嵌按钮）比 cds 的触发上下文更早生效，
 * 因此在调用方取出后传入，避免切换期间出现两层提示。
 */
const Button: C.ForwardComponent<C.ButtonElement, C.ButtonProps> = reactForUiButtons.forwardRef(
  (
    props: C.ButtonProps,
    forwardedRef: React.ForwardedRef<C.ButtonElement>,
  ): React.ReactElement => {
    let tooltipsDisabled: boolean = useTooltipsDisabled(),
      {
        tooltip: tooltip,
        tooltipSide: tooltipSide,
        shortcut: shortcut,
        disabledReason: disabledReason,
        disabledReasonSide: disabledReasonSide,
        iconOnly: iconOnly,
        "aria-label": ariaLabel,
        href: href,
        disabled: disabled,
      } = props,
      showsTooltip = iconOnly === true && !!ariaLabel && tooltip !== false,
      hasDisabledReason = href === undefined && !!disabled && !!disabledReason,
      tooltipContent = typeof tooltip === "string" ? tooltip : ariaLabel,
      sharedButtonProps = props as unknown as React.ComponentProps<
        typeof CdsButton
      >,
      renderedButton = (
        <CdsButton
          {...sharedButtonProps}
          ref={forwardedRef as React.ForwardedRef<HTMLButtonElement>}
          tooltip={false}
          disabledReason={undefined}
        />
      ),
      buttonWithTooltip = showsTooltip ? (
        <DeferredTooltip
          side={tooltipSide}
          hoverable={false}
          content={
            tooltipsDisabled || hasDisabledReason ? undefined : tooltipContent
          }
          shortcut={shortcut}
        >
          {renderedButton}
        </DeferredTooltip>
      ) : (
        renderedButton
      );
    if (disabledReason === undefined || href !== undefined) {
      return buttonWithTooltip;
    }
    return (
      <DeferredDisabledReasonTooltip
        side={disabledReasonSide}
        reason={hasDisabledReason ? disabledReason : undefined}
      >
        {buttonWithTooltip}
      </DeferredDisabledReasonTooltip>
    );
  },
);
export { Button };
