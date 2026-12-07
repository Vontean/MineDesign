/** Restored application module; prepare first, initialize in original order. */
import { parseStyleDeclarations } from "../css/declarations";
import { InspectorComputedDataPattern, normalizeInspectorComputedData } from "../inspector/computed-data";
import { displayFontFamily } from "./font-family";

/** 字族：名称、字体栈与回退类别（sans/serif/mono，取设计系统给出的键）。 */
export interface TypographyFamily {
  name: string;
  stack: string;
  generic: string;
}
/** 设计系统里的文字样式（度量字段由设计系统解析产生）。 */
export interface TypographyStyle {
  name?: string;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  fontWeight: number;
  italic: boolean;
  family?: TypographyFamily;
}
/** 从选区读出的度量：缺省项表示未能从计算样式或声明里确定。 */
export interface TypographyMetricsSnapshot {
  size?: number;
  weight?: number;
  italic?: boolean;
  leading?: number;
  tracking?: number;
  face: string;
}
/** 计算样式回落值：面板读取到的字符串，或画布侧已解析的渲染值。 */
export interface TypographyFallbackMetrics {
  fontSize?: string | null;
  fontWeight?: string | number | null;
  fontStyle?: string | null;
  lineHeight?: string | null;
  letterSpacing?: string | null;
  fontFamily?: string | null;
  rendered?: {
    fontSizePx?: string | null;
    fontWeight?: string | number | null;
    fontStyle?: string | null;
    lineHeight?: string | null;
    letterSpacing?: string | null;
    fontFamily?: string | null;
  };
}
const TypographyMetricsSansSerifMonoConfig: Record<string, string> = {
  sans: "sans-serif",
  serif: "serif",
  mono: "monospace",
};
const TypographyMetricsMin = (
  numberValue: number,
  minimum: number,
  maximum: number,
): number => Math.min(maximum, Math.max(minimum, numberValue));
const TypographyMetricsHandler = (metrics: number): number =>
  TypographyMetricsMin(Math.round(metrics / 100) * 100, 100, 900);
const roundToHundredths = (numberValue: number): number =>
  Math.round(numberValue * 100) / 100;
const TypographyMetricsFontSize = (metrics: TypographyStyle): number =>
  roundToHundredths(TypographyMetricsMin(metrics.fontSize, 1, 9999));
const TypographyMetricsLineHeight = (metrics: TypographyStyle): number =>
  roundToHundredths(
    TypographyMetricsMin(metrics.lineHeight, 0.1, 99),
  );
const TypographyMetricsLetterSpacing = (metrics: TypographyStyle): number =>
  roundToHundredths(
    TypographyMetricsMin(metrics.letterSpacing, -999, 999),
  );
