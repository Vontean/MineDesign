/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { Icon } from "../../cds/components/icon";
import { PropertiesTooltipColorGradientConfig } from "./tooltip";
import * as reactForToolSegmentOption from "react";

function toolSegmentOption(
  optionValue?: Dynamic,
  tooltipText?: Dynamic,
  isDisabled?: Dynamic,
): Dynamic {
  let baseOption: Dynamic = {
    value: optionValue,
    tooltip: tooltipText,
    ...(isDisabled !== undefined
      ? {
          disabled: isDisabled,
        }
      : {}),
  };
  if (optionValue === "image")
    return {
      ...baseOption,
      icon: "Image",
    };
  let optionIcon: Dynamic = PropertiesTooltipColorGradientConfig[optionValue];
  return optionIcon === undefined
    ? {
        ...baseOption,
        label: tooltipText,
      }
    : {
        ...baseOption,
        label: (0, reactForToolSegmentOption.createElement)(
          reactForToolSegmentOption.Fragment,
          null,
          (0, reactForToolSegmentOption.createElement)(
            PropertyOptionIcon,
            {
              icon: optionIcon,
            },
          ),
          (0, reactForToolSegmentOption.createElement)(
            "span",
            {
              className: "sr-only",
            },
            tooltipText,
          ),
        ),
      };
}
function PropertyOptionIcon({
  icon: icon,
  className: className,
}: Dynamic): Dynamic {
  let iconClassName: Dynamic = className ?? "shrink-0";
  return typeof icon == "string"
    ? (0, reactForToolSegmentOption.createElement)(Icon, {
        name: icon,
        size: "auto",
        className: iconClassName,
      })
    : (0, reactForToolSegmentOption.createElement)(Icon, {
        customIcon: icon,
        size: "auto",
        className: iconClassName,
      });
}
export {
  PropertyOptionIcon,
  toolSegmentOption,
};
