import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import { normalizeCssColor } from "../../design-system/type-declarations";
import { resolveColorTokenValue } from "../accessibility/announcements";
import { ColorValue } from "../color/contrast-copy";
import { classifyStyleValue, describeColorValue } from "../css/values";
import { useInspectorContext } from "../inspector/context-part-2";
import { mergeDesignSystemSwatches, type DesignSystemSwatchSource } from "./color-swatches";
import { PropertiesDropShadowEditorTest } from "./drop-shadow-editor";
import { inspectorFieldDisplay, emDashPlaceholder, type InheritedField } from "./inherited-field";
import { PropertyRow, type PropertyRowProps } from "./row";
import { PropertyColorRow } from "./rows";
import { artboardColorSwatchGroup, editorColorSwatches, matchArtboardColorToken, matchAuthoredColorToken, resolveColorSwatchValue, type ColorToken } from "./token-color-picker";
import * as reactForPropertyInspectorField from "react";

const PropertiesColorRowSizeFillShadowSet = new Set([
  "size",
  "fill",
  "shadow",
  "image",
  "transform",
]);

export interface ColorRowState extends InheritedField {
  prop: string;
  varPartial?: boolean | string;
}

/** 决定颜色井显示作者颜色、回退颜色还是空。 */
function backgroundWellValue(state: ColorRowState): { css?: string; empty: boolean } {
  if (state.mixed)
    return {
      empty: true,
    };
  let value = (state.fallback ?? "").trim(),
    fallbackWell =
      value && classifyStyleValue(value).kind === "literal"
        ? {
            css: value,
            empty: false,
          }
        : {
            empty: true,
          },
    currentValue = (state.value ?? "").trim();
  if (!currentValue) return fallbackWell;
  let kind = classifyStyleValue(currentValue).kind;
  return kind === "var"
    ? fallbackWell
    : kind !== "literal"
      ? {
          empty: true,
        }
      : {
          css: currentValue,
          empty: false,
        };
}
export interface PropertyCssColorRowProps {
  state: ColorRowState;
  onCommit(prop: string, value: unknown): void;
  shell: Omit<PropertyRowProps, "label">;
}

function PropertyCssColorRow({
  state: state,
  onCommit: onCommit,
  shell: shell,
}: PropertyCssColorRowProps): React.ReactNode {
  useUiLocale();
  let {
      dsColorTokens: dsColorTokens,
      artboardColors: artboardColors,
      iframeDefinedVars: iframeDefinedVars,
      editsAreUndoSteps: editsAreUndoSteps,
    } = useInspectorContext() as {
      dsColorTokens: ColorToken[];
      artboardColors: readonly string[];
      iframeDefinedVars: ReadonlySet<string>;
      editsAreUndoSteps?: boolean;
    },
    { text: displayText, placeholder: displayPlaceholder } = inspectorFieldDisplay(state),
    { css: cssColor, empty: isEmptyWell } = backgroundWellValue(state),
    tokenColor = resolveColorTokenValue(
      state.varSource ?? state.value,
      dsColorTokens,
    ) as string | undefined;
  tokenColor && ((cssColor = tokenColor), (isEmptyWell = false));
  let authoredValue: string | undefined = state.mixed
      ? undefined
      : (state.varSource ?? (displayText || displayPlaceholder)) || undefined,
    tokenLookupValue: string | undefined = state.varPartial ? displayText || displayPlaceholder : authoredValue,
    artboardTokenName = (0, reactForPropertyInspectorField.useMemo)(
      (): string | undefined =>
        matchArtboardColorToken(tokenLookupValue, dsColorTokens, iframeDefinedVars),
      [tokenLookupValue, dsColorTokens, iframeDefinedVars],
    ),
    isUnset: boolean =
      !!state.inheritedFrom || !(state.varSource ?? state.value ?? "").trim(),
    [designSystemSwatches, setDesignSystemSwatches] = (0,
    reactForPropertyInspectorField.useState)(undefined) as [
      DesignSystemSwatchSource | undefined,
      React.Dispatch<React.SetStateAction<DesignSystemSwatchSource | undefined>>,
    ],
    mergedSwatches = (0, reactForPropertyInspectorField.useMemo)(
      () =>
        mergeDesignSystemSwatches(
          designSystemSwatches,
          editorColorSwatches(dsColorTokens),
        ),
      [designSystemSwatches, dsColorTokens],
    ),
    currentSwatch = (0, reactForPropertyInspectorField.useMemo)(
      (): string | null =>
        matchAuthoredColorToken(authoredValue, mergedSwatches, iframeDefinedVars),
      [authoredValue, mergedSwatches, iframeDefinedVars],
    ),
    normalizedColor: string | undefined =
      cssColor !== undefined &&
      PropertiesDropShadowEditorTest(cssColor)
        ? (normalizeCssColor(cssColor) ??
          normalizeCssColor(
            describeColorValue(cssColor),
          ) ??
          cssColor)
        : undefined;
  return (
    <PropertyRow {...shell}>
      <PropertyColorRow
        testid={`dc-color-${state.prop}`}
        label={state.label}
        value={isEmptyWell ? undefined : normalizedColor}
        clearLabel={
          describeColorValue(displayText) ||
          describeColorValue(displayPlaceholder) ||
          emDashPlaceholder
        }
        unset={isUnset}
        valueName={artboardTokenName ?? null}
        mixed={state.mixed}
        disabled={state.disabled}
        swatches={mergedSwatches}
        current={currentSwatch}
        fold={true}
        popoverTitle={ColorValue}
        editsAreUndoSteps={editsAreUndoSteps}
        onOpenChange={(isOpen: boolean): void => {
          isOpen && setDesignSystemSwatches(artboardColorSwatchGroup(artboardColors));
        }}
        onSwatch={(swatchName: string): void => {
          let swatchValue = resolveColorSwatchValue(
            swatchName,
            mergedSwatches,
            iframeDefinedVars,
          );
          swatchValue !== undefined && onCommit(state.prop, swatchValue);
        }}
        onChange={(nextColor?: string): void => {
          nextColor !== undefined && onCommit(state.prop, nextColor);
        }}
      />
    </PropertyRow>
  );
}
export {
  backgroundWellValue,
  PropertiesColorRowSizeFillShadowSet,
  PropertyCssColorRow,
};
