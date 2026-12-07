/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";

const StyleSchemaNodeTypesStartsWith = (nodeType?: Dynamic): Dynamic =>
  nodeType.startsWith("slides-");
const StyleSchemaNodeTypesParagraphHeadingCodeBlockValues = [
  "paragraph",
  "heading",
  "codeBlock",
];
var StyleSchemaNodeTypesBlockquoteBulletListOrderedListValues: string[];
const StyleSchemaNodeTypesTableValues = ["table"];
const StyleSchemaNodeTypesTableTableCellTableHeaderValues = [
  "table",
  "tableCell",
  "tableHeader",
];
const StyleSchemaNodeTypesSlidesTextValues = ["slides-text"];
const StyleSchemaNodeTypesSlidesImgValues = ["slides-img"];
const StyleSchemaNodeTypesSlidesIconValues = ["slides-icon"];
const StyleSchemaNodeTypesSlidesStackValues = ["slides-stack"];
const StyleSchemaNodeTypesSlidesTableValues = ["slides-table"];
const StyleSchemaNodeTypesSlidesShapeValues = ["slides-shape"];
const StyleSchemaNodeTypesFlat = (...nodeTypes: Dynamic[]): Dynamic => nodeTypes.flat();
var StyleSchemaNodeTypesFlatValue: Dynamic;
var nodesSupportingBorderSidesAndTransform: Dynamic;
var typographyNodes: Dynamic;
var effectNodes: Dynamic;
var richDocumentLayoutNodes: Dynamic;
const StyleSchemaNodeTypesNormalItalicValues = ["normal", "italic"];
const StyleSchemaNodeTypesLeftCenterRightValues = [
  "left",
  "center",
  "right",
  "justify",
];
const StyleSchemaNodeTypesNoneUppercaseLowercaseValues = [
  "none",
  "uppercase",
  "lowercase",
  "capitalize",
];
const StyleSchemaNodeTypesNoneUnderlineLineThroughValues = [
  "none",
  "underline",
  "line-through",
];
const StyleSchemaNodeTypesSolidDoubleDottedValues = [
  "solid",
  "double",
  "dotted",
  "dashed",
  "wavy",
];
const StyleSchemaNodeTypesSansSerifMonoValues = [
  "sans",
  "serif",
  "mono",
  "helvetica",
];
const StyleSchemaNodeTypesAZaZAZaZPattern = /^[A-Za-z][A-Za-z0-9 _-]{0,39}$/;
const StyleSchemaNodeTypesSubscribers = new Set([
  "inherit",
  "initial",
  "unset",
  "revert",
  "revert-layer",
  "default",
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "math",
  "emoji",
  "fangsong",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
]);
const StyleSchemaNodeTypesNormalTabularNumsValues = ["normal", "tabular-nums"];
const StyleSchemaNodeTypesNoneSolidDashedValues = [
  "none",
  "solid",
  "dashed",
  "dotted",
  "double",
];
const StyleSchemaNodeTypesItems = [
  "top",
  "right",
  "bottom",
  "left",
  "top right",
  "top bottom",
  "top left",
  "right bottom",
  "right left",
  "bottom left",
  "top right bottom",
  "top right left",
  "top bottom left",
  "right bottom left",
];
const StyleSchemaNodeTypesNormalMultiplyScreenValues = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
];
const StyleSchemaNodeTypesStaticRelativeAbsoluteValues = [
  "static",
  "relative",
  "absolute",
  "sticky",
  "fixed",
];
const StyleSchemaNodeTypesNoneLeftRightValues = ["none", "left", "right"];
const StyleSchemaNodeTypesBlockInlineBlockFlexValues = [
  "block",
  "inline-block",
  "flex",
  "grid",
  "none",
];
const StyleSchemaNodeTypesVisibleHiddenValues = ["visible", "hidden"];
const StyleSchemaNodeTypesVisibleHiddenClipValues = [
  "visible",
  "hidden",
  "clip",
  "auto",
  "scroll",
];
const StyleSchemaNodeTypesAutoNoneValues = ["auto", "none"];
const StyleSchemaNodeTypesDefaultPointerTextValues = [
  "default",
  "pointer",
  "text",
  "move",
  "grab",
  "grabbing",
  "crosshair",
  "not-allowed",
  "zoom-in",
  "zoom-out",
  "help",
  "wait",
];
const StyleSchemaNodeTypesLinearEaseEaseInValues = [
  "linear",
  "ease",
  "ease-in",
  "ease-out",
  "ease-in-out",
];
export {
  StyleSchemaNodeTypesAutoNoneValues,
  StyleSchemaNodeTypesAZaZAZaZPattern,
  StyleSchemaNodeTypesBlockInlineBlockFlexValues,
  StyleSchemaNodeTypesBlockquoteBulletListOrderedListValues,
  StyleSchemaNodeTypesDefaultPointerTextValues,
  StyleSchemaNodeTypesFlat,
  StyleSchemaNodeTypesFlatValue,
  nodesSupportingBorderSidesAndTransform,
  typographyNodes,
  effectNodes,
  richDocumentLayoutNodes,
  StyleSchemaNodeTypesItems,
  StyleSchemaNodeTypesLeftCenterRightValues,
  StyleSchemaNodeTypesLinearEaseEaseInValues,
  StyleSchemaNodeTypesNoneLeftRightValues,
  StyleSchemaNodeTypesNoneSolidDashedValues,
  StyleSchemaNodeTypesNoneUnderlineLineThroughValues,
  StyleSchemaNodeTypesNoneUppercaseLowercaseValues,
  StyleSchemaNodeTypesNormalItalicValues,
  StyleSchemaNodeTypesNormalMultiplyScreenValues,
  StyleSchemaNodeTypesNormalTabularNumsValues,
  StyleSchemaNodeTypesParagraphHeadingCodeBlockValues,
  StyleSchemaNodeTypesSansSerifMonoValues,
  StyleSchemaNodeTypesSlidesIconValues,
  StyleSchemaNodeTypesSlidesImgValues,
  StyleSchemaNodeTypesSlidesShapeValues,
  StyleSchemaNodeTypesSlidesStackValues,
  StyleSchemaNodeTypesSlidesTableValues,
  StyleSchemaNodeTypesSlidesTextValues,
  StyleSchemaNodeTypesSolidDoubleDottedValues,
  StyleSchemaNodeTypesStartsWith,
  StyleSchemaNodeTypesStaticRelativeAbsoluteValues,
  StyleSchemaNodeTypesSubscribers,
  StyleSchemaNodeTypesTableTableCellTableHeaderValues,
  StyleSchemaNodeTypesTableValues,
  StyleSchemaNodeTypesVisibleHiddenClipValues,
  StyleSchemaNodeTypesVisibleHiddenValues,
};
export function installEditorStyleSchemaNodeTypes(): () => void {
  return () => {
    StyleSchemaNodeTypesBlockquoteBulletListOrderedListValues = [
      ...StyleSchemaNodeTypesParagraphHeadingCodeBlockValues,
      "blockquote",
      "bulletList",
      "orderedList",
      "image",
    ];
    StyleSchemaNodeTypesFlatValue = StyleSchemaNodeTypesFlat(
      StyleSchemaNodeTypesBlockquoteBulletListOrderedListValues,
      StyleSchemaNodeTypesTableTableCellTableHeaderValues,
      StyleSchemaNodeTypesSlidesTextValues,
      StyleSchemaNodeTypesSlidesImgValues,
      StyleSchemaNodeTypesSlidesIconValues,
      StyleSchemaNodeTypesSlidesStackValues,
      StyleSchemaNodeTypesSlidesTableValues,
      StyleSchemaNodeTypesSlidesShapeValues,
    );
    nodesSupportingBorderSidesAndTransform = StyleSchemaNodeTypesFlat(
      StyleSchemaNodeTypesBlockquoteBulletListOrderedListValues,
      StyleSchemaNodeTypesTableTableCellTableHeaderValues,
      StyleSchemaNodeTypesSlidesTextValues,
      StyleSchemaNodeTypesSlidesImgValues,
      StyleSchemaNodeTypesSlidesIconValues,
      StyleSchemaNodeTypesSlidesStackValues,
      StyleSchemaNodeTypesSlidesTableValues,
    );
    typographyNodes = StyleSchemaNodeTypesFlat(
      StyleSchemaNodeTypesBlockquoteBulletListOrderedListValues,
      StyleSchemaNodeTypesTableTableCellTableHeaderValues,
      StyleSchemaNodeTypesSlidesTextValues,
      StyleSchemaNodeTypesSlidesTableValues,
    );
    effectNodes = StyleSchemaNodeTypesFlat(
      StyleSchemaNodeTypesBlockquoteBulletListOrderedListValues,
      StyleSchemaNodeTypesTableValues,
      StyleSchemaNodeTypesSlidesTextValues,
      StyleSchemaNodeTypesSlidesImgValues,
      StyleSchemaNodeTypesSlidesIconValues,
      StyleSchemaNodeTypesSlidesStackValues,
      StyleSchemaNodeTypesSlidesTableValues,
      StyleSchemaNodeTypesSlidesShapeValues,
    );
    richDocumentLayoutNodes = StyleSchemaNodeTypesFlat(
      StyleSchemaNodeTypesBlockquoteBulletListOrderedListValues,
      StyleSchemaNodeTypesTableTableCellTableHeaderValues,
    );
  };
}
