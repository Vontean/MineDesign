/** Restored application module; prepare first, initialize in original order. */
import { InspectorPropertySchemaCursorPointerEventsObjectFitValues, propertySpecifications as propertySpecs } from "./property-schema";

const cssPropertyToComputedKey = (cssProperty: string): string =>
  cssProperty.replace(
    /-([a-z])/g,
    (matchText: string, letter: string): string => letter.toUpperCase(),
  );
var InspectorStyleMetadataItems: string[];
const InspectorStyleMetadataDataDcTplStyleSet = new Set(["data-dc-tpl", "style"]);
const InspectorStyleMetadataInputTextareaButtonSet = new Set([
  "input",
  "textarea",
  "button",
  "select",
]);
const svgShapeTags = new Set([
  "path",
  "line",
  "circle",
  "rect",
  "ellipse",
  "polygon",
  "polyline",
]);
const InspectorStyleMetadataStrokeStrokeWidthFillValues = [
  "stroke",
  "stroke-width",
  "fill",
  "stroke-linecap",
];
const InspectorStyleMetadataTextTspanTextpathSet = new Set([
  "text",
  "tspan",
  "textpath",
]);
const InspectorStyleMetadataLineHeightTextAlignSet = new Set([
  "line-height",
  "text-align",
]);
var InspectorStyleMetadataSubscribers: Set<string>;
var intrinsicContentTags: Set<string>;
const InspectorStyleMetadataBackgroundColorPattern = /^(?:background(?:-color|-image)?|border(?:-(?:top|right|bottom|left))?(?:-width)?)$/;
const InspectorStyleMetadataLabel = "A shadow would paint over gradient or image text \u2014 switch Text \u203A Color back to a plain colour first";
function formatPropertyKey(prop: string, getAuthoredValue: (prop: string) => unknown): string {
  return getAuthoredValue(prop) != null ? prop : `@${prop}`;
}
function hasVisiblePaint(paint?: string | null): boolean {
  let normalizedPaint = (paint ?? "").trim().toLowerCase();
  return (
    normalizedPaint !== "" &&
    normalizedPaint !== "none" &&
    normalizedPaint !== "hidden" &&
    !isTransparentColor(normalizedPaint) &&
    !/^0+(?:\.0+)?[a-z%]*$/.test(normalizedPaint)
  );
}
function isTransparentColor(color: string): boolean {
  return (
    color === "transparent" ||
    /^(?:rgb|hsl)a?\([^,)]+,[^,)]+,[^,)]+,\s*(?:0+(?:\.0+)?|\.0+)%?\s*\)$/.test(
      color,
    ) ||
    /^(?:rgb|hsl)a?\([^/)]+\/\s*(?:0+(?:\.0+)?|\.0+)%?\s*\)$/.test(color) ||
    /^#(?:[0-9a-f]{3}0|[0-9a-f]{6}00)$/.test(color)
  );
}
export {
  cssPropertyToComputedKey,
  formatPropertyKey,
  hasVisiblePaint,
  InspectorStyleMetadataBackgroundColorPattern,
  InspectorStyleMetadataDataDcTplStyleSet,
  InspectorStyleMetadataInputTextareaButtonSet,
  InspectorStyleMetadataItems,
  InspectorStyleMetadataLabel,
  InspectorStyleMetadataLineHeightTextAlignSet,
  InspectorStyleMetadataStrokeStrokeWidthFillValues,
  InspectorStyleMetadataSubscribers,
  intrinsicContentTags,
  InspectorStyleMetadataTextTspanTextpathSet,
  isTransparentColor,
  svgShapeTags,
};
export function installEditorInspectorStyleMetadata(): () => void {
  return () => {
    InspectorStyleMetadataItems = [
      ...new Set([
        ...propertySpecs.map(
          (propertySpec: { prop: string }): string => cssPropertyToComputedKey(propertySpec.prop),
        ),
        ...InspectorPropertySchemaCursorPointerEventsObjectFitValues.map(
          (cssProperty: string): string => cssPropertyToComputedKey(cssProperty),
        ),
        "backgroundColor",
        "backgroundClip",
        "webkitBackgroundClip",
        "backgroundImage",
        "backgroundSize",
        "textDecorationLine",
        "fill",
        "stroke",
        "strokeWidth",
        "strokeLinecap",
        "listStyleType",
        "borderTopWidth",
        "borderTopColor",
        "borderTopStyle",
      ]),
    ];
    InspectorStyleMetadataSubscribers = new Set(
      "p h1 h2 h3 h4 h5 h6 span li dt dd td th blockquote q cite label figcaption caption code pre em strong b i u s small mark sub sup".split(
        " ",
      ),
    );
    intrinsicContentTags = new Set([
      "img",
      "br",
      "hr",
      "wbr",
      "input",
      "textarea",
      "select",
      "video",
      "audio",
      "iframe",
      "canvas",
      "embed",
      "object",
      "svg",
      ...svgShapeTags,
      ...InspectorStyleMetadataTextTspanTextpathSet,
    ]);
  };
}
