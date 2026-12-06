import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import { TextInput } from "@minedesign/cds/components/text-input";
import { cn } from "@minedesign/cds/theme/class-names";
import { formatCssNumber, getFineUnitStep, parseCssNumber, roundCssNumber, stepCssNumber } from "../css/values";
import { normalizePropertyNumber } from "../inspector/property-schema";
import { useLiveStyleScrub } from "./live-scrub";
import { PropertyRow, type PropertyRowProps } from "./row";
import { PropertySelect } from "./select";
import * as reactForUseBackgroundEditor from "react";

export interface SizingIconPath {
  d: string;
  strokeWidth: number;
}

export interface SizingIconSpec {
  name: string;
  viewBox: number;
  paths: SizingIconPath[];
}

const PropertiesSizingRowHandler = (
  pathData: string,
  strokeWidth: number = 1,
): SizingIconPath => ({
  d: pathData,
  strokeWidth: strokeWidth,
});
const sizingIconSpec = (
  iconName: string,
  pathData: string,
): SizingIconSpec => ({
  name: iconName,
  viewBox: 16,
  paths: [PropertiesSizingRowHandler(pathData)],
});
const JustifyStartValue = "JustifyStart";
const JustifyCenterValue = "JustifyCenter";
const JustifyEndValue = "JustifyEnd";
const AlignStartValue = "AlignStart";
const AlignCenterValue = "AlignCenter";
const AlignEndValue = "AlignEnd";
const JustifySpaceBetweenValue = "JustifySpaceBetween";

export interface PropertySizingRowProps {
  shell: Omit<PropertyRowProps, "label">;
  label?: string;
  prop: string;
  value?: string | null;
  fallback?: string | null;
  disabled?: boolean;
  mixed?: boolean;
  noHug?: boolean;
  fixedOnlyReason?: string;
  onCommitMany(commits: Array<{ prop: string; value: unknown }>): void;
}