function typographyStyleEdits(style: TypographyStyle): [string, string][] {
  let items: [string, string][] = [
      ["font-size", String(TypographyMetricsFontSize(style)) + "px"],
      ["line-height", String(TypographyMetricsLineHeight(style))],
      ["font-weight", String(TypographyMetricsHandler(style.fontWeight))],
      [
        "letter-spacing",
        String(TypographyMetricsLetterSpacing(style)) + "px",
      ],
      ["font-style", style.italic ? "italic" : "normal"],
    ],
    value = normalizeTypographyFamily(style.family);
  value !== undefined && items.push(["font-family", value]);
  return items;
}
function normalizeTypographyFamily(fontValue?: TypographyFamily): string | undefined {
  if (fontValue === undefined) return;
  let callback = (familyList: string) => {
      let quote: string | null = null;
      for (let familyPart of familyList)
        quote =
          quote === null
            ? familyPart === '"' || familyPart === "'"
              ? familyPart
              : null
            : familyPart === quote
              ? null
              : quote;
      return quote === null;
    },
    isUsableFamily = (familyName: string): boolean =>
      InspectorComputedDataPattern.test(familyName) &&
      callback(familyName) &&
      (typeof CSS === "undefined" ||
        typeof CSS.supports != "function" ||
        CSS.supports("font-family", familyName));
  if (isUsableFamily(fontValue.stack)) return fontValue.stack;
  let value =
    '"' +
    fontValue.name.replace(/"/g, "") +
    '", ' +
    TypographyMetricsSansSerifMonoConfig[fontValue.generic];
  return fontValue.name !== "" && isUsableFamily(value)
    ? value
    : TypographyMetricsSansSerifMonoConfig[fontValue.generic];
}
/** 设计系统里的文字样式行（由 designSystemTypographyOptions 生成）。 */
export interface TypographySystemRow {
  id: string;
  style: TypographyStyle;
  group?: string;
  subgroup?: string;
  subtitle?: string;
}
function matchedDesignSystemTextStyle(
  styles: unknown[],
  fallback: TypographyMetricsSnapshot,
): TypographySystemRow | undefined {
  let {
    size: value,
    weight: weight,
    italic: italic,
    leading: leading,
    tracking: tracking,
    face: face,
  } = fallback;
  if (
    value === undefined ||
    weight === undefined ||
    italic === undefined ||
    leading === undefined ||
    tracking === undefined
  )
    return;
  let callback = (
      candidate: number,
      target: number,
      referenceValue: number,
      tolerance: number,
    ) =>
      roundToHundredths(referenceValue) === target
        ? 0
        : Math.abs(candidate - referenceValue) / tolerance,
    bestStyle: TypographySystemRow | undefined,
    bestDistance = 1 / 0;
  // 行由 designSystemTypographyOptions 生成，形状固定为 { id, style }。
  for (let styleCandidate of styles as TypographySystemRow[]) {
    let style = styleCandidate.style;
    if (
      TypographyMetricsHandler(style.fontWeight) !==
        TypographyMetricsHandler(weight) ||
      style.italic !== italic ||
      (style.family !== undefined &&
        displayFontFamily(
          normalizeTypographyFamily(style.family) ?? "",
        ).toLowerCase() !== face)
    )
      continue;
    let items = [
      callback(style.fontSize, TypographyMetricsFontSize(style), value, 0.05),
      callback(
        style.lineHeight,
        TypographyMetricsLineHeight(style),
        leading,
        0.02,
      ),
      callback(
        style.letterSpacing,
        TypographyMetricsLetterSpacing(style),
        tracking,
        0.05,
      ),
    ];
    if (items.some((distanceValue: number) => distanceValue > 1 + 1e-9))
      continue;
    let distance = items[0] + items[1] + items[2];
    distance < bestDistance && ((bestStyle = styleCandidate), (bestDistance = distance));
  }
  return bestStyle;
}
function readTypographyMetrics(
  readStyle: (property: string) => string | undefined,
  fallbackMetrics: TypographyFallbackMetrics,
): TypographyMetricsSnapshot {
  let callback = (cssValue?: string | null): number | undefined => {
      let pixels =
        cssValue == null ? null : /^\s*(-?\d+(?:\.\d+)?)px\s*$/.exec(cssValue);
      return pixels ? parseFloat(pixels[1]) : undefined;
    },
    readUnitless = (cssValue?: string | null) => {
      let unitless =
        cssValue == null ? null : /^\s*(\d+(?:\.\d+)?)\s*$/.exec(cssValue);
      return unitless ? parseFloat(unitless[1]) : undefined;
    },
    // 计算样式里 font-weight 既可能是关键字，也可能是数字字符串；运行时由 Number.parseFloat 统一解析。
    readWeight = (weightText?: string | number | null): number | undefined => {
      if (weightText == null) return;
      if (weightText === "bold") return 700;
      if (weightText === "normal") return 400;
      // 运行时 Number.parseFloat 对数字同样按其字符串形式解析。
      let numericWeight = Number.parseFloat(weightText as string);
      return Number.isFinite(numericWeight) ? numericWeight : undefined;
    },
    value = readStyle("font-style") ?? fallbackMetrics.fontStyle ?? "normal";
  return {
    size: callback(readStyle("font-size")) ?? callback(fallbackMetrics.fontSize),
    weight: readWeight(readStyle("font-weight") ?? fallbackMetrics.fontWeight),
    italic:
      value === "italic" ? true : value === "normal" ? false : undefined,
    leading: readUnitless(readStyle("line-height")) ?? readUnitless(fallbackMetrics.lineHeight),
    tracking:
      callback(readStyle("letter-spacing")) ?? callback(fallbackMetrics.letterSpacing),
    face: displayFontFamily(
      readStyle("font-family") ?? fallbackMetrics.fontFamily ?? "",
    ).toLowerCase(),
  };
}
function authoredTypographyMetrics(
  tagName: string,
  styleText: string,
  computedMetrics?: Record<string, string | undefined>,
): TypographyMetricsSnapshot {
  let entries: Map<string, string> = new Map(
      parseStyleDeclarations(styleText).map(
        (declaration: { prop: string; value: string }): [string, string] => [declaration.prop, declaration.value],
      ),
    ),
    value = normalizeInspectorComputedData("text", {
      tag: tagName,
      computed: computedMetrics,
    });
  return readTypographyMetrics(
    (property: string) => entries.get(property),
    value,
  );
}
function resolvedTypographyMetrics(
  declarations: { get(property: string): string | undefined },
  fallbackMetrics?: TypographyFallbackMetrics | null,
): TypographyMetricsSnapshot {
  return readTypographyMetrics(
    (property: string): string | undefined =>
      declarations.get(property) ??
      (property === "font-size"
        ? fallbackMetrics?.fontSize
        : property === "font-family"
          ? fallbackMetrics?.fontFamily
          : undefined) ??
      undefined,
    {
      fontSize: fallbackMetrics?.rendered?.fontSizePx,
      fontWeight: fallbackMetrics?.rendered?.fontWeight,
      fontStyle: fallbackMetrics?.rendered?.fontStyle,
      lineHeight: fallbackMetrics?.rendered?.lineHeight,
      letterSpacing: fallbackMetrics?.rendered?.letterSpacing,
      fontFamily: fallbackMetrics?.rendered?.fontFamily,
    },
  );
}
export {
  authoredTypographyMetrics,
  matchedDesignSystemTextStyle,
  normalizeTypographyFamily,
  readTypographyMetrics,
  resolvedTypographyMetrics,
  TypographyMetricsFontSize,
  TypographyMetricsHandler,
  roundToHundredths,
  TypographyMetricsLetterSpacing,
  TypographyMetricsLineHeight,
  TypographyMetricsMin,
  TypographyMetricsSansSerifMonoConfig,
  typographyStyleEdits,
};
