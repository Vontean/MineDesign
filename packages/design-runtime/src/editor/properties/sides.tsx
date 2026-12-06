import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { Button } from "../../cds/button/button";
import { DisabledReasonTooltip } from "../../cds/tooltip/tooltip";
import { colorContrastCornerLabels, ColorContrastCopyPerSideLabel as perSideLabel, ColorContrastCopyPerCornerLabel as perCornerLabel, ColorContrastCopyValuesDifferLabel as valuesDifferLabel, ColorContrastCopyTopRightBottomValues, EditValue, HideValue } from "../color/contrast-copy";
import { NumericInput } from "./numeric-input";
import { EditorIcon } from "./primitives";
import { PropertyRow } from "./row";
import { PropertiesSegmentsItems, PropertiesSegmentsSideCornerConfig } from "./segments";
import { PropertyOptionIcon } from "./tool-options";
import { borderSidesIcon, cornerEachIcon } from "./tooltip";
import * as reactPropertiesSides from "react";
import * as reactPropertiesSegments from "react";
import * as jsxPropertiesSegments from "react/jsx-runtime";

const PropertiesSidesSideTopSideRightSideBottomValues = [
  "SideTop",
  "SideRight",
  "SideBottom",
  "SideLeft",
];
const PropertiesSidesCornerTopLeftCornerTopRightCornerBottomRightValues = [
  "CornerTopLeft",
  "CornerTopRight",
  "CornerBottomRight",
  "CornerBottomLeft",
];
const PropertiesSidesNwNeSeValues = ["nw", "ne", "se", "sw"];
const PropertiesSidesNESValues = ["n", "e", "s", "w", "nw", "ne", "se", "sw"];
const PropertiesSidesNESConfig: Record<string, string> = {
  n: "top edge",
  e: "right edge",
  s: "bottom edge",
  w: "left edge",
  nw: "top left",
  ne: "top right",
  se: "bottom right",
  sw: "bottom left",
};
const PropertiesSidesNwNeSeConfig: Record<string, string> = {
  nw: "top left",
  ne: "top right",
  se: "bottom right",
  sw: "bottom left",
};
const PropertiesSidesNSEConfig: Record<string, string> = {
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
  nw: "nwse-resize",
  se: "nwse-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
};
const PropertiesSidesConstant = 0.005;
const dimmedMediaOpacity = 0.35;
const keyboardZoomFactor = 1.1;
const PropertiesSidesArrowLeftArrowRightArrowUpConfig: Record<string, number[]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const RESIZE_HANDLE_HIT_SIZE_PX = 16;
const RESIZE_HANDLE_LENGTH_PX = 12;
const RESIZE_HANDLE_THICKNESS_PX = 3;
const RESIZE_EDGE_MIN_LENGTH_PX = 44;

