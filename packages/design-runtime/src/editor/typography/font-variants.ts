/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { getKnownWebFont, TypographyFontCatalogItems, TypographyFontCatalogSerifSansSerifPattern } from "../../fonts/font-catalog";

/** 字重/斜体的一个可用变体。 */
export interface FontVariant {
  weight: number;
  italic: boolean;
}
/** 下拉里的字重选项。 */
export interface FontVariantChoice {
  value: string;
  label: string;
}
/** 预览帧报告的一条字体记录（字段先按 unknown 校验再使用）。 */
interface FontFaceRecord {
  family?: unknown;
  weight?: unknown;
  style?: unknown;
  status?: string;
}
/** 内置网络字体目录条目。 */
interface KnownWebFontRecord {
  family: string;
  wght?: [number, number];
  statics?: number[];
  italic?: boolean;
}
var TypographyFontVariants100200300Config: Record<number, string>;
const TypographyFontVariantsItems = [100, 200, 300, 400, 500, 600, 700, 800, 900];
const DEFAULT_FONT_VARIANTS = [
  {
    weight: 400,
    italic: false,
  },
  {
    weight: 400,
    italic: true,
  },
  {
    weight: 700,
    italic: false,
  },
  {
    weight: 700,
    italic: true,
  },
];
var TypographyFontVariantsFlatMapValue: FontVariant[];
var TypographyFontVariantsSubscribers: Set<string>;
const sortFontVariants = (variants: Iterable<FontVariant>): FontVariant[] =>
  [...variants].sort(
    (left: FontVariant, right: FontVariant) =>
      left.weight - right.weight ||
      Number(left.italic) - Number(right.italic),
  );
