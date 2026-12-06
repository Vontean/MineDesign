import { useUiLocale } from "../hooks/use-ui-locale";
import type { TooltipImplementation } from "@minedesign/cds/contracts/ui";
import type * as React from "react";
import * as jsxTooltipStyles from "react/jsx-runtime";

const TooltipStylesClassNames =
  "rounded-[calc(0.375rem*var(--cds-rem-scale,1))] bg-[var(--cds-tooltip-bg)] text-[var(--cds-tooltip-fg)] shadow-sm dark:shadow-panel-sm text-[calc(0.8125rem*var(--cds-rem-scale,1))]/[calc(1.125rem*var(--cds-rem-scale,1))] font-normal";
const TooltipStylesCss = `px-2 ${TooltipStylesClassNames}`;
const tooltipPopupClasses =
  "origin-[var(--transform-origin)] transition-[opacity,scale] duration-snap ease-snap motion-reduce:transition-none data-[starting-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[ending-style]:scale-[0.98] data-[instant]:duration-0";
const TooltipStylesLabel = "max-w-[240px] whitespace-normal";
const compactTooltipClassName = `${TooltipStylesLabel} py-1.5`;
const tooltipTextWrapClasses = "min-w-0 break-words";
const tooltipImplementationExports: Partial<TooltipImplementation> = {};
function DarkScope({
  children: children,
}: React.PropsWithChildren): React.ReactElement {
  useUiLocale();
  return (
    <div className={"cds-dark-scope contents"} data-mode={"dark"}>
      {children}
    </div>
  );
}
export {
  DarkScope,
  jsxTooltipStyles,
  tooltipImplementationExports,
  tooltipPopupClasses,
  TooltipStylesClassNames,
  TooltipStylesCss,
  compactTooltipClassName,
  TooltipStylesLabel,
  tooltipTextWrapClasses,
};
