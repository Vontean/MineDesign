import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import { Button } from "@minedesign/cds/button/button";
import { ButtonGroup } from "@minedesign/cds/button/group";
import { cn } from "@minedesign/cds/theme/class-names";
import { classifyStyleValue } from "../css/values";
import { PropertyCssEnumRow, PropertyCssTextRow, propertyOptionLabel } from "./css-value-row";
import { inspectorFieldDisplay } from "./inherited-field";
import { PropertyRow, type PropertyRowProps } from "./row";
import type { InheritedField } from "./inherited-field";
import { PropertySegments } from "./segments";
import { PropertiesSizingRowFlexStartStartCenterConfig, alignItemsIcons as PropertiesSizingRowAlignIcons } from "./sizing-row";
import { TextAlignCenterValue, TextAlignJustifyValue, TextAlignLeftValue, TextAlignRightValue, type PropertiesTooltipIcon } from "./tooltip";
import { PropertiesTransformRowRowColumnRowReverseConfig } from "./transform-row";
import { TypographyFontCatalogItems, GOOGLE_FONT_CATALOG as TypographyFontCatalogWebFonts } from "../../fonts/font-catalog";

const PropertiesAlignmentRowSansSerifMonoConfig: Record<string, string> = {
  sans: "sans-serif",
  serif: "serif",
  mono: "monospace",
};

export interface AlignmentRowState extends InheritedField {
  prop: string;
  companionMixed?: boolean;
  companionValue?: string | null;
  companionFallback?: string | null;
  flexDirection?: string;
  spec?: {
    options?: string[];
    defaultValue?: string;
  };
}

var PropertiesAlignmentRowCache: Map<string, { family: string; generic?: string }>;
/** 属性值对应的对齐/文字装饰图标。 */
function alignmentOptionIcon(propertyName: string, optionValue: string): string | PropertiesTooltipIcon | undefined {
  if (propertyName === "text-align")
    return (
      {
        left: TextAlignLeftValue,
        center: TextAlignCenterValue,
        right: TextAlignRightValue,
        justify: TextAlignJustifyValue,
      } as Record<string, string>
    )[optionValue];
  if (
    propertyName === "justify-content" ||
    propertyName === "justify-items" ||
    propertyName === "justify-self"
  )
    return (
      PropertiesSizingRowFlexStartStartCenterConfig[optionValue] ??
      PropertiesSizingRowAlignIcons[optionValue]
    );
  if (propertyName === "align-items" || propertyName === "align-self")
    return PropertiesSizingRowAlignIcons[optionValue];
}
interface AlignmentShell extends Omit<PropertyRowProps, "label"> {
  "data-testid"?: string;
}

interface AlignmentRowProps {
  state: AlignmentRowState;
  onCommit(prop: string, value: unknown): void;
  shell: AlignmentShell;
}