function normalizeFontWeightHundreds(weight: number): number {
  return Math.min(900, Math.max(100, Math.round(weight / 100) * 100));
}
function fontVariantLabel(weight: number, italic: boolean): string {
  let value: string =
    TypographyFontVariants100200300Config[
      normalizeFontWeightHundreds(weight)
    ] ?? String(weight);
  return italic
    ? normalizeFontWeightHundreds(weight) === 400
      ? "Italic"
      : value + " italic"
    : value;
}
function fontVariantKey(weight: number, italic: boolean): string {
  return String(normalizeFontWeightHundreds(weight)) + (italic ? "i" : "");
}
// 下拉的 onChange 把 key 标成可选（string | undefined），而正则只接受字符串；调用方传入的始终是 string。
function parseFontVariantKey(key: Dynamic): FontVariant | undefined {
  let value = /^([1-9]00)(i?)$/.exec(key);
  return value
    ? {
        weight: Number(value[1]),
        italic: value[2] === "i",
      }
    : undefined;
}
function normalizeFirstFontFamily(fontStack: string): string {
  return (fontStack.split(",")[0] ?? "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();
}
function getAvailableFontVariants(
  fonts: unknown[],
  familyName: string,
): FontVariant[] | undefined {
  let value = normalizeFirstFontFamily(familyName).toLowerCase(),
    entries: Map<string, FontVariant> = new Map();
  // 字体记录由预览帧的 document.fonts 收集，字段形状固定，仍逐项做 typeof 校验。
  for (let font of fonts as FontFaceRecord[]) {
    if (
      typeof font?.family != "string" ||
      typeof font.weight != "string" ||
      typeof font.style != "string" ||
      font.status === "error" ||
      normalizeFirstFontFamily(font.family).toLowerCase() !== value
    )
      continue;
    let isItalic = /^(?:italic|oblique)/.test(font.style.trim()),
      weightText = font.weight.trim(),
      weightRange = /^(\d+(?:\.\d+)?)(?:\s+(\d+(?:\.\d+)?))?$/.exec(
        weightText,
      ),
      minWeight =
        weightText === "normal"
          ? 400
          : weightText === "bold"
            ? 700
            : weightRange
              ? Number(weightRange[1])
              : NaN;
    if (!Number.isFinite(minWeight)) continue;
    let maxWeight =
        weightRange?.[2] !== undefined ? Number(weightRange[2]) : minWeight,
      matchingWeights = TypographyFontVariantsItems.filter(
        (weight: number) =>
          weight >= Math.min(minWeight, maxWeight) &&
          weight <= Math.max(minWeight, maxWeight),
      );
    for (let weight of (matchingWeights.length > 0
      ? matchingWeights
      : [normalizeFontWeightHundreds(minWeight)]))
      entries.set(fontVariantKey(weight, isItalic), {
        weight: weight,
        italic: isItalic,
      });
  }
  return entries.size === 0 ? undefined : sortFontVariants(entries.values());
}
function knownWebFontVariants(fontStack: string): FontVariant[] | undefined {
  let value = normalizeFirstFontFamily(fontStack),
    // 目录条目由 font-catalog 构造：{ family, wght: [min,max], statics, italic }。
    fontRecord: KnownWebFontRecord | undefined = getKnownWebFont(value) as KnownWebFontRecord | undefined;
  if (fontRecord !== undefined)
    return (
      fontRecord.wght !== undefined
        ? TypographyFontVariantsItems.filter(
            // 该分支由 wght !== undefined 判断进入；闭包内无法沿用外层对该属性的收窄。
            (weight: number) =>
              weight >= fontRecord.wght![0] && weight <= fontRecord.wght![1],
          )
        : [...(fontRecord.statics ?? [400])]
    ).flatMap(
      (weight: number): FontVariant[] =>
        fontRecord.italic
          ? [
              {
                weight: weight,
                italic: false,
              },
              {
                weight: weight,
                italic: true,
              },
            ]
          : [
              {
                weight: weight,
                italic: false,
              },
            ],
    );
  let familyName = value.toLowerCase();
  if (
    TypographyFontVariantsSubscribers.has(familyName) ||
    familyName === "helvetica neue" ||
    TypographyFontCatalogSerifSansSerifPattern.test(familyName) ||
    /^(?:-apple-system|blinkmacsystemfont)$/.test(familyName)
  )
    return [...DEFAULT_FONT_VARIANTS];
}
function resolveFontVariants(fontStack: string, items?: FontVariant[]): FontVariant[] {
  return (
    knownWebFontVariants(fontStack) ??
    (items !== undefined && items.length > 0
      ? items
      : TypographyFontVariantsFlatMapValue)
  );
}
function includeCurrentFontVariant(
  // 行的 faces 由 resolveFontVariants 或内置变体表产生；行状态把它存为 unknown，这里按该来源断言。
  fontVariants: unknown,
  currentVariant?: { weight: number; italic: boolean },
): FontVariantChoice[] {
  // 来源同上：元素形状固定为 { weight, italic }。
  let value: FontVariant[] = sortFontVariants(fontVariants as FontVariant[]);
  currentVariant !== undefined &&
    !value.some(
      (variant: FontVariant) =>
        variant.weight === normalizeFontWeightHundreds(currentVariant.weight) &&
        variant.italic === currentVariant.italic,
    ) &&
    value.unshift({
      weight: normalizeFontWeightHundreds(currentVariant.weight),
      italic: currentVariant.italic,
    });
  return value.map(
    (variant: FontVariant): FontVariantChoice => ({
      value: fontVariantKey(variant.weight, variant.italic),
      label: fontVariantLabel(variant.weight, variant.italic),
    }),
  );
}
export {
  fontVariantKey,
  fontVariantLabel,
  getAvailableFontVariants,
  includeCurrentFontVariant,
  knownWebFontVariants,
  normalizeFirstFontFamily,
  normalizeFontWeightHundreds,
  parseFontVariantKey,
  resolveFontVariants,
  sortFontVariants,
  TypographyFontVariants100200300Config,
  TypographyFontVariantsFlatMapValue,
  TypographyFontVariantsItems,
  DEFAULT_FONT_VARIANTS,
  TypographyFontVariantsSubscribers,
};
export function installEditorTypographyFontVariants(): () => void {
  return () => {
    TypographyFontVariants100200300Config = {
      100: "Thin",
      200: "Extra light",
      300: "Light",
      400: "Regular",
      500: "Medium",
      600: "Semibold",
      700: "Bold",
      800: "Extra bold",
      900: "Black",
    };
    TypographyFontVariantsFlatMapValue = TypographyFontVariantsItems.flatMap(
      (weight: number): FontVariant[] => [
        {
          weight: weight,
          italic: false,
        },
        {
          weight: weight,
          italic: true,
        },
      ],
    );
    TypographyFontVariantsSubscribers = new Set(
      TypographyFontCatalogItems.map(
        (font: { family: string }): string => font.family.toLowerCase(),
      ),
    );
  };
}
