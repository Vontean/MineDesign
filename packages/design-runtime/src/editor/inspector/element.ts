import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { parseStyleDeclarations } from "../css/declarations";
import { expandCssDeclarations } from "../css/shorthand";
import { classifyStyleValue, replaceCssVariables } from "../css/values";
import { getPropertySpecification, hasTextBackgroundClip, InspectorPropertySchemaBackgroundFontWeightFontStyleConfig, InspectorPropertySchemaCursorPointerEventsObjectFitValues, InspectorPropertySchemaItems, propertySpecifications as propertySpecs } from "./property-schema";
import type { PropertySpecification } from "./property-schema";
import { orderInspectorSections, resolveInspectorInheritedValues } from "./selection";
import { cssPropertyToComputedKey, formatPropertyKey, hasVisiblePaint, InspectorStyleMetadataBackgroundColorPattern, InspectorStyleMetadataDataDcTplStyleSet, InspectorStyleMetadataInputTextareaButtonSet, InspectorStyleMetadataLabel, InspectorStyleMetadataLineHeightTextAlignSet, InspectorStyleMetadataStrokeStrokeWidthFillValues, InspectorStyleMetadataSubscribers, intrinsicContentTags as nonContainerTags, InspectorStyleMetadataTextTspanTextpathSet, isTransparentColor, svgShapeTags } from "./style-metadata";
import { arrowHeadPropertyRows } from "../svg/arrow-properties";
import { firstFontFamily } from "../typography/font-family";
import { getAvailableFontVariants, resolveFontVariants } from "../typography/font-variants";
import { sanitizeCssBackground } from "../../platform/css-sanitization";
import type { AppearanceEdit, AppearanceRow } from "../properties/appearance-section";

/** 属性面板读取的一条样式声明。 */
interface ElementStyleDeclaration {
  prop: string;
  value: string;
}
/** 解析 CSS 变量后的值。 */
interface ResolvedCssValue {
  value: string | null | undefined;
  varSource?: string;
}
/** 文字填充状态。 */
export interface ElementInspectorTextFill {
  clipped?: boolean;
  inlineClip?: boolean;
  transparentInk?: string;
  layer?: string | null;
  computedLayer?: string;
}
/** 属性面板的一行；spec 保留属性规范形状。 */
export interface ElementInspectorRow extends AppearanceRow {
  spec?: PropertySpecification;
  varSource?: string;
  companionVarSource?: string;
  companionFallback?: string | null;
  noHug?: boolean;
  varPartial?: boolean;
  companionVarPartial?: boolean;
  stale?: boolean;
  faces?: unknown;
  flexDirection?: string;
  textFill?: ElementInspectorTextFill;
  alsoCommitOnClear?: AppearanceEdit[];
}
/** 属性面板的一个分区。 */
export interface ElementInspectorSection {
  id: string;
  title: string;
  rows: ElementInspectorRow[];
  mode?: "grid" | "flex" | "block";
  shadowTarget?: "text" | "shape";
  dropShadowReason?: string;
}
/** getElementInspector 读取的元素信息。 */
export interface ElementInspectorInput {
  tag: string;
  authoredStyle?: string;
  computed: Record<string, string | undefined>;
  varValues?: Record<string, string | undefined>;
  attrs: Record<string, string | undefined>;
  disabled?: boolean;
  text?: string | null;
  canvasEditable?: boolean;
  textual?: boolean;
  parentDisplay?: string;
  hiddenSizingAxis?: string | null;
  textLeaf?: boolean;
  rendered?: boolean;
  classSources?: Record<string, string>;
  fontFaces?: unknown[] | null;
  heads?: {
    start?: string;
    end?: string;
    width?: number | null;
  } | null;
}
/** getElementInspector 的可选项。 */
export interface ElementInspectorOptions {
  cssPaint?: ReadonlySet<string>;
  forMulti?: boolean;
}
/** getElementInspector 的结果。 */
export interface ElementInspectorResult {
  sections: ElementInspectorSection[];
  advanced: ElementInspectorRow[];
}

