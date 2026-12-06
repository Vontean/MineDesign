import { useUiLocale } from '../../ui-locale.ts';
import { announce } from "../accessibility/announcer";
import { summarizeContrastResults } from "../color/contrast-ui";
import { evaluateColorContrast } from "../color/contrast";
import { hsvaToRgbaHex, parseHsvaColor } from "../color/picker-primitives";
import { ColorSwatchPicker, NoneValue, normalizeColorSwatches, type ColorSwatchPickerProps, type ColorSwatchSource } from "./color-swatches";
import * as reactPropertiesTooltip from "react";

export interface ColorPickerWithSwatchesProps
  extends Omit<ColorSwatchPickerProps, "swatches" | "current" | "onSwatch" | "color"> {
  value?: string;
  unset?: boolean;
  opaque?: boolean;
  onChange: (value: string) => void;
  onPickEnd?: (value: string) => void;
  contrast?: unknown;
  swatches?: readonly (ColorSwatchSource | string)[];
  none?: {
    current?: boolean;
    disabledReason?: string;
    onPick: () => void;
  };
  current?: string;
  onSwatch?: (swatchName: string) => void;
}

function ColorPickerWithSwatches({
  value: colorValue,
  unset: unset,
  opaque: opaque,
  onChange: onChange,
  onPickEnd: onPickEnd,
  contrast: contrast,
  swatches: swatches,
  none: noneOption,
  current: current,
  onSwatch: onSwatch,
  ...props
}: ColorPickerWithSwatchesProps) {
  useUiLocale();
  let normalizedSwatches = (0, reactPropertiesTooltip.useMemo)(
      () =>
        normalizeColorSwatches(
          swatches,
          noneOption !== undefined,
          noneOption?.disabledReason,
        ),
      [swatches, noneOption !== undefined, noneOption?.disabledReason],
    ),
    toHex = (hsvaInput?: string): string =>
      hsvaToRgbaHex({
        ...parseHsvaColor(hsvaInput),
        ...(opaque
          ? {
              a: 1,
            }
          : {}),
      }),
    swatchSignature = JSON.stringify(
      normalizedSwatches.map((swatch) => [swatch.name, swatch.color]),
    ),
    swatchHexes: (string | null)[] = (0, reactPropertiesTooltip.useMemo)(
      () =>
        normalizedSwatches.map(
          (swatch) =>
            swatch.empty === true ? null : toHex(swatch.color),
        ),
      [swatchSignature, opaque],
    ),
    currentSwatchName: string | null = (0,
    reactPropertiesTooltip.useMemo)(() => {
      if (noneOption?.current) return NoneValue;
      if (current !== undefined) return current;
      if (unset) return null;
      let currentHex = toHex(colorValue),
        swatchIndex = swatchHexes.indexOf(currentHex);
      return swatchIndex < 0
        ? null
        : (normalizedSwatches[swatchIndex].picks ?? normalizedSwatches[swatchIndex].name);
    }, [normalizedSwatches, swatchHexes, colorValue, unset, opaque, noneOption?.current, current]);
  return (
    <ColorSwatchPicker
      {...props}
      swatches={normalizedSwatches}
      current={currentSwatchName}
      onSwatch={(swatchName: string): void => {
        if (swatchName === NoneValue) return noneOption?.onPick();
        if (onSwatch !== undefined) return onSwatch(swatchName);
        let pickedSwatch = normalizedSwatches.find(
          (swatch) => swatch.name === swatchName,
        );
        if (pickedSwatch === undefined) return;
        let pickedHex = toHex(pickedSwatch.color);
        onChange(pickedHex);
        onPickEnd?.(pickedHex);
        contrast !== undefined &&
          announce(() => {
            let contrastResults = evaluateColorContrast(
              pickedHex,
              contrast,
            );
            return contrastResults === undefined
              ? null
              : summarizeContrastResults(contrastResults).spoken;
          });
      }}
      color={{
        value: colorValue,
        unset: unset,
        opaque: opaque,
        onChange: onChange,
        onPickEnd: onPickEnd,
        contrast: contrast,
      }}
    />
  );
}
export {
  ColorPickerWithSwatches,
};
