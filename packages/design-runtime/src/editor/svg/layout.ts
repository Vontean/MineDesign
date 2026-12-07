import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { LayoutModel } from "../../contracts/layout-group";
import type { SelectionModel } from "../selection/selection-model";
import { DcTplAttribute } from "../html/authoring";
import { arrowHeadMarkerHtml, createArrowHeadId, inspectSvgArrow, normalizeSvgPaint, OpenValue } from "./arrows";

/** 写回 SVG 元素尺寸用的矩形。 */
interface SvgElementRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** 缩放箭头的选项。 */
interface SvgArrowResizeOptions {
  heads?: Record<string, string> | null;
  restamp?: boolean;
}

const SvgLayoutStrokeStrokeWidthStrokeLinecapValues = [
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-opacity",
  "stroke-miterlimit",
];
const SvgLayoutStrokeWidthStrokeDasharrayStrokeDashoffsetSet = new Set([
  "stroke-width",
  "stroke-dasharray",
  "stroke-dashoffset",
]);
const SvgLayoutDX1Y1Set = new Set(["d", "x1", "y1", "x2", "y2", "points"]);
const SvgLayoutReplace = (replacementValue: string): string =>
  replacementValue
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
const SvgLayoutAttributes = (
  model: LayoutModel,
  elementId: number,
  attributeName: string,
): string | null => model.attributes(elementId)[attributeName] ?? null;
const svgHasDefs = (model: LayoutModel, rootId: number): boolean =>
  model
    .childTids(rootId)
    .some((childId: number): boolean => model.tagName(childId) === "defs");