function PropertyAlignmentRow({
  state: state,
  onCommit: onCommit,
  shell: shell,
}: AlignmentRowProps) {
  useUiLocale();
  if (
    classifyStyleValue(state.value as string).kind !== "literal" &&
    (state.value ?? "").trim()
  )
    return (
      <PropertyCssTextRow
        state={state}
        onCommit={onCommit}
        shell={shell}
      />
    );
  let value = state.companionMixed ?? false,
    companionValueText = (state.companionValue ?? "").trim(),
    literalCompanionValue =
      companionValueText && classifyStyleValue(companionValueText).kind === "literal"
        ? companionValueText
        : "",
    decorationLineValue = value
      ? ""
      : literalCompanionValue || (state.companionFallback ?? "").trim(),
    values = new Set<string>(
      decorationLineValue
        .split(/\s+/)
        .filter((token): boolean => !!token && token !== "none"),
    ),
    callback = (line: string): void => {
      let nextLines = new Set(values);
      nextLines.has(line) ? nextLines.delete(line) : nextLines.add(line);
      onCommit(
        "text-decoration-line",
        nextLines.size ? [...nextLines].join(" ") : "none",
      );
    },
    hasLiteralCompanion = literalCompanionValue !== "",
    renderDecorationButton = (
      isPressed: boolean,
      isMixed: boolean | undefined,
      label: string,
      icon: React.ReactNode,
      handleClick: () => void,
      isExplicit: boolean = true,
    ): React.ReactNode => (
      <Button
        iconOnly={true}
        icon={icon}
        aria-label={label}
        pressed={isPressed && !isMixed}
        tooltip={
          isMixed ? (`${label} \u2014 mixed`) : (isPressed && !isExplicit ? (`${label} (inherited)`) : (label))
        }
        disabled={state.disabled}
        data-testid={`dc-typestyle-${label.toLowerCase()}`}
        data-inherited={isPressed && !isMixed && !isExplicit ? "" : undefined}
        className={cn(isMixed && "opacity-45")}
        onClick={handleClick}
      />
    );
  return (
    <PropertyRow {...shell}>
      <ButtonGroup
        aria-label={state.label}
        variant={"joined"}
        buttonVariant={"secondary"}
      >
        {renderDecorationButton(
          values.has("underline"),
          value,
          "Underline",
          "TextUnderline",
          () => callback("underline"),
          hasLiteralCompanion,
        )}
        {renderDecorationButton(
          values.has("line-through"),
          value,
          "Strikethrough",
          <span
            aria-hidden={true}
            style={{
              fontSize: 13,
              lineHeight: 1,
              textDecoration: "line-through",
            }}
          >
            {"S"}
          </span>,
          () => callback("line-through"),
          hasLiteralCompanion,
        )}
      </ButtonGroup>
    </PropertyRow>
  );
}
function PropertyCssSegmentsRow({
  state: state,
  onCommit: onCommit,
  shell: shell,
}: AlignmentRowProps) {
  useUiLocale();
  let { text: value, isLiteral: isLiteral } = inspectorFieldDisplay(state);
  if (!isLiteral && value)
    return (
      <PropertyCssTextRow
        state={state}
        onCommit={onCommit}
        shell={shell}
      />
    );
  let specOptions = state.spec?.options ?? [],
    currentValue = value || "",
    fallbackValue = state.fallback ?? "",
    effectiveValue =
      currentValue ||
      (state.mixed
        ? ""
        : fallbackValue === "normal" || fallbackValue === "legacy"
          ? (state.spec?.defaultValue ?? "")
          : state.prop === "text-align" &&
              (fallbackValue === "start" || fallbackValue === "end")
            ? fallbackValue === "start"
              ? "left"
              : "right"
            : fallbackValue),
    fixedOptions = (
      {
        "justify-content": ["flex-start", "center", "flex-end"],
        "justify-items": ["start", "center", "end"],
        "align-items": ["flex-start", "center", "flex-end"],
        "flex-direction": ["row", "column"],
      } as Record<string, string[]>
    )[state.prop],
    segmentOptions = fixedOptions
      ? [
          ...fixedOptions,
          ...(state.prop === "align-items" &&
          (currentValue === "baseline" || (!currentValue && effectiveValue === "baseline"))
            ? ["baseline"]
            : []),
        ]
      : specOptions,
    allOptionsHaveIcons = segmentOptions.every(
      (option) =>
        alignmentOptionIcon(state.prop, option) != null ||
        option === "auto" ||
        PropertiesTransformRowRowColumnRowReverseConfig[option] !=
          null,
    );
  if (!allOptionsHaveIcons && specOptions.length > 4)
    return (
      <PropertyCssEnumRow
        state={{
          ...state,
          fallback: currentValue ? state.fallback : effectiveValue,
        }}
        onCommit={onCommit}
        shell={shell}
      />
    );
  let isVertical =
      (state.flexDirection ?? "row").startsWith("column") &&
      (state.prop === "justify-content" ||
        state.prop === "align-items" ||
        state.prop === "justify-items"),
    normalizedFallback = (state.fallback ?? "").trim().toLowerCase(),
    callback = (fallbackKeyword: string): string | undefined =>
      fixedOptions
        ? fallbackKeyword === "" ||
          fallbackKeyword === "normal" ||
          fallbackKeyword === "stretch" ||
          fallbackKeyword === "start" ||
          fallbackKeyword === "self-start" ||
          fallbackKeyword === "left"
          ? segmentOptions[0]
          : fallbackKeyword === "end" || fallbackKeyword === "self-end" || fallbackKeyword === "right"
            ? segmentOptions[
                segmentOptions.length - 1 - (segmentOptions.includes("baseline") ? 1 : 0)
              ]
            : undefined
        : undefined,
    inheritedValue =
      fixedOptions && !segmentOptions.includes(effectiveValue) && !currentValue && !state.inheritedFrom
        ? (callback(normalizedFallback) ?? effectiveValue)
        : effectiveValue,
    isInherited = !currentValue && !state.mixed && segmentOptions.includes(inheritedValue),
    shouldSplitLayout = allOptionsHaveIcons && segmentOptions.length > 4,
    segments = (
      <PropertySegments
        label={state.label}
        options={segmentOptions.map(
          (option) => ({
            value: option,
            label: propertyOptionLabel(state.spec, option),
            tooltip: `${state.label}: ${propertyOptionLabel(state.spec, option)}`,
            icon: PropertiesTransformRowRowColumnRowReverseConfig[
              option
            ],
            glyph: alignmentOptionIcon(state.prop, option),
          }),
        )}
        value={currentValue || undefined}
        inherited={isInherited ? inheritedValue : undefined}
        inheritedHint={
          state.disabled ? "inherited" : "inherited \u2014 click to set"
        }
        mixed={state.mixed}
        disabled={state.disabled}
        vertical={isVertical}
        onChange={(nextValue: string): void => onCommit(state.prop, nextValue)}
        data-testid={isInherited ? `dc-seg-inherited-${state.prop}` : undefined}
      />
    );
  return shouldSplitLayout ? (
    <div className={"contents"} data-testid={shell["data-testid"]}>
      <PropertyRow
        {...shell}
        description={undefined}
        data-testid={undefined}
        className={"min-h-0 pt-1"}
      />
      <PropertyRow
        title={shell.title}
        description={shell.description}
      >
        {segments}
      </PropertyRow>
    </div>
  ) : (
    <PropertyRow {...shell}>{segments}</PropertyRow>
  );
}
export {
  alignmentOptionIcon,
  PropertiesAlignmentRowCache,
  PropertiesAlignmentRowSansSerifMonoConfig,
  PropertyAlignmentRow,
  PropertyCssSegmentsRow,
};
// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 TypographyFontCatalogItems、TypographyFontCatalogWebFonts）
export function installEditorPropertiesAlignmentRow(): () => void {
  return () => {
    
    PropertiesAlignmentRowCache = new Map(
      [
        ...TypographyFontCatalogItems,
        ...TypographyFontCatalogWebFonts,
      ].map(
        (fontEntry?) => [
          fontEntry.family.toLowerCase(),
          {
            family: fontEntry.family,
            generic: PropertiesAlignmentRowSansSerifMonoConfig[fontEntry.generic],
          },
        ],
      ),
    );
  };
}
