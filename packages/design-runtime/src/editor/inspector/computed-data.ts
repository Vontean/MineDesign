/** Restored application module; prepare first, initialize in original order. */
import { parseHsvaColor } from "../color/picker-primitives";

/** 计算样式的原始输入。 */
export interface InspectorComputedDataInput {
  tag?: unknown;
  computed?: Record<string, string | undefined>;
  instances?: unknown;
  ground?: {
    behind?: unknown;
    ink?: unknown;
  };
}
/** 文字对比度基准色。 */
export interface InspectorContrastGround {
  behind: string;
  ink: string;
}
/** 归一化后的计算样式数据，供属性面板按需取用。 */
export interface InspectorComputedData {
  box: Record<string, string>;
  fontWeight: string | null;
  fontFamily: string | null;
  fontStyle: string | null;
  textAlign: string | null;
  textDecoration: string | null;
  fontSize: string | null;
  lineHeight: string | null;
  letterSpacing: string | null;
  color: string | null;
  textClip: boolean;
  ground: InspectorContrastGround | null | false;
  background: string | null;
  stroke: string | null;
}
const InspectorComputedDataPattern = /^[\p{L}\p{N}_\s"',.-]{1,200}$/u;
const D13D16Value = "\\d{1,3}(?:\\.\\d{1,6})?";
var rgbComputedValuePattern: RegExp;
var opaqueRgbComputedValuePattern: RegExp;
const InspectorComputedDataRectCircleEllipseSet = new Set([
  "rect",
  "circle",
  "ellipse",
  "polygon",
]);
const InspectorComputedDataPathLinePolylineSet = new Set([
  "path",
  "line",
  "polyline",
]);
const InspectorComputedDataItems = [
  "borderTopStyle",
  "borderRightStyle",
  "borderBottomStyle",
  "borderLeftStyle",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "borderRightColor",
  "borderBottomColor",
  "borderLeftColor",
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomRightRadius",
  "borderBottomLeftRadius",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "fontWeight",
  "fontFamily",
  "fontStyle",
  "textAlign",
  "textDecorationLine",
  "fontSize",
  "lineHeight",
  "letterSpacing",
  "color",
  "backgroundColor",
  "backgroundClip",
  "webkitBackgroundClip",
  "fill",
  "stroke",
  "borderTopColor",
];
function normalizePixelValue(pixelValue?: unknown): string | null {
  return typeof pixelValue != "string"
    ? null
    : /^\d{1,4}(\.\d{1,6})?px$/.test(pixelValue)
      ? pixelValue
      : null;
}
function normalizeRgbValue(rgbValue?: unknown): string | null {
  return typeof rgbValue != "string"
    ? null
    : rgbComputedValuePattern.test(rgbValue)
      ? rgbValue
      : null;
}
function normalizeFontWeight(fontWeightValue?: unknown): string | null {
  return typeof fontWeightValue == "string" &&
    /^(1000|[1-9]\d{0,2}(\.\d{1,3})?)$/.test(fontWeightValue)
    ? fontWeightValue
    : null;
}
function normalizeContrastGround(rawData?: InspectorComputedDataInput | null): InspectorContrastGround | null {
  let dataObject: InspectorComputedDataInput = rawData != null && typeof rawData == "object" ? rawData : {};
  if (dataObject.instances !== 1) return null;
  let ground = dataObject.ground;
  if (ground == null || typeof ground != "object") return null;
  let { behind: behind, ink: ink } = ground;
  if (
    typeof behind != "string" ||
    !opaqueRgbComputedValuePattern.test(behind)
  )
    return null;
  let normalizedInk = normalizeRgbValue(ink);
  return normalizedInk === null
    ? null
    : {
        behind: behind,
        ink: normalizedInk,
      };
}
function normalizeInspectorComputedData(
  kind?: string,
  rawData?: InspectorComputedDataInput,
  flags: { ground?: boolean } = {},
): InspectorComputedData {
  let dataObject: InspectorComputedDataInput =
      rawData != null && typeof rawData == "object" ? rawData : {},
    computed: Record<string, string | undefined> =
      dataObject.computed != null && typeof dataObject.computed == "object"
        ? dataObject.computed
        : {},
    tagName = typeof dataObject.tag == "string" ? dataObject.tag : "",
    computedRgb = (propName: string): string | null =>
      normalizeRgbValue(computed[propName]),
    visibleColor = (color?: string | null): string | null =>
      color != null && parseHsvaColor(color).a > 0
        ? color
        : null,
    isSvgShape: boolean =
      InspectorComputedDataRectCircleEllipseSet.has(tagName) ||
      InspectorComputedDataPathLinePolylineSet.has(tagName) ||
      tagName === "svg",
    matchingString = (text: string | undefined, pattern: RegExp): string | null =>
      typeof text == "string" && pattern.test(text) ? text : null,
    boxStyles: Record<string, string> = {};
  if (kind !== "line" && !isSvgShape) {
    let setBoxStyle = (
        propName: string,
        propValue?: string | null,
      ): void => {
        propValue != null && propValue !== "0px" && (boxStyles[propName] = propValue);
      },
      sideBorders = ["Top", "Right", "Bottom", "Left"].map(
        (side: string) => ({
          S: side,
          w: normalizePixelValue(computed["border" + side + "Width"]),
          st: matchingString(
            computed["border" + side + "Style"],
            /^(solid|dashed|dotted)$/,
          ),
        }),
      ),
      visibleBorder = sideBorders.find(
        (sideBorder): boolean =>
          sideBorder.st !== null && sideBorder.w !== null && sideBorder.w !== "0px",
      );
    if (visibleBorder) {
      setBoxStyle("border-style", visibleBorder.st);
      setBoxStyle("border-width", visibleBorder.w);
      setBoxStyle("border-color", computedRgb("border" + visibleBorder.S + "Color"));
      for (let sideBorder of sideBorders)
        sideBorder.w != null &&
          (boxStyles["border-" + sideBorder.S.toLowerCase() + "-width"] =
            sideBorder.st === null ? "0px" : sideBorder.w);
    }
    let cornerRadii: (string | null)[] = [
      normalizePixelValue(computed.borderTopLeftRadius),
      normalizePixelValue(computed.borderTopRightRadius),
      normalizePixelValue(computed.borderBottomRightRadius),
      normalizePixelValue(computed.borderBottomLeftRadius),
    ];
    cornerRadii.every((radius): boolean => radius === cornerRadii[0])
      ? setBoxStyle("border-radius", cornerRadii[0])
      : [
          "border-top-left-radius",
          "border-top-right-radius",
          "border-bottom-right-radius",
          "border-bottom-left-radius",
        ].forEach((propName: string, index: number): void => {
          cornerRadii[index] != null && (boxStyles[propName] = cornerRadii[index]);
        });
    setBoxStyle("padding-top", normalizePixelValue(computed.paddingTop));
    setBoxStyle("padding-right", normalizePixelValue(computed.paddingRight));
    setBoxStyle("padding-bottom", normalizePixelValue(computed.paddingBottom));
    setBoxStyle("padding-left", normalizePixelValue(computed.paddingLeft));
  }
  return {
    box: boxStyles,
    fontWeight:
      kind === "text" ? normalizeFontWeight(computed.fontWeight) : null,
    fontFamily:
      kind === "text"
        ? matchingString(computed.fontFamily, InspectorComputedDataPattern)
        : null,
    fontStyle:
      kind === "text"
        ? matchingString(computed.fontStyle, /^(normal|italic|oblique)$/)
        : null,
    textAlign:
      kind === "text"
        ? matchingString(
            computed.textAlign,
            /^(start|end|left|right|center|justify)$/,
          )
        : null,
    textDecoration:
      kind === "text"
        ? matchingString(
            computed.textDecorationLine,
            /^(none|underline|line-through|overline)( (underline|line-through|overline))*$/,
          )
        : null,
    fontSize: kind === "text" ? normalizePixelValue(computed.fontSize) : null,
    lineHeight:
      kind === "text"
        ? normalizeLineHeightRatio(
            normalizePixelValue(computed.lineHeight),
            normalizePixelValue(computed.fontSize),
          )
        : null,
    letterSpacing:
      kind === "text"
        ? computed.letterSpacing === "normal"
          ? "0px"
          : matchingString(computed.letterSpacing, /^-?\d{1,4}(\.\d{1,6})?px$/)
        : null,
    color: kind === "text" ? computedRgb("color") : null,
    textClip:
      kind === "text" &&
      (computed.backgroundClip === "text" ||
        computed.webkitBackgroundClip === "text"),
    ground:
      kind === "text" && flags.ground === true
        ? normalizeContrastGround(rawData)
        : null,
    background:
      kind === "line"
        ? null
        : (visibleColor(computedRgb("backgroundColor")) ??
          (InspectorComputedDataRectCircleEllipseSet.has(tagName)
            ? computedRgb("fill")
            : null)),
    stroke:
      kind === "text"
        ? null
        : computedRgb(isSvgShape ? "stroke" : "borderTopColor"),
  };
}
function normalizeLineHeightRatio(
  lineHeightPx: string | null,
  fontSizePx: string | null,
): string | null {
  let lineHeight = lineHeightPx !== null ? parseFloat(lineHeightPx) : NaN,
    fontSize = fontSizePx !== null ? parseFloat(fontSizePx) : NaN;
  return lineHeight > 0 && fontSize > 0
    ? String(Math.round((lineHeight / fontSize) * 100) / 100)
    : null;
}
export {
  D13D16Value,
  InspectorComputedDataItems,
  InspectorComputedDataPathLinePolylineSet,
  InspectorComputedDataPattern,
  InspectorComputedDataRectCircleEllipseSet,
  normalizeContrastGround,
  normalizeFontWeight,
  normalizeInspectorComputedData,
  normalizeLineHeightRatio,
  normalizePixelValue,
  normalizeRgbValue,
  opaqueRgbComputedValuePattern,
  rgbComputedValuePattern,
};
export function installEditorInspectorComputedData(): () => void {
  return () => {
    rgbComputedValuePattern = new RegExp(
      "^rgba?\\(" +
        D13D16Value +
        ", " +
        D13D16Value +
        ", " +
        D13D16Value +
        "(?:, " +
        D13D16Value +
        ")?\\)$",
    );
    opaqueRgbComputedValuePattern = new RegExp(
      "^rgb\\(" +
        D13D16Value +
        ", " +
        D13D16Value +
        ", " +
        D13D16Value +
        "\\)$",
    );
  };
}