var SvgLayoutStrokeStrokeWidthStrokeLinecapConfig: Record<string, string>;
function setCaseSensitiveModelAttribute(
  model: LayoutModel,
  elementId: number,
  attributeName: string,
  attributeValue: string,
): void {
  let element = model.element(elementId);
  element?.removeAttribute(attributeName);
  element?.removeAttribute(attributeName.toLowerCase());
  model.setAttribute(elementId, attributeName, attributeValue);
}
function setModelElementRect(
  model: LayoutModel,
  elementId: number,
  rect: SvgElementRect,
): void {
  model.setStyleProperty(elementId, "left", `${rect.left}px`);
  model.setStyleProperty(elementId, "top", `${rect.top}px`);
  model.setStyleProperty(elementId, "width", `${rect.width}px`);
  model.setStyleProperty(elementId, "height", `${rect.height}px`);
  model.setAttribute(elementId, "width", String(rect.width));
  model.setAttribute(elementId, "height", String(rect.height));
  setCaseSensitiveModelAttribute(
    model,
    elementId,
    "viewBox",
    `0 0 ${rect.width} ${rect.height}`,
  );
}
function normalizeSvgElementSizing(
  svgElement: LayoutModel,
  elementId: number,
): void {
  SvgLayoutAttributes(svgElement, elementId, "preserveAspectRatio") !== "none" &&
    setCaseSensitiveModelAttribute(
      svgElement,
      elementId,
      "preserveAspectRatio",
      "none",
    );
  !svgHasDefs(svgElement, elementId) &&
    svgElement.inlineStyleValue(elementId, "fill") !== "none" &&
    svgElement.setStyleProperty(elementId, "fill", "none");
  svgElement.inlineStyleValue(elementId, "overflow") === "" &&
    svgElement.setStyleProperty(elementId, "overflow", "visible");
}
function scaleSvgLengthList(lengthList: string, scale: number): string {
  return /^[\d.\s,px]+$/.test(lengthList)
    ? lengthList.replace(
        /\d*\.?\d+/g,
        (length: string): string =>
          String(Math.round(parseFloat(length) * scale * 100) / 100),
      )
    : lengthList;
}
function copySvgStrokeProperties(
  model: LayoutModel,
  styleElementId: number,
  sourceElementId: number,
  scaleFactor: number = 1,
  extraStyles: Record<string, string> = {},
  originalStyles: Record<string, string> = {},
  isStrict: boolean = false,
): void {
  let hasDefs = svgHasDefs(model, sourceElementId),
    styleTarget = hasDefs ? styleElementId : sourceElementId,
    strokeScale: number =
      model.attribute(styleElementId, "vector-effect") === "non-scaling-stroke" ||
      extraStyles["vector-effect"] === "non-scaling-stroke"
        ? 1
        : scaleFactor,
    hasStroke =
      model.attribute(styleElementId, "class") == null &&
      model.attribute(styleElementId, "id") == null,
    shouldCopy = !hasDefs || hasStroke;
  if (strokeScale !== 1 && !hasDefs)
    for (let strokeProperty of SvgLayoutStrokeWidthStrokeDasharrayStrokeDashoffsetSet) {
      let inlineValue = model.inlineStyleValue(sourceElementId, strokeProperty);
      inlineValue &&
        model.setStyleProperty(
          sourceElementId,
          strokeProperty,
          scaleSvgLengthList(inlineValue, strokeScale),
        );
      let attributeValue = model.attribute(sourceElementId, strokeProperty);
      attributeValue != null &&
        model.setAttribute(
          sourceElementId,
          strokeProperty,
          scaleSvgLengthList(attributeValue, strokeScale),
        );
    }
  for (let strokeProperty of SvgLayoutStrokeStrokeWidthStrokeLinecapValues) {
    let inlineValue = model.inlineStyleValue(styleElementId, strokeProperty),
      attributeValue = model.attribute(styleElementId, strokeProperty),
      combinedValue = inlineValue || attributeValue || "",
      fallbackValue =
        SvgLayoutStrokeWidthStrokeDasharrayStrokeDashoffsetSet.has(strokeProperty) &&
        strokeScale !== 1,
      sourceValue = combinedValue,
      targetElement = styleTarget,
      detailValue =
        model.inlineStyleValue(sourceElementId, strokeProperty) ||
        model.attribute(sourceElementId, strokeProperty) ||
        "";
    if (
      SvgLayoutStrokeWidthStrokeDasharrayStrokeDashoffsetSet.has(strokeProperty) &&
      inlineValue &&
      !attributeValue &&
      !isStrict
    ) {
      fallbackValue &&
        model.setStyleProperty(
          styleElementId,
          strokeProperty,
          scaleSvgLengthList(inlineValue, strokeScale),
        );
      continue;
    }
    let matchesOriginal = extraStyles[strokeProperty] === originalStyles[strokeProperty],
      shouldPreserve = !hasDefs && (isStrict ? hasStroke : hasStroke && matchesOriginal);
    if (
      !combinedValue &&
      fallbackValue &&
      extraStyles[strokeProperty] &&
      (strokeProperty === "stroke-width" ||
        extraStyles[strokeProperty] !==
          SvgLayoutStrokeStrokeWidthStrokeLinecapConfig[strokeProperty])
    ) {
      if (shouldPreserve && detailValue && matchesOriginal) continue;
      sourceValue = extraStyles[strokeProperty];
      targetElement = shouldPreserve ? sourceElementId : styleElementId;
    } else
      !combinedValue && fallbackValue && hasDefs && detailValue
        ? ((sourceValue = detailValue), (targetElement = styleElementId))
        : !combinedValue &&
          isStrict &&
          shouldCopy &&
          extraStyles[strokeProperty] &&
          extraStyles[strokeProperty] !== originalStyles[strokeProperty] &&
          extraStyles[strokeProperty] !==
            SvgLayoutStrokeStrokeWidthStrokeLinecapConfig[strokeProperty] &&
          (sourceValue = extraStyles[strokeProperty]);
    if (
      !sourceValue ||
      /[;{}<>]/.test(sourceValue) ||
      (hasDefs && combinedValue && !fallbackValue)
    )
      continue;
    let finalValue = fallbackValue
      ? scaleSvgLengthList(sourceValue, strokeScale)
      : sourceValue;
    model.setStyleProperty(targetElement, strokeProperty, finalValue);
    targetElement !== styleElementId
      ? (inlineValue && model.setStyleProperty(styleElementId, strokeProperty, null),
        attributeValue != null && model.setAttribute(styleElementId, strokeProperty, null))
      : attributeValue != null &&
        !inlineValue &&
        model.setAttribute(styleElementId, strokeProperty, null);
  }
  let callback = (elementId: number): boolean =>
    !!model.inlineStyleValue(elementId, "stroke-width") ||
    model.attribute(elementId, "stroke-width") != null;
  strokeScale !== 1 &&
    !extraStyles["stroke-width"] &&
    !callback(styleElementId) &&
    !callback(sourceElementId) &&
    model.setStyleProperty(
      styleTarget,
      "stroke-width",
      String(Math.round(strokeScale * 100) / 100),
    );
}
function setSvgLineEndpoints(
  model: SelectionModel,
  elementId: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): void {
  let elementTag = model.tagName(elementId);
  elementTag === "line"
    ? (model.setAttribute(elementId, "x1", String(x1)),
      model.setAttribute(elementId, "y1", String(y1)),
      model.setAttribute(elementId, "x2", String(x2)),
      model.setAttribute(elementId, "y2", String(y2)))
    : elementTag === "polyline"
      ? model.setAttribute(
          elementId,
          "points",
          `${x1},${y1} ${x2},${y2}`,
        )
      : model.setAttribute(
          elementId,
          "d",
          `M ${x1} ${y1} L ${x2} ${y2}`,
        );
}
function resizeSvgArrow(
  model: LayoutModel,
  elementId: number,
  pathData: string,
  scaleFactor: number = 1,
  extraStyles: Record<string, string> = {},
  detailStyles: Record<string, string> = {},
  resizeOptions: SvgArrowResizeOptions = {},
): { restamped: boolean } | null {
  let arrowElement = model.element(elementId),
    arrowGeometry = arrowElement ? inspectSvgArrow(arrowElement) : null;
  if (!arrowGeometry) return null;
  let shaftTid: number = parseInt(
      arrowGeometry.shaft.getAttribute(DcTplAttribute) ?? "-1",
      10,
    ),
    markerFill: string =
      [
        shaftTid >= 0
          ? model.inlineStyleValue(shaftTid, "stroke") ||
            model.attribute(shaftTid, "stroke")
          : "",
        model.inlineStyleValue(elementId, "stroke") ||
          model.attribute(elementId, "stroke"),
        extraStyles.stroke,
      ].find(
        (paint?: string | null): boolean =>
          normalizeSvgPaint(paint) != null,
      ) ?? "";
  normalizeSvgElementSizing(model, elementId);
  let isLegacyPath = arrowGeometry.tag === "path" && !arrowGeometry.legacy;
  shaftTid >= 0 &&
    copySvgStrokeProperties(
      model,
      shaftTid,
      elementId,
      scaleFactor,
      extraStyles,
      detailStyles,
      !isLegacyPath,
    );
  if (shaftTid >= 0 && isLegacyPath) {
    model.setAttribute(shaftTid, "d", pathData);
    return {
      restamped: false,
    };
  }
  let shaftAttributes: string = [...arrowGeometry.shaft.attributes]
      .filter(
        (attribute: Attr): boolean =>
          attribute.name !== DcTplAttribute &&
          attribute.name !== "style" &&
          !SvgLayoutDX1Y1Set.has(attribute.name),
      )
      .map(
        (attribute: Attr): string =>
          ` ${attribute.name}="${SvgLayoutReplace(attribute.value)}"`,
      )
      .join(""),
    inlineStyle = arrowGeometry.shaft.getAttribute("style") ?? "",
    serializedStyle =
      shaftTid >= 0
        ? model
            .childTids(shaftTid)
            .map(
              (child: number): string => model.subtreeHtml(child) ?? "",
            )
            .join("")
        : "",
    subtreeMarkup = model
      .childTids(elementId)
      .filter((child: number): boolean => child !== shaftTid)
      .map((child: number): string => model.subtreeHtml(child) ?? "")
      .join(""),
    legacyEnds: Record<string, string> = arrowGeometry.legacy
      ? (resizeOptions.heads ?? {
          start: "none",
          end: OpenValue,
        })
      : {
          start: "none",
          end: "none",
        },
    headPositions = ["start", "end"]
      .filter((headPosition: string): boolean => legacyEnds[headPosition] !== "none")
      .map(
        (headPosition: string): { end: string; kind: string; id: string } => ({
          end: headPosition,
          kind: legacyEnds[headPosition],
          id: createArrowHeadId(legacyEnds[headPosition]),
        }),
      );
  model.setInnerHtml(
    elementId,
    (headPositions.length > 0
      ? `<defs>${headPositions.map((source): string => arrowHeadMarkerHtml(source.id, source.kind, source.end, markerFill)).join("")}</defs>`
      : "") +
      subtreeMarkup +
      `<path d="${pathData}"${headPositions.map((headMarker): string => ` marker-${headMarker.end}="url(#${headMarker.id})"`).join("")}${shaftAttributes}${inlineStyle ? ` style="${SvgLayoutReplace(inlineStyle)}"` : ""}>${serializedStyle}</path>`,
  );
  resizeOptions.restamp !== false && model.restamp();
  return {
    restamped: resizeOptions.restamp !== false,
  };
}
export {
  copySvgStrokeProperties,
  normalizeSvgElementSizing,
  resizeSvgArrow,
  scaleSvgLengthList,
  setCaseSensitiveModelAttribute,
  setModelElementRect,
  setSvgLineEndpoints,
  svgHasDefs,
  SvgLayoutAttributes,
  SvgLayoutDX1Y1Set,
  SvgLayoutReplace,
  SvgLayoutStrokeStrokeWidthStrokeLinecapConfig,
  SvgLayoutStrokeStrokeWidthStrokeLinecapValues,
  SvgLayoutStrokeWidthStrokeDasharrayStrokeDashoffsetSet,
};
export function installEditorSvgLayout(): () => void {
  return () => {
    SvgLayoutStrokeStrokeWidthStrokeLinecapConfig = {
      get stroke() { return uiMessage("inspector.layout.none"); },
      "stroke-width": "1px",
      "stroke-linecap": "butt",
      "stroke-linejoin": "miter",
      get "stroke-dasharray"() { return uiMessage("inspector.layout.none"); },
      "stroke-dashoffset": "0px",
      "stroke-opacity": "1",
      "stroke-miterlimit": "4",
    };
  };
}
