import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import { normalizeFontFamilyList } from "../css/values";
import { PropertiesAlignmentRowCache } from "./alignment-row";
import { PropertyCssTextRow } from "./css-value-row";
import { inspectorFieldDisplay } from "./inherited-field";
import { PropertyRow, type PropertyRowProps } from "./row";
import { PropertySelect } from "./select";
import type { InheritedField } from "./inherited-field";
import { ensureWebFonts, TypographyFontCatalogMapValue, TypographyFontCatalogSerifSansSerifPattern } from "../../fonts/font-catalog";
import { displayFontFamily } from "../typography/font-family";

const PropertiesFontFamilyRowTest = (familyName?: string): { fontFamily: string } | undefined =>
  TypographyFontCatalogSerifSansSerifPattern.test(familyName as string)
    ? {
        fontFamily: familyName as string,
      }
    : /^[\w .-]+$/.test(familyName as string)
      ? {
          fontFamily: `'${familyName as string}', sans-serif`,
        }
      : undefined;

function normalizedFontFamilyOption(familyName?: string): string {
  let entry = PropertiesAlignmentRowCache.get(
    (familyName as string).toLowerCase(),
  );
  return entry ? entry.family + ", " + entry.generic : (familyName as string);
}
function fontFamilyPickerOptions(pageFontFamilies: readonly string[]): Array<{ value: string; label: string; labelStyle: { fontFamily: string } | undefined }> {
  let seenFamilies = new Set<string>(),
    catalogFamilies = [...PropertiesAlignmentRowCache.values()]
      .map((entry) => entry.family)
      .sort();
  return [
    ...pageFontFamilies.map(
      (family): string =>
        PropertiesAlignmentRowCache.get(family.toLowerCase())
          ?.family ?? family,
    ),
    ...catalogFamilies,
  ].flatMap(
    (family) =>
      seenFamilies.has(family.toLowerCase())
        ? []
        : (seenFamilies.add(family.toLowerCase()),
          [
            {
              value: family,
              label: family,
              labelStyle: PropertiesFontFamilyRowTest(family),
            },
          ]),
  );
}
export interface FontFamilyRowState extends InheritedField {
  prop: string;
}

interface PropertyFontFamilyRowProps {
  state: FontFamilyRowState;
  onCommit(prop: string, value: unknown): void;
  pageFonts?: readonly string[];
  pageWebfonts?: readonly string[];
  shell: Omit<PropertyRowProps, "label">;
}

function PropertyFontFamilyRow({
  state: state,
  onCommit: onCommit,
  pageFonts = [],
  pageWebfonts = [],
  shell: shell,
}: PropertyFontFamilyRowProps) {
  useUiLocale();
  let display = inspectorFieldDisplay(state);
  if (!display.isLiteral && display.text)
    return (
      <PropertyCssTextRow
        state={state}
        onCommit={onCommit}
        shell={shell}
      />
    );
  let normalizedFamily = normalizeFontFamilyList(display.text),
    placeholderFamily = displayFontFamily(display.placeholder),
    pickerOptions = fontFamilyPickerOptions(pageFonts),
    displayedFamily = displayFontFamily(normalizedFamily),
    matchedOption =
      normalizedFamily === ""
        ? undefined
        : pickerOptions.find(
            (option) =>
              option.value.toLowerCase() === displayedFamily.toLowerCase(),
          ),
    selectItems =
      normalizedFamily !== "" && !matchedOption
        ? [
            {
              value: normalizedFamily,
              label: displayedFamily,
              labelStyle: {
                fontFamily: display.text,
              },
            },
            ...pickerOptions,
          ]
        : pickerOptions,
    selectedValue = normalizedFamily === "" ? null : (matchedOption?.value ?? normalizedFamily);
  return (
    <PropertyRow {...shell}>
      <PropertySelect
        aria-label={state.label}
        items={selectItems}
        value={state.mixed ? null : selectedValue}
        placeholder={state.mixed ? (uiMessage("inspector.fontFamilyRow.mixed")) : (placeholderFamily || ("\u2014"))}
        title={
          selectedValue === null && !state.mixed && !state.inheritedFrom ? (uiMessage("inspector.fontFamilyRow.inheritedRightClickToKeep")) : (undefined)
        }
        disabled={state.disabled}
        searchable={true}
        searchLabel={"Search fonts"}
        onOpenChange={(isOpen: boolean): void => {
          isOpen &&
            ensureWebFonts([
              ...TypographyFontCatalogMapValue,
              ...pageWebfonts,
            ]);
        }}
        onChange={(nextFamily: string): void => {
          nextFamily !== selectedValue &&
            onCommit(
              state.prop,
              nextFamily === normalizedFamily ? nextFamily : normalizedFontFamilyOption(nextFamily),
            );
        }}
      />
    </PropertyRow>
  );
}
export {
  fontFamilyPickerOptions,
  normalizedFontFamilyOption,
  PropertiesFontFamilyRowTest,
  PropertyFontFamilyRow,
};
