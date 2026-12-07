import { uiPropertyLabel } from '@minedesign/contracts/ui-value';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { normalizeCssUnit, parseCssNumber } from "../css/values";

/** 属性行规范；extraSpec 可追加任意展示或拖动配置。 */
export interface PropertySpecification {
  prop: string;
  label: string;
  editor: string;
  section?: string;
  unit?: string;
  options?: string[];
  optionLabels?: Record<string, string>;
  defaultValue?: string;
  hint?: string;
  longTail?: boolean;
  min?: number;
  max?: number;
  step?: number;
  scrub?: number;
  scrubFrom?: number;
  [extra: string]: unknown;
}
var InspectorPropertySchemaBackgroundFontWeightFontStyleConfig: Record<string, string>;
const InspectorPropertySchemaItems = [
  "background-image",
  "background-size",
  "background-position",
  "background-repeat",
  "background-clip",
  "-webkit-background-clip",
  "-webkit-text-fill-color",
];
const InspectorPropertySchemaTextPattern = /^\s*text\s*$/i;
var InspectorPropertySchemaBackdropFilterConfig: Record<string, string>;
const InspectorPropertySchemaHandler = (
  prop: string,
  defaultLabel: string | (() => string),
  section: string,
  extraSpec: Partial<PropertySpecification> = {},
): PropertySpecification => Object.defineProperties({
  prop: prop,
  get label() { return uiPropertyLabel(prop, typeof defaultLabel === "function" ? defaultLabel() : defaultLabel); },
  editor: "number",
  section: section,
  unit: "px",
}, Object.getOwnPropertyDescriptors(extraSpec));
const selectPropertySpec = (
  prop: string,
  defaultLabel: string | (() => string),
  section: string,
  choices: string[],
  extraSpec: Partial<PropertySpecification> = {},
): PropertySpecification => Object.defineProperties({
  prop: prop,
  get label() { return uiPropertyLabel(prop, typeof defaultLabel === "function" ? defaultLabel() : defaultLabel); },
  editor: "select",
  section: section,
  options: choices,
}, Object.getOwnPropertyDescriptors(extraSpec));
var propertySpecifications: PropertySpecification[];
var InspectorPropertySchemaCache: Map<string, PropertySpecification>;
const InspectorPropertySchemaCursorPointerEventsObjectFitValues = [
  "cursor",
  "pointer-events",
  "object-fit",
  "overflow-x",
  "overflow-y",
  "white-space",
  "text-overflow",
  "text-decoration-color",
  "box-sizing",
  "aspect-ratio",
  "grid-template-columns",
  "grid-template-rows",
  "transition",
  "animation",
  "top",
  "right",
  "bottom",
  "left",
];
function hasTextBackgroundClip(getValue: (name: string) => string | undefined): boolean {
  return (
    InspectorPropertySchemaTextPattern.test(getValue("background-clip") ?? "") ||
    InspectorPropertySchemaTextPattern.test(
      getValue("-webkit-background-clip") ?? "",
    )
  );
}
function getPropertySpecification(prop: string): PropertySpecification {
  // 缓存只登记安装后的已知属性；未知属性仍返回 undefined，由调用方的假值判断兜底。
  return InspectorPropertySchemaCache.get(prop.toLowerCase())!;
}
function normalizePropertyNumber(
  prop: string,
  rawValue: string,
): string {
  let trimmedValue = rawValue.trim(),
    parsedNumber = parseCssNumber(trimmedValue);
  return !parsedNumber ||
    prop.startsWith("@") ||
    /^(line-height|opacity|font-weight|z-index|order|flex|flex-grow|flex-shrink)$/.test(
      prop,
    ) ||
    !/(width|height|top|left|right|bottom|gap|radius|size|spacing|margin|padding|inset|indent|basis)/.test(
      prop,
    ) ||
    trimmedValue === "0" ||
    (parsedNumber.unit && normalizeCssUnit(parsedNumber.unit))
    ? trimmedValue
    : `${parsedNumber.value}px`;
}
export {
  getPropertySpecification,
  hasTextBackgroundClip,
  InspectorPropertySchemaBackdropFilterConfig,
  InspectorPropertySchemaBackgroundFontWeightFontStyleConfig,
  InspectorPropertySchemaCache,
  InspectorPropertySchemaCursorPointerEventsObjectFitValues,
  InspectorPropertySchemaHandler,
  selectPropertySpec,
  InspectorPropertySchemaItems,
  propertySpecifications,
  InspectorPropertySchemaTextPattern,
  normalizePropertyNumber,
};
export function installEditorInspectorPropertySchema(): () => void {
  return () => {
    InspectorPropertySchemaBackgroundFontWeightFontStyleConfig = {
      background: "background-color",
      "font-weight": "font-style",
      "font-style": "text-decoration-line",
      "backdrop-filter": "-webkit-backdrop-filter",
    };
    InspectorPropertySchemaBackdropFilterConfig = {
      "backdrop-filter": "-webkit-backdrop-filter",
    };
    propertySpecifications = [
      {
        prop: "font-family",
        get label() { return uiMessage("inspector.propertySchema.font"); },
        editor: "font",
        section: "typography",
        defaultValue: "",
      },
      {
        prop: "font-weight",
        get label() { return uiMessage("inspector.propertySchema.weight"); },
        editor: "fontFace",
        section: "typography",
        defaultValue: "400",
      },
      InspectorPropertySchemaHandler("font-size", "Size", "typography", {
        min: 1,
        max: 400,
        defaultValue: "16px",
      }),
      InspectorPropertySchemaHandler(
        "line-height",
        () => uiMessage("inspector.propertySchema.lineHeight"),
        "typography",
        {
          unit: "",
          step: 0.05,
          scrub: 0.05,
          min: 0,
          get hint() { return uiMessage("inspector.propertySchema.unitlessMultipliesTheFontSize15ForALengthSuchAs24pxUseRightClickEditAsText"); },
          scrubFrom: 1.2,
        },
      ),
      InspectorPropertySchemaHandler(
        "letter-spacing",
        () => uiMessage("inspector.propertySchema.letterSpacing"),
        "typography",
        {
          step: 0.1,
          scrub: 0.1,
          defaultValue: "0px",
          get hint() { return uiMessage("inspector.propertySchema.lengthEmScalesWithTheFontSizePxIsFixedForAnotherUnitUseRightClickEditAsText"); },
        },
      ),
      {
        prop: "color",
        get label() { return uiMessage("inspector.propertySchema.color"); },
        editor: "color",
        section: "typography",
      },
      {
        prop: "font-style",
        get label() { return uiMessage("inspector.propertySchema.emphasis"); },
        editor: "typeStyle",
        section: "typography",
        defaultValue: "normal",
        longTail: true,
      },
      {
        prop: "text-align",
        get label() { return uiMessage("inspector.propertySchema.align"); },
        editor: "flexSeg",
        section: "typography",
        options: ["left", "center", "right", "justify"],
        defaultValue: "left",
      },
      selectPropertySpec(
        "text-transform",
        "Case",
        "typography",
        ["none", "uppercase", "lowercase", "capitalize"],
        {
          defaultValue: "none",
          longTail: true,
        },
      ),
      {
        prop: "display",
        get label() { return uiMessage("inspector.propertySchema.layout"); },
        editor: "select",
        section: "layout",
        options: ["block", "flex", "grid"],
        optionLabels: {
          block: "Block",
          flex: "Stack",
          grid: "Grid",
        },
        defaultValue: "block",
      },
      {
        prop: "flex-direction",
        get label() { return uiMessage("inspector.propertySchema.direction"); },
        editor: "flexSeg",
        section: "layout",
        options: ["row", "column", "row-reverse", "column-reverse"],
        defaultValue: "row",
      },
      selectPropertySpec(
        "flex-wrap",
        "Wrap",
        "layout",
        ["nowrap", "wrap", "wrap-reverse"],
        {
          defaultValue: "nowrap",
        },
      ),
      {
        prop: "justify-content",
        get label() { return uiMessage("inspector.propertySchema.justify"); },
        editor: "flexSeg",
        section: "layout",
        options: [
          "flex-start",
          "center",
          "flex-end",
          "space-between",
          "space-around",
          "space-evenly",
        ],
        optionLabels: {
          "flex-start": "Start",
          center: "Center",
          "flex-end": "End",
          "space-between": "Space between",
          "space-around": "Space around",
          "space-evenly": "Space evenly",
        },
        defaultValue: "flex-start",
      },
      {
        prop: "justify-items",
        get label() { return uiMessage("inspector.propertySchema.justify"); },
        editor: "flexSeg",
        section: "layout",
        options: ["start", "center", "end", "stretch"],
        optionLabels: {
          start: "Start",
          center: "Center",
          end: "End",
          stretch: "Stretch",
        },
        defaultValue: "stretch",
      },
      {
        prop: "align-items",
        get label() { return uiMessage("inspector.propertySchema.align"); },
        editor: "flexSeg",
        section: "layout",
        options: ["flex-start", "center", "flex-end", "stretch", "baseline"],
        optionLabels: {
          stretch: "Stretch",
          "flex-start": "Start",
          center: "Center",
          "flex-end": "End",
          baseline: "Baseline",
        },
        defaultValue: "stretch",
      },
      InspectorPropertySchemaHandler("gap", "Gap", "layout", {
        min: 0,
        defaultValue: "0px",
      }),
      {
        prop: "grid-template-columns",
        get label() { return uiMessage("inspector.propertySchema.columns"); },
        editor: "gridTracks",
        section: "layout",
        min: 1,
        max: 12,
        get hint() { return uiMessage("inspector.propertySchema.trackCountEqualColumnsOrAnyCSSTrackList160px1fr"); },
      },
      {
        prop: "grid-template-rows",
        get label() { return uiMessage("inspector.propertySchema.rows"); },
        editor: "gridTracks",
        section: "layout",
        min: 1,
        max: 12,
        get hint() { return uiMessage("inspector.propertySchema.trackCountEqualRowsUnsetLetsRowsSizeToContent"); },
      },
      selectPropertySpec(
        "position",
        "",
        "position",
        ["static", "relative", "absolute", "fixed", "sticky"],
        {
          defaultValue: "static",
        },
      ),
      InspectorPropertySchemaHandler("top", "Top", "position", {
        defaultValue: "auto",
      }),
      InspectorPropertySchemaHandler("left", "Left", "position", {
        defaultValue: "auto",
      }),
      InspectorPropertySchemaHandler("bottom", "Bottom", "position", {
        defaultValue: "auto",
        longTail: true,
      }),
      InspectorPropertySchemaHandler("right", "Right", "position", {
        defaultValue: "auto",
        longTail: true,
      }),
      InspectorPropertySchemaHandler("z-index", "Z-index", "advanced", {
        unit: "",
        step: 1,
        defaultValue: "auto",
      }),
      InspectorPropertySchemaHandler("padding-top", "Top", "padding", {
        min: 0,
        defaultValue: "0px",
      }),
      InspectorPropertySchemaHandler("padding-right", "Right", "padding", {
        min: 0,
        defaultValue: "0px",
      }),
      InspectorPropertySchemaHandler("padding-bottom", "Bottom", "padding", {
        min: 0,
        defaultValue: "0px",
      }),
      InspectorPropertySchemaHandler("padding-left", "Left", "padding", {
        min: 0,
        defaultValue: "0px",
      }),
      InspectorPropertySchemaHandler("margin-top", "Top", "margin", {
        defaultValue: "0px",
      }),
      InspectorPropertySchemaHandler("margin-right", "Right", "margin", {
        defaultValue: "0px",
      }),
      InspectorPropertySchemaHandler("margin-bottom", "Bottom", "margin", {
        defaultValue: "0px",
      }),
      InspectorPropertySchemaHandler("margin-left", "Left", "margin", {
        defaultValue: "0px",
      }),
      {
        prop: "width",
        get label() { return uiMessage("inspector.propertySchema.width"); },
        editor: "size",
        section: "sizing",
      },
      {
        prop: "height",
        get label() { return uiMessage("inspector.propertySchema.height"); },
        editor: "size",
        section: "sizing",
      },
      InspectorPropertySchemaHandler("min-width", () => uiMessage("inspector.propertySchema.minWidth"), "sizing", {
        min: 0,
        longTail: true,
      }),
      InspectorPropertySchemaHandler("max-width", () => uiMessage("inspector.propertySchema.maxWidth"), "sizing", {
        min: 0,
        longTail: true,
      }),
      InspectorPropertySchemaHandler("min-height", () => uiMessage("inspector.propertySchema.minHeight"), "sizing", {
        min: 0,
        longTail: true,
      }),
      InspectorPropertySchemaHandler("max-height", () => uiMessage("inspector.propertySchema.maxHeight"), "sizing", {
        min: 0,
        longTail: true,
      }),
      InspectorPropertySchemaHandler("flex-grow", "Grow", "sizing", {
        unit: "",
        min: 0,
        step: 1,
        defaultValue: "0",
      }),
      {
        prop: "align-self",
        get label() { return uiMessage("inspector.propertySchema.alignSelf"); },
        editor: "flexSeg",
        section: "sizing",
        options: ["auto", "flex-start", "center", "flex-end", "stretch"],
        optionLabels: {
          auto: "Auto",
          "flex-start": "Start",
          center: "Center",
          "flex-end": "End",
          stretch: "Stretch",
        },
        defaultValue: "auto",
      },
      {
        prop: "grid-column",
        get label() { return uiMessage("inspector.propertySchema.columnSpan"); },
        editor: "gridSpan",
        section: "sizing",
        min: 1,
        max: 12,
        defaultValue: "auto",
      },
      {
        prop: "grid-row",
        get label() { return uiMessage("inspector.propertySchema.rowSpan"); },
        editor: "gridSpan",
        section: "sizing",
        min: 1,
        max: 12,
        defaultValue: "auto",
      },
      {
        prop: "justify-self",
        get label() { return uiMessage("inspector.propertySchema.justifySelf"); },
        editor: "flexSeg",
        section: "sizing",
        options: ["auto", "start", "center", "end", "stretch"],
        optionLabels: {
          auto: "Auto",
          start: "Start",
          center: "Center",
          end: "End",
          stretch: "Stretch",
        },
        defaultValue: "auto",
      },
      {
        prop: "background",
        get label() { return uiMessage("inspector.propertySchema.fill"); },
        editor: "fill",
        section: "appearance",
      },
      InspectorPropertySchemaHandler("opacity", "Opacity", "appearance", {
        unit: "",
        min: 0,
        max: 1,
        step: 0.01,
        scrub: 0.01,
        defaultValue: "1",
      }),
      InspectorPropertySchemaHandler("border-radius", "Radius", "appearance", {
        min: 0,
        defaultValue: "0px",
      }),
      InspectorPropertySchemaHandler(
        "border-top-left-radius",
        () => uiMessage("inspector.propertySchema.radiusTopLeft"),
        "radius",
        {
          min: 0,
          defaultValue: "0px",
        },
      ),
      InspectorPropertySchemaHandler(
        "border-top-right-radius",
        () => uiMessage("inspector.propertySchema.radiusTopRight"),
        "radius",
        {
          min: 0,
          defaultValue: "0px",
        },
      ),
      InspectorPropertySchemaHandler(
        "border-bottom-right-radius",
        () => uiMessage("inspector.propertySchema.radiusBottomRight"),
        "radius",
        {
          min: 0,
          defaultValue: "0px",
        },
      ),
      InspectorPropertySchemaHandler(
        "border-bottom-left-radius",
        () => uiMessage("inspector.propertySchema.radiusBottomLeft"),
        "radius",
        {
          min: 0,
          defaultValue: "0px",
        },
      ),
      InspectorPropertySchemaHandler("border-width", () => uiMessage("inspector.propertySchema.borderWidth"), "border", {
        min: 0,
        defaultValue: "0px",
      }),
      InspectorPropertySchemaHandler(
        "border-top-width",
        () => uiMessage("inspector.propertySchema.borderWidthTop"),
        "borderSides",
        {
          min: 0,
          defaultValue: "0px",
        },
      ),
      InspectorPropertySchemaHandler(
        "border-right-width",
        () => uiMessage("inspector.propertySchema.borderWidthRight"),
        "borderSides",
        {
          min: 0,
          defaultValue: "0px",
        },
      ),
      InspectorPropertySchemaHandler(
        "border-bottom-width",
        () => uiMessage("inspector.propertySchema.borderWidthBottom"),
        "borderSides",
        {
          min: 0,
          defaultValue: "0px",
        },
      ),
      InspectorPropertySchemaHandler(
        "border-left-width",
        () => uiMessage("inspector.propertySchema.borderWidthLeft"),
        "borderSides",
        {
          min: 0,
          defaultValue: "0px",
        },
      ),
      selectPropertySpec(
        "border-style",
        () => uiMessage("inspector.propertySchema.borderStyle"),
        "border",
        ["none", "solid", "dashed", "dotted", "double"],
        {
          defaultValue: "none",
        },
      ),
      {
        prop: "border-color",
        get label() { return uiMessage("inspector.propertySchema.borderColor"); },
        editor: "color",
        section: "border",
      },
      selectPropertySpec(
        "overflow",
        "Overflow",
        "advanced",
        ["visible", "hidden", "auto", "scroll"],
        {
          defaultValue: "visible",
        },
      ),
      {
        prop: "box-shadow",
        get label() { return uiMessage("inspector.propertySchema.shadow"); },
        editor: "shadow",
        section: "effects",
        defaultValue: "none",
        longTail: true,
      },
      {
        prop: "text-shadow",
        get label() { return uiMessage("inspector.propertySchema.textShadow"); },
        editor: "shadow",
        section: "effects",
        defaultValue: "none",
        longTail: true,
      },
      {
        prop: "filter",
        get label() { return uiMessage("inspector.propertySchema.filter"); },
        editor: "string",
        section: "effects",
        longTail: true,
      },
      {
        prop: "backdrop-filter",
        get label() { return uiMessage("inspector.propertySchema.backdropFilter"); },
        editor: "string",
        section: "effects",
        longTail: true,
      },
      {
        prop: "transform",
        get label() { return uiMessage("inspector.propertySchema.transform"); },
        editor: "transform",
        section: "effects",
        longTail: true,
      },
    ];
    InspectorPropertySchemaCache = new Map(
      propertySpecifications.map(
        (spec: PropertySpecification): [string, PropertySpecification] => [spec.prop, spec],
      ),
    );
  };
}
