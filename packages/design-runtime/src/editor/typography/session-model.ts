import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { parseStyleDeclarations } from "../css/declarations";
import { InspectorComputedDataPattern, normalizeInspectorComputedData } from "../inspector/computed-data";
import { summarizeFontSizeUsage } from "./census";
import { displayFontFamily } from "./font-family";
import { authoredTypographyMetrics, matchedDesignSystemTextStyle, TypographyMetricsFontSize, TypographyMetricsHandler, typographyStyleEdits } from "./metrics";
import type { TypographyMetricsSnapshot, TypographyStyle, TypographySystemRow } from "./metrics";

/** 会话读取的设计系统行：设计系统文字样式的 name 在解析时必填。 */
type SessionTypographySystemRow = Omit<TypographySystemRow, "style"> & {
  style: TypographyStyle & { name: string };
};

/** 会话里可选的文字样式项（下拉值与预览样式）。 */
export interface TypographySessionOption {
  value: string;
  text: string;
  hint?: string;
  labelStyle?: {
    fontFamily?: string;
    fontWeight?: number;
    fontStyle?: string;
    fontSize?: number;
  };
  title?: string;
  group?: string;
  subgroup?: string;
}
/** 文字普查输入：字号集合与两份统计（统计值由普查模块生成，故按 unknown 收窄）。 */
export interface TypographyCensusInput {
  sizes: string[];
  sizeRoles?: unknown;
  sizeFamilies?: unknown;
}
/** 会话模型的对外形状；options 的 labelStyle 富文本由样式下拉读取。 */
export interface TypographySessionModel {
  value: string | null;
  chipText: string;
  matchedName: string | null;
  mixed: boolean;
  options: TypographySessionOption[];
  editsFor(fontSize?: string): [string, string | undefined][];
}
/** typographySessionModel 的入参：选区度量、字号统计与设计系统行。 */
export interface TypographySessionSelection {
  metrics: TypographyMetricsSnapshot;
  sizeMixed: boolean;
  ownFamily?: string;
  family: string;
  sizes: number[];
  sizeNames: ReadonlyMap<number, string>;
  sizeFamilies: ReadonlyMap<number, string>;
  systemRows: SessionTypographySystemRow[];
  hasSystem: boolean;
  single: boolean;
}
function typographySessionModel(selection: TypographySessionSelection): TypographySessionModel {
  let {
      metrics: value,
      sizeMixed: sizeMixed,
      ownFamily: ownFamily,
      family: family,
      sizes: sizes,
      sizeNames: sizeNames,
      sizeFamilies: sizeFamilies,
      systemRows: systemRows,
      hasSystem: hasSystem,
      single: isSingle,
    } = selection,
    size = value.size,
    matchedStyle: TypographySystemRow | undefined = sizeMixed
      ? undefined
      : matchedDesignSystemTextStyle(systemRows, value),
    availableSizes = hasSystem ? [] : sizes,
    fontStyle: boolean =
      size !== undefined && !sizeMixed && availableSizes.includes(size),
    sizeFamily: string | undefined = size !== undefined ? sizeFamilies.get(size) : undefined,
    matchedName: string | null =
      fontStyle &&
      (ownFamily === undefined ||
        (sizeFamily !== undefined &&
          displayFontFamily(ownFamily).toLowerCase() ===
            displayFontFamily(sizeFamily).toLowerCase()))
        // 运行时保证：fontStyle 为 true 时 size 必为已确定的数字。
        ? (sizeNames.get(size as number) ?? null)
        : null,
    matchedId: string | null = matchedStyle?.id ?? (fontStyle ? String(size) : null),
    matchedStyleName: string | null = matchedStyle?.style.name ?? matchedName ?? null,
    chipText: string =
      matchedStyle?.style.name ??
      matchedName ??
      [
        displayFontFamily(family),
        sizeMixed ? "Mixed" : size === undefined ? "" : String(Math.round(size)),
      ]
        .filter(Boolean)
        .join(" \xB7 "),
    items: TypographySessionOption[] = [
      ...availableSizes.map((sizeValue: number): TypographySessionOption => {
        let sizeLabel: string =
          sizeNames.get(sizeValue) ??
          (displayFontFamily(sizeFamilies.get(sizeValue) ?? family) ||
            String(sizeValue));
        return {
          value: String(sizeValue),
          text: sizeLabel,
          get hint() { return (String(sizeValue)) + ("px"); },
          labelStyle: {
            fontFamily: sizeFamilies.get(sizeValue) ?? (family || undefined),
            fontSize: Math.min(20, Math.max(13, sizeValue / 2.4)),
          },
        };
      }),
      ...systemRows.map(
        ({
          id: id,
          style: style,
          group: group,
          subgroup: subgroup,
          subtitle: subtitle,
        }: SessionTypographySystemRow): TypographySessionOption => ({
          value: id,
          text: style.name,
          get hint() { return (String(TypographyMetricsFontSize(style))) + ("px"); },
          labelStyle: {
            fontFamily: style.family?.stack,
            fontWeight: TypographyMetricsHandler(
              style.fontWeight,
            ),
            fontStyle: style.italic ? "italic" : undefined,
            fontSize: Math.min(20, Math.max(13, style.fontSize / 2.4)),
          },
          get title() { return ((style.name) + (" \xB7 ")) + (subtitle); },
          ...(group !== undefined
            ? {
                group: group,
              }
            : {}),
          ...(subgroup !== undefined
            ? {
                subgroup: subgroup,
              }
            : {}),
        }),
      ),
    ];
  return {
    value: matchedId,
    chipText: chipText,
    matchedName: matchedStyleName,
    mixed: sizeMixed,
    options: items,
    editsFor: (fontSize?: string): [string, string | undefined][] => {
      let systemRow: TypographySystemRow | undefined = systemRows.find(
        (style: TypographySystemRow): boolean => style.id === fontSize,
      );
      if (systemRow !== undefined)
        return typographyStyleEdits(systemRow.style);
      let styleEdits: [string, undefined][] =
        matchedStyle !== undefined && isSingle
          ? [
              "line-height",
              "letter-spacing",
              "font-weight",
              "font-style",
              ...(matchedStyle.style.family !== undefined ? ["font-family"] : []),
            ].map((sizeValue: string): [string, undefined] => [sizeValue, undefined])
          : [];
      return [["font-size", fontSize + "px"], ...styleEdits];
    },
  };
}
function typographyCensusOptions(census: TypographyCensusInput): {
  sizes: number[];
  sizeNames: Map<number, string>;
  sizeFamilies: Map<number, string>;
} {
  let callback = (rawValue: string): number | undefined => {
      let numericValue = parseFloat(rawValue);
      return Number.isFinite(numericValue) ? numericValue : undefined;
    },
    normalizeValue = (rawValue: string): number | undefined =>
      /px$/.test(rawValue)
        ? callback(rawValue)
        : /pt$/.test(rawValue)
          ? Math.round(((callback(rawValue) ?? 0) * 4) / 3)
          : undefined,
    value: number[] = [
      ...new Set(
        [...census.sizes]
          .map(normalizeValue)
          .filter(
            (size: number | undefined): size is number => size !== undefined && size > 0,
          ),
      ),
    ].sort(
      (size: number, otherSize: number): number => otherSize - size,
    ),
    entries: Map<number, Map<string, number>> = new Map();
  // 统计由文字普查生成：{ 尺寸: { 角色/字族: 出现次数 } }。
  for (let [sizeKey, sizeUsage] of Object.entries(
    census.sizeRoles ?? {},
  ) as [string, Record<string, number>][]) {
    let normalizedSize = normalizeValue(sizeKey);
    if (normalizedSize === undefined) continue;
    let familyCounts: Map<string, number> = entries.get(normalizedSize) ?? new Map();
    for (let [familyName, usageCount] of Object.entries(sizeUsage))
      familyCounts.set(familyName, (familyCounts.get(familyName) ?? 0) + usageCount);
    entries.set(normalizedSize, familyCounts);
  }
  let sizeNames: Map<number, string> = summarizeFontSizeUsage(value, entries),
    sizeFamilies: Map<number, string> = new Map();
  // 统计由文字普查生成：{ 尺寸: 字族字体栈 }。
  for (let [familyKey, familyUsage] of Object.entries(
    census.sizeFamilies ?? {},
  ) as [string, string][]) {
    let normalizedFamily = normalizeValue(familyKey);
    normalizedFamily !== undefined &&
      !sizeFamilies.has(normalizedFamily) &&
      InspectorComputedDataPattern.test(familyUsage) &&
      sizeFamilies.set(normalizedFamily, familyUsage);
  }
  return {
    sizes: value,
    sizeNames: sizeNames,
    sizeFamilies: sizeFamilies,
  };
}
/** 选中的一个文字元素：标签名、样式属性与计算样式。 */
export interface TypographySelectionItem {
  tag: string;
  authoredStyle: string;
  inlineStyle?: string;
  computed: Record<string, string | undefined>;
  inlineFamily?: string;
  inlineSize?: string;
}
/** typographySelectionModel 的入参：选中项与普查/设计系统统计。 */
export interface TypographySelectionInput {
  items: TypographySelectionItem[];
  census: TypographyCensusInput;
  systemRows: SessionTypographySystemRow[];
  hasSystem: boolean;
}
function typographySelectionModel(selection: TypographySelectionInput): TypographySessionModel | null {
  let {
    items: value,
    census: census,
    systemRows: systemRows,
    hasSystem: hasSystem,
  } = selection;
  if (value.length === 0) return null;
  let {
    sizes: sizes,
    sizeNames: sizeNames,
    sizeFamilies: sizeFamilies,
  } = typographyCensusOptions(census);
  if (sizes.length === 0 && systemRows.length === 0) return null;
  let metrics: TypographyMetricsSnapshot = value.map(
      (element: TypographySelectionItem): TypographyMetricsSnapshot =>
        authoredTypographyMetrics(
          element.tag,
          element.inlineStyle ?? "",
          element.computed,
        ),
    )[0],
    sizeMixed: boolean =
      value.length > 1 &&
      new Set(
        value.map((element: TypographySelectionItem): string | null => element.inlineSize ?? null),
      ).size > 1,
    entries: Map<string, string> = new Map(
      parseStyleDeclarations(value[0].authoredStyle).map(
        (declaration: { prop: string; value: string }): [string, string] => [declaration.prop, declaration.value],
      ),
    ),
    computed = normalizeInspectorComputedData("text", {
      tag: value[0].tag,
      computed: value[0].computed,
    }),
    family: string = entries.get("font-family") ?? computed.fontFamily ?? "";
  return typographySessionModel({
    metrics: metrics,
    sizeMixed: sizeMixed,
    ownFamily: value[0].inlineFamily ?? undefined,
    family: InspectorComputedDataPattern.test(family) ? family : "",
    // typographyCensusOptions 的 sizes 由普查字号经 normalizeValue 解析而成，元素都是数字。
    sizes: sizes as number[],
    sizeNames: sizeNames,
    sizeFamilies: sizeFamilies,
    systemRows: systemRows,
    hasSystem: hasSystem,
    single: value.length <= 1,
  });
}
export {
  typographyCensusOptions,
  typographySelectionModel,
  typographySessionModel,
};
