import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { formatCssNumber, getFineUnitStep, parseCssNumber, roundCssNumber } from "../css/values";
import { RemovePropertyButton } from "./effect-popup";
import { inheritedFieldDescription, inheritedFieldForEdit, inheritedFieldsDescription, inheritedFieldsDisabledReason, inheritedFieldTooltip, PropertiesInheritedFieldMixed, PropertiesInheritedFieldValue } from "./inherited-field";
import { PropertyInspectorField } from "./inspector-field";
import { useStyleCommitScrub } from "./live-scrub";
import { PropertyActions } from "./primitives";
import { PropertySection } from "./section";
import { PropertySegmentsRow } from "./segments";
import { PropertyCornersRow, PropertySidesRow } from "./sides";
import { strokeSolidIcon as PropertiesTooltipSolidBorderGlyph, strokeDashedIcon as PropertiesTooltipDashedBorderGlyph, strokeDottedIcon as PropertiesTooltipDottedBorderGlyph } from "./tooltip";
import { TypographyCensusBorderBorderWidthBorderStyleValues } from "../typography/census";
import { PlatformFileContentBackgroundBackgroundColorOpacityValues } from "../../platform/file-content";
import * as jsxPropertiesAppearanceSection from "react/jsx-runtime";
import * as jsxForUseVisibleInspectorProperties from "react/jsx-runtime";
import * as reactPropertiesLayoutSection from "react";

const PropertiesAppearanceSectionFallback = (
  field?: Dynamic,
  defaultUnit: Dynamic = "px",
): Dynamic => {
  let parsed = parseCssNumber(field.fallback ?? "");
  if (!parsed) return field.fallback ?? "";
  let unit = parsed.unit || "px";
  return formatCssNumber(
    roundCssNumber(parsed.value, parsed.unit),
    unit === defaultUnit ? "" : unit,
  );
};
const PropertiesAppearanceSectionBorderTopLeftRadiusBorderTopRightRadiusBorderBottomRightRadiusValues = [
    "border-top-left-radius",
    "border-top-right-radius",
    "border-bottom-right-radius",
    "border-bottom-left-radius",
  ];
const PropertiesAppearanceSectionBorderTopWidthBorderRightWidthBorderBottomWidthValues = [
    "border-top-width",
    "border-right-width",
    "border-bottom-width",
    "border-left-width",
  ];
const PropertiesAppearanceSectionSubscribers = new Set();
const PropertiesAppearanceSectionFontStyleOptions = [
  {
    weight: 400,
    italic: false,
  },
  {
    weight: 700,
    italic: false,
  },
  {
    weight: 400,
    italic: true,
  },
  {
    weight: 700,
    italic: true,
  },
];
const PropertiesAppearanceSectionImageVideoRectConfig: Record<string, Set<string>> = {
  image: new Set(["size", "sizing", "image", "appearance", "effects"]),
  video: new Set(["size", "sizing", "media", "appearance", "effects"]),
  rect: new Set(["size", "sizing", "appearance", "effects"]),
  oval: new Set(["size", "sizing", "appearance", "effects"]),
  line: new Set(["size", "sizing", "svgPaint", "appearance", "effects"]),
  arrow: new Set(["size", "sizing", "svgPaint", "appearance", "effects"]),
  pen: new Set(["size", "sizing", "svgPaint", "appearance", "effects"]),
  note: new Set(["size", "sizing", "text"]),
  title1: new Set(["size", "sizing", "text"]),
};
const PropertiesAppearanceSectionWidthHeightPositionSet = new Set([
  "width",
  "height",
  "position",
  "top",
  "left",
]);
const PropertiesAppearanceSectionNoteTitle1Config: Record<string, Set<string>> = {
  note: new Set(),
  title1: new Set(["max-width", "max-height"]),
};
const PropertiesAppearanceSectionImageProperties = new Set([
  "@src",
  "object-fit",
  "object-position",
]);
const PropertiesAppearanceSectionBoxShadowFilterBackdropFilterSet = new Set([
  "box-shadow",
  "filter",
  "backdrop-filter",
]);
const PropertiesAppearanceSectionFontSizeFontWeightSet = new Set([
  "font-size",
  "font-weight",
]);
const PropertiesAppearanceSectionHandler = (pixels?: Dynamic): Dynamic =>
  pixels === undefined ? "none" : String(pixels) + "px";
const PropertiesAppearanceSectionImageRectOvalConfig: Record<string, string> = {
  image: "img",
  rect: "div",
  oval: "div",
  line: "svg",
  arrow: "svg",
  pen: "svg",
  note: "p",
  title1: "h1",
};

var hasInheritedFieldValue: Dynamic;
var hasInheritedFieldMixed: Dynamic;

