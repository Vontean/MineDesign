import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import { SegmentedControl } from "@minedesign/cds/components/selection-points";
import { joinClassNames } from "../chrome/overlay-state";
import { ChromePanelCloseClassNames, compactSegmentedControlClassName } from "../chrome/panel-close";
import { InheritedValue } from "../color/contrast-copy";
import { PropertyRow } from "./row";
import { PropertyOptionIcon } from "./tool-options";
import type { PropertiesTooltipIcon } from "./tooltip";

/** 分段控件的一个选项。 */
export interface SegmentOption {
  value: string;
  label?: string;
  tooltip?: string;
  icon?: string;
  glyph?: string | PropertiesTooltipIcon;
  whyDisabled?: string;
}

export interface PropertySegmentsProps {
  label?: string;
  options: readonly SegmentOption[];
  value?: string;
  inherited?: string;
  inheritedHint?: string;
  onChange(value: string): void;
  disabled?: boolean;
  mixed?: boolean;
  vertical?: boolean;
  compact?: boolean;
  "data-testid"?: string;
}

const PropertiesSegmentsSideCornerConfig: Record<string, number[]> = {
  side: [0, 1, 2, 3],
  corner: [0, 1, 3, 2],
};
const PropertiesSegmentsItems = [0, 1, 2, 3];

function PropertySegments({
  label: label,
  options: segmentOptions,
  value: selectedValue,
  inherited: inherited,
  inheritedHint = InheritedValue,
  onChange: onChange,
  disabled: isDisabled,
  mixed: mixed,
  vertical: vertical,
  compact: compact,
  "data-testid": dataTestid,
}: PropertySegmentsProps): React.ReactNode {
  useUiLocale();
  let isShowingInherited: boolean =
      selectedValue === undefined && !mixed && inherited !== undefined,
    allHaveVisuals: boolean = segmentOptions.every(
      (option) =>
        option.glyph !== undefined || option.icon !== undefined,
    ),
    displayValue: string = mixed ? "" : (selectedValue ?? inherited ?? ""),
    optionTooltip = (option: SegmentOption): string =>
      ((option.tooltip ?? option.label) as string) +
      (isShowingInherited && option.value === inherited ? " (" + inheritedHint + ")" : "");
  return (
    <span
      className={joinClassNames(
        "block min-w-0 flex-1",
        compact
          ? compactSegmentedControlClassName
          : allHaveVisuals && ChromePanelCloseClassNames,
      )}
      data-testid={dataTestid}
      data-inherited={isShowingInherited ? "" : undefined}
      onClickCapture={
        isShowingInherited && !isDisabled
          ? (event: React.MouseEvent<HTMLSpanElement>): void => {
              let ancestor = (event.target as Element).closest('[role="radio"]');
              ancestor !== null &&
                ancestor.hasAttribute("data-checked") &&
                !ancestor.hasAttribute("data-disabled") &&
                onChange(inherited!);
            }
          : undefined
      }
    >
      <SegmentedControl
        aria-label={label}
        fullWidth={true}
        segments={segmentOptions.map(
          (option) =>
            option.icon !== undefined
              ? {
                  value: option.value,
                  icon: option.icon,
                  tooltip: optionTooltip(option),
                  disabled: isDisabled || option.whyDisabled !== undefined,
                  disabledReason: option.whyDisabled,
                }
              : {
                  value: option.value,
                  label:
                    option.glyph !== undefined ? (
                      <span
                        role={"img"}
                        aria-label={option.label}
                        className={joinClassNames(
                          "inline-flex",
                          vertical && "rotate-90",
                        )}
                      >
                        <PropertyOptionIcon icon={option.glyph} />
                      </span>
                    ) : (
                      option.label
                    ),
                  tooltip: optionTooltip(option),
                  disabled: isDisabled || option.whyDisabled !== undefined,
                  disabledReason: option.whyDisabled,
                },
        )}
        value={displayValue}
        onChange={(nextValue: string): void => {
          isDisabled ||
            segmentOptions.find(
              (option) => option.value === nextValue,
            )?.whyDisabled !== undefined ||
            ((mixed || nextValue !== selectedValue) && onChange(nextValue));
        }}
      />
    </span>
  );
}
interface PropertySegmentsRowProps extends Omit<PropertySegmentsProps, "options" | "label" | "disabled" | "data-testid"> {
  label?: string;
  onReset?: () => void;
  title?: string;
  description?: React.ReactNode;
  trailing?: React.ReactNode;
  options: readonly SegmentOption[];
  disabled?: boolean;
  "data-testid"?: string;
}

function PropertySegmentsRow(rowProps: PropertySegmentsRowProps) {
  useUiLocale();
  let {
      label: label,
      onReset: onReset,
      title: title,
      description: description,
      trailing: trailing,
      options: segmentOptions,
      disabled: isDisabled,
      "data-testid": testId,
      ...segmentProps
    } = rowProps,
    segmentsControl = (
      <PropertySegments
        {...segmentProps}
        label={label}
        options={segmentOptions}
        disabled={isDisabled}
        data-testid={testId ? testId + "-segments" : undefined}
      />
    );
  return segmentOptions.length > 4 ? (
    <div className={"contents"} data-testid={testId}>
      <PropertyRow
        label={label}
        title={title}
        onReset={onReset}
        disabled={isDisabled}
        className={"min-h-0 pt-1"}
      />
      <PropertyRow
        title={title}
        description={description}
        trailing={trailing}
        disabled={isDisabled}
      >
        {segmentsControl}
      </PropertyRow>
    </div>
  ) : (
    <PropertyRow
      label={label}
      title={title}
      description={description}
      onReset={onReset}
      trailing={trailing}
      disabled={isDisabled}
      data-testid={testId}
    >
      {segmentsControl}
    </PropertyRow>
  );
}
export {
  PropertiesSegmentsItems,
  PropertiesSegmentsSideCornerConfig,
  PropertySegments,
  PropertySegmentsRow,
};
