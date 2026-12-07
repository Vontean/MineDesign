/** Restored application module; prepare first, initialize in original order. */
import { type Dynamic } from "../../runtime-types";
import { UndoElementsTest } from "../undo/elements";

/** 一条「属性 → 值」的样式编辑；null 表示清除。 */
type StyleEdit = readonly [string, string | null];

const CssEditValidationPattern = /^-?\d{1,4}(\.\d{1,6})?px$/;
const nonNegativePxPattern = /^\d{1,4}(\.\d{1,6})?px$/;
var CssEditValidationRegistry: Record<string, RegExp | null>;
const CssEditValidationCenterCoverPattern = /^url\("([^"\\\r\n]+)"\)( center \/ (cover|contain|auto|\d{1,4}(?:\.\d{1,3})?(?:px|%)(?: \d{1,4}(?:\.\d{1,3})?(?:px|%))?) no-repeat)?$/;
const CssEditValidationHttpsPattern = /^https?:\/\/[^\s"'()\\<>;{}\x00-\x1f\x7f]{1,290}$/i;
const CssEditValidationAZaZAZaZPattern = /^\.\/(?:[A-Za-z0-9_-][A-Za-z0-9_.%@+~-]{0,99}\/){0,8}[A-Za-z0-9_-][A-Za-z0-9_.%@+~-]{0,199}$/;
var CssEditValidationColorBackgroundColorFillConfig: Record<string, Set<string>>;
var CssEditValidationSubscribers: Set<string>;
const CssEditValidationBackgroundBackgroundColorSet = new Set([
  "background",
  "background-color",
]);
const unsafeBackgroundPattern = /[<>\\]|\/\*|\*\/|[\r\n\f]|url\(\s*[^"'\s)]/i;
const CssEditValidationDataImagePattern = /^url\("data:image\/[\w.+-]+;base64,[A-Za-z0-9+/=\s]*"\)[^"']{0,200}$/;
const CssEditValidationAttrExpressionPattern = /[;{}\\@<>]|\/\*|url\s*\(|src\s*\(|attr\s*\(|expression\s*\(|image(-set)?\s*\(|element\s*\(|cross-fade\s*\(|paint\s*\(|[\r\n]/i;
const CssEditValidationFontSizeFontFamilyFontWeightValues = [
  "font-size",
  "font-family",
  "font-weight",
  "font-style",
  "line-height",
  "letter-spacing",
  "color",
  "text-align",
  "text-transform",
  "white-space",
  "list-style-type",
];
function isSafeBackgroundImage(property: string, value: string): boolean {
  if (property !== "background" && property !== "background-image") return false;
  let urlMatch = CssEditValidationCenterCoverPattern.exec(value);
  return urlMatch === null ||
    (property === "background-image" && urlMatch[2] !== undefined)
    ? false
    : UndoElementsTest(urlMatch[1]) ||
        CssEditValidationAZaZAZaZPattern.test(urlMatch[1]) ||
        CssEditValidationHttpsPattern.test(urlMatch[1]);
}
function hasBalancedStyleFunction(text: string): boolean {
  let openIndex = text.indexOf("("),
    depth = 0;
  for (let position = openIndex; position < text.length; position++)
    if (text[position] === "(") depth++;
    else if (text[position] === ")" && --depth === 0)
      return position === text.length - 1;
  return false;
}
function routeStyleEditsByElementKind(
  edits: ReadonlyArray<StyleEdit>,
  elements: ReadonlyArray<{ kind: string; tid?: number }>,
  matchKindStrictly: boolean,
): Map<number, Array<StyleEdit>> {
  let entries = new Map<number, Array<StyleEdit>>();
  for (let { tid: tid, kind: kind } of elements) {
    let allowedEdits = edits.filter(([prop]: StyleEdit): boolean => {
      let allowedKinds =
        CssEditValidationColorBackgroundColorFillConfig[prop];
      return matchKindStrictly
        ? allowedKinds === undefined || allowedKinds.has(kind)
        : !(
            kind === "line" &&
            (prop === "fill" || prop === "background-color")
          );
    });
    // describeTids 实现同时返回 tid；契约类型只声明了 tag 与 kind。
    allowedEdits.length > 0 && entries.set(tid!, allowedEdits);
  }
  return entries;
}
function isBalancedBackgroundValue(value: string): boolean {
  let closers: string[] = [],
    quoteChar: string | null = null;
  for (let char of value)
    if (quoteChar) char === quoteChar && (quoteChar = null);
    else if (char === '"' || char === "'") quoteChar = char;
    else {
      if (char === ";" || char === "{" || char === "}") return false;
      if (char === "(" || char === "[")
        closers.push(char === "(" ? ")" : "]");
      else if ((char === ")" || char === "]") && closers.pop() !== char)
        return false;
    }
  return closers.length === 0 && quoteChar === null;
}
function isSafeBackgroundStyle(property: string, value: string): string | null {
  let trimmed = value.trim(),
    maxLength = CssEditValidationDataImagePattern.test(trimmed)
      ? 15e5
      : 2048;
  return !CssEditValidationBackgroundBackgroundColorSet.has(property) ||
    trimmed.length === 0 ||
    trimmed.length > maxLength ||
    unsafeBackgroundPattern.test(trimmed) ||
    !isBalancedBackgroundValue(trimmed) ||
    (typeof CSS !== "undefined" &&
      typeof CSS.supports == "function" &&
      !CSS.supports(property, trimmed))
    ? null
    : trimmed;
}
// 返回类型留待 insert.tsx 接受可空值后改为 Array<[string, string | null]>。
function normalizeStyleEdits(
  edits: ReadonlyArray<readonly [string, string | null | undefined]>,
): Dynamic {
  let normalized: Array<[string, string | null]> = [];
  for (let [prop, rawValue] of edits) {
    if (!CssEditValidationSubscribers.has(prop)) continue;
    if (rawValue === null) {
      normalized.push([prop, null]);
      continue;
    }
    if (typeof rawValue != "string") continue;
    let trimmed = rawValue.trim();
    if (isSafeBackgroundImage(prop, trimmed)) {
      normalized.push([prop, trimmed]);
      continue;
    }
    if (
      trimmed.length === 0 ||
      trimmed.length > 512 ||
      CssEditValidationAttrExpressionPattern.test(trimmed) ||
      !isBalancedBackgroundValue(trimmed)
    )
      continue;
    let validator = CssEditValidationRegistry[prop];
    (validator && !validator.test(trimmed)) ||
      ((prop === "background" || prop === "background-image") &&
        trimmed.toLowerCase() !== "none" &&
        !hasBalancedStyleFunction(trimmed)) ||
      (typeof CSS !== "undefined" &&
        typeof CSS.supports == "function" &&
        !CSS.supports(prop, trimmed)) ||
      normalized.push([prop, trimmed]);
  }
  return normalized;
}
function normalizeTextStyleSnapshot(snapshot?: unknown): Array<[string, string | null]> {
  if (snapshot === null || typeof snapshot != "object") return [];
  // typeof 检查保证是对象；下面只读取字符串属性。
  let styles = snapshot as Record<string, unknown>,
    edits: Array<[string, string]> = [];
  for (let prop of CssEditValidationFontSizeFontFamilyFontWeightValues) {
    let propValue = styles[prop];
    if (typeof propValue == "string") {
      if (prop === "line-height" && propValue.trim() !== "normal") {
        let lineHeightRatio =
          parseFloat(propValue) / parseFloat(String(styles["font-size"]));
        /px$/.test(propValue.trim()) &&
          lineHeightRatio > 0 &&
          lineHeightRatio < 100 &&
          edits.push([prop, String(Math.round(lineHeightRatio * 1e3) / 1e3)]);
        continue;
      }
      edits.push([prop, propValue]);
    }
  }
  return normalizeStyleEdits(edits);
}
function frozenInheritedStyleEdits(
  edits: Iterable<readonly [string, string]>,
  elementStyles: Record<string, unknown>,
  referenceStyles: unknown,
  readInheritedValue: (property: string) => string,
): string[] {
  let safeReferenceStyles: Record<string, unknown> =
      // typeof 检查保证是对象；下面只读取字符串属性。
      referenceStyles !== null && typeof referenceStyles == "object" ? referenceStyles as Record<string, unknown> : {},
    items: string[] = [];
  for (let [prop, editValue] of edits) {
    let currentValue = elementStyles[prop],
      referenceValue = safeReferenceStyles[prop];
    typeof currentValue != "string" ||
      typeof referenceValue != "string" ||
      (equivalentCssValues(currentValue, referenceValue) &&
        equivalentCssValues(readInheritedValue(prop), editValue) &&
        items.push(prop));
  }
  return items;
}
function equivalentCssValues(first: string, second: string): boolean {
  let normalize = (cssValue: string): string =>
    cssValue.toLowerCase().replace(/['"]/g, "").replace(/\s+/g, " ").trim();
  return normalize(first) === normalize(second);
}
export {
  CssEditValidationAttrExpressionPattern,
  CssEditValidationAZaZAZaZPattern,
  CssEditValidationBackgroundBackgroundColorSet,
  CssEditValidationCenterCoverPattern,
  CssEditValidationColorBackgroundColorFillConfig,
  CssEditValidationDataImagePattern,
  CssEditValidationFontSizeFontFamilyFontWeightValues,
  CssEditValidationHttpsPattern,
  CssEditValidationPattern,
  nonNegativePxPattern,
  unsafeBackgroundPattern,
  CssEditValidationRegistry,
  CssEditValidationSubscribers,
  equivalentCssValues,
  frozenInheritedStyleEdits,
  hasBalancedStyleFunction,
  isBalancedBackgroundValue,
  isSafeBackgroundImage,
  isSafeBackgroundStyle,
  normalizeStyleEdits,
  normalizeTextStyleSnapshot,
  routeStyleEditsByElementKind,
};
export function installEditorCssEditValidation(): () => void {
  return () => {
    CssEditValidationRegistry = {
      color: null,
      "background-color": null,
      fill: null,
      stroke: null,
      "border-color": null,
      "font-family": null,
      "font-size": nonNegativePxPattern,
      "font-weight": /^([1-9]\d{0,2}|1000|normal|bold)$/,
      "font-style": /^(normal|italic)$/,
      "text-decoration-line":
        /^(none|(underline|line-through|overline)( (underline|line-through|overline)){0,2})$/,
      "text-align": /^(start|center|end|justify|left|right)$/,
      "line-height": /^(normal|\d{1,2}(\.\d{1,3})?)$/,
      "letter-spacing": /^(normal|-?\d{1,3}(\.\d{1,6})?px)$/,
      "text-transform": /^(none|uppercase|lowercase|capitalize)$/,
      "white-space": /^(normal|nowrap|pre|pre-wrap|pre-line|break-spaces)$/,
      "list-style-type":
        /^(none|disc|circle|square|decimal|decimal-leading-zero|lower-alpha|upper-alpha|lower-latin|upper-latin|lower-roman|upper-roman|lower-greek)$/,
      "border-style": /^(none|solid|dashed|dotted)$/,
      "border-width": nonNegativePxPattern,
      "border-top-width": nonNegativePxPattern,
      "border-right-width": nonNegativePxPattern,
      "border-bottom-width": nonNegativePxPattern,
      "border-left-width": nonNegativePxPattern,
      "border-radius": /^\d{1,4}(\.\d{1,6})?(px|%)$/,
      "border-top-left-radius": nonNegativePxPattern,
      "border-top-right-radius": nonNegativePxPattern,
      "border-bottom-right-radius": nonNegativePxPattern,
      "border-bottom-left-radius": nonNegativePxPattern,
      "padding-top": nonNegativePxPattern,
      "padding-right": nonNegativePxPattern,
      "padding-bottom": nonNegativePxPattern,
      "padding-left": nonNegativePxPattern,
      "margin-top": CssEditValidationPattern,
      "margin-right": CssEditValidationPattern,
      "margin-bottom": CssEditValidationPattern,
      "margin-left": CssEditValidationPattern,
      "stroke-width": nonNegativePxPattern,
      "stroke-dasharray": /^(none|\d{1,3}( \d{1,3}){0,3})$/,
      "object-fit": /^(fill|contain|cover|none|scale-down)$/,
      "object-position": /^\d{1,3}(\.\d{1,4})?% \d{1,3}(\.\d{1,4})?%$/,
      "object-view-box":
        /^inset\(\d{1,2}(\.\d{1,4})?%( \d{1,2}(\.\d{1,4})?%){3}\)$/,
      background:
        /^(none|(repeating-)?(linear|radial)-gradient\([^;{}<>"'\\]{1,480}\))$/i,
      "background-image":
        /^(repeating-)?(linear|radial)-gradient\([^;{}<>"'\\]{1,480}\)$/i,
      "background-size":
        /^(cover|contain|auto|\d{1,4}(\.\d{1,3})?(px|%)( \d{1,4}(\.\d{1,3})?(px|%))?)$/,
      "background-position": /^center$/,
      "background-repeat": /^no-repeat$/,
      "background-clip": /^text$/,
      "-webkit-background-clip": /^text$/,
      "-webkit-text-fill-color": /^(transparent|currentcolor)$/i,
    };
    CssEditValidationColorBackgroundColorFillConfig = {
      color: new Set(["text"]),
      "background-color": new Set(["box"]),
      fill: new Set(["shape"]),
      stroke: new Set(["line"]),
      "border-color": new Set(["line"]),
    };
    CssEditValidationSubscribers = new Set(
      Object.keys(CssEditValidationRegistry),
    );
  };
}