function PropertySizingRow({
  shell: shell,
  label: label,
  prop: prop,
  value: sizeValue,
  fallback: fallback,
  disabled: isDisabled,
  mixed: mixed,
  noHug: noHug,
  fixedOnlyReason: fixedOnlyReason,
  onCommitMany: onCommitMany,
}: PropertySizingRowProps): React.ReactNode {
  useUiLocale();
  let [draftText, setDraftText] = (0,
    reactForUseBackgroundEditor.useState)(sizeValue ?? "") as [
      string,
      React.Dispatch<React.SetStateAction<string>>,
    ],
    isFocusedRef = (0, reactForUseBackgroundEditor.useRef)(false),
    hasEditedRef = (0, reactForUseBackgroundEditor.useRef)(false),
    isCancelingRef = (0, reactForUseBackgroundEditor.useRef)(false),
    commitSize = (newSize?: string | null): void =>
      onCommitMany([
        {
          prop: prop,
          value: newSize,
        },
      ]),
    { start: startScrub, live: liveSize } = useLiveStyleScrub(
      {
        value:
          parseCssNumber(sizeValue || fallback || "")?.value ?? 0,
        min: 0,
        disabled: isDisabled,
        onScrub: (scrubbedPx: number): void =>
          commitSize(`${Math.round(scrubbedPx)}px`),
      },
    ),
    fallbackNumber = parseCssNumber(fallback || ""),
    fallbackText: string = fallbackNumber
      ? formatCssNumber(
          roundCssNumber(fallbackNumber.value, fallbackNumber.unit),
          fallbackNumber.unit,
        )
      : fallback || "auto",
    isShowingFallback: boolean = !mixed && !sizeValue && !!fallbackNumber,
    committedText: string = isShowingFallback ? fallbackText : (sizeValue ?? ""),
    displayText: string = liveSize != null ? `${Math.round(liveSize)}px` : committedText;
  (!isFocusedRef.current || !hasEditedRef.current) &&
    displayText !== draftText &&
    setDraftText(displayText);
  let isAuto: boolean = sizeValue == null || sizeValue === "" || sizeValue === "auto",
    isHug: boolean = !mixed && isAuto && !noHug,
    isFill: boolean = !mixed && sizeValue === "100%",
    currentPixelSize = (): string | null => {
      let currentNumber = parseCssNumber(sizeValue || ""),
        pixelNumber =
          currentNumber && (currentNumber.unit === "px" || currentNumber.unit === "")
            ? currentNumber
            : parseCssNumber(fallback || "");
      return pixelNumber ? `${Math.round(pixelNumber.value)}px` : null;
    },
    sizeMode: string | null = mixed
      ? null
      : isFill
        ? "fill"
        : isHug
          ? "hug"
          : "fixed";
  return (
    <PropertyRow
      label={label}
      {...shell}
      labelProps={
        isDisabled
          ? undefined
          : {
              onPointerDown: startScrub,
              className: "cursor-ew-resize touch-none",
            }
      }
    >
      <TextInput
        value={draftText}
        placeholder={mixed ? (uiMessage("inspector.sizingRow.mixed")) : (fallbackText)}
        aria-label={label}
        title={
          !mixed && fallback && fallbackText !== fallback ? (uiMessage("inspector.sizingRow.renderedSize", { size: String(fallback) })) : (undefined)
        }
        disabled={isDisabled}
        className={cn(
          !mixed && !isShowingFallback && "placeholder:text-primary",
        )}
        onFocus={(event: React.FocusEvent<HTMLInputElement>): void => {
          isFocusedRef.current = true;
          hasEditedRef.current = false;
          event.currentTarget.select();
        }}
        onChange={(event: React.ChangeEvent<HTMLInputElement>): void => {
          hasEditedRef.current = true;
          setDraftText(event.target.value);
        }}
        onBlur={(): void => {
          isFocusedRef.current = false;
          let hadEdit: boolean = hasEditedRef.current;
          hasEditedRef.current = false;
          if (isCancelingRef.current) {
            isCancelingRef.current = false;
            setDraftText(committedText);
            return;
          }
          let trimmedText: string = draftText.trim();
          hadEdit &&
          trimmedText !== (sizeValue ?? "") &&
          !(isShowingFallback && trimmedText === committedText)
            ? commitSize(
                trimmedText
                  ? normalizePropertyNumber(prop, trimmedText)
                  : null,
              )
            : setDraftText(committedText);
        }}
        onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>): void => {
          if (event.key === "Enter" || event.key === "Escape") {
            event.key === "Escape" &&
              ((isCancelingRef.current = true), setDraftText(committedText));
            (event.target as HTMLInputElement).blur();
            return;
          }
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            if (
              event.metaKey ||
              event.ctrlKey ||
              event.nativeEvent.isComposing ||
              mixed
            )
              return;
            let typedText: string =
                isShowingFallback && !hasEditedRef.current ? "" : draftText.trim(),
              typedNumber = parseCssNumber(typedText);
            if (typedText && !typedNumber) return;
            let baseNumber = parseCssNumber(
                sizeValue || fallback || "",
              ),
              startNumber: number =
                typedNumber?.value ?? (baseNumber ? Math.round(baseNumber.value) : 0),
              unit: string = typedNumber?.unit || baseNumber?.unit || "px";
            event.preventDefault();
            let fineStep: number =
                getFineUnitStep(unit, undefined) != null
                  ? 0.1
                  : 1,
              nextNumber = stepCssNumber(
                startNumber,
                event.key === "ArrowUp" ? 1 : -1,
                event,
                {
                  step: fineStep,
                  unit: unit,
                  min: 0,
                },
              ),
              nextText: string = formatCssNumber(
                nextNumber,
                unit,
              );
            setDraftText(nextText);
            nextText !== (sizeValue ?? "") &&
              commitSize(normalizePropertyNumber(prop, nextText));
            let target = event.target as HTMLInputElement;
            requestAnimationFrame((): void => target.select());
          }
        }}
      />
      <PropertySelect
        compact={true}
        aria-label={uiMessage("inspector.sizingRow.mode", { label: String(label) })}
        data-testid={`dc-size-mode-${prop}`}
        items={
          fixedOnlyReason !== undefined
            ? [
                {
                  value: "fixed",
                  get label() { return uiMessage("inspector.sizingRow.fixed"); },
                },
              ]
            : [
                ...(noHug
                  ? []
                  : [
                      {
                        value: "hug",
                        get label() { return uiMessage("inspector.sizingRow.hug"); },
                      },
                    ]),
                {
                  value: "fixed",
                  get label() { return uiMessage("inspector.sizingRow.fixed"); },
                },
                {
                  value: "fill",
                  get label() { return uiMessage("inspector.sizingRow.fill"); },
                },
              ]
        }
        value={fixedOnlyReason !== undefined ? "fixed" : sizeMode}
        placeholder={uiMessage("inspector.sizingRow.mixed")}
        disabled={isDisabled || fixedOnlyReason !== undefined}
        title={fixedOnlyReason}
        onChange={(mode: string): void => {
          if (mode === "hug") commitSize(null);
          else if (mode === "fill") commitSize("100%");
          else {
            let pixelSize = currentPixelSize();
            pixelSize != null && commitSize(pixelSize);
          }
        }}
      />
    </PropertyRow>
  );
}
const PropertiesSizingRowFlexStartStartCenterConfig: Record<string, string | SizingIconSpec> = {
  "flex-start": JustifyStartValue,
  start: JustifyStartValue,
  center: JustifyCenterValue,
  "flex-end": JustifyEndValue,
  end: JustifyEndValue,
  "space-between": JustifySpaceBetweenValue,
  "space-around": sizingIconSpec(
    "JustifyAround",
    "M2.5 2.5V13.5M13.5 2.5V13.5M6 5V11M10 5V11",
  ),
  "space-evenly": sizingIconSpec(
    "JustifyEvenly",
    "M2.5 2.5V13.5M13.5 2.5V13.5M6.25 5V11M9.75 5V11M8 7V9",
  ),
  stretch: sizingIconSpec(
    "JustifyStretch",
    "M2.5 2.5V13.5M13.5 2.5V13.5M4.5 6H11.5M4.5 10H11.5",
  ),
};
const alignItemsIcons: Record<string, string | SizingIconSpec> = {
  "flex-start": AlignStartValue,
  start: AlignStartValue,
  center: AlignCenterValue,
  "flex-end": AlignEndValue,
  end: AlignEndValue,
  stretch: "AlignStretch",
  baseline: sizingIconSpec(
    "AlignItemsBaseline",
    "M2.5 10.5H13.5M5 10.5V5L6.5 5M9.5 10.5V7H11.5V10.5",
  ),
  auto: sizingIconSpec(
    "AlignAuto",
    "M4 4H6M10 4H12M4 12H6M10 12H12M4 4V6M12 4V6M4 10V12M12 10V12",
  ),
};
const PropertiesSizingRowTlTrBlConfig = {
  tl: sizingIconSpec(
    "ConnectorDownRight",
    "M4 4L12 12M12 6.5V12H6.5",
  ),
  tr: sizingIconSpec(
    "ConnectorDownLeft",
    "M12 4L4 12M4 6.5V12H9.5",
  ),
  bl: sizingIconSpec(
    "ConnectorUpRight",
    "M4 12L12 4M6.5 4H12V9.5",
  ),
  br: sizingIconSpec(
    "ConnectorUpLeft",
    "M12 12L4 4M9.5 4H4V9.5",
  ),
};
const PropertiesSizingRowHandlerValue = sizingIconSpec(
  "LayoutStack",
  "M2.5 3.5H13.5V12.5H2.5Z M5 6V10M8 6V10M11 6V10",
);
const layeredLayoutIcon = sizingIconSpec(
  "LayoutLayered",
  "M3 5H11V11H3Z M5 3H13V9",
);
const PropertiesSizingRowLeftHcenterRightConfig = {
  left: sizingIconSpec(
    "ActionAlignLeft",
    "M3.93 3.4V12.58M6.59 10.99H12.17M6.59 7.99H9.48M6.59 4.99H12.17",
  ),
  hcenter: sizingIconSpec(
    "ActionAlignHCenter",
    "M5.21 10.99H10.79M6.56 7.99H9.44M5.21 4.99H10.79",
  ),
  right: sizingIconSpec(
    "ActionAlignRight",
    "M12.07 3.4V12.58M3.83 10.99H9.41M6.52 7.99H9.41M3.83 4.99H9.41",
  ),
  top: sizingIconSpec(
    "ActionAlignTop",
    "M5 6.58V12.16M11 6.58V12.16M8 6.58V9.47M3.41 3.93H12.59",
  ),
  vcenter: sizingIconSpec(
    "ActionAlignVCenter",
    "M10.99 5.21V10.79M7.99 6.56V9.44M4.99 5.21V10.79",
  ),
  bottom: sizingIconSpec(
    "ActionAlignBottom",
    "M3.42 12.07H12.6M5.01 3.83V9.41M8.01 6.52V9.41M11.01 3.83V9.41",
  ),
};
export {
  AlignCenterValue,
  AlignEndValue,
  AlignStartValue,
  JustifyCenterValue,
  JustifyEndValue,
  JustifySpaceBetweenValue,
  JustifyStartValue,
  PropertiesSizingRowFlexStartStartCenterConfig,
  alignItemsIcons,
  PropertiesSizingRowHandler,
  sizingIconSpec,
  PropertiesSizingRowHandlerValue,
  layeredLayoutIcon,
  PropertiesSizingRowLeftHcenterRightConfig,
  PropertiesSizingRowTlTrBlConfig,
  PropertySizingRow,
};
