/** Restored application module; prepare first, initialize in original order. */
import { StyleSchemaNodeTypesStartsWith } from "./node-types";
import { supportedStyleProperties, StyleSchemaValuesRegistry, effectProperties, animatableProperties, hoverProperties, type StyleSchemaValueSpec, type StyleSchemaRangeSpec } from "./values";

/** 生成后的样式表条目；与注册表配置一一对应。 */
interface StyleSchemaEntry {
  value: StyleSchemaValueSpec;
  slidesValue?: StyleSchemaValueSpec;
  shapeValue?: StyleSchemaValueSpec;
  applies: readonly string[];
  routed: readonly string[];
  effect: boolean;
  hover: boolean;
  animatable: boolean;
  [key: string]: unknown;
}

var styleSchema: Record<string, StyleSchemaEntry>;
const StyleSchemaValidationTableTableCellTableHeaderValues = [
  "table",
  "tableCell",
  "tableHeader",
];
const StyleSchemaValidationLimit = 64;
const StyleSchemaValidationExpressionImageSetPattern = /[;{}@<>"'\\\n\r\f\0]|\/\*|(?:url|expression|image-set|image|element|cross-fade|paint|var|env|attr|src|counters?)\s*\(/i;
const StyleSchemaValidationPattern = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/;
const StyleSchemaValidationSubscribers = new Set([
  "transparent",
  "currentcolor",
  "aliceblue",
  "antiquewhite",
  "aqua",
  "aquamarine",
  "azure",
  "beige",
  "bisque",
  "black",
  "blanchedalmond",
  "blue",
  "blueviolet",
  "brown",
  "burlywood",
  "cadetblue",
  "chartreuse",
  "chocolate",
  "coral",
  "cornflowerblue",
  "cornsilk",
  "crimson",
  "cyan",
  "darkblue",
  "darkcyan",
  "darkgoldenrod",
  "darkgray",
  "darkgrey",
  "darkgreen",
  "darkkhaki",
  "darkmagenta",
  "darkolivegreen",
  "darkorange",
  "darkorchid",
  "darkred",
  "darksalmon",
  "darkseagreen",
  "darkslateblue",
  "darkslategray",
  "darkslategrey",
  "darkturquoise",
  "darkviolet",
  "deeppink",
  "deepskyblue",
  "dimgray",
  "dimgrey",
  "dodgerblue",
  "firebrick",
  "floralwhite",
  "forestgreen",
  "fuchsia",
  "gainsboro",
  "ghostwhite",
  "gold",
  "goldenrod",
  "gray",
  "grey",
  "green",
  "greenyellow",
  "honeydew",
  "hotpink",
  "indianred",
  "indigo",
  "ivory",
  "khaki",
  "lavender",
  "lavenderblush",
  "lawngreen",
  "lemonchiffon",
  "lightblue",
  "lightcoral",
  "lightcyan",
  "lightgoldenrodyellow",
  "lightgray",
  "lightgrey",
  "lightgreen",
  "lightpink",
  "lightsalmon",
  "lightseagreen",
  "lightskyblue",
  "lightslategray",
  "lightslategrey",
  "lightsteelblue",
  "lightyellow",
  "lime",
  "limegreen",
  "linen",
  "magenta",
  "maroon",
  "mediumaquamarine",
  "mediumblue",
  "mediumorchid",
  "mediumpurple",
  "mediumseagreen",
  "mediumslateblue",
  "mediumspringgreen",
  "mediumturquoise",
  "mediumvioletred",
  "midnightblue",
  "mintcream",
  "mistyrose",
  "moccasin",
  "navajowhite",
  "navy",
  "oldlace",
  "olive",
  "olivedrab",
  "orange",
  "orangered",
  "orchid",
  "palegoldenrod",
  "palegreen",
  "paleturquoise",
  "palevioletred",
  "papayawhip",
  "peachpuff",
  "peru",
  "pink",
  "plum",
  "powderblue",
  "purple",
  "rebeccapurple",
  "red",
  "rosybrown",
  "royalblue",
  "saddlebrown",
  "salmon",
  "sandybrown",
  "seagreen",
  "seashell",
  "sienna",
  "silver",
  "skyblue",
  "slateblue",
  "slategray",
  "slategrey",
  "snow",
  "springgreen",
  "steelblue",
  "tan",
  "teal",
  "thistle",
  "tomato",
  "turquoise",
  "violet",
  "wheat",
  "white",
  "whitesmoke",
  "yellow",
  "yellowgreen",
]);
const D16D16D16Value = "(?:\\d{1,6}(?:\\.\\d{1,6})?|\\.\\d{1,6})";
const StyleSchemaValidationLabel = "[ \\t\\n\\r\\f]*";
const cssWhitespacePatternSource = "[ \\t\\n\\r\\f]+";
var rgbStyleColorPattern: RegExp;
var hslStyleColorPattern: RegExp;
var oklchStyleColorPattern: RegExp;
var labStyleColorPattern: RegExp;
function buildStyleSchema(): Record<string, StyleSchemaEntry> {
  let value: Record<string, StyleSchemaEntry> = Object.create(null);
  for (let propertyName of supportedStyleProperties) {
    let propertyConfig = StyleSchemaValuesRegistry[propertyName];
    value[propertyName] = {
      value: propertyConfig.v,
      slidesValue: propertyConfig.slides,
      shapeValue: propertyConfig.shape,
      applies: propertyConfig.on,
      routed: propertyConfig.routed ?? [],
      effect: effectProperties.has(propertyName),
      hover: hoverProperties.has(propertyName),
      animatable: animatableProperties.has(propertyName),
    };
  }
  return value;
}
function propertyAppliesToNode(propertyName: string, nodeType?: string): boolean {
  return propertyName === "transform" &&
    // 保持原实现：缺失时与原来一样按 undefined 读取。
    StyleSchemaValidationTableTableCellTableHeaderValues.includes(nodeType!)
    ? false
// 保持原实现：缺失时与原来一样抛错。
    : styleSchema[propertyName].applies.includes(nodeType!);
}
function getPropertyValidationClass(
  propertyName: string,
  nodeType?: string,
): StyleSchemaValueSpec {
  let value = styleSchema[propertyName];
  return nodeType === "slides-shape" && value.shapeValue !== undefined
    ? value.shapeValue
    : nodeType !== undefined &&
        value.slidesValue !== undefined &&
        StyleSchemaNodeTypesStartsWith(nodeType)
      ? value.slidesValue
      : value.value;
}
function validateSimpleStyleString(text?: unknown): string | undefined {
  if (typeof text != "string") return;
  let value = text.trim();
  if (
    !(value.length === 0 || value.length > StyleSchemaValidationLimit) &&
    !StyleSchemaValidationExpressionImageSetPattern.test(value)
  )
    return value;
}
function isStyleObject(candidate?: unknown): candidate is Record<string, unknown> {
  return typeof candidate == "object" && candidate !== null && !Array.isArray(candidate);
}
function validateStyleNumber(
  source: StyleSchemaRangeSpec,
  numberValue?: unknown,
): number | undefined {
  if (typeof numberValue != "number" || !Number.isFinite(numberValue)) return;
  if (source.kind === "int") {
    // kind 为 int 的规则由 integerRangeSpec 生成，step 必然存在。
    let roundedValue = Math.round(numberValue / source.step!) * source.step!;
    return Math.min(source.hi, Math.max(source.lo, roundedValue));
  }
  let value = Math.min(source.hi, Math.max(source.lo, numberValue));
  return source.kind === "len"
    ? Math.round(value * 10) / 10
    : Math.round(value * 1e4) / 1e4;
}
function validateOptionalStyleNumber(
  bounds: StyleSchemaRangeSpec,
  numberValue?: unknown,
  fallback?: number,
): number | undefined {
  return numberValue === undefined
    ? fallback
    : validateStyleNumber(bounds, numberValue);
}
function validateStyleEnum(
  allowedValues: readonly string[],
  enumValue?: unknown,
): string | undefined {
  if (typeof enumValue != "string") return;
  let value = enumValue.trim();
  if (!(value.length === 0 || value.length > StyleSchemaValidationLimit))
    return allowedValues.includes(value) ? value : undefined;
}
export {
  buildStyleSchema,
  D16D16D16Value,
  getPropertyValidationClass,
  hslStyleColorPattern,
  isStyleObject,
  labStyleColorPattern,
  oklchStyleColorPattern,
  propertyAppliesToNode,
  rgbStyleColorPattern,
  styleSchema,
  StyleSchemaValidationExpressionImageSetPattern,
  StyleSchemaValidationLabel,
  cssWhitespacePatternSource,
  StyleSchemaValidationLimit,
  StyleSchemaValidationPattern,
  StyleSchemaValidationSubscribers,
  StyleSchemaValidationTableTableCellTableHeaderValues,
  validateOptionalStyleNumber,
  validateSimpleStyleString,
  validateStyleEnum,
  validateStyleNumber,
};
// 保留 install（spec 例外 ② 跨模块读取：buildStyleSchema 读取 ./values 的 supportedStyleProperties、StyleSchemaValuesRegistry 等）
export function installEditorStyleSchemaValidation(): () => void {
  return () => {
    styleSchema = buildStyleSchema();
    rgbStyleColorPattern = new RegExp(
      "^rgba?\\(" +
        StyleSchemaValidationLabel +
        D16D16D16Value +
        "%?" +
        StyleSchemaValidationLabel +
        "," +
        StyleSchemaValidationLabel +
        D16D16D16Value +
        "%?" +
        StyleSchemaValidationLabel +
        "," +
        StyleSchemaValidationLabel +
        D16D16D16Value +
        "%?" +
        StyleSchemaValidationLabel +
        "(?:," +
        StyleSchemaValidationLabel +
        D16D16D16Value +
        "%?" +
        StyleSchemaValidationLabel +
        ")?\\)$",
    );
    hslStyleColorPattern = new RegExp(
      "^rgba?\\(" +
        StyleSchemaValidationLabel +
        D16D16D16Value +
        "%?" +
        cssWhitespacePatternSource +
        D16D16D16Value +
        "%?" +
        cssWhitespacePatternSource +
        D16D16D16Value +
        "%?" +
        StyleSchemaValidationLabel +
        "(?:/" +
        StyleSchemaValidationLabel +
        D16D16D16Value +
        "%?" +
        StyleSchemaValidationLabel +
        ")?\\)$",
    );
    oklchStyleColorPattern = new RegExp(
      "^hsla?\\(" +
        StyleSchemaValidationLabel +
        "-?" +
        D16D16D16Value +
        "(?:deg)?" +
        StyleSchemaValidationLabel +
        "," +
        StyleSchemaValidationLabel +
        D16D16D16Value +
        "%" +
        StyleSchemaValidationLabel +
        "," +
        StyleSchemaValidationLabel +
        D16D16D16Value +
        "%" +
        StyleSchemaValidationLabel +
        "(?:," +
        StyleSchemaValidationLabel +
        D16D16D16Value +
        "%?" +
        StyleSchemaValidationLabel +
        ")?\\)$",
    );
    labStyleColorPattern = new RegExp(
      "^hsla?\\(" +
        StyleSchemaValidationLabel +
        "-?" +
        D16D16D16Value +
        "(?:deg)?" +
        cssWhitespacePatternSource +
        D16D16D16Value +
        "%" +
        cssWhitespacePatternSource +
        D16D16D16Value +
        "%" +
        StyleSchemaValidationLabel +
        "(?:/" +
        StyleSchemaValidationLabel +
        D16D16D16Value +
        "%?" +
        StyleSchemaValidationLabel +
        ")?\\)$",
    );
  };
}
