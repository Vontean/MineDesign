import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import { classifyStyleValue, parseCssNumber } from "../css/values";
import { useInspectorContext } from "../inspector/context-part-2";
import { DropShadowEditor } from "./drop-shadow-editor";
import { EffectsSection } from "./effects-section";
import { useStyleCommitScrub } from "./live-scrub";
import { equalStyleBags } from "./style-bag";
import { validateStyleColor } from "../style-schema/color-and-font";
import { styleObjectToCss } from "../style-schema/css";
import { styleFieldBoundsValue, StyleSchemaShadowXYBlurConfig } from "../style-schema/shadow";
import { StyleSchemaValuesLimit } from "../style-schema/values";
import type { PropertyActionItem } from "./primitives";
import * as reactComponentsPropsPanel from "react";
import * as jsxPropertiesLiveScrub from "react/jsx-runtime";

const ParagraphValue = "paragraph";

/** 阴影或滤镜数值必须落在 schema 范围内，且最多一位小数。 */
const PropertiesCssEffectsMin = (candidate: number, bounds: { min: number; max: number }): boolean =>
  candidate >= bounds.min &&
  candidate <= bounds.max &&
  Math.round(candidate * 10) / 10 === candidate;
const PropertiesCssEffectsBoxShadowTextShadowFilterConfig: Record<string, string> = {
  boxShadow: "box-shadow",
  textShadow: "text-shadow",
  filter: "filter",
  backdropFilter: "backdrop-filter",
};
const PropertiesCssEffectsBoxShadowFilterBackdropFilterValues = [
  "boxShadow",
  "filter",
  "backdropFilter",
];
const PropertiesCssEffectsBoxShadowTextShadowFilterValues = [
  "boxShadow",
  "textShadow",
  "filter",
  "backdropFilter",
];
const WebkitBackdropFilterValue = "-webkit-backdrop-filter";
const PropertiesCssEffectsXYBlurConfig = {
  x: 0,
  y: 1,
  blur: 3,
  color: "#00000033",
};

const ThisTextAlreadyHasAShadowMessage = (): string => uiMessage("inspector.cssEffects.thisTextAlreadyHasA");
const NotOnShapesInsideAGraphicMessage = (): string => uiMessage("inspector.cssEffects.notOnShapesInsideA");

/** 解析后的一条阴影。 */
export interface ParsedCssShadow {
  x: number;
  y: number;
  blur: number;
  spread?: number;
  inset?: boolean;
  color: string;
}

/** 一条待提交的样式属性。 */
export interface CssEffectCommit {
  prop: string;
  value: string | null;
}

/** 属性面板里的一行样式属性。 */
export interface CssEffectRow {
  prop: string;
  value?: string;
  mixed?: boolean;
  varSource?: string;
  disabled?: boolean;
  whyDisabled?: string;
}

/** 一组阴影 / 滤镜效果，键为样式属性名。 */
export interface CssEffectBag {
  boxShadow?: ParsedCssShadow[];
  textShadow?: ParsedCssShadow[];
  filter?: { blur?: number };
  backdropFilter?: { blur?: number };
  [key: string]: unknown;
}

interface ShadowControlRange {
  min: number;
  max: number;
  step?: number;
}

interface ShadowControlRanges {
  x: ShadowControlRange;
  y: ShadowControlRange;
  blur: ShadowControlRange;
}

