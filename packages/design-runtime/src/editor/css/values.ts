/** Restored application module; prepare first, initialize in original order. */
import { type Dynamic } from "../../runtime-types";
import type { StyleDeclaration } from "../../contracts/editor-model";
import { isUnsafeCssProperty, normalizeCssProperty, parseStyleDeclarations, serializeStyleDeclarations } from "./declarations";

/** 样式值的分类结果。 */
interface ClassifiedStyleValue {
  kind: "template" | "var" | "literal" | "unset";
  raw: string;
}
/** 数值步进的选项。 */
interface CssStepOptions {
  step?: number;
  unit?: string;
  min?: number;
  max?: number;
}
/** 步进时读取的键盘修饰键。 */
interface CssStepKeyEvent {
  altKey: boolean;
  shiftKey: boolean;
}
/** 颜色主值与可选的透明度百分比。 */
interface CssColorParts {
  main: string;
  alphaPct?: string;
}

const CssValuesSubscribers = new Set([
  "px",
  "%",
  "em",
  "rem",
  "ch",
  "ex",
  "cap",
  "ic",
  "lh",
  "rlh",
  "vh",
  "vw",
  "vi",
  "vb",
  "vmin",
  "vmax",
  "svh",
  "svw",
  "svi",
  "svb",
  "svmin",
  "svmax",
  "lvh",
  "lvw",
  "lvi",
  "lvb",
  "lvmin",
  "lvmax",
  "dvh",
  "dvw",
  "dvi",
  "dvb",
  "dvmin",
  "dvmax",
  "cqw",
  "cqh",
  "cqi",
  "cqb",
  "cqmin",
  "cqmax",
  "cm",
  "mm",
  "in",
  "pt",
  "pc",
  "q",
  "deg",
  "rad",
  "grad",
  "turn",
  "s",
  "ms",
  "fr",
]);
var CssValuesWhiteBlackRedConfig: Record<string, string>;
function setStyleProperty(
  styleText: string | null | undefined,
  propertyName: string,
  newValue?: string | null,
): string {
  if (isUnsafeCssProperty(propertyName)) return styleText ?? "";
  let declarations: StyleDeclaration[] = parseStyleDeclarations(styleText),
    normalizedProperty = normalizeCssProperty(propertyName);
  if (newValue == null || newValue === "")
    return serializeStyleDeclarations(
      declarations.filter((declaration: StyleDeclaration): boolean => declaration.prop !== normalizedProperty),
    );
  let flag = false,
    updatedDeclarations: StyleDeclaration[] = [];
  for (let declaration of declarations)
    declaration.prop !== normalizedProperty
      ? updatedDeclarations.push(declaration)
      : flag ||
        (updatedDeclarations.push({
          prop: normalizedProperty,
          value: newValue,
        }),
        (flag = true));
  flag ||
    updatedDeclarations.push({
      prop: normalizedProperty,
      value: newValue,
    });
  return serializeStyleDeclarations(updatedDeclarations);
}
function classifyStyleValue(styleValue?: unknown): ClassifiedStyleValue {
  // 调用方传的是样式字符串或空值；缺失时与原来一样按空值处理。
  let trimmedValue = (styleValue as string ?? "").trim();
  return trimmedValue
    ? trimmedValue.includes("{{")
      ? {
          kind: "template",
          raw: trimmedValue,
        }
      : /(^|[\s(])var\(/.test(trimmedValue)
        ? {
            kind: "var",
            raw: trimmedValue,
          }
        : {
            kind: "literal",
            raw: trimmedValue,
          }
    : {
        kind: "unset",
        raw: "",
      };
}
function getCssVariableNames(cssText?: string): string[] {
  let variableNames: string[] = [],
    variablePattern = /var\(\s*(--[\w-]+)/g,
    match: RegExpExecArray | null;
  for (; (match = variablePattern.exec(cssText ?? "")); )
    variableNames.includes(match[1]) || variableNames.push(match[1]);
  return variableNames;
}
// 返回类型留待调用方 element.ts 收窄后改为 string | null：它把结果直接赋给 string。
function replaceCssVariables(source: string, variableValues: Record<string, string>): Dynamic {
  let text = "",
    index = 0;
  for (; index < source.length; ) {
    let varStart = source.indexOf("var(", index);
    if (varStart === -1) {
      text += source.slice(index);
      break;
    }
    text += source.slice(index, varStart);
    let depth = 0,
      closeIndex = -1,
      commaIndex = -1;
    for (let position = varStart + 3; position < source.length; position++) {
      let character = source[position];
      if (character === "(") depth++;
      else if (character === ")") {
        depth--;
        if (depth === 0) {
          closeIndex = position;
          break;
        }
      } else
        character === "," && depth === 1 && commaIndex === -1 && (commaIndex = position);
    }
    if (closeIndex === -1) return null;
    let variableName = source
        .slice(varStart + 4, commaIndex === -1 ? closeIndex : commaIndex)
        .trim(),
      fallback =
        commaIndex === -1 ? "" : source.slice(commaIndex + 1, closeIndex).trim(),
      resolvedValue = (variableValues[variableName] ?? "").trim();
    if (resolvedValue) text += resolvedValue;
    else if (fallback) {
      let resolvedFallback: string | null = fallback.includes("var(")
        ? replaceCssVariables(fallback, variableValues)
        : fallback;
      if (resolvedFallback == null) return null;
      text += resolvedFallback;
    } else return null;
    index = closeIndex + 1;
  }
  return text;
}
// 返回类型留待调用方 css-number-row 收窄空值后改为 ParsedCssNumber | null。
function parseCssNumber(cssText?: unknown): Dynamic {
  // 调用方传的是待解析的 CSS 文本或空值；非字符串时与原来一样抛错。
  let trimmedText = (cssText as string ?? "").trim(),
    match = /^(-?\d*\.?\d+)([a-z%]*)$/i.exec(trimmedText);
  if (!match) return null;
  let number = parseFloat(match[1]);
  return Number.isNaN(number)
    ? null
    : {
        value: number,
        unit: match[2] ?? "",
      };
}
function getFineUnitStep(unit: string, defaultStep?: number): number | undefined {
  return /^(em|rem|ch|ex|lh|cap|ic|s|turn)$/i.test(unit) ? 0.01 : defaultStep;
}
function stepCssNumber(
  current: number,
  direction: number,
  keyEvent: CssStepKeyEvent,
  stepOptions: CssStepOptions = {},
): number {
  let baseStep = stepOptions.step ?? 1,
    fineStep = Math.min(
      getFineUnitStep(stepOptions.unit ?? "", undefined) ?? 0.1,
      baseStep,
    ),
    stepSize = keyEvent.altKey
      ? fineStep
      : baseStep * (keyEvent.shiftKey ? 10 : 1),
    nextValue = Math.round((current + direction * stepSize) * 100) / 100;
  stepOptions.min != null && (nextValue = Math.max(stepOptions.min, nextValue));
  stepOptions.max != null && (nextValue = Math.min(stepOptions.max, nextValue));
  return nextValue;
}
function formatCssNumber(amount?: number, unit?: string): string {
  // 保持原实现：缺失时按 NaN 处理，与原来一样。
  return `${Math.round(amount! * 100) / 100}${unit}`;
}
function normalizeCssUnit(unit?: string): string {
  return unit && CssValuesSubscribers.has(unit.toLowerCase())
    ? unit.toLowerCase()
    : "";
}
function roundCssNumber(amount?: number, unit?: string): number {
  // 保持原实现：缺失时按 NaN 处理，与原来一样。
  return (unit === "px" || unit === "") && Math.abs(amount!) > 20
    ? Math.round(amount!)
    : Math.round(amount! * 100) / 100;
}
// 返回类型留待调用方 background-editor 收窄 solidCss 后改为 string。
function describeColorValue(colorValue?: string): Dynamic {
  // 保持原实现：调用方已确认有颜色值，缺失时与原来一样抛错。
  let trimmedColor = colorValue!.trim(),
    namedColor = CssValuesWhiteBlackRedConfig[trimmedColor.toLowerCase()];
  if (namedColor) return namedColor;
  let variableMatch = /^var\(\s*--([\w-]+)\s*\)$/i.exec(trimmedColor);
  if (variableMatch) return variableMatch[1];
  let hexMatch = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(
    trimmedColor,
  );
  if (hexMatch) {
    let hexDigits = hexMatch[1];
    return (
      "#" +
      (hexDigits.length <= 4
        ? [...hexDigits]
            .map((digit: string): string => digit + digit)
            .join("")
        : hexDigits)
    ).toUpperCase();
  }
  let rgbMatch =
    /^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*(?:[,/]\s*([\d.]+%?)\s*)?\)$/i.exec(
      trimmedColor,
    );
  if (!rgbMatch) return colorValue;
  let channels = [rgbMatch[1], rgbMatch[2], rgbMatch[3]].map(
    (channelText: string): number => parseInt(channelText, 10),
  );
  if (channels.some((channel: number): boolean => channel > 255)) return colorValue;
  let hexColor = `#${channels.map((channel: number): string => channel.toString(16).padStart(2, "0")).join("")}`;
  if (rgbMatch[4] != null) {
    let alpha = rgbMatch[4].endsWith("%")
      ? parseFloat(rgbMatch[4]) / 100
      : parseFloat(rgbMatch[4]);
    if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) return colorValue;
    alpha < 1 &&
      (hexColor += Math.round(alpha * 255)
        .toString(16)
        .padStart(2, "0"));
  }
  return hexColor.toUpperCase();
}
function splitColorAlpha(colorValue: string): CssColorParts {
  let hexAlphaMatch = /^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(colorValue.trim());
  if (!hexAlphaMatch)
    return {
      main: colorValue,
    };
  let alpha = parseInt(hexAlphaMatch[2], 16) / 255,
    mainColor = ("#" + hexAlphaMatch[1]).toUpperCase();
  return alpha >= 1
    ? {
        main: mainColor,
      }
    : {
        main: mainColor,
        alphaPct: Math.round(alpha * 100) + "%",
      };
}
function normalizeFontFamilyList(fontFamilies: string): string {
  return fontFamilies
    .split(",")
    .map(
      (fontFamily: string): string =>
        fontFamily.trim().replace(/^['"]|['"]$/g, ""),
    )
    .filter(Boolean)
    .join(", ");
}
export {
  classifyStyleValue,
  CssValuesSubscribers,
  CssValuesWhiteBlackRedConfig,
  describeColorValue,
  formatCssNumber,
  getCssVariableNames,
  getFineUnitStep,
  normalizeCssUnit,
  normalizeFontFamilyList,
  parseCssNumber,
  replaceCssVariables,
  roundCssNumber,
  setStyleProperty,
  splitColorAlpha,
  stepCssNumber,
};
export function installEditorCssValues(): () => void {
  return () => {
    CssValuesWhiteBlackRedConfig = {
      white: "#FFFFFF",
      black: "#000000",
      red: "#FF0000",
      green: "#008000",
      blue: "#0000FF",
      yellow: "#FFFF00",
      orange: "#FFA500",
      purple: "#800080",
      gray: "#808080",
      grey: "#808080",
    };
  };
}
