import { uiMessage } from "@minedesign/contracts/ui-messages";
import { hsvaToRgbaCss, parseHsvaColor } from "../color/picker-primitives";
import { PropertiesSelectMin } from "./select";

/** 色标：原文颜色 / 变量，位置 0–100，锁定或提示标记。 */
export interface GradientEditorStop {
  color?: string;
  swatch?: string;
  pos?: number;
  locked?: boolean;
  hint?: boolean;
  [key: string]: unknown;
}

/** 渐变色标在面板里的序号与颜色来源。 */
export interface GradientEditorStopLabel {
  name: string;
  label?: string;
}

/** 把色标颜色转成 CSS 颜色；变量等非纯色会落到透明。 */
export const PropertiesGradientEditorHandler = (color?: string): string =>
  hsvaToRgbaCss(parseHsvaColor(color));
/** 十六进制颜色转大写，其余文本原样返回。 */
export const PropertiesGradientEditorTest = (color: string): string =>
  /^#[0-9a-f]{3,8}$/i.test(color.trim())
    ? color.trim().toUpperCase()
    : color.trim();
export const PropertiesGradientEditorAttrCalcPattern = /\b(var|env|attr|calc|color-mix)\(|^\s*(currentcolor|inherit|initial|unset)\s*$/i;
export const PropertiesGradientEditorPattern = /^\s*-?[\d.]+[a-z%]*\s*$/i;
/** 线性/径向两个选项；不支持径向时禁用径向。 */
export const gradientTypeOptions = (canChooseRadial: boolean): Array<{ value: string; label: string; disabled?: boolean; title?: string }> => [
  {
    value: "linear",
    get label() { return uiMessage("inspector.gradientEditor.linear"); },
  },
  {
    value: "radial",
    get label() { return uiMessage("inspector.gradientEditor.radial"); },
    disabled: !canChooseRadial,
    get title() { return canChooseRadial ? (undefined) : (uiMessage("inspector.gradientEditor.linearGradientsOnlyHere")); },
  },
];
export const PropertiesGradientEditorColorMixPattern = /^\s*(var|color-mix)\(/i;
export const PropertiesGradientEditorImageCrossFadePattern = /url\s*\(|image(-set)?\s*\(|src\s*\(|cross-fade\s*\(|element\s*\(|\\/i;
/** 色标显示名：优先 label，否则名称首字母大写。 */
export const PropertiesGradientEditorLabel = (stopEntry: GradientEditorStopLabel): string =>
  stopEntry.label ?? stopEntry.name[0].toUpperCase() + stopEntry.name.slice(1);

export const WrittenByHandInAFormMessage = (): string => uiMessage("inspector.gradientEditor.writtenByHandInA");

/** 补齐缺省位置、修正倒退位置，返回每个色标的位置。 */
export function normalizedGradientStops(stops: readonly GradientEditorStop[]): Array<number | undefined> {
  let positions = stops.map(
    (stop): number | undefined =>
      stop.pos === undefined
        ? undefined
        : PropertiesSelectMin(stop.pos, 0, 100),
  );
  if (positions.length === 0) return [];
  positions[0] === undefined && (positions[0] = 0);
  positions[positions.length - 1] === undefined && (positions[positions.length - 1] = 100);
  let previousPosition = -1 / 0;
  for (let index = 0; index < positions.length; index++)
    positions[index] !== undefined &&
      (positions[index]! < previousPosition && (positions[index] = previousPosition),
      (previousPosition = positions[index]!));
  for (let count = 1; count < positions.length - 1; count++) {
    if (positions[count] !== undefined) continue;
    let nextDefinedIndex = count;
    for (; positions[nextDefinedIndex] === undefined; ) nextDefinedIndex++;
    let startPosition = positions[count - 1]!,
      endPosition = positions[nextDefinedIndex]!;
    for (let fillIndex = count; fillIndex < nextDefinedIndex; fillIndex++)
      positions[fillIndex] =
        startPosition +
        ((endPosition - startPosition) * (fillIndex - count + 1)) / (nextDefinedIndex - count + 1);
    count = nextDefinedIndex;
  }
  return positions;
}