var PropertiesAppearanceSectionItems: Dynamic;
var PropertiesAppearanceSectionMapValue: Dynamic;

var PropertiesAppearanceSectionFillProperties: Dynamic;
const PropertiesAppearanceSectionLabel = (): string => uiMessage("inspector.appearanceSection.canvasObjectsArePlacedFreely");
const PropertiesAppearanceSectionFixedSizeMessage = (): string => uiMessage("inspector.appearanceSection.aCanvasObjectHasA");
const ACanvasPictureShowsAnUploadedMessage = (): string => uiMessage("inspector.appearanceSection.aCanvasPictureShowsAn");
const PropertiesAppearanceSectionNoteHeightMessage = (): string => uiMessage("inspector.appearanceSection.aNoteIsAsTall");
const PropertiesAppearanceSectionTitleSizeMessage = (): string => uiMessage("inspector.appearanceSection.aTitleIsAsWide");
const PropertiesAppearanceSectionOvalRoundMessage = (): string => uiMessage("inspector.appearanceSection.anOvalIsAlwaysRound");

const PropertiesAppearanceSectionFillOnlyMessage = (): string => uiMessage("inspector.appearanceSection.aCanvasObjectPaintsA");
const PropertiesAppearanceSectionReplaceVideoMessage = (): string => uiMessage("inspector.appearanceSection.replaceItFromTheStrip");

