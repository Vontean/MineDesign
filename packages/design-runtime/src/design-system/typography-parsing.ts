/** Restored application module; prepare first, initialize in original order. */
import type {
  DesignSystemFamily,
  DesignSystemSource,
  DesignSystemTypeGroup,
  DesignSystemTypeStyle,
  DesignSystemTypeStyleInput,
  TypographyLength,
} from "../contracts/design-system";
import { DesignSystemTypeDeclarationsAZaZAZaZPattern } from "./type-declarations";

const DesignSystemTypographyParsingLimit = 80;
const maxTypographyGroups = 12;
const maxFontFamilies = 12;
const DesignSystemTypographyParsingConstant = 120;
const DesignSystemTypographyParsingPattern =
  /^(-?\d{1,4}(?:\.\d{1,6})?)(px|rem|em|%)$/;
const safeFontFamilyPattern = /^[^;{}<>()\\\r\n\f]{1,200}$/;
const DesignSystemTypographyParsingHandler = (numericValue: number): number =>
  Math.round(numericValue * 1e3) / 1e3;
const typographyLengthToPixels = (length: TypographyLength): number =>
  length.unit === "rem" || length.unit === "em" ? length.n * 16 : length.n;
const DesignSystemTypographyParsing300330400Config: Record<number, string> = {
  300: "Light",
  330: "Book",
  400: "Regular",
  430: "Text",
  500: "Medium",
  600: "Semibold",
  700: "Bold",
  800: "Heavy",
};
function isSafeFontFamily(fontFamily: string): boolean {
  if (
    !safeFontFamilyPattern.test(fontFamily) ||
    fontFamily.includes("/*") ||
    fontFamily.includes("*/")
  )
    return false;
  let openQuote: string | null = null;
  for (let character of fontFamily)
    openQuote === null
      ? (openQuote = character === '"' || character === "'" ? character : null)
      : character === openQuote && (openQuote = null);
  return openQuote === null;
}
function parseTypographyLength(lengthInput?: unknown): TypographyLength | undefined {
  if (typeof lengthInput == "number")
    return Number.isFinite(lengthInput) && Math.abs(lengthInput) < 1e4
      ? {
          n: DesignSystemTypographyParsingHandler(lengthInput),
          unit: "px",
        }
      : undefined;
  if (typeof lengthInput != "string") return;
  let lengthText = lengthInput.trim().toLowerCase();
  if (lengthText === "0")
    return {
      n: 0,
      unit: "px",
    };
  let lengthMatch = DesignSystemTypographyParsingPattern.exec(lengthText);
  return lengthMatch === null
    ? undefined
    : {
        n: Number(lengthMatch[1]),
        unit: lengthMatch[2],
      };
}
function parseTypographyFamily(familyStack: string): DesignSystemFamily {
  let firstFamilyMatch =
      /^\s*(?:"([^"]{1,80})"|'([^']{1,80})'|([A-Za-z0-9 _-]{1,80}))/.exec(
        familyStack,
      ),
    lastFamilyName = (familyStack.split(",").pop() ?? "")
      .trim()
      .replace(/^["']|["']$/g, "")
      .toLowerCase(),
    genericFamily: DesignSystemFamily["generic"] = /mono/.test(lastFamilyName)
      ? "mono"
      : /(^|ui-)serif$/.test(lastFamilyName)
        ? "serif"
        : "sans";
  return {
    name: (firstFamilyMatch?.[1] ?? firstFamilyMatch?.[2] ?? firstFamilyMatch?.[3] ?? "").trim(),
    stack: familyStack,
    generic: genericFamily,
  };
}
function parseTypographyStyles(designSystemSource?: DesignSystemSource): DesignSystemTypeStyle[] {
  let typeSection = designSystemSource?.type;
  if (typeof typeSection != "object" || typeSection === null) return [];
  let fontFamiliesByKey: Map<string, string> = new Map();
  if (
    typeof typeSection.families == "object" &&
    typeSection.families !== null &&
    !Array.isArray(typeSection.families)
  )
    for (let [familyKey, familyStackText] of Object.entries(typeSection.families)) {
      if (fontFamiliesByKey.size >= maxFontFamilies) break;
      let normalizedFamilyKey = familyKey.trim().toLowerCase();
      DesignSystemTypeDeclarationsAZaZAZaZPattern.test(normalizedFamilyKey) &&
        typeof familyStackText == "string" &&
        isSafeFontFamily(familyStackText.trim()) &&
        fontFamiliesByKey.set(normalizedFamilyKey, familyStackText.trim());
    }
  let normalizeFamilyKey = (familyKey: unknown): string =>
      typeof familyKey == "string" && fontFamiliesByKey.has(familyKey.trim().toLowerCase())
        ? familyKey.trim().toLowerCase()
        : "",
    styles: DesignSystemTypeStyle[] = [],
    seenStyleNames: Set<string> = new Set(),
    groupCount = 0;
  for (let rawGroup of (Array.isArray(typeSection.groups)
    ? typeSection.groups
    : [])) {
    if (groupCount >= maxTypographyGroups) break;
    if (typeof rawGroup != "object" || rawGroup === null || Array.isArray(rawGroup))
      continue;
    // 上一行已确认 rawGroup 是非空对象，可按样式组字段读取。
    let group: DesignSystemTypeGroup = rawGroup;
    groupCount++;
    let groupName: string =
        (typeof group.name == "string"
          ? [...group.name]
              .slice(0, DesignSystemTypographyParsingConstant)
              .join("")
          : "") || "Type",
      groupFamilyKey = normalizeFamilyKey(group.family);
    for (let rawStyle of (Array.isArray(group.styles)
      ? group.styles
      : [])) {
      if (seenStyleNames.size >= DesignSystemTypographyParsingLimit) break;
      if (
        typeof rawStyle != "object" ||
        rawStyle === null ||
        Array.isArray(rawStyle)
      )
        continue;
      // 上面的分支已确认 rawStyle 是非空对象，可按样式字段读取。
      let style: DesignSystemTypeStyleInput = rawStyle,
        styleName: string =
          typeof style.name == "string"
            ? style.name.trim().replace(/^\./, "")
            : "",
        fontSizeLength = parseTypographyLength(style.fontSize);
      if (
        !DesignSystemTypeDeclarationsAZaZAZaZPattern.test(styleName) ||
        seenStyleNames.has(styleName) ||
        fontSizeLength === undefined
      )
        continue;
      seenStyleNames.add(styleName);
      let fontSizePx = DesignSystemTypographyParsingHandler(
        typographyLengthToPixels(fontSizeLength),
      );
      if (fontSizePx <= 0) continue;
      let rawLineHeight =
          typeof style.lineHeight == "string"
            ? style.lineHeight.trim()
            : style.lineHeight,
        lineHeightNumber: number | undefined =
          typeof rawLineHeight == "number"
            ? rawLineHeight
            : typeof rawLineHeight == "string" && /^\d(?:\.\d{1,6})?$/.test(rawLineHeight)
              ? Number(rawLineHeight)
              : undefined,
        lineHeightRatio = 1.4;
      if (lineHeightNumber !== undefined && lineHeightNumber > 0 && lineHeightNumber < 10)
        lineHeightRatio = DesignSystemTypographyParsingHandler(lineHeightNumber);
      else if (typeof rawLineHeight != "string" || lineHeightNumber === undefined) {
        let lineHeightLength = parseTypographyLength(rawLineHeight);
        lineHeightLength !== undefined &&
          (lineHeightRatio =
            lineHeightLength.n >= 0
              ? DesignSystemTypographyParsingHandler(
                  typographyLengthToPixels(lineHeightLength) / fontSizePx,
                )
              : 1.3);
      }
      let rawFontWeight = style.fontWeight,
        fontWeightValue: number =
          typeof rawFontWeight == "number" &&
          Number.isInteger(rawFontWeight) &&
          rawFontWeight >= 1 &&
          rawFontWeight <= 1e3
            ? rawFontWeight
            : typeof rawFontWeight == "string"
              ? rawFontWeight.trim() === "bold"
                ? 700
                : /^(?:[1-9]\d{0,2}|1000)(?:\s+(?:[1-9]\d{0,2}|1000))?$/.test(
                      rawFontWeight.trim(),
                    )
                  ? Number(rawFontWeight.trim().split(/\s+/)[0])
                  : 400
              : 400,
        letterSpacingLength = parseTypographyLength(style.letterSpacing),
        letterSpacingPx: number =
          letterSpacingLength === undefined
            ? 0
            : DesignSystemTypographyParsingHandler(
                letterSpacingLength.unit === "em"
                  ? letterSpacingLength.n * fontSizePx
                  : letterSpacingLength.unit === "%"
                    ? (letterSpacingLength.n / 100) * fontSizePx
                    : letterSpacingLength.unit === "rem"
                      ? letterSpacingLength.n * 16
                      : letterSpacingLength.n,
              ),
        styleFamilyKey = normalizeFamilyKey(style.family) || groupFamilyKey;
      styles.push({
        name: styleName,
        group: groupName,
        fontSize: fontSizePx,
        lineHeight: lineHeightRatio,
        fontWeight: fontWeightValue,
        letterSpacing: letterSpacingPx,
        italic: style.fontStyle === "italic",
        ...(styleFamilyKey !== ""
          ? {
              // normalizeFamilyKey 只在命中 Map 时返回非空键。
              family: parseTypographyFamily(fontFamiliesByKey.get(styleFamilyKey)!),
            }
          : {}),
      });
    }
  }
  return styles;
}
function typographyStyleSubtitle(style: DesignSystemTypeStyle): string {
  let formatNumber = (numericValue: number): string =>
    String(Math.round(numericValue * 10) / 10);
  return (
    (style.family !== undefined && style.family.name !== ""
      ? style.family.name + " \xB7 "
      : "") +
    formatNumber(style.fontSize) +
    "/" +
    String(Math.round(style.fontSize * style.lineHeight)) +
    " \xB7 " +
    (DesignSystemTypographyParsing300330400Config[style.fontWeight] ??
      String(style.fontWeight)) +
    (style.italic ? " \xB7 italic" : "")
  );
}
export {
  DesignSystemTypographyParsing300330400Config,
  DesignSystemTypographyParsingConstant,
  DesignSystemTypographyParsingHandler,
  DesignSystemTypographyParsingLimit,
  DesignSystemTypographyParsingPattern,
  isSafeFontFamily,
  parseTypographyFamily,
  parseTypographyLength,
  parseTypographyStyles,
  typographyLengthToPixels,
  typographyStyleSubtitle,
};
