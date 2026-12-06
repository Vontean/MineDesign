import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import type * as Color from "../../contracts/color-controls";
/** Restored application module; prepare first, initialize in original order. */
import { loadJsxNamespace } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";
import { Tooltip } from "@minedesign/cds/tooltip/tooltip";
import { designSystemTooltipVariants } from "@minedesign/cds/editor-variants/tooltip";
import { joinClassNames } from "../property-icons";

const jsxGradientStopKeyboardHandlers: typeof import("react/jsx-runtime") = toModuleNamespace(
  loadJsxNamespace(),
  1,
);
const gradientStopKeyboardHandlers: {
  onKeyDownCapture: React.KeyboardEventHandler<HTMLElement>;
} = {
  onKeyDownCapture: (event) => {
    let value =
      event.target instanceof HTMLElement
        ? event.target.closest<HTMLElement>('[role="radio"]')
        : null;
    if (!value) {
      return;
    }
    if (
      event.key === "ArrowRight" ||
      event.key === "ArrowLeft" ||
      event.key === "ArrowDown" ||
      event.key === "ArrowUp"
    ) {
      event.preventDefault();
      event.stopPropagation();
      let items = [
          ...(value
            .closest('[role="radiogroup"]')
            ?.querySelectorAll<HTMLElement>('[role="radio"]') ?? []),
        ],
        direction =
          event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
      items[
        (items.indexOf(value) + direction + items.length) % items.length
      ]?.focus();
    } else if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      value.click();
    }
  },
};
const TooltipWrapperJsx: typeof import("react/jsx-runtime") = toModuleNamespace(
  loadJsxNamespace(),
  1,
);
function TooltipWrapper({
  tip: tip,
  shortcut: shortcut,
  side = "top",
  align = "center",
  wrap = false,
  delay: delay,
  className: className,
  children: children,
}: Color.TooltipWrapperProps): React.ReactElement {
  useUiLocale();
  return (
    <Tooltip
      {...designSystemTooltipVariants}
      content={tip}
      shortcut={shortcut}
      side={side}
      align={
        align === "right" ? "end" : align === "left" ? "start" : "center"
      }
      multiline={wrap}
      delay={delay}
      hoverable={false}
    >
      <span
        data-tip={typeof tip === "string" ? (tip) : (undefined)}
        className={joinClassNames(
          "relative inline-flex align-top",
          className,
        )}
      >
        {children}
      </span>
    </Tooltip>
  );
}
export {
  gradientStopKeyboardHandlers,
  jsxGradientStopKeyboardHandlers,
  TooltipWrapper,
  TooltipWrapperJsx,
};
