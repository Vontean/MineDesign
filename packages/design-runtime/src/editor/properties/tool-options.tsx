import type * as React from "react";
import { Icon } from "@minedesign/cds/components/icon";
import { PropertiesTooltipColorGradientConfig, type PropertiesTooltipIcon } from "./tooltip";
import * as reactForToolSegmentOption from "react";

/** 分段控件里的一个选项。 */
export interface SegmentedToolOption {
  value: string;
  tooltip?: React.ReactNode;
  disabled?: boolean;
  icon?: string;
  label?: React.ReactNode;
}

function toolSegmentOption(
  optionValue: string,
  tooltipText?: React.ReactNode,
  isDisabled?: boolean,
): SegmentedToolOption {
  let baseOption: SegmentedToolOption = {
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
  let optionIcon = PropertiesTooltipColorGradientConfig[optionValue];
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

interface PropertyOptionIconProps {
  /** 图标名或自绘图标描述；非字符串时原样交给 Icon 的 customIcon。 */
  icon: string | PropertiesTooltipIcon | unknown;
  className?: string;
}

function PropertyOptionIcon({
  icon: icon,
  className: className,
}: PropertyOptionIconProps) {
  let iconClassName = className ?? "shrink-0";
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