function isLongTailPropertyVisible(
  row?: Dynamic,
  forceShown?: Dynamic,
) {
  return (
    !row.spec?.longTail ||
    (row.value != null &&
      row.value !== "" &&
      row.value !== row.spec.defaultValue) ||
    (row.companionValue != null && row.companionValue !== "") ||
    !!row.mixed ||
    !!row.companionMixed ||
    forceShown.has(row.prop)
  );
}
function filterLongTailProperties(
  rows?: Dynamic,
  forceShown?: Dynamic,
  includeVisible = false,
) {
  return rows.filter(
    (row?: Dynamic): Dynamic =>
      includeVisible || !isLongTailPropertyVisible(row, forceShown),
  );
}
function PropertyCornerRadius({
  radius: radius,
  corners: corners,
  renderRows: renderRows,
  onCommitMany: onCommitMany,
}: Dynamic) {
  useUiLocale();
  let scrub = useStyleCommitScrub(
      (edits?: Dynamic): Dynamic => onCommitMany(edits),
    ),
    cornerRows =
      PropertiesAppearanceSectionBorderTopLeftRadiusBorderTopRightRadiusBorderBottomRightRadiusValues.map(
        (cornerProp) =>
          corners.find((corner?: Dynamic): Dynamic => corner.prop === cornerProp),
      ),
    renderFlatRows = () => (
      <jsxPropertiesAppearanceSection.Fragment>
        {renderRows([
          radius,
          ...cornerRows.filter(
            (corner) =>
              !!corner && hasInheritedFieldValue(corner),
          ),
        ])}
      </jsxPropertiesAppearanceSection.Fragment>
    );
  if (cornerRows.some((corner) => !corner)) return renderFlatRows();
  let commonUnit: Dynamic = null,
    parseRadiusValue = (text: string): Dynamic => {
      let trimmedText = (text ?? "").trim();
      if (!trimmedText) return;
      let parsed = parseCssNumber(trimmedText);
      if (!parsed) return "bad";
      let parsedUnit = parsed.unit || "px";
      return commonUnit != null && commonUnit !== parsedUnit
        ? "bad"
        : ((commonUnit = parsedUnit), parsed.value);
    };
  for (let field of [radius, ...cornerRows] as Dynamic)
    if (!field.mixed && parseRadiusValue(field.value) === "bad")
      return renderFlatRows();
  let allCornersAuthored = cornerRows.every(
      (corner) =>
        hasInheritedFieldValue(corner) && !corner.inheritedFrom,
    ),
    disabledReason = inheritedFieldsDisabledReason(
      ...(allCornersAuthored ? [] : [radius]),
      ...cornerRows,
    ),
    description = inheritedFieldsDescription(
      ...(allCornersAuthored ? [] : [radius]),
      ...cornerRows,
    ),
    radiusField = inheritedFieldForEdit(radius),
    cornerFields = cornerRows.map(
      (corner) => inheritedFieldForEdit(corner),
    ),
    radiusValue = radiusField.mixed ? undefined : parseRadiusValue(radiusField.value);
  if (radiusValue === "bad") return renderFlatRows();
  let items = [undefined, undefined, undefined, undefined];
  for (let index = 0; index < 4; index++) {
    let cornerValue = cornerFields[index].mixed
      ? undefined
      : parseRadiusValue(cornerFields[index].value);
    if (cornerValue === "bad") return renderFlatRows();
    items[index] = cornerValue !== undefined ? cornerValue : radiusValue;
  }
  let unit = commonUnit ?? "px",
    placeholders = [
      PropertiesAppearanceSectionFallback(cornerFields[0], unit),
      PropertiesAppearanceSectionFallback(cornerFields[1], unit),
      PropertiesAppearanceSectionFallback(cornerFields[2], unit),
      PropertiesAppearanceSectionFallback(cornerFields[3], unit),
    ],
    isMixed =
      !!radiusField.mixed ||
      cornerFields.some((field) => field.mixed),
    hasResettableValue =
      hasInheritedFieldMixed(radiusField) ||
      cornerFields.some(hasInheritedFieldMixed),
    resetEdits =
      PropertiesAppearanceSectionBorderTopLeftRadiusBorderTopRightRadiusBorderBottomRightRadiusValues.map(
        (prop) => ({
          prop: prop,
          value: null,
        }),
      ),
    supportsFineStep =
      getFineUnitStep(unit, undefined) != null,
    commitSides = (sides?: Dynamic, commit?: Dynamic): Dynamic => {
      if (
        sides.length === 4 &&
        sides.every(
          (side?: Dynamic): Dynamic => side.value === sides[0].value,
        )
      ) {
        let commonValue = sides[0].value;
        commit([
          {
            prop: "border-radius",
            value:
              commonValue === undefined
                ? null
                : formatCssNumber(commonValue, unit),
          },
          ...resetEdits,
        ]);
        return;
      }
      if (
        radiusField.mixed ||
        cornerRows.some((side) => side.mixed)
      ) {
        commit(
          sides.map(
            (side?: Dynamic): Dynamic => ({
              prop: PropertiesAppearanceSectionBorderTopLeftRadiusBorderTopRightRadiusBorderBottomRightRadiusValues[
                side.side
              ],
              value:
                side.value === undefined
                  ? null
                  : formatCssNumber(side.value, unit),
            }),
          ),
        );
        return;
      }
      let nextValues = [...items];
      for (let sideEntry of sides as Dynamic)
        nextValues[sideEntry.side] = sideEntry.value;
      commit([
        {
          prop: "border-radius",
          value: null,
        },
        ...PropertiesAppearanceSectionBorderTopLeftRadiusBorderTopRightRadiusBorderBottomRightRadiusValues.map(
          (prop, index) => ({
            prop: prop,
            value:
              nextValues[index] === undefined
                ? null
                : formatCssNumber(nextValues[index], unit),
          }),
        ),
      ]);
    };
  return (
    <PropertyCornersRow
      label={uiMessage("inspector.appearanceSection.radius")}
      data-testid={"dc-radius"}
      title={disabledReason}
      description={description}
      values={items}
      placeholders={placeholders}
      unit={unit}
      min={0}
      step={supportsFineStep ? 0.1 : undefined}
      smallStep={supportsFineStep ? 0.01 : undefined}
      mixed={isMixed}
      disabled={
        radius.disabled ||
        cornerFields.some((field) => field.disabled)
      }
      onSides={(sides?: Dynamic): Dynamic => commitSides(sides, onCommitMany)}
      onScrubSides={(sides?: Dynamic): Dynamic =>
        commitSides(sides, scrub.onScrub)
      }
      onScrubEnd={() => scrub.onScrubEnd()}
      onReset={
        hasResettableValue
          ? () =>
              onCommitMany([
                {
                  prop: "border-radius",
                  value: null,
                },
                ...resetEdits,
              ])
          : undefined
      }
    />
  );
}
function PropertyBorderSection({
  rows: rows,
  renderRows: renderRows,
  renderRow: renderRow,
  onCommitMany: onCommitMany,
  hasInline: hasInline,
  classHasBorder: classHasBorder,
  uaBorder: uaBorder,
}: Dynamic) {
  useUiLocale();
  let scrub = useStyleCommitScrub(
      (edits?: Dynamic): Dynamic => onCommitMany(edits),
    ),
    styleRow = rows.find(
      (row?: Dynamic): Dynamic => row.prop === "border-style",
    ),
    widthRow = rows.find(
      (row?: Dynamic): Dynamic => row.prop === "border-width",
    ),
    sideWidthRows =
      PropertiesAppearanceSectionBorderTopWidthBorderRightWidthBorderBottomWidthValues.map(
        (prop) =>
          rows.find((row?: Dynamic): Dynamic => row.prop === prop),
      ),
    styleField = inheritedFieldForEdit(styleRow),
    widthField = inheritedFieldForEdit(widthRow),
    colorRow = rows.find(
      (row?: Dynamic): Dynamic => row.prop === "border-color",
    ),
    rawSideFields = sideWidthRows.map(
      (row) => inheritedFieldForEdit(row),
    );
  if (
    !styleField ||
    !widthField ||
    !colorRow ||
    rawSideFields.some((field) => !field)
  )
    return (
      <jsxPropertiesAppearanceSection.Fragment>
        {renderRows(rows.filter(hasInheritedFieldValue))}
      </jsxPropertiesAppearanceSection.Fragment>
    );
  let sideWidthFields = rawSideFields,
    styleTooltip = styleRow
      ? inheritedFieldTooltip(styleRow)
      : undefined,
    styleDescription = styleRow
      ? inheritedFieldDescription(styleRow)
      : undefined,
    widthDisabledReason = inheritedFieldsDisabledReason(
      widthRow,
      ...sideWidthRows,
    ),
    widthDescription = inheritedFieldsDescription(
      widthRow,
      ...sideWidthRows,
    ),
    isKnownBorderStyle = (style?: Dynamic): Dynamic =>
      PropertiesAppearanceSectionItems.some(
        (option?: Dynamic): Dynamic => option.value === style,
      ),
    currentStyle = (
      (styleField.mixed ? "" : styleField.value) ||
      styleField.fallback ||
      "none"
    )
      .trim()
      .toLowerCase(),
    displayStyle =
      currentStyle === "hidden"
        ? "none"
        : !hasInheritedFieldValue(styleRow) &&
            currentStyle !== "none" &&
            !isKnownBorderStyle(currentStyle)
          ? "solid"
          : currentStyle,
    isKnownStyle = isKnownBorderStyle(displayStyle),
    widthParsed = parseCssNumber(
      ((widthField.value || widthField.fallback) ?? "").trim(),
    ),
    sideWidthParsed = sideWidthFields.map(
      (field) =>
        parseCssNumber(
          ((field.value || field.fallback) ?? "").trim(),
        ),
    ),
    hasPositiveSideWidth = sideWidthParsed.some(
      (parsed) => parsed != null && parsed.value > 0,
    ),
    hasVisibleBorder =
      isKnownStyle &&
      displayStyle !== "none" &&
      ((widthParsed?.value ?? 0) > 0 ||
        hasPositiveSideWidth ||
        (!widthParsed && !sideWidthParsed.some(Boolean))),
    effectiveStyle = isKnownStyle ? (hasVisibleBorder ? displayStyle : "none") : "solid";
  if (!isKnownStyle && hasInheritedFieldValue(styleRow))
    return (
      <jsxPropertiesAppearanceSection.Fragment>
        {renderRows([
          styleField,
          colorRow,
          widthField,
          ...sideWidthFields.filter(hasInheritedFieldValue),
        ])}
      </jsxPropertiesAppearanceSection.Fragment>
    );
  let hasStyleValue = hasInheritedFieldValue(styleField),
    commitStyle = (style?: Dynamic): Dynamic => {
      if (style === "none") {
        if (
          !hasStyleValue &&
          !hasVisibleBorder &&
          !(
            hasInline &&
            TypographyCensusBorderBorderWidthBorderStyleValues.some(
              (property?: Dynamic): Dynamic => hasInline(property),
            )
          )
        )
          return;
        let hasInlineBorder = hasInline
            ? [
                "border",
                "border-style",
                "border-top",
                "border-right",
                "border-bottom",
                "border-left",
                "border-top-style",
                "border-right-style",
                "border-bottom-style",
                "border-left-style",
              ].some((property) => hasInline(property))
            : hasStyleValue,
          shouldWriteNone =
            !!classHasBorder ||
            !!uaBorder ||
            !!styleRow?.inheritedFrom ||
            (hasVisibleBorder && !hasInlineBorder);
        onCommitMany(
          shouldWriteNone
            ? [
                ...PropertiesAppearanceSectionMapValue,
                {
                  prop: "border-style",
                  value: "none",
                },
                ...(styleField.alsoCommit ?? []),
              ]
            : PropertiesAppearanceSectionMapValue,
        );
        return;
      }
      let edits = [
          {
            prop: "border-style",
            value: style,
          },
        ],
        sideHasValue = sideWidthRows.map(
          (hasValue) =>
            hasInheritedFieldValue(hasValue),
        ),
        canSeedWidth =
          !widthField.mixed &&
          !sideWidthFields.some((field) => field.mixed);
      hasVisibleBorder ||
        (canSeedWidth &&
          (!widthParsed || widthParsed.value === 0) &&
          (sideHasValue.some(Boolean)
            ? sideHasValue.forEach(
                (hasValue, index) => {
                  hasValue ||
                    edits.push({
                      prop: PropertiesAppearanceSectionBorderTopWidthBorderRightWidthBorderBottomWidthValues[
                        index
                      ],
                      value: "1px",
                    });
                },
              )
            : edits.push({
                prop: "border-width",
                value: "1px",
              })),
        !colorRow.mixed &&
          !(colorRow.value ?? "").trim() &&
          edits.push({
            prop: "border-color",
            value: "#141413",
          }));
      onCommitMany([...edits, ...(styleField.alsoCommit ?? [])]);
    },
    widthUnit: Dynamic = null,
    parseWidthValue = (text: string): Dynamic => {
      let trimmedText = (text ?? "").trim();
      if (!trimmedText) return;
      let parsed = parseCssNumber(trimmedText);
      if (!parsed) return "bad";
      let parsedUnit = parsed.unit || "px";
      return widthUnit != null && widthUnit !== parsedUnit
        ? "bad"
        : ((widthUnit = parsedUnit), parsed.value);
    },
    uniformWidth = widthField.mixed ? undefined : parseWidthValue(widthField.value),
    items = [undefined, undefined, undefined, undefined],
    hasInvalidWidth = uniformWidth === "bad";
  for (let index = 0; index < 4 && !hasInvalidWidth; index++) {
    let sideWidth = sideWidthFields[index].mixed
      ? undefined
      : parseWidthValue(sideWidthFields[index].value);
    sideWidth === "bad"
      ? (hasInvalidWidth = true)
      : (items[index] =
          sideWidth !== undefined
            ? sideWidth
            : uniformWidth === "bad"
              ? undefined
              : uniformWidth);
  }
  let unit = widthUnit ?? "px",
    placeholders = [
      PropertiesAppearanceSectionFallback(sideWidthFields[0], unit),
      PropertiesAppearanceSectionFallback(sideWidthFields[1], unit),
      PropertiesAppearanceSectionFallback(sideWidthFields[2], unit),
      PropertiesAppearanceSectionFallback(sideWidthFields[3], unit),
    ],
    hasResettableValue =
      hasInheritedFieldMixed(widthField) ||
      sideWidthFields.some(hasInheritedFieldMixed),
    isUniform = (sides?: Dynamic): Dynamic =>
      sides.length === 4 &&
      sides.every(
        (side?: Dynamic): Dynamic => side.value === sides[0].value,
      ),
    isMixed =
      !!widthField.mixed ||
      sideWidthFields.some((field) => field.mixed),
    resolveSideWidths = (sides?: Dynamic): Dynamic => {
      let widths = items.map(
        (width, index) =>
          width ??
          (/^-?[\d.]+$/.test(placeholders[index] ?? "")
            ? parseCssNumber(placeholders[index] ?? "")?.value
            : undefined),
      );
      for (let sideEntry of sides as Dynamic)
        widths[sideEntry.side] = sideEntry.value ?? 0;
      return widths;
    },
    isAllZero = (sides?: Dynamic): Dynamic =>
      isUniform(sides)
        ? (sides[0].value ?? 0) === 0
        : !isMixed &&
          resolveSideWidths(sides).every((width?: Dynamic): Dynamic => width === 0),
    defaultStep =
      getFineUnitStep(unit, undefined) != null ? 0.1 : 1,
    restoreWidth = (side?: Dynamic): Dynamic => {
      let current = resolveSideWidths([])[side];
      return current !== undefined && current > 0 && current < defaultStep
        ? current
        : defaultStep;
    },
    commitWidths = (
      sides?: Dynamic,
      commit?: Dynamic,
      isScrubbing: Dynamic = false,
    ): Dynamic => {
      let isZeroWidth = isAllZero(sides);
      if (isZeroWidth && !isScrubbing) return commitStyle("none");
      if (isUniform(sides)) {
        commit([
          {
            prop: "border-width",
            value: formatCssNumber(
              isZeroWidth ? restoreWidth(0) : sides[0].value,
              unit,
            ),
          },
          ...PropertiesAppearanceSectionBorderTopWidthBorderRightWidthBorderBottomWidthValues.map(
            (prop) => ({
              prop: prop,
              value: null,
            }),
          ),
          ...(widthField.alsoCommit ?? []),
        ]);
        return;
      }
      if (isMixed) {
        commit([
          ...sides.map(
            (side?: Dynamic): Dynamic => ({
              prop: PropertiesAppearanceSectionBorderTopWidthBorderRightWidthBorderBottomWidthValues[
                side.side
              ],
              value: formatCssNumber(side.value ?? 0, unit),
            }),
          ),
          ...(widthField.alsoCommit ?? []),
        ]);
        return;
      }
      let nextWidths = resolveSideWidths(sides);
      if (isZeroWidth)
        for (let sideEntry of sides as Dynamic)
          nextWidths[sideEntry.side] = restoreWidth(sideEntry.side);
      commit([
        {
          prop: "border-width",
          value: null,
        },
        ...PropertiesAppearanceSectionBorderTopWidthBorderRightWidthBorderBottomWidthValues.map(
          (prop, index) => ({
            prop: prop,
            value:
              nextWidths[index] === undefined
                ? null
                : formatCssNumber(nextWidths[index], unit),
          }),
        ),
        ...(widthField.alsoCommit ?? []),
      ]);
    };
  return (
    <jsxPropertiesAppearanceSection.Fragment>
      <PropertySegmentsRow
        label={uiMessage("inspector.appearanceSection.border")}
        data-testid={"dc-border-style"}
        options={PropertiesAppearanceSectionItems}
        value={
          styleField.mixed
            ? undefined
            : hasStyleValue || effectiveStyle === "none"
              ? effectiveStyle
              : undefined
        }
        inherited={hasStyleValue || effectiveStyle === "none" ? undefined : effectiveStyle}
        mixed={!!styleField.mixed}
        disabled={styleField.disabled}
        title={styleTooltip ?? (hasStyleValue || hasVisibleBorder ? (undefined) : (uiMessage("inspector.appearanceSection.noBorder")))}
        description={styleDescription}
        onChange={commitStyle}
        onReset={
          hasInheritedFieldMixed(styleField)
            ? () => onCommitMany(PropertiesAppearanceSectionMapValue)
            : undefined
        }
      />
      {effectiveStyle !== "none" && !styleField.mixed ? (<jsxPropertiesAppearanceSection.Fragment>
          {renderRow({
            ...colorRow,
            get label() { return uiMessage("inspector.appearanceSection.color"); },
          })}
          {hasInvalidWidth ? (renderRows([
              {
                ...widthField,
                get label() { return uiMessage("inspector.appearanceSection.width"); },
              },
              ...sideWidthFields.filter(hasInheritedFieldValue),
            ])) : (<PropertySidesRow
              label={uiMessage("inspector.appearanceSection.width")}
              data-testid={"dc-border-width"}
              title={widthDisabledReason}
              description={widthDescription}
              values={items}
              placeholders={placeholders}
              unit={unit}
              min={0}
              step={defaultStep === 1 ? undefined : defaultStep}
              smallStep={defaultStep === 1 ? undefined : 0.01}
              mixed={
                !!widthField.mixed ||
                sideWidthFields.some((field) => field.mixed)
              }
              disabled={widthField.disabled}
              onSides={(sides?: Dynamic): Dynamic =>
                commitWidths(sides, onCommitMany)
              }
              onScrubSides={(sides?: Dynamic): Dynamic =>
                commitWidths(sides, scrub.onScrub, true)
              }
              onScrubEnd={(sides?: Dynamic): Dynamic =>
                scrub.onScrubEnd(() => {
                  sides.length > 0 && isAllZero(sides) && commitStyle("none");
                })
              }
              onReset={
                hasResettableValue
                  ? () =>
                      onCommitMany([
                        {
                          prop: "border-width",
                          value: null,
                        },
                        ...PropertiesAppearanceSectionBorderTopWidthBorderRightWidthBorderBottomWidthValues.map(
                          (prop) => ({
                            prop: prop,
                            value: null,
                          }),
                        ),
                      ])
                  : undefined
              }
            />)}
        </jsxPropertiesAppearanceSection.Fragment>) : (renderRows(
          [colorRow, widthField, ...sideWidthFields]
            .filter(
              (field) =>
                hasInheritedFieldValue(field) &&
                !field.inheritedFrom,
            )
            .map(
              (field) =>
                field === colorRow
                  ? {
                      ...field,
                      get label() { return uiMessage("inspector.appearanceSection.borderColor"); },
                    }
                  : field,
            ),
        ))}
    </jsxPropertiesAppearanceSection.Fragment>
  );
}
function useVisibleInspectorProperties(config?: Dynamic): Dynamic {
  let isRowShown: Dynamic = (row?: Dynamic): Dynamic =>
      isLongTailPropertyVisible(row, config.forceShown),
    focusRow: Dynamic = (prop?: Dynamic): Dynamic => {
      setTimeout((): Dynamic => {
        let element: Dynamic = (document as Dynamic).querySelector(
            `[data-testid="dc-prop-${prop}"]`,
          ),
          value: Dynamic = element?.querySelector("input");
        value
          ? value.focus()
          : element?.querySelector("button[aria-haspopup]")?.click();
      }, 60);
    },
    revealRow: Dynamic = (row?: Dynamic): Dynamic => {
      config.setForceShown(
        (current?: Dynamic): Dynamic => new Set(current).add(row.prop),
      );
      focusRow(row.prop);
    },
    buildAddItems: Dynamic = (
      rows?: Dynamic,
      includeVisible: Dynamic = false,
    ): Dynamic =>
      filterLongTailProperties(rows, config.forceShown, includeVisible).map(
        (row?: Dynamic): Dynamic => ({
          label: row.label.replace(
            /^./,
            (char?: Dynamic): Dynamic => char.toUpperCase(),
          ),
          disabled: row.disabled,
          disabledReason: row.whyDisabled,
          onSelect: (): Dynamic => revealRow(row),
        }),
      ),
    buildRemoveHandler: Dynamic = (row?: Dynamic): Dynamic =>
      row.spec?.longTail
        ? (): Dynamic =>
            config.setForceShown((current?: Dynamic): Dynamic => {
              let values: Dynamic = new Set(current);
              values.delete(row.prop);
              return values;
            })
        : undefined,
    renderRow: Dynamic = (
      row?: Dynamic,
      overrides: Dynamic = {},
    ): Dynamic =>
      isRowShown(row)
        ? (() => {
            const _Component = PropertyInspectorField;
            const _props = {
              state: row,
              onCommit: overrides.onCommit ?? config.onCommit,
              onCommitMany: overrides.onCommitMany ?? config.onCommitMany,
              onPickImageFile: config.onPickImageFile,
              pageFonts: config.pageFonts,
              pageWebfonts: config.pageWebfonts,
              onFacesOpen: config.onFacesOpen,
              onRemoveRow: buildRemoveHandler(row),
              trailing: overrides.trailing,
              extraMenuItems: overrides.extraMenuItems,
            } as const;
            const _key = `${config.selKey}|${row.prop}`;
            return <_Component key={_key} {..._props} />;
          })()
        : null;
  return {
    isShown: isRowShown,
    revealRow: revealRow,
    addItemsFor: buildAddItems,
    renderRow: renderRow,
    renderRows: (
      rowsToRender?: Dynamic,
      footer?: Dynamic,
      extraMenuItems?: Dynamic,
    ): Dynamic => {
      let visibleRows: Dynamic = rowsToRender.filter(isRowShown);
      return visibleRows.length === 0 && !footer ? null : (
        <jsxForUseVisibleInspectorProperties.Fragment>
          {visibleRows.map(
            (row?: Dynamic): Dynamic =>
              renderRow(row, {
                extraMenuItems: extraMenuItems,
              }),
          )}
          {footer}
        </jsxForUseVisibleInspectorProperties.Fragment>
      );
    },
  };
}
function InspectorAppearanceSection({
  sec: sec,
  selKey: selKey,
  isNested: isNested,
  readOnly: readOnly,
  rows: rows,
  onCommitMany: onCommitMany,
  fillInline: fillInline,
  hasInline: hasInline,
  uaBorder: uaBorder,
  classHasBorder: classHasBorder,
}: Dynamic) {
  useUiLocale();
  let {
      isShown: isRowShown,
      addItemsFor: getAddItems,
      renderRow: renderRow,
      renderRows: renderRows,
    } = rows,
    isBorderRow = (row?: Dynamic): Dynamic =>
      row.spec?.section === "border" ||
      row.spec?.section === "borderSides",
    borderRows = sec.rows.filter(isBorderRow),
    otherRows = sec.rows.filter(
      (row?: Dynamic): Dynamic => !isBorderRow(row),
    ),
    addItems = getAddItems(otherRows),
    values = new Set([
      "border-radius",
      "border-top-left-radius",
      "border-top-right-radius",
      "border-bottom-right-radius",
      "border-bottom-left-radius",
    ]),
    radiusRow = otherRows.find(
      (row?: Dynamic): Dynamic => row.prop === "border-radius",
    ),
    cornerRows = otherRows.filter(
      (row?: Dynamic): Dynamic => row.spec?.section === "radius",
    ),
    children = [],
    pendingRows: Dynamic = [],
    flushPendingRows = (key?: Dynamic): Dynamic => {
      pendingRows.length &&
        children.push(
          <reactPropertiesLayoutSection.Fragment key={key}>
            {renderRows(pendingRows)}
          </reactPropertiesLayoutSection.Fragment>,
        );
      pendingRows = [];
    };
  for (let row of otherRows as Dynamic) {
    if (row.prop === "background") {
      flushPendingRows("pre-fill");
      let hasFillValue =
        fillInline &&
        ((row.value != null && row.value !== "") ||
          (row.companionValue != null && row.companionValue !== "") ||
          !!row.mixed ||
          !!row.companionMixed);
      children.push(
        <reactPropertiesLayoutSection.Fragment key={"fill"}>
          {renderRow(row, {
            onCommitMany: onCommitMany,
            trailing:
              hasFillValue && !row.disabled ? (
                <RemovePropertyButton
                  label={uiMessage("inspector.appearanceSection.fill")}
                  onClick={() =>
                    onCommitMany([
                      {
                        prop: "background",
                        value: null,
                      },
                      {
                        prop: "background-color",
                        value: null,
                      },
                    ])
                  }
                />
              ) : undefined,
          })}
        </reactPropertiesLayoutSection.Fragment>,
      );
      continue;
    }
    if (row.prop === "border-radius" && radiusRow && isRowShown(radiusRow)) {
      flushPendingRows("pre-radius");
      children.push(
        <PropertyCornerRadius
          key={`${selKey}|radius`}
          radius={radiusRow}
          corners={cornerRows}
          renderRows={renderRows}
          onCommitMany={onCommitMany}
        />,
      );
      continue;
    }
    (values.has(row.prop) &&
      row.prop !== "border-radius" &&
      radiusRow &&
      isRowShown(radiusRow)) ||
      pendingRows.push(row);
  }
  flushPendingRows("rest");
  return (
    <PropertySection
      title={sec.title}
      iconColumn={true}
      actions={
        isNested || addItems.length === 0 ? undefined : (
          <PropertyActions
            section={sec.title}
            data-testid={`dc-add-${sec.id}`}
            items={addItems}
            disabled={readOnly}
          />
        )
      }
    >
      {children}
      {borderRows.length > 0 ? (<PropertyBorderSection
          key={`${selKey}|border`}
          rows={borderRows}
          renderRows={renderRows}
          renderRow={renderRow}
          onCommitMany={onCommitMany}
          hasInline={hasInline}
          uaBorder={uaBorder}
          classHasBorder={classHasBorder}
        />) : (null)}
    </PropertySection>
  );
}
export {
  ACanvasPictureShowsAnUploadedMessage,
  filterLongTailProperties,
  InspectorAppearanceSection,
  isLongTailPropertyVisible,
  jsxPropertiesAppearanceSection,
  jsxForUseVisibleInspectorProperties,
  PropertiesAppearanceSectionBorderTopLeftRadiusBorderTopRightRadiusBorderBottomRightRadiusValues,
  PropertiesAppearanceSectionBorderTopWidthBorderRightWidthBorderBottomWidthValues,
  PropertiesAppearanceSectionBoxShadowFilterBackdropFilterSet,
  PropertiesAppearanceSectionFallback,
  PropertiesAppearanceSectionFontSizeFontWeightSet,
  PropertiesAppearanceSectionHandler,
  PropertiesAppearanceSectionImageRectOvalConfig,
  PropertiesAppearanceSectionImageVideoRectConfig,
  PropertiesAppearanceSectionItems,
  PropertiesAppearanceSectionFontStyleOptions,
  PropertiesAppearanceSectionLabel,
  PropertiesAppearanceSectionFixedSizeMessage,
  PropertiesAppearanceSectionNoteHeightMessage,
  PropertiesAppearanceSectionTitleSizeMessage,
  PropertiesAppearanceSectionOvalRoundMessage,
  PropertiesAppearanceSectionFillOnlyMessage,
  PropertiesAppearanceSectionReplaceVideoMessage,
  PropertiesAppearanceSectionMapValue,
  PropertiesAppearanceSectionNoteTitle1Config,
  PropertiesAppearanceSectionSubscribers,
  PropertiesAppearanceSectionFillProperties,
  PropertiesAppearanceSectionImageProperties,
  PropertiesAppearanceSectionWidthHeightPositionSet,
  hasInheritedFieldMixed,
  hasInheritedFieldValue,
  PropertyBorderSection,
  PropertyCornerRadius,
  useVisibleInspectorProperties,
};
export function installEditorPropertiesAppearanceSection(): () => void {
  return () => {
    
    
    hasInheritedFieldValue =
      PropertiesInheritedFieldValue;
    hasInheritedFieldMixed =
      PropertiesInheritedFieldMixed;
    
    
    PropertiesAppearanceSectionItems = [
      {
        value: "none",
        get label() { return uiMessage("inspector.appearanceSection.none"); },
        icon: "Prohibit",
      },
      {
        value: "solid",
        get label() { return uiMessage("inspector.appearanceSection.solid"); },
        glyph: PropertiesTooltipSolidBorderGlyph,
      },
      {
        value: "dashed",
        get label() { return uiMessage("inspector.appearanceSection.dashed"); },
        glyph: PropertiesTooltipDashedBorderGlyph,
      },
      {
        value: "dotted",
        get label() { return uiMessage("inspector.appearanceSection.dotted"); },
        glyph: PropertiesTooltipDottedBorderGlyph,
      },
    ];
    PropertiesAppearanceSectionMapValue =
      TypographyCensusBorderBorderWidthBorderStyleValues.map(
        (pixels?: Dynamic): Dynamic => ({
          prop: pixels,
          value: null,
        }),
      );
    
    
    PropertiesAppearanceSectionFillProperties = new Set(
      PlatformFileContentBackgroundBackgroundColorOpacityValues,
    );
    
    
    
    
    
    
    
    
    
  };
}
