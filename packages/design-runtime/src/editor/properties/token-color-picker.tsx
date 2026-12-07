import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import { cssVariableName, cssVariableValue } from "../../canvas/working-state";
import { normalizeCssColor } from "../../design-system/type-declarations";
import { resolveColorTokenValue } from "../accessibility/announcements";
import { InThisArtboardMessage } from "../color/contrast-copy";
import { hsvaToRgbaCss, parseHsvaColor } from "../color/picker-primitives";
import { ColorSwatchPicker, mergeDesignSystemSwatches, type ColorSwatch, type ColorSwatchPickerProps, type DesignSystemSwatchSource } from "./color-swatches";
import { PropertiesDropShadowEditorTest } from "./drop-shadow-editor";
import * as reactForTokenColorPicker from "react";
import * as reactForAssetPickerContext from "react";

export interface ColorToken {
  name: string;
  value: string;
  group?: string;
  subgroup?: string;
}

interface AssetPickerContextValue {
  projectPath: string;
  canEdit: boolean;
}

var AssetPickerContext: React.Context<AssetPickerContextValue>;
function matchArtboardColorToken(
  cssValue?: string,
  tokens?: readonly ColorToken[],
  excludedNames?: ReadonlySet<string>,
): string | undefined {
  let trimmedValue = (cssValue ?? "").trim();
  if (trimmedValue === "" || trimmedValue.length > 128) return;
  let variableName = cssVariableName(trimmedValue);
  if (variableName !== null) return variableName.replace(/^--/, "");
  if (excludedNames === undefined) return;
  let toComparableColor = (colorText: string): string | undefined => {
      let validColor =
        normalizeCssColor(colorText) ??
        (/^[a-z]+$/i.test(colorText.trim()) &&
        PropertiesDropShadowEditorTest(colorText)
          ? colorText
          : undefined);
      return validColor === undefined
        ? undefined
        : hsvaToRgbaCss(parseHsvaColor(validColor));
    },
    targetColor = toComparableColor(trimmedValue);
  return targetColor === undefined
    ? undefined
    : tokens!
        .find(
          (token) =>
            token.name.startsWith("--") &&
            !excludedNames.has(token.name) &&
            toComparableColor(
              resolveColorTokenValue(token.value, tokens) ??
                token.value,
            ) === targetColor,
        )
        ?.name.replace(/^--/, "");
}
function editorColorSwatches(tokens: readonly ColorToken[]): ColorSwatch[] {
  return tokens.map((token): ColorSwatch => {
    let tokenLabel = token.name.replace(/^--/, "");
    return {
      name: token.name,
      color:
        resolveColorTokenValue(token.value, tokens) ??
        token.value,
      label: tokenLabel.startsWith("#") ? tokenLabel.toUpperCase() : tokenLabel,
      ...(token.group !== undefined
        ? {
            group: token.group,
          }
        : {}),
      ...(token.subgroup !== undefined
        ? {
            subgroup: token.subgroup,
          }
        : {}),
    };
  });
}
function artboardColorSwatchGroup(items: readonly string[]): DesignSystemSwatchSource | undefined {
  return items.length > 0
    ? {
        label: InThisArtboardMessage(),
        colors: items,
      }
    : undefined;
}
function matchAuthoredColorToken(
  authoredValue?: string,
  swatches?: readonly ColorSwatch[],
  usedNames?: ReadonlySet<string>,
): string | null {
  if (authoredValue === undefined) return null;
  let variableName = cssVariableName(authoredValue);
  if (variableName !== null)
    return swatches!.some((swatch) => swatch.name === variableName)
      ? variableName
      : null;
  if (!PropertiesDropShadowEditorTest(authoredValue)) return null;
  let targetColor = hsvaToRgbaCss(
      parseHsvaColor(authoredValue),
    ),
    matchingSwatch = swatches!.find(
      (swatch) =>
        usedNames?.has(swatch.picks ?? swatch.name) !== true &&
        hsvaToRgbaCss(
          parseHsvaColor(swatch.color),
        ) === targetColor,
    );
  return matchingSwatch === undefined ? null : (matchingSwatch.picks ?? matchingSwatch.name);
}
function resolveColorSwatchValue(
  swatchName?: string,
  swatches?: readonly ColorSwatch[],
  definedVars?: ReadonlySet<string>,
): string | undefined {
  let swatch = swatches!.find(
    (candidate) => candidate.name === swatchName,
  );
  if (swatch)
    return definedVars?.has(swatchName as string) === true
      ? cssVariableValue(swatchName as string)
      : swatch.color;
}
export interface TokenColorPickerProps
  extends Omit<ColorSwatchPickerProps, "swatches" | "current" | "onSwatch" | "color" | "title"> {
  value?: string;
  authoredValue?: string;
  onChange(value: string): void;
  onPickEnd?(value: string): void;
  tokens: readonly ColorToken[];
  context?: DesignSystemSwatchSource;
  iframeDefinedVars?: ReadonlySet<string>;
  unset?: boolean;
  title?: React.ReactNode;
  contrast?: unknown;
}

function TokenColorPicker({
  value: colorValue,
  authoredValue: authoredValue,
  onChange: onChange,
  onPickEnd: onPickEnd,
  tokens: tokenList,
  context: artboardSwatches,
  iframeDefinedVars: iframeDefinedVars,
  unset: unset,
  title: title,
  contrast: contrast,
  ...props
}: TokenColorPickerProps) {
  useUiLocale();
  let resolvedColor = (0,
    reactForTokenColorPicker.useMemo)(
      () =>
        resolveColorTokenValue(colorValue, tokenList) ?? colorValue,
      [colorValue, tokenList],
    ),
    allSwatches = (0, reactForTokenColorPicker.useMemo)(
      () =>
        mergeDesignSystemSwatches(
          artboardSwatches,
          editorColorSwatches(tokenList),
        ),
      [tokenList, artboardSwatches],
    ),
    authoredColor = authoredValue ?? (unset ? undefined : colorValue),
    selectedSwatchName = (0, reactForTokenColorPicker.useMemo)(
      () =>
        matchAuthoredColorToken(authoredColor, allSwatches, iframeDefinedVars),
      [authoredColor, allSwatches, iframeDefinedVars],
    );
  return (
    <div data-testid={"dc-color-picker-body"}>
      <ColorSwatchPicker
        {...props}
        title={title}
        swatches={allSwatches}
        current={selectedSwatchName}
        repick={unset === true && selectedSwatchName !== null}
        fold={true}
        onSwatch={(swatchName: string): void => {
          let swatchColor = resolveColorSwatchValue(
            swatchName,
            allSwatches,
            iframeDefinedVars,
          );
          swatchColor !== undefined && (onChange(swatchColor), onPickEnd?.(swatchColor));
        }}
        color={{
          value: resolvedColor || "#ffffff",
          unset: unset,
          onChange: onChange,
          onPickEnd: onPickEnd,
          contrast: contrast,
        }}
      />
    </div>
  );
}
export {
  artboardColorSwatchGroup,
  AssetPickerContext,
  editorColorSwatches,
  matchArtboardColorToken,
  matchAuthoredColorToken,
  resolveColorSwatchValue,
  TokenColorPicker,
};
// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 reactForAssetPickerContext）
export function installEditorPropertiesTokenColorPicker(): () => void {
  return () => {
    
    
    
    AssetPickerContext = (0, reactForAssetPickerContext.createContext)({
      projectPath: "appifact",
      canEdit: true,
    }) as React.Context<AssetPickerContextValue>;
  };
}