var shadowControlRanges: ShadowControlRanges;
function useEditorColorSwatches(): Array<{ name: string; value: string; label: string }> {
  let { designColorTokens } = useInspectorContext() as {
    designColorTokens: Array<{ name: string; value: string }>;
  };
  return (0, reactComponentsPropsPanel.useMemo)(
    () =>
      designColorTokens.map(
        (token) => ({
          name: token.name,
          value: token.value,
          label: token.name.startsWith("#")
            ? token.name.toUpperCase()
            : token.name,
        }),
      ),
    [designColorTokens],
  );
}
/** 按分隔符切分效果值，括号内的分隔符不切。 */
function splitEffectTokens(
  source: string,
  separatorPattern: RegExp,
  keepEmpty = false,
): string[] {
  let items: string[] = [],
    index = 0,
    text = "";
  for (let char of source) {
    char === "("
      ? index++
      : char === ")" && (index = Math.max(0, index - 1));
    if (index === 0 && separatorPattern.test(char)) {
      (text.trim() || keepEmpty) && items.push(text.trim());
      text = "";
      continue;
    }
    text += char;
  }
  (text.trim() || keepEmpty) && items.push(text.trim());
  return items;
}
/** 解析单条 CSS 阴影；无法解析时返回 null。 */
function parseCssShadow(shadowText: string, allowSpreadAndInset: boolean): ParsedCssShadow | null {
  let hasInset = false,
    lengthsEnded = false,
    lengths: number[] = [],
    colorTokensBefore: string[] = [],
    colorTokensAfter: string[] = [];
  for (let token of splitEffectTokens(shadowText, /\s/)) {
    let parsedLength = parseCssNumber(token);
    if (
      !!parsedLength &&
      (parsedLength.unit === "px" || (parsedLength.unit === "" && parsedLength.value === 0))
    ) {
      if (lengthsEnded || lengths.length >= 4) return null;
      lengths.push(parsedLength.value);
      continue;
    }
    if (parsedLength) return null;
    lengths.length > 0 && (lengthsEnded = true);
    if (token.toLowerCase() === "inset") {
      if (hasInset) return null;
      hasInset = true;
      continue;
    }
    (lengths.length === 0 ? colorTokensBefore : colorTokensAfter).push(token);
  }
  if (
    lengths.length < 2 ||
    (colorTokensBefore.length > 0 && colorTokensAfter.length > 0) ||
    (!allowSpreadAndInset && (hasInset || lengths.length > 3))
  )
    return null;
  let colorText: string = [...colorTokensBefore, ...colorTokensAfter].join(" "),
    color = validateStyleColor(
      colorText || "currentcolor",
    );
  if (color === undefined) return null;
  let [offsetX, offsetY, blurRadius = 0, spreadRadius = 0] = lengths;
  return !PropertiesCssEffectsMin(
    offsetX,
    StyleSchemaShadowXYBlurConfig.x,
  ) ||
    !PropertiesCssEffectsMin(
      offsetY,
      StyleSchemaShadowXYBlurConfig.y,
    ) ||
    !PropertiesCssEffectsMin(
      blurRadius,
      StyleSchemaShadowXYBlurConfig.blur,
    ) ||
    !PropertiesCssEffectsMin(
      spreadRadius,
      StyleSchemaShadowXYBlurConfig.spread,
    )
    ? null
    : allowSpreadAndInset
      ? hasInset
        ? {
            x: offsetX,
            y: offsetY,
            blur: blurRadius,
            spread: spreadRadius,
            inset: true,
            color: color as string,
          }
        : {
            x: offsetX,
            y: offsetY,
            blur: blurRadius,
            spread: spreadRadius,
            color: color as string,
          }
      : {
          x: offsetX,
          y: offsetY,
          blur: blurRadius,
          color: color as string,
        };
}
/** 解析逗号分隔的多条阴影；空值与 none 得到空数组，无法解析时返回 null。 */
function parseCssShadows(shadowText: string | undefined, allowSpreadAndInset: boolean): ParsedCssShadow[] | null {
  let trimmedText = (shadowText ?? "").trim();
  if (!trimmedText || trimmedText === "none") return [];
  if (classifyStyleValue(trimmedText).kind !== "literal") return null;
  let shadowTokens = splitEffectTokens(trimmedText, /,/, true);
  if (shadowTokens.length === 0 || shadowTokens.length > StyleSchemaValuesLimit)
    return null;
  let items: ParsedCssShadow[] = [];
  for (let shadowToken of shadowTokens) {
    let parsedShadow =
      shadowToken === "" ? null : parseCssShadow(shadowToken, allowSpreadAndInset);
    if (!parsedShadow) return null;
    items.push(parsedShadow);
  }
  return items;
}
/** 解析 blur() 滤镜；空值与 none 得到空对象，无法解析时返回 null。 */
function parseCssBlur(blurText?: string): { blur?: number } | null {
  let trimmedText = (blurText ?? "").trim();
  if (!trimmedText || trimmedText === "none") return {};
  if (classifyStyleValue(trimmedText).kind !== "literal") return null;
  let blurMatch = /^blur\(\s*([^)]+)\)$/i.exec(trimmedText);
  if (!blurMatch) return null;
  let blurValue = parseCssNumber(blurMatch[1].trim());
  return !blurValue ||
    !(blurValue.unit === "px" || (blurValue.unit === "" && blurValue.value === 0)) ||
    !PropertiesCssEffectsMin(blurValue.value, styleFieldBoundsValue.blur)
    ? null
    : {
        blur: blurValue.value,
      };
}
/** 解析滤镜链：drop-shadow 列表加末尾 blur。 */
function parseCssFilters(filterText?: string): { shadows: ParsedCssShadow[]; filter: { blur?: number } } | null {
  if (/[^\S \t\n\r\f]/.test(filterText ?? "")) return null;
  let trimmedText = (filterText ?? "").trim();
  if (!trimmedText || trimmedText === "none")
    return {
      shadows: [],
      filter: {},
    };
  if (classifyStyleValue(trimmedText).kind !== "literal") return null;
  let items: ParsedCssShadow[] = [],
    filterTokens = splitEffectTokens(trimmedText, /\s/);
  for (let [tokenIndex, token] of filterTokens.entries()) {
    let dropShadowMatch = /^drop-shadow\(([\s\S]*)\)$/i.exec(token);
    if (!dropShadowMatch) {
      let trailingBlur =
        tokenIndex === filterTokens.length - 1 ? parseCssBlur(token) : null;
      return trailingBlur?.blur === undefined
        ? null
        : {
            shadows: items,
            filter: trailingBlur,
          };
    }
    let parsedShadow =
      items.length < StyleSchemaValuesLimit
        ? parseCssShadow(dropShadowMatch[1], false)
        : null;
    if (!parsedShadow) return null;
    items.push(parsedShadow);
  }
  return {
    shadows: items,
    filter: {},
  };
}
/** 把单条效果序列化为 CSS 文本；空值或 none 返回 null。 */
function serializeEffectValue(propName: string, effectValue: unknown): string | null {
  if (effectValue === undefined) return null;
  let cssValue = styleObjectToCss(
    {
      [propName]: effectValue,
    },
    ParagraphValue,
  )[propName];
  return cssValue === undefined || cssValue === "none" ? null : String(cssValue);
}
/** 把阴影列表与 blur 序列化为一条 filter 提交。 */
function serializeDropShadowFilters(
  shadows: unknown,
  blurFilter: unknown,
): CssEffectCommit[] {
  let serializedShadows = (Array.isArray(shadows) ? shadows : []).map(
    (shadow: unknown) =>
      serializeEffectValue("textShadow", [shadow]),
  );
  if (serializedShadows.some((serialized) => serialized === null)) return [];
  let serializedBlur = serializeEffectValue("filter", blurFilter),
    items = [
      ...serializedShadows.map((serialized) => `drop-shadow(${serialized})`),
      ...(serializedBlur !== null ? [serializedBlur] : []),
    ];
  return [
    {
      prop: "filter",
      value: items.length > 0 ? items.join(" ") : null,
    },
  ];
}