function PropertySidesRow({
  label: label,
  kind = "side",
  values: values,
  placeholders: placeholders,
  unit = "px",
  min: minValue,
  max: max,
  step: step,
  smallStep: smallStep,
  mixed: mixed,
  disabled: isDisabled,
  toggleDisabledReason: toggleDisabledReason,
  onSides: onSides,
  onScrubSides: onScrubSides,
  onScrubEnd: onScrubEnd,
  onReset: onReset,
  title: title,
  description: description,
  icon: icon,
  expandLabel: expandLabel,
  partLabels: partLabels,
  "data-testid": dataTestid,
}: Dynamic) {
  useUiLocale();
  let kindLabel =
      expandLabel ??
      (kind === "corner"
        ? perCornerLabel()
        : perSideLabel()),
    partNames =
      partLabels ??
      (kind === "corner"
        ? colorContrastCornerLabels()
        : ColorContrastCopyTopRightBottomValues),
    toggleIcon =
      icon ??
      (kind === "corner"
        ? cornerEachIcon
        : borderSidesIcon),
    sideTexts = values.map(
      (sideValue?: Dynamic, sideIndex?: Dynamic): Dynamic =>
        sideValue !== undefined ? String(sideValue) : (placeholders?.[sideIndex] ?? ""),
    ),
    allSidesEqual =
      values.some((sideValue?: Dynamic): Dynamic => sideValue !== undefined) &&
      values.every(
        (sideValue?: Dynamic): Dynamic =>
          sideValue !== undefined && sideValue === values[0],
      ),
    allTextsEqual = sideTexts.every(
      (text: string) => text === sideTexts[0],
    ),
    hasDifferentSides = !mixed && !allTextsEqual && !allSidesEqual,
    [isExpanded, setIsExpanded] = (0, reactPropertiesSegments.useState)(
      hasDifferentSides,
    );
  hasDifferentSides && !isExpanded && setIsExpanded(true);
  let sharedValue = mixed || !allSidesEqual ? undefined : values[0],
    sharedPlaceholder = mixed || hasDifferentSides ? undefined : sideTexts[0],
    parsePlaceholder = (text: string) => {
      if (mixed) return null;
      let parsed =
        text === undefined || text.trim() === "" ? NaN : Number(text);
      return Number.isFinite(parsed) ? parsed : undefined;
    },
    lowerLabel = label.toLowerCase(),
    scrubbedSidesRef = (0, reactPropertiesSegments.useRef)([]),
    handleScrubSides =
      onScrubSides &&
      ((sides?: Dynamic): Dynamic => {
        scrubbedSidesRef.current = sides;
        onScrubSides(sides);
      }),
    handleScrubEnd = () => {
      let scrubbedSides = scrubbedSidesRef.current;
      scrubbedSidesRef.current = [];
      onScrubEnd?.(scrubbedSides);
    },
    toggleButton = (
      <DisabledReasonTooltip
        reason={
          toggleDisabledReason ??
          (!isDisabled && hasDifferentSides && isExpanded
            ? valuesDifferLabel()
            : undefined)
        }
        wrapperClassName={"shrink-0"}
      >
        <Button
          variant={"ghost"}
          iconOnly={true}
          icon={<PropertyOptionIcon icon={toggleIcon} />}
          aria-label={
            (isExpanded ? HideValue : EditValue) + " " + lowerLabel + " " + kindLabel.toLowerCase()
          }
          pressed={isExpanded}
          disabled={
            isDisabled ||
            (hasDifferentSides && isExpanded) ||
            toggleDisabledReason !== undefined
          }
          data-testid={dataTestid ? dataTestid + "-toggle" : undefined}
          onClick={() =>
            setIsExpanded((wasExpanded) => !wasExpanded)
          }
          className={"shrink-0"}
        />
      </DisabledReasonTooltip>
    );
  return (
    <jsxPropertiesSegments.Fragment>
      <PropertyRow
        label={label}
        title={title}
        description={description}
        onReset={onReset}
        disabled={isDisabled}
        data-testid={dataTestid}
        onPress={(element: Element) =>
          element.querySelector("input")?.focus()
        }
        trailing={toggleButton}
      >
        <NumericInput
          aria-label={label}
          value={sharedValue}
          placeholder={sharedPlaceholder}
          hint={hasDifferentSides ? kindLabel : undefined}
          unit={unit}
          min={minValue}
          max={max}
          step={step}
          smallStep={smallStep}
          mixed={mixed}
          clearable={true}
          refuseLetters={true}
          disabled={isDisabled}
          emptyStepFrom={hasDifferentSides ? null : parsePlaceholder(sideTexts[0])}
          onValue={(enteredValue?: Dynamic): Dynamic =>
            onSides(
              PropertiesSegmentsItems.map(
                (side) => ({
                  side: side,
                  value: enteredValue,
                }),
              ),
            )
          }
          onScrub={
            handleScrubSides &&
            ((scrubbedValue?: Dynamic): Dynamic =>
              handleScrubSides(
                PropertiesSegmentsItems.map(
                  (side) => ({
                    side: side,
                    value: scrubbedValue,
                  }),
                ),
              ))
          }
          onScrubEnd={handleScrubEnd}
        />
      </PropertyRow>
      {isExpanded ? (<PropertyRow
          label={""}
          title={title}
          disabled={isDisabled}
          data-testid={dataTestid ? dataTestid + "-parts" : undefined}
        >
          <div className={"grid min-w-0 flex-1 grid-cols-2 gap-2"}>
            {PropertiesSegmentsSideCornerConfig[kind].map(
              (part) => (
                <NumericInput
                  key={part}
                  aria-label={((label) + (" ")) + (partNames[part].toLowerCase())}
                  title={partNames[part]}
                  prefix={<PropertySideGlyph kind={kind} index={part} />}
                  value={mixed ? undefined : values[part]}
                  placeholder={
                    mixed ? (undefined) : (placeholders?.[part] ?? (""))
                  }
                  emptyStepFrom={parsePlaceholder(placeholders?.[part])}
                  mixed={mixed}
                  min={minValue}
                  max={max}
                  step={step}
                  smallStep={smallStep}
                  clearable={true}
                  refuseLetters={true}
                  ownUnit={unit}
                  steppers={false}
                  disabled={isDisabled}
                  onValue={(partValue?: Dynamic): Dynamic =>
                    onSides([
                      {
                        side: part,
                        value: partValue,
                      },
                    ])
                  }
                  onScrub={
                    handleScrubSides &&
                    ((scrubbedPartValue?: Dynamic): Dynamic =>
                      handleScrubSides([
                        {
                          side: part,
                          value: scrubbedPartValue,
                        },
                      ]))
                  }
                  onScrubEnd={handleScrubEnd}
                />
              ),
            )}
          </div>
        </PropertyRow>) : (null)}
    </jsxPropertiesSegments.Fragment>
  );
}
function PropertyCornersRow(rowProps?: Dynamic) {
  useUiLocale();
  return <PropertySidesRow {...rowProps} kind={"corner"} />;
}
function PropertySideGlyph({ kind: kind, index: index }: Dynamic) {
  useUiLocale();
  return (
    <EditorIcon
      name={
        (kind === "corner"
          ? PropertiesSidesCornerTopLeftCornerTopRightCornerBottomRightValues
          : PropertiesSidesSideTopSideRightSideBottomValues)[index]
      }
      size={16}
    />
  );
}
export {
  PropertiesSidesArrowLeftArrowRightArrowUpConfig,
  PropertiesSidesConstant,
  dimmedMediaOpacity,
  keyboardZoomFactor,
  PropertiesSidesCornerTopLeftCornerTopRightCornerBottomRightValues,
  PropertiesSidesNESConfig,
  PropertiesSidesNESValues,
  PropertiesSidesNSEConfig,
  PropertiesSidesNwNeSeConfig,
  PropertiesSidesNwNeSeValues,
  PropertiesSidesSideTopSideRightSideBottomValues,
  PropertyCornersRow,
  PropertySideGlyph,
  PropertySidesRow,
  reactPropertiesSides,
  RESIZE_EDGE_MIN_LENGTH_PX,
  RESIZE_HANDLE_HIT_SIZE_PX,
  RESIZE_HANDLE_LENGTH_PX,
  RESIZE_HANDLE_THICKNESS_PX,
};
