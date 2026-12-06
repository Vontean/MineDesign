import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from "../hooks/use-ui-locale";
import type * as React from "react";
import * as ReactRuntime from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { cn, initializeClassNames } from "../theme/class-names";

const reactTooltipDisabledReason = ReactRuntime;
const jsxTooltipDisabledReason = jsxRuntime;
const CdsDisabledReasonAttribute = "data-cds-disabled-reason";
/** 保留给 tabs 等调用方在各自初始化阶段调用。 */
function initializeTooltipDisabledReason(): void {
  initializeClassNames();
}
function disabledReasonWrapperProps(
  reason: React.ReactNode,
  descriptionId?: string,
  extraClassName?: string,
): {
  tabIndex: number;
  "aria-describedby": string | undefined;
  "data-cds-disabled-reason-wrapper": string;
  className: string;
} {
  let value = hasDisabledReason(reason);
  return {
    tabIndex: value ? 0 : -1,
    "aria-describedby": value ? descriptionId : undefined,
    "data-cds-disabled-reason-wrapper": "",
    className: cn("inline-flex", extraClassName),
  };
}
function hasDisabledReason(reason: React.ReactNode): boolean {
  return !!reason;
}
function DisabledReasonDescription({
  id: id,
  reason: reason,
}: {
  id?: string;
  reason?: React.ReactNode;
}): React.ReactElement {
  useUiLocale();
  let value = ReactRuntime.useRef<HTMLSpanElement | null>(null);
  ReactRuntime.useEffect(() => {}, [reason]);
  return (
    <span
      ref={value}
      id={id}
      hidden={true}
      {...{
        [CdsDisabledReasonAttribute]: "",
      }}
    >
      {hasDisabledReason(reason) ? (reason) : (null)}
    </span>
  );
}
export {
  CdsDisabledReasonAttribute,
  DisabledReasonDescription,
  disabledReasonWrapperProps,
  hasDisabledReason,
  initializeTooltipDisabledReason,
  jsxTooltipDisabledReason,
  reactTooltipDisabledReason,
};