export interface CssEffectsSectionProps {
  rows: readonly CssEffectRow[];
  shadowTarget?: "box" | "text" | "shape";
  dropShadowReason?: string;
  onCommitMany(commits: CssEffectCommit[]): void;
  renderRows(rows: readonly CssEffectRow[]): React.ReactNode;
  addItemsFor(rows: readonly CssEffectRow[]): PropertyActionItem[];
  fallback?: React.ReactNode;
}

function CssEffectsSection({
  rows: rows,
  shadowTarget = "box",
  dropShadowReason: dropShadowReason,
  onCommitMany: onCommitMany,
  renderRows: renderRows,
  addItemsFor: addItemsFor,
  fallback: fallback,
}: CssEffectsSectionProps) {
  useUiLocale();
  let colorSwatches = useEditorColorSwatches(),
    rowsByProp: Map<string, CssEffectRow> = new Map(
      rows.map((row) => [row.prop, row]),
    ),
    isTextTarget: boolean = shadowTarget === "text",
    isShapeTarget: boolean = shadowTarget === "shape",
    boxShadowRow = rowsByProp.get("box-shadow"),
    textShadowRow = rowsByProp.get("text-shadow"),
    isUnparsableRow = (row?: CssEffectRow): boolean =>
      !!row && (row.mixed === true || row.varSource !== undefined),
    shapeFilters =
      isShapeTarget && !isUnparsableRow(rowsByProp.get("filter"))
        ? parseCssFilters(rowsByProp.get("filter")?.value)
        : null,
    parsedEffects: {
      boxShadow: ParsedCssShadow[] | null;
      filter: { blur?: number } | null;
      backdropFilter: { blur?: number } | null;
      textShadow: ParsedCssShadow[] | null;
    } = {
      boxShadow: isShapeTarget
        ? []
        : isUnparsableRow(boxShadowRow)
          ? null
          : parseCssShadows(boxShadowRow?.value, true),
      filter: isShapeTarget
        ? (shapeFilters?.filter ?? null)
        : isUnparsableRow(rowsByProp.get("filter"))
          ? null
          : parseCssBlur(rowsByProp.get("filter")?.value),
      backdropFilter: isShapeTarget
        ? {}
        : isUnparsableRow(rowsByProp.get("backdrop-filter"))
          ? null
          : parseCssBlur(rowsByProp.get("backdrop-filter")?.value),
      textShadow: isShapeTarget
        ? (shapeFilters?.shadows ?? null)
        : isUnparsableRow(textShadowRow)
          ? null
          : parseCssShadows(textShadowRow?.value, false),
    },
    isTextShadowUnparsable: boolean = parsedEffects.textShadow === null,
    usesTextShadowProp: boolean = (isTextTarget || isShapeTarget) && !isTextShadowUnparsable,
    effectKeys: readonly string[] = usesTextShadowProp
      ? PropertiesCssEffectsBoxShadowTextShadowFilterValues
      : PropertiesCssEffectsBoxShadowFilterBackdropFilterValues,
    scrub = useStyleCommitScrub(
      (commits: CssEffectCommit[]): void => onCommitMany(commits),
    ),
    liveValuesRef = (0, reactComponentsPropsPanel.useRef)({} as Record<string, unknown>),
    [openEditor, setOpenEditor] = (0,
    reactComponentsPropsPanel.useState)(undefined) as [
    { key: string; index: number } | undefined,
    React.Dispatch<React.SetStateAction<{ key: string; index: number } | undefined>>,
  ],
    isTextEditorOpen: boolean = openEditor?.key === "textShadow",
    setTextEditorOpen = (isOpen?: boolean): void =>
      setOpenEditor(
        (current) =>
          isOpen
            ? {
                key: "textShadow",
                index: 0,
              }
            : current?.key === "textShadow"
              ? undefined
              : current,
      );
  if (
    parsedEffects.boxShadow === null ||
    parsedEffects.filter === null ||
    parsedEffects.backdropFilter === null
  )
    return (
      <jsxPropertiesLiveScrub.Fragment>
        {fallback}
      </jsxPropertiesLiveScrub.Fragment>
    );
  let cannotEditTextShadow: boolean =
      !usesTextShadowProp && (parsedEffects.textShadow === null || parsedEffects.textShadow.length > 1),
    effectBag: CssEffectBag = {
      ...(parsedEffects.boxShadow.length > 0
        ? {
            boxShadow: parsedEffects.boxShadow,
          }
        : {}),
      ...(usesTextShadowProp && parsedEffects.textShadow && parsedEffects.textShadow.length > 0
        ? {
            textShadow: parsedEffects.textShadow,
          }
        : {}),
      ...(parsedEffects.filter.blur !== undefined
        ? {
            filter: parsedEffects.filter,
          }
        : {}),
      ...(parsedEffects.backdropFilter.blur !== undefined
        ? {
            backdropFilter: parsedEffects.backdropFilter,
          }
        : {}),
    },
    toCommits = (nextBagInput?: CssEffectBag): CssEffectCommit[] => {
      let commits: CssEffectCommit[] = [],
        currentBag: CssEffectBag = effectBag,
        nextBag: CssEffectBag = nextBagInput ?? {},
        hasChanged = (effectKey: string): boolean =>
          !equalStyleBags(
            nextBag[effectKey],
            effectKey in liveValuesRef.current
              ? liveValuesRef.current[effectKey]
              : currentBag[effectKey],
          );
      for (let effectKey of effectKeys) {
        if (
          !hasChanged(effectKey) ||
          (isShapeTarget && (effectKey === "textShadow" || effectKey === "filter"))
        )
          continue;
        let serialized = serializeEffectValue(
          effectKey,
          nextBag[effectKey],
        );
        commits.push({
          prop: PropertiesCssEffectsBoxShadowTextShadowFilterConfig[effectKey],
          value: serialized,
        });
        effectKey === "backdropFilter" &&
          commits.push({
            prop: WebkitBackdropFilterValue,
            value: serialized,
          });
      }
      isShapeTarget &&
        (hasChanged("textShadow") || hasChanged("filter")) &&
        commits.push(
          ...serializeDropShadowFilters(nextBag.textShadow, nextBag.filter),
        );
      return commits;
    },
    isNoneRow = (row: CssEffectRow): boolean =>
      (row.value ?? "").trim().toLowerCase() === "none",
    isShapeOwnedRow = (row: CssEffectRow): boolean =>
      isShapeTarget &&
      ["box-shadow", "backdrop-filter", "text-shadow"].includes(row.prop),
    visibleRows: CssEffectRow[] = rows.filter(
      (row) =>
        isShapeOwnedRow(row)
          ? !!row.value || row.mixed === true
          : ["box-shadow", "filter", "backdrop-filter"].includes(row.prop)
            ? isNoneRow(row)
            : row.prop === "text-shadow"
              ? cannotEditTextShadow || isNoneRow(row)
              : true,
    ),
    singleTextShadow: ParsedCssShadow | undefined = usesTextShadowProp || cannotEditTextShadow ? undefined : parsedEffects.textShadow?.[0],
    commitTextShadow = (shadow?: ParsedCssShadow | null): void => {
      let serialized = shadow
        ? serializeEffectValue("textShadow", [shadow])
        : null;
      (shadow && serialized === null) ||
        onCommitMany([
          {
            prop: "text-shadow",
            value: serialized,
          },
        ]);
    },
    items: PropertyActionItem[] = [
      ...(textShadowRow && !isTextTarget && !isShapeTarget && !cannotEditTextShadow && !singleTextShadow
        ? [
            {
              get label() { return uiMessage("inspector.cssEffects.textShadow"); },
              disabled: textShadowRow.disabled,
              disabledReason: textShadowRow.disabled
                ? textShadowRow.whyDisabled
                : undefined,
              onSelect: (): void => {
                setTextEditorOpen(true);
                commitTextShadow(PropertiesCssEffectsXYBlurConfig);
              },
            },
          ]
        : []),
      ...addItemsFor(visibleRows),
    ];
  return (
    <EffectsSection
      kind={ParagraphValue}
      bag={effectBag}
      shadowTarget={isShapeTarget ? "text" : shadowTarget}
      silhouette={isShapeTarget}
      silhouetteReason={isShapeTarget ? NotOnShapesInsideAGraphicMessage() : undefined}
      dropShadowDisabledReason={
        dropShadowReason ??
        (isTextTarget && isTextShadowUnparsable ? ThisTextAlreadyHasAShadowMessage() : undefined)
      }
      openEditor={openEditor}
      setOpenEditor={setOpenEditor}
      unifiedColorPopover={true}
      swatches={colorSwatches}
      onCommit={(nextBag?: CssEffectBag): void => {
        let commits = toCommits(nextBag);
        liveValuesRef.current = {};
        commits.length > 0 && onCommitMany(commits);
      }}
      onLive={(liveBag?: CssEffectBag): void => {
        let commits = toCommits(liveBag);
        for (let effectKey of effectKeys)
          liveValuesRef.current[effectKey] = liveBag?.[effectKey];
        commits.length > 0 && scrub.onScrub(commits);
      }}
      onLiveEnd={(): void => {
        liveValuesRef.current = {};
        scrub.onScrubEnd();
      }}
      addItems={items}
    >
      {textShadowRow && singleTextShadow !== undefined && (<DropShadowEditor
          value={singleTextShadow}
          open={isTextEditorOpen}
          onOpenChange={setTextEditorOpen}
          disabled={textShadowRow.disabled}
          onChange={commitTextShadow}
          onLive={(liveShadow: ParsedCssShadow): void => {
            let serialized = serializeEffectValue("textShadow", [
                liveShadow,
              ]),
              previousSerialized =
                "textShadow" in liveValuesRef.current
                  ? liveValuesRef.current.textShadow
                  : (textShadowRow.value ?? null);
            liveValuesRef.current.textShadow = serialized;
            serialized !== null &&
              serialized !== previousSerialized &&
              scrub.onScrub([
                {
                  prop: "text-shadow",
                  value: serialized,
                },
              ]);
          }}
          onLiveEnd={(): void => {
            liveValuesRef.current = {};
            scrub.onScrubEnd();
          }}
        />)}
      {renderRows(visibleRows)}
    </EffectsSection>
  );
}
export {
  CssEffectsSection,
  NotOnShapesInsideAGraphicMessage,
  ParagraphValue,
  parseCssBlur,
  parseCssFilters,
  parseCssShadow,
  parseCssShadows,
  PropertiesCssEffectsBoxShadowFilterBackdropFilterValues,
  PropertiesCssEffectsBoxShadowTextShadowFilterConfig,
  PropertiesCssEffectsBoxShadowTextShadowFilterValues,
  PropertiesCssEffectsMin,
  PropertiesCssEffectsXYBlurConfig,
  shadowControlRanges,
  serializeDropShadowFilters,
  serializeEffectValue,
  splitEffectTokens,
  ThisTextAlreadyHasAShadowMessage,
  useEditorColorSwatches,
  WebkitBackdropFilterValue,
};
// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 StyleSchemaShadowXYBlurConfig）
export function installEditorPropertiesCssEffects(): () => void {
  return () => {
    
    
    
    
    
    
    
    shadowControlRanges = {
      x: {
        ...StyleSchemaShadowXYBlurConfig.x,
        step: 1,
      },
      y: {
        ...StyleSchemaShadowXYBlurConfig.y,
        step: 1,
      },
      blur: {
        ...StyleSchemaShadowXYBlurConfig.blur,
        step: 1,
      },
    };
  };
}