function getElementInspector(
  element: ElementInspectorInput,
  inspectorOptions: ElementInspectorOptions = {},
): ElementInspectorResult {
  let declarations: ElementStyleDeclaration[] = expandCssDeclarations(
      parseStyleDeclarations(element.authoredStyle),
    ),
    authoredValues: Map<string, string> = new Map();
  for (let declaration of declarations)
    authoredValues.set(declaration.prop, declaration.value);
  let computedValue = (propName: string): string =>
      element.computed[cssPropertyToComputedKey(propName)] ?? "",
    resolveCssVariables = (rawValue?: string | null): ResolvedCssValue => {
      if (!rawValue || !rawValue.includes("var("))
        return {
          value: rawValue,
        };
      let resolvedValue: string | null = replaceCssVariables(
        rawValue,
        // 运行时保证：变量表里的值都是已解析的字符串。
        (element.varValues ?? {}) as Record<string, string>,
      );
      return resolvedValue != null && resolvedValue !== rawValue
        ? {
            value: resolvedValue,
            varSource: rawValue,
          }
        : {
            value: rawValue,
          };
    },
    buildPropertyRow = (propName: string): ElementInspectorRow => {
      let propertySpec = getPropertySpecification(propName);
      return {
        prop: propName,
        label: propertySpec?.label ?? propName,
        spec: propertySpec,
        ...resolveCssVariables(authoredValues.get(propName) ?? null),
        fallback: computedValue(propName) || propertySpec?.defaultValue || "",
        disabled: element.disabled,
      };
    },
    sections: ElementInspectorSection[] = [],
    objectFitRow: ElementInspectorRow = {
      prop: "object-fit",
      get label() { return uiMessage("inspector.element.fit"); },
      spec: {
        prop: "object-fit",
        get label() { return uiMessage("inspector.element.fit"); },
        editor: "select",
        section: "advanced",
        options: ["fill", "contain", "cover", "none", "scale-down"],
      },
      value: authoredValues.get("object-fit") ?? null,
      fallback: computedValue("object-fit"),
      disabled: element.disabled,
    };
  element.tag === "img" &&
    sections.push({
      id: "image",
      get title() { return uiMessage("inspector.element.image"); },
      rows: [
        {
          prop: "@src",
          get label() { return uiMessage("inspector.element.source"); },
          spec: {
            prop: "@src",
            get label() { return uiMessage("inspector.element.source"); },
            editor: "image",
            section: "advanced",
          },
          value: element.attrs.src ?? null,
          disabled: element.disabled,
        },
        objectFitRow,
      ],
    });
  let buildAttributeRow = (
      attrName: string,
      label: string,
      editor: string,
      attrConfig?: { options?: string[]; placeholder?: string },
    ): ElementInspectorRow => ({
      prop: `@${attrName}`,
      label: label,
      spec: {
        prop: `@${attrName}`,
        label: label,
        editor: editor,
        section: "advanced",
        ...(attrConfig?.options
          ? {
              options: attrConfig.options,
            }
          : {}),
      },
      value: element.attrs[attrName] ?? null,
      hint: attrConfig?.placeholder,
      disabled: element.disabled,
    }),
    opensInNewTab = false;
  if (element.tag === "a") {
    let isDynamicValue = (rawValue: unknown): boolean => {
        let kind: string = classifyStyleValue(rawValue).kind;
        return kind === "template" || kind === "var";
      },
      target = element.attrs.target,
      canEditTarget = !isDynamicValue(target),
      rel = element.attrs.rel,
      canEditRel = !isDynamicValue(rel),
      securityRelTokens = ["noopener", "noreferrer"],
      relTokens: string[] = (rel ?? "").trim().split(/\s+/).filter(Boolean),
      lowerRelTokens: string[] = relTokens.map(
        (token: string): string => token.toLowerCase(),
      ),
      relWithSecurity = [
        ...relTokens,
        ...securityRelTokens.filter(
          (token: string) => !lowerRelTokens.includes(token),
        ),
      ].join(" "),
      relWithoutSecurity: string[] = relTokens.filter(
        (token: string) => !securityRelTokens.includes(token.toLowerCase()),
      ),
      linkRows: ElementInspectorRow[] = [
        buildAttributeRow("href", "Destination", "string", {
          placeholder: "https://\u2026",
        }),
      ];
    canEditTarget &&
      ((opensInNewTab = target == null || target.trim().toLowerCase() === "_blank"),
      linkRows.push({
        prop: "@target",
        get label() { return uiMessage("inspector.element.openInNewTab"); },
        spec: {
          prop: "@target",
          get label() { return uiMessage("inspector.element.openInNewTab"); },
          editor: "bool",
          section: "advanced",
          boolOnValue: "_blank",
        },
        value: target ?? null,
        disabled: element.disabled,
        ...(canEditRel
          ? {
              alsoCommit: [
                {
                  prop: "@rel",
                  value: relWithSecurity,
                },
              ],
              alsoCommitOnClear: [
                {
                  prop: "@rel",
                  value: relWithoutSecurity.length ? relWithoutSecurity.join(" ") : null,
                },
              ],
            }
          : {}),
      }));
    sections.push({
      id: "link",
      get title() { return uiMessage("inspector.element.link"); },
      rows: linkRows,
    });
  }
  (element.tag === "video" || element.tag === "iframe") &&
    sections.push({
      id: "media",
      get title() { return element.tag === "video" ? (uiMessage("inspector.element.video")) : ("Embed"); },
      rows: [
        buildAttributeRow("src", "Source", "string", {
          placeholder: "https://\u2026",
        }),
        ...(element.tag === "video" ? [objectFitRow] : []),
      ],
    });
  if (element.tag === "ul" || element.tag === "ol") {
    let isOrderedList = element.tag === "ol";
    sections.push({
      id: "list",
      get title() { return uiMessage("inspector.element.list"); },
      rows: [
        {
          prop: "list-style-type",
          get label() { return uiMessage("inspector.element.style"); },
          spec: {
            prop: "list-style-type",
            get label() { return uiMessage("inspector.element.style"); },
            editor: "select",
            section: "advanced",
            options: isOrderedList
              ? [
                  "decimal",
                  "lower-alpha",
                  "lower-roman",
                  "upper-alpha",
                  "none",
                ]
              : ["disc", "circle", "square", "none"],
            optionLabels: isOrderedList
              ? {
                  decimal: "1",
                  "lower-alpha": "a",
                  "lower-roman": "i",
                  "upper-alpha": "A",
                  none: "\u2013",
                }
              : {
                  disc: "\u2022",
                  circle: "\u25CB",
                  square: "\u25AA",
                  none: "\u2013",
                },
          },
          ...resolveCssVariables(authoredValues.get("list-style-type") ?? null),
          fallback: computedValue("list-style-type"),
          disabled: element.disabled,
        },
      ],
    });
  }
  if (element.tag === "hr") {
    let buildBorderRow = (
      propName: string,
      label: string,
      editor: string,
      extraSpec: Record<string, unknown> = {},
    ): ElementInspectorRow => ({
      prop: propName,
      label: label,
      spec: {
        prop: propName,
        label: label,
        editor: editor,
        section: "border",
        ...extraSpec,
      },
      ...resolveCssVariables(authoredValues.get(propName) ?? null),
      fallback: computedValue(propName),
      disabled: element.disabled,
    });
    sections.push({
      id: "divider",
      get title() { return uiMessage("inspector.element.divider"); },
      rows: [
        buildBorderRow("border-top-width", "Thickness", "number", {
          unit: "px",
          min: 0,
        }),
        buildBorderRow("border-top-color", "Color", "color"),
        buildBorderRow("border-top-style", "Style", "select", {
          options: ["solid", "dashed", "dotted", "double"],
        }),
      ],
    });
  }
  let containerTags: Set<string> = new Set([
      "ul",
      "ol",
      "dl",
      "table",
      "thead",
      "tbody",
      "tfoot",
      "tr",
    ]),
    hasEditableText: boolean =
      element.text != null &&
      !containerTags.has(element.tag) &&
      element.tag !== "textarea",
    contentRow: ElementInspectorRow | null =
      hasEditableText && element.canvasEditable === false
        ? {
            prop: "__text",
            get label() { return uiMessage("inspector.element.content"); },
            value: element.text,
            disabled: element.disabled,
          }
        : null,
    isSvgShape: boolean = svgShapeTags.has(element.tag),
    isUnfilledSvg: boolean =
      (element.tag === "svg" &&
        (authoredValues.get("fill") ?? computedValue("fill")) === "none") ||
      (isSvgShape &&
        (element.attrs.fill ?? element.computed.fill ?? "").toLowerCase() ===
          "none"),
    isSvgText: boolean = InspectorStyleMetadataTextTspanTextpathSet.has(
      element.tag,
    ),
    isSvgPaintTarget: boolean = isUnfilledSvg || isSvgShape || isSvgText,
    svgPaintProp = (propName: string): string =>
      inspectorOptions.cssPaint?.has(propName)
        ? propName
        : formatPropertyKey(
            propName,
            (attrName: string): string | undefined => authoredValues.get(attrName),
          );
  if (element.tag === "svg") {
    let buildStrokeRow = (
      propName: string,
      label: string,
      editor: string,
    ): ElementInspectorRow => ({
      prop: propName,
      label: label,
      spec: {
        prop: propName,
        label: label,
        editor: editor,
        section: "stroke",
        ...(editor === "number"
          ? {
              unit: "px",
              min: 0,
            }
          : {}),
      },
      ...resolveCssVariables(authoredValues.get(propName) ?? null),
      fallback: computedValue(propName),
      disabled: element.disabled,
    });
    sections.push({
      id: "svgPaint",
      get title() { return isUnfilledSvg ? (uiMessage("inspector.element.stroke")) : (uiMessage("inspector.element.fillStroke")); },
      rows: [
        ...(isUnfilledSvg ? [] : [buildStrokeRow("fill", "Fill", "color")]),
        buildStrokeRow("stroke", isUnfilledSvg ? "Color" : "Stroke", "color"),
        buildStrokeRow("stroke-width", "Thickness", "number"),
        ...arrowHeadPropertyRows(element),
      ],
    });
  }
  let isFormControl =
      InspectorStyleMetadataInputTextareaButtonSet.has(element.tag),
    inputType: string = (element.attrs.type ?? "text").toLowerCase(),
    isCheckable =
      element.tag === "input" && (inputType === "checkbox" || inputType === "radio"),
    isTextLikeInput =
      element.tag === "input" &&
      [
        "text",
        "search",
        "email",
        "password",
        "number",
        "tel",
        "url",
        "date",
        "time",
        "datetime-local",
        "month",
        "week",
      ].includes(inputType),
    handledAttrs: Set<string> = new Set();
  if (isFormControl) {
    let buildControlRow = (
        attrName: string,
        label: string,
        editor: string,
        choices?: string[] | undefined,
      ): ElementInspectorRow => (
        handledAttrs.add(attrName),
        {
          prop: `@${attrName}`,
          label: label,
          spec: {
            prop: `@${attrName}`,
            label: label,
            editor: editor,
            section: "advanced",
            ...(choices
              ? {
                  options: choices,
                }
              : {}),
          },
          value: element.attrs[attrName] ?? null,
          disabled: element.disabled,
        }
      ),
      controlRows: ElementInspectorRow[] = [];
    ((element.tag === "input" && !isCheckable) || element.tag === "textarea") &&
      controlRows.push(buildControlRow("placeholder", "Placeholder", "string"));
    element.tag === "input" &&
      classifyStyleValue(element.attrs.type ?? "").kind ===
        "literal" &&
      handledAttrs.add("type");
    if (isCheckable) {
      let checked = element.attrs.checked,
        isCheckedLiteral: boolean =
          checked == null ||
          checked === "" ||
          classifyStyleValue(checked).kind === "literal";
      isCheckedLiteral && handledAttrs.add("checked");
      isCheckedLiteral &&
        controlRows.push({
          prop: "@checked",
          get label() { return uiMessage("inspector.element.checked"); },
          spec: {
            prop: "@checked",
            get label() { return uiMessage("inspector.element.checked"); },
            editor: "bool",
            section: "advanced",
            boolOnValue: "checked",
          },
          value: "checked" in element.attrs ? "checked" : null,
          disabled: element.disabled,
        });
    } else
      element.tag === "input" &&
        controlRows.push(buildControlRow("value", uiMessage("inspector.element.prefilledText"), "string"));
    element.tag === "textarea" &&
      controlRows.push({
        prop: "__text",
        get label() { return uiMessage("inspector.element.prefilledText"); },
        value: element.text,
        disabled: element.disabled,
      });
    element.tag === "button" &&
      controlRows.push(
        buildControlRow("type", "Type", "select", ["button", "submit", "reset"]),
      );
    controlRows.length &&
      sections.push({
        id: "control",
        get title() { return uiMessage("inspector.element.control"); },
        rows: controlRows,
      });
  }
  let strokeRows: ElementInspectorRow[] = [];
  if (svgShapeTags.has(element.tag)) {
    let buildShapeStrokeRow = (
        propName: string,
        label: string,
        editor: string,
        choices?: string[],
      ): ElementInspectorRow => {
        let resolvedProp: string = svgPaintProp(propName);
        return {
          prop: resolvedProp,
          label: label,
          spec: {
            prop: resolvedProp,
            label: label,
            editor: editor,
            section: "stroke",
            ...(editor === "number"
              ? {
                  unit: "",
                  min: 0,
                  step: 0.5,
                  scrub: 0.5,
                }
              : {}),
            ...(choices
              ? {
                  options: choices,
                }
              : {}),
          },
          ...(resolvedProp === propName
            ? resolveCssVariables(authoredValues.get(propName) ?? element.attrs[propName] ?? null)
            : {
                value: element.attrs[propName] ?? null,
              }),
          ...(inspectorOptions.cssPaint?.has(propName)
            ? {
                alsoCommitOnClear: [
                  {
                    prop: `@${propName}`,
                    value: null,
                  },
                ],
              }
            : {}),
          fallback: computedValue(propName),
          disabled: element.disabled,
        };
      },
      fillValueRaw: string | null | undefined = resolveCssVariables(authoredValues.get("fill") ?? null).value,
      fillValue: string | undefined = fillValueRaw?.includes("var(")
        ? element.computed.fill
        : (fillValueRaw ?? element.attrs.fill ?? element.computed.fill),
      hasVisibleFill: boolean = !/^none\b/i.test((fillValue ?? "").trim());
    strokeRows = [
      buildShapeStrokeRow("stroke", hasVisibleFill ? "Stroke" : "Color", "color"),
      buildShapeStrokeRow("stroke-width", "Thickness", "number"),
      ...arrowHeadPropertyRows(element),
      ...(hasVisibleFill ? [buildShapeStrokeRow("fill", "Fill", "color")] : []),
      buildShapeStrokeRow("stroke-linecap", "Cap", "select", [
        "butt",
        "round",
        "square",
      ]),
    ];
    sections.push({
      id: "stroke",
      get title() { return hasVisibleFill ? (uiMessage("inspector.element.fillStroke")) : (uiMessage("inspector.element.stroke")); },
      rows: strokeRows,
    });
  }
  let position: string = (
      authoredValues.get("position") ||
      element.computed.position ||
      "static"
    ).toLowerCase(),
    display: string = (
      authoredValues.get("display") ||
      element.computed.display ||
      ""
    ).toLowerCase(),
    isFlex: boolean = display.includes("flex"),
    isGrid: boolean = display.includes("grid"),
    valueOnlyProps: Set<string> = new Set([
      "background",
      "border-radius",
      "border-top-left-radius",
      "border-top-right-radius",
      "border-bottom-right-radius",
      "border-bottom-left-radius",
      "overflow",
      "text-shadow",
      "flex-grow",
      "align-self",
      "position",
      "min-width",
      "max-width",
      "min-height",
      "max-height",
    ]),
    hasInlineTextClip: boolean = hasTextBackgroundClip(
      (propName: string): string | undefined => authoredValues.get(propName),
    ),
    isTextClipped: boolean =
      !isSvgText &&
      (hasInlineTextClip ||
        hasTextBackgroundClip(
          (propName: string): string | undefined =>
            propName === "background-clip"
              ? element.computed.backgroundClip
              : element.computed.webkitBackgroundClip,
        )),
    inlineColor: string = (authoredValues.get("color") ?? "").trim().toLowerCase(),
    backgroundImage = isTextClipped
      ? sanitizeCssBackground(
          element.computed.backgroundImage ?? "",
        )
      : "transparent",
    gradientLayer =
      /^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i.test(backgroundImage)
        ? backgroundImage
        : undefined,
    textFillState: Record<string, unknown> = {
      clipped: isTextClipped,
      inlineClip: hasInlineTextClip,
      layer: resolveCssVariables(
        authoredValues.get("background-image") ?? authoredValues.get("background") ?? null,
      ).value,
      ...(gradientLayer !== undefined
        ? {
            computedLayer: gradientLayer,
          }
        : {}),
      size: authoredValues.get("background-size") ?? null,
      ...(isTransparentColor(inlineColor)
        ? {
            transparentInk: "inline",
          }
        : isTransparentColor(
              (element.computed.color ?? "").trim().toLowerCase(),
            )
          ? {
              transparentInk: "computed",
            }
          : {}),
    },
    buildInspectorRow = (propertySpec: PropertySpecification): ElementInspectorRow => {
      let row: ElementInspectorRow = buildPropertyRow(propertySpec.prop);
      propertySpec.prop === "color" &&
        (isTextClipped ||
          (element.textual ??
            InspectorStyleMetadataSubscribers.has(element.tag))) &&
        (row.textFill = textFillState);
      propertySpec.prop === "text-shadow" &&
        isTextClipped &&
        !row.value &&
        ((row.disabled = true),
        (row.whyDisabled = InspectorStyleMetadataLabel));
      propertySpec.prop === "width" && isTextLikeInput && (row.noHug = true);
      if (propertySpec.prop === "backdrop-filter" && !row.value) {
        let webkitBackdropFilter = resolveCssVariables(
          authoredValues.get("-webkit-backdrop-filter") ?? null,
        );
        webkitBackdropFilter.value && Object.assign(row, webkitBackdropFilter);
      }
      if (propertySpec.prop === "background") {
        let backgroundColorValue = resolveCssVariables(
          authoredValues.get("background-color") ?? null,
        );
        row.companionValue = backgroundColorValue.value;
        backgroundColorValue.varSource !== undefined &&
          (row.companionVarSource = backgroundColorValue.varSource);
        row.fallback = element.computed.backgroundColor ?? "";
        isTextClipped &&
          ((row.disabled = true),
          (row.whyDisabled =
            uiMessage("inspector.element.thisBackgroundFillsTheText")));
      }
      propertySpec.prop === "font-style" &&
        ((row.companionValue = resolveCssVariables(
          authoredValues.get("text-decoration-line") ?? null,
        ).value),
        (row.companionFallback =
          element.computed.textDecorationLine ?? ""));
      if (propertySpec.prop === "font-weight") {
        row.companionValue = resolveCssVariables(
          authoredValues.get("font-style") ?? null,
        ).value;
        row.companionFallback = element.computed.fontStyle ?? "";
        let fontFamilyValue: string =
            resolveCssVariables(authoredValues.get("font-family") ?? null).value ?? "",
          literalFontFamily: string =
            classifyStyleValue(fontFamilyValue).kind === "literal" &&
            !/^(?:inherit|initial|unset|revert|revert-layer)\b/i.test(
              fontFamilyValue.trim(),
            )
              ? fontFamilyValue
              : "",
          primaryFontFamily = firstFontFamily(
            literalFontFamily || element.computed.fontFamily || "",
          );
        row.faces = resolveFontVariants(
          primaryFontFamily,
          getAvailableFontVariants(
            element.fontFaces ?? [],
            primaryFontFamily,
          ),
        );
      }
      (propertySpec.prop === "justify-content" || propertySpec.prop === "align-items") &&
        (row.flexDirection =
          authoredValues.get("flex-direction") ||
          element.computed.flexDirection ||
          "row");
      position === "static" &&
        ["top", "left", "bottom", "right"].includes(propertySpec.prop) &&
        (row.alsoCommit = [
          {
            prop: "position",
            value: "relative",
          },
        ]);
      element.tag === "select" &&
        (authoredValues.get("appearance") ?? "").trim() === "" &&
        (authoredValues.get("-webkit-appearance") ?? "").trim() === "" &&
        (propertySpec.prop === "background" ||
          propertySpec.section === "border" ||
          propertySpec.section === "borderSides") &&
        (row.alsoCommit = [
          {
            prop: "appearance",
            value: "base-select",
          },
        ]);
      return row;
    },
    rowsForSection = (sectionName?: string): ElementInspectorRow[] =>
      propertySpecs.filter(
        (propertySpec: PropertySpecification): boolean => propertySpec.section === sectionName,
      ).map(buildInspectorRow),
    hasValue = (row?: ElementInspectorRow | null): boolean =>
      !!row && row.value != null && row.value !== "",
    staleRows: ElementInspectorRow[] = [],
    addStaleRow = (row?: ElementInspectorRow): void => {
      // 调用方只传入已存在的行。
      let companionProp: string | undefined = Object.hasOwn(
          InspectorPropertySchemaBackgroundFontWeightFontStyleConfig,
          // 调用方只传入已存在的行。
          row!.prop,
        )
          ? InspectorPropertySchemaBackgroundFontWeightFontStyleConfig[
              // 同一行，键必存在。
              row!.prop
            ]
          : undefined,
        hasOrphanCompanionValue =
          // 同一行的 companionValue 可安全读取。
          row!.companionValue != null &&
          row!.companionValue !== "" &&
          !(companionProp && getPropertySpecification(companionProp));
      (hasValue(row) || hasOrphanCompanionValue) &&
        staleRows.push({
          // 已确认 row 存在。
          ...row!,
          stale: true,
        });
    },
    isPlainTextTag: boolean =
      !(sections.length > 0) &&
      InspectorStyleMetadataSubscribers.has(element.tag),
    inlineDisplay: string = (authoredValues.get("display") ?? "").trim().toLowerCase(),
    showsLayoutControls: boolean =
      !nonContainerTags.has(element.tag) &&
      (!isPlainTextTag ||
        isFlex ||
        isGrid ||
        inlineDisplay === "block" ||
        inlineDisplay === "flex" ||
        inlineDisplay === "grid"),
    isTextual: boolean =
      element.textual ??
      InspectorStyleMetadataSubscribers.has(element.tag),
    typographyRows: ElementInspectorRow[] = isSvgText
      ? ((rows: ElementInspectorRow[]): ElementInspectorRow[] =>
          rows.flatMap((row: ElementInspectorRow): ElementInspectorRow[] => {
            if (
              row.prop !== "color" &&
              !InspectorStyleMetadataLineHeightTextAlignSet.has(
                row.prop,
              )
            )
              return [row];
            let rowWithoutTextFill: ElementInspectorRow = {
              ...row,
            };
            delete rowWithoutTextFill.textFill;
            addStaleRow(rowWithoutTextFill);
            return row.prop !== "color"
              ? []
              : [
                  {
                    prop: "fill",
                    get label() { return uiMessage("inspector.element.color"); },
                    spec: {
                      prop: "fill",
                      get label() { return uiMessage("inspector.element.color"); },
                      editor: "color",
                      section: "typography",
                    },
                    ...resolveCssVariables(authoredValues.get("fill") ?? null),
                    fallback: computedValue("fill"),
                    disabled: element.disabled,
                  },
                ];
          }))(rowsForSection("typography"))
      : isSvgPaintTarget || isCheckable
        ? []
        : rowsForSection("typography");
  if (
    (!isSvgPaintTarget || isSvgText) &&
    !isCheckable &&
    (isPlainTextTag ||
      isSvgText ||
      isTextual ||
      hasEditableText ||
      (isFormControl && element.tag !== "button") ||
      (element.tag === "hr" ? false : typographyRows.some(hasValue)))
  ) {
    let textSection: ElementInspectorSection = {
      id: "text",
      get title() { return uiMessage("inspector.element.text"); },
      rows: [...(contentRow ? [contentRow] : []), ...typographyRows],
    };
    isPlainTextTag ? sections.unshift(textSection) : sections.push(textSection);
  } else
    for (let row of rowsForSection("typography"))
      addStaleRow(row);
  {
    let sizingRows: ElementInspectorRow[] = rowsForSection("sizing"),
      spacingRows: ElementInspectorRow[] =
        isSvgPaintTarget ||
        (element.tag === "hr" && !rowsForSection("padding").some(hasValue))
          ? isSvgPaintTarget
            ? []
            : rowsForSection("margin")
          : [...rowsForSection("padding"), ...rowsForSection("margin")];
    if (isSvgPaintTarget)
      for (let row of [
        ...rowsForSection("padding"),
        ...rowsForSection("margin"),
      ])
        addStaleRow(row);
    let positionRows: ElementInspectorRow[] = rowsForSection("position"),
      rowsByProp: Map<string, ElementInspectorRow> = new Map(
        [...sizingRows, ...positionRows].map(
          (row: ElementInspectorRow): [string, ElementInspectorRow] => [row.prop, row],
        ),
      ),
      sizeRows: ElementInspectorRow[] = sizingRows.filter(
        (row: ElementInspectorRow): boolean =>
          row.prop === "width" || row.prop === "height",
      ),
      minMaxRows: ElementInspectorRow[] = sizingRows.filter(
        (row: ElementInspectorRow): boolean => /^(min|max)-/.test(row.prop),
      ),
      layoutRows: ElementInspectorRow[] = rowsForSection("layout"),
      pickedLayoutRows: ElementInspectorRow[] = [],
      layoutMode: "grid" | "flex" | "block" | undefined;
    if (showsLayoutControls) {
      let layoutRowsByProp = new Map(
        layoutRows.map((row: ElementInspectorRow): [string, ElementInspectorRow] => [row.prop, row]),
      );
      layoutMode = isGrid ? "grid" : isFlex ? "flex" : "block";
      // display/layout 行由属性规范保证存在。
      let entry = layoutRowsByProp.get("display");
      // display 行由属性规范登记，必定存在。
      hasValue(entry) &&
        // display 行由属性规范登记，必定存在。
        !(entry!.spec?.options ?? []).includes(
          // hasValue(entry) 已确认 value 非空。
          entry!.value!.trim().toLowerCase(),
        ) &&
        (addStaleRow({
          // 同上，display 行存在。
          ...entry!,
          get label() { return uiMessage("inspector.element.display"); },
        }),
        (entry = {
          // display 行已确认存在。
          ...entry!,
          value: null,
          // 已确认 entry 存在，value 可能为 null。
          fallback: entry!.value,
          varSource: undefined,
        }));
      let directionRows =
          layoutMode === "flex"
            // 布局行由属性规范登记，必定存在。
            ? [layoutRowsByProp.get("flex-direction")!, layoutRowsByProp.get("flex-wrap")!]
            : layoutMode === "grid"
              ? [
                  // 同上，网格轨道行必定存在。
                  layoutRowsByProp.get("grid-template-columns")!,
                  layoutRowsByProp.get("grid-template-rows")!,
                ]
              : [],
        markLongTail = (row: ElementInspectorRow): ElementInspectorRow => ({
          ...row,
          spec: {
            // 行规范在构建时必已写入。
            ...row.spec!,
            longTail: true,
          },
        }),
        spacingLayoutRows: ElementInspectorRow[] =
          layoutMode === "block"
            ? []
            : layoutMode === "grid"
              ? [
                  // 间距行由属性规范登记，必定存在。
                  layoutRowsByProp.get("gap")!,
                  markLongTail(layoutRowsByProp.get("justify-items")!),
                  markLongTail(layoutRowsByProp.get("align-items")!),
                ]
              : [
                  // 弹性布局行由属性规范登记，必定存在。
                  layoutRowsByProp.get("justify-content")!,
                  layoutRowsByProp.get("align-items")!,
                  layoutRowsByProp.get("gap")!,
                ];
      // entry 已确认存在，方向与间距行也来自上面的集合。
      pickedLayoutRows.push(entry!, ...directionRows, ...spacingLayoutRows);
      for (let row of layoutRows)
        row.prop !== "display" &&
          !pickedLayoutRows.some(
            (pickedRow: ElementInspectorRow) => pickedRow.prop === row.prop,
          ) &&
          addStaleRow(row);
    } else
      for (let row of layoutRows)
        addStaleRow(
          row.prop === "display"
            ? {
                ...row,
                get label() { return uiMessage("inspector.element.display"); },
              }
            : row,
        );
    let parentDisplay: string = (element.parentDisplay ?? "").toLowerCase(),
      parentIsFlexOrUnknown: boolean =
        element.parentDisplay === undefined || parentDisplay.includes("flex"),
      childLayoutProps: string[] = parentDisplay.includes("grid")
        ? ["grid-column", "grid-row"]
        : parentIsFlexOrUnknown
          ? ["flex-grow"]
          : [];
    for (let childProp of [
      "align-self",
      "flex-grow",
      "grid-column",
      "grid-row",
      "justify-self",
    ])
      childLayoutProps.includes(childProp) || addStaleRow(rowsByProp.get(childProp));
    let paddingRows: ElementInspectorRow[] = spacingRows.filter(
        (row: ElementInspectorRow): boolean => row.prop.startsWith("padding-"),
      ),
      marginRows: ElementInspectorRow[] = spacingRows.filter(
        (row: ElementInspectorRow): boolean => row.prop.startsWith("margin-"),
      ),
      sizeSectionRows: ElementInspectorRow[] = [
        ...sizeRows,
        ...minMaxRows,
        // 尺寸与位置行由属性规范保证存在。
        rowsByProp.get("position")!,
        rowsByProp.get("top")!,
        rowsByProp.get("left")!,
        rowsByProp.get("bottom")!,
        rowsByProp.get("right")!,
        // 子布局属性同样来自上面的行表。
        ...childLayoutProps.map((propName: string) => rowsByProp.get(propName)!),
      ],
      layoutSectionRows: ElementInspectorRow[] = [...pickedLayoutRows, ...paddingRows, ...marginRows];
    if (
      isSvgPaintTarget &&
      ((layoutSectionRows = layoutSectionRows.filter(
        (row: ElementInspectorRow): boolean =>
          hasValue(row) || !valueOnlyProps.has(row.prop),
      )),
      (sizeSectionRows = sizeSectionRows
        .map(
          (row: ElementInspectorRow): ElementInspectorRow =>
            row.prop === "width" || row.prop === "height"
              ? {
                  ...row,
                  spec: {
                    // 行规范在构建时必已写入。
                    ...row.spec!,
                    editor: "number",
                    unit: "px",
                  },
                }
              : row,
        )
        .filter(
          (row: ElementInspectorRow): boolean =>
            row.prop === element.hiddenSizingAxis
              ? false
              : hasValue(row)
                ? true
                : !valueOnlyProps.has(row.prop),
        )),
      isSvgShape || isSvgText)
    ) {
      let isEmptyRow = (row: ElementInspectorRow): boolean =>
        !hasValue(row);
      if (inspectorOptions.forMulti) sizeSectionRows.every(isEmptyRow) && (sizeSectionRows = []);
      else
        for (let axisName of ["sizing", "position"]) {
          let belongsToAxis = (row: ElementInspectorRow): boolean =>
            (row.spec?.section === "position" ? "position" : "sizing") ===
            axisName;
          sizeSectionRows.filter(belongsToAxis).every(isEmptyRow) &&
            (sizeSectionRows = sizeSectionRows.filter(
              (row: ElementInspectorRow): boolean => !belongsToAxis(row),
            ));
        }
    }
    sizeSectionRows.length > 0 &&
      sections.push({
        id: "size",
        get title() { return uiMessage("inspector.element.size"); },
        rows: sizeSectionRows,
      });
    layoutSectionRows.length > 0 &&
      sections.push({
        id: "sizing",
        get title() { return uiMessage("inspector.element.layout"); },
        rows: layoutSectionRows,
        ...(layoutMode !== undefined
          ? {
              mode: layoutMode,
            }
          : {}),
      });
  }
  {
    let borderRows: ElementInspectorRow[] =
      element.tag === "hr"
        ? []
        : [...rowsForSection("border"), ...rowsForSection("borderSides")];
    if (element.tag === "hr")
      for (let row of [
        ...rowsForSection("border"),
        ...rowsForSection("borderSides"),
      ])
        row.prop !== "border-top-width" && addStaleRow(row);
    let appearanceRows: ElementInspectorRow[] = [
      ...rowsForSection("appearance"),
      ...rowsForSection("radius"),
      ...borderRows,
    ];
    isSvgPaintTarget &&
      (appearanceRows = appearanceRows.filter((row: ElementInspectorRow): boolean => {
        if (hasValue(row)) return true;
        let isPlainAppearanceRow =
          row.spec?.section !== "border" &&
          row.spec?.section !== "borderSides" &&
          !valueOnlyProps.has(row.prop);
        isPlainAppearanceRow ||
          addStaleRow({
            ...row,
            label: row.prop,
          });
        return isPlainAppearanceRow;
      }));
    (appearanceRows.length > 0 || !isSvgPaintTarget) &&
      sections.push({
        id: "appearance",
        get title() { return uiMessage("inspector.element.appearance"); },
        rows: appearanceRows,
      });
  }
  {
    let effectRows: ElementInspectorRow[] = rowsForSection("effects");
    isSvgPaintTarget &&
      !isSvgText &&
      (effectRows = effectRows.filter(
        (row: ElementInspectorRow): boolean =>
          hasValue(row) || !valueOnlyProps.has(row.prop),
      ));
    let computed = element.computed,
      hasVisibleBoxPaint: boolean =
        [
          ...(isTextClipped
            ? []
            : [computed.backgroundColor, computed.backgroundImage]),
          computed.borderTopWidth,
          computed.borderRightWidth,
          computed.borderBottomWidth,
          computed.borderLeftWidth,
        ].some(hasVisiblePaint) ||
        [...authoredValues].some(
          ([propName, propValue]: [string, string]): boolean =>
            InspectorStyleMetadataBackgroundColorPattern.test(
              propName,
            ) &&
            !(isTextClipped && /^background(?:-color|-image)?$/.test(propName)) &&
            hasVisiblePaint(resolveCssVariables(propValue).value),
        ),
      isTextLeaf: boolean = element.textLeaf ?? element.text != null,
      shadowTargetsText: boolean =
        isSvgText ||
        (isTextual &&
          isTextLeaf &&
          !isSvgPaintTarget &&
          !hasVisibleBoxPaint &&
          (element.rendered ?? true)),
      dropShadowReason: string | undefined =
        shadowTargetsText && isTextClipped ? InspectorStyleMetadataLabel : undefined,
      isShapeShadowRow = (row: ElementInspectorRow): boolean =>
        isSvgShape &&
        !inspectorOptions.forMulti &&
        (row.prop === "box-shadow" || row.prop === "backdrop-filter");
    effectRows.filter(isShapeShadowRow).forEach(addStaleRow);
    sections.push({
      id: "effects",
      get title() { return uiMessage("inspector.element.effects"); },
      rows: effectRows.filter(
        (row: ElementInspectorRow): boolean => !isShapeShadowRow(row),
      ),
      ...(shadowTargetsText
        ? {
            shadowTarget: "text",
            ...(dropShadowReason
              ? {
                  dropShadowReason: dropShadowReason,
                }
              : {}),
          }
        : {}),
      ...(isSvgShape
        ? {
            shadowTarget: "shape",
          }
        : {}),
    });
  }
  let knownProps: Set<string> = new Set(
    propertySpecs.map(
      (propertySpec: PropertySpecification): string => propertySpec.prop,
    ),
  );
  for (let prop of Object.values(
    InspectorPropertySchemaBackgroundFontWeightFontStyleConfig,
  ))
    knownProps.add(prop);
  if (isTextClipped)
    for (let prop of InspectorPropertySchemaItems)
      knownProps.add(prop);
  (element.tag === "img" || element.tag === "video") && knownProps.add("object-fit");
  isFormControl && knownProps.add("appearance");
  element.tag === "svg" &&
    (knownProps.add("fill"), knownProps.add("stroke"), knownProps.add("stroke-width"));
  for (let prop of strokeRows)
    prop.prop.startsWith("@") || knownProps.add(prop.prop);
  isSvgText && knownProps.add("fill");
  (element.tag === "ul" || element.tag === "ol") &&
    knownProps.add("list-style-type");
  if (element.tag === "hr")
    for (let prop of [
      "border-top-width",
      "border-top-color",
      "border-top-style",
    ])
      knownProps.add(prop);
  let passthroughProps: Set<string> = new Set(
      InspectorPropertySchemaCursorPointerEventsObjectFitValues,
    ),
    advancedRows: ElementInspectorRow[] = [
      ...staleRows,
      ...rowsForSection("advanced").filter(
        (propertySpec: ElementInspectorRow): boolean =>
          !(isSvgPaintTarget && !isSvgText && propertySpec.prop === "overflow"),
      ),
    ];
  for (let declaration of declarations)
    knownProps.has(declaration.prop) ||
      passthroughProps.has(declaration.prop) ||
      advancedRows.push({
        prop: declaration.prop,
        label: declaration.prop,
        ...resolveCssVariables(declaration.value),
        fallback: computedValue(declaration.prop),
        disabled: element.disabled,
      });
  for (let prop of InspectorPropertySchemaCursorPointerEventsObjectFitValues)
    knownProps.has(prop) ||
      advancedRows.push({
        prop: prop,
        label: prop,
        ...resolveCssVariables(authoredValues.get(prop) ?? null),
        fallback: computedValue(prop),
        disabled: element.disabled,
      });
  let specialAttrs: Set<string> = new Set(
    svgShapeTags.has(element.tag)
      ? InspectorStyleMetadataStrokeStrokeWidthFillValues.filter(
          (prop: string): boolean => !authoredValues.has(prop),
        )
      : element.tag === "svg"
        ? ["preserveAspectRatio"]
        : element.tag === "a"
          ? ["href", ...(opensInNewTab ? ["target"] : [])]
          : element.tag === "video" || element.tag === "iframe"
            ? ["src"]
            : [],
  );
  for (let [attrName, attrValue] of Object.entries(element.attrs))
    InspectorStyleMetadataDataDcTplStyleSet.has(attrName) ||
      (element.tag === "img" && attrName === "src") ||
      handledAttrs.has(attrName) ||
      specialAttrs.has(attrName) ||
      advancedRows.push({
        prop: `@${attrName}`,
        label:
          (isSvgShape || isSvgText) && authoredValues.has(attrName)
            ? `@${attrName}`
            : attrName,
        value: attrValue,
        disabled: element.disabled,
      });
  orderInspectorSections(sections);
  resolveInspectorInheritedValues(
    sections,
    advancedRows,
    element.classSources,
    authoredValues,
  );
  return {
    sections: sections,
    advanced: advancedRows,
  };
}
export {
  getElementInspector,
};
