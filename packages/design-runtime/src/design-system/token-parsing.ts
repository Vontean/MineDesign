/** Restored application module; prepare first, initialize in original order. */
import type {
  DesignSystemColor,
  DesignSystemModel,
  DesignSystemSource,
  DesignSystemTheme,
  DesignSystemTokenEntry,
} from "../contracts/design-system";
import { boundedDesignSystemText, createDesignSystemModel, designSystemName, DesignSystemTypeDeclarationsRgbaHslaPattern, groupColorTokens, normalizeColorTokenName, normalizeCssColor } from "./type-declarations";
import { parseTypographyStyles } from "./typography-parsing";

function parseColorDesignSystem(
  designSystemSource?: DesignSystemSource,
  metadata: { title?: unknown; url?: string } = {},
  statsOut?: { total?: number; unresolved?: number; truncated?: number },
): DesignSystemModel | undefined {
  let colorSection = designSystemSource?.color;
  if (
    typeof colorSection != "object" ||
    colorSection === null ||
    !Array.isArray(colorSection.tokens)
  )
    return;
  let themes: Array<DesignSystemTheme | null | undefined> = Array.isArray(colorSection.themes)
      ? colorSection.themes.map((theme): DesignSystemTheme | null | undefined => theme)
      : [],
    themeIds: string[] = themes
      .map(
        (theme: DesignSystemTheme | null | undefined): string | undefined =>
          typeof theme?.id == "string" ? theme.id.toLowerCase() : undefined,
      )
      .filter((themeId: string | undefined): themeId is string => themeId !== undefined),
    themeIndexById: Map<string, number> = new Map();
  themeIds.forEach((themeId: string, themeIndex: number): void => {
    themeIndexById.has(themeId) || themeIndexById.set(themeId, themeIndex);
  });
  let rawTokenValues: Map<string, string> = new Map();
  for (let tokenEntry of colorSection.tokens) {
    let tokenRecord: DesignSystemTokenEntry | null | undefined = tokenEntry,
      tokenName = normalizeColorTokenName(tokenRecord?.name);
    if (tokenName === undefined || rawTokenValues.has(tokenName)) continue;
    let rawValue = tokenRecord?.value,
      defaultValue: string | undefined = typeof rawValue == "string" ? rawValue : undefined;
    if (
      typeof rawValue == "object" &&
      rawValue !== null &&
      !Array.isArray(rawValue)
    ) {
      let themeValuesById: Map<string, unknown> = new Map(
          Object.entries(rawValue as Record<string, unknown>).map(
            ([themeKey, themeColor]): [string, unknown] => [
              themeKey.toLowerCase(),
              themeColor,
            ],
          ),
        ),
        bestThemeIndex = 1 / 0;
      for (let [themeId, themeColor] of themeValuesById) {
        if (typeof themeColor != "string") continue;
        let entry = themeIndexById.get(themeId);
        (entry !== undefined
          ? entry < bestThemeIndex
          : bestThemeIndex === 1 / 0 && defaultValue === undefined) &&
          ((defaultValue = themeColor), entry !== undefined && (bestThemeIndex = entry));
      }
    }
    rawTokenValues.set(tokenName, typeof defaultValue == "string" ? defaultValue.trim() : "");
  }
  let resolveColor = (colorText: string, depth: number): string | undefined => {
      let referencedName = /^\{(.+)\}$/.exec(colorText)?.[1];
      if (referencedName === undefined) return normalizeCssColor(colorText);
      let entry = rawTokenValues.get(
        normalizeColorTokenName(referencedName) ?? "",
      );
      return entry !== undefined && depth < 16
        ? resolveColor(entry, depth + 1)
        : undefined;
    },
    resolvedColors: Map<string, string> = new Map(),
    state = {
      total: rawTokenValues.size,
      unresolved: 0,
      truncated: 0,
    };
  for (let [tokenName, rawColor] of rawTokenValues) {
    let resolvedColor = resolveColor(rawColor, 0);
    resolvedColor === undefined
      ? state.unresolved++
      : resolvedColors.size >= 600
        ? state.truncated++
        : resolvedColors.set(tokenName, resolvedColor);
  }
  statsOut !== undefined && Object.assign(statsOut, state);
  let colorNames: string[] = [...rawTokenValues]
      .filter(
        ([tokenName, rawColor]: [string, string]): boolean =>
          resolvedColors.has(tokenName) ||
          DesignSystemTypeDeclarationsRgbaHslaPattern.test(rawColor),
      )
      .map(([tokenName]: [string, string]): string => tokenName),
    colorGroups: DesignSystemColor[] = groupColorTokens(colorNames).flatMap(
      (group: { label: string; names: string[] }): DesignSystemColor[] =>
        group.names.flatMap(
          (tokenName: string): DesignSystemColor[] =>
            resolvedColors.has(tokenName)
              ? [
                  {
                    name: tokenName,
                    // has 已确认这个 token 有解析结果。
                    value: resolvedColors.get(tokenName)!,
                    group: group.label,
                  },
                ]
              : [],
        ),
    ),
    defaultTheme = themes.find(
      (theme: DesignSystemTheme | null | undefined): boolean => typeof theme?.id == "string",
    );
  return createDesignSystemModel(
    boundedDesignSystemText(metadata.title, 80) ??
      designSystemName(designSystemSource),
    metadata.url,
    typeof defaultTheme?.name == "string" ? defaultTheme.name : defaultTheme?.id,
    colorGroups,
  );
}
function parseCompleteDesignSystem(
  designSystemSource?: DesignSystemSource,
  metadata: { title?: unknown; url?: string } = {},
  statsOut?: { total?: number; unresolved?: number; truncated?: number },
): DesignSystemModel | undefined {
  let colorSystem = parseColorDesignSystem(designSystemSource, metadata, statsOut),
    typographyStyles = parseTypographyStyles(designSystemSource);
  return typographyStyles.length === 0
    ? colorSystem
    : colorSystem !== undefined
      ? {
          ...colorSystem,
          type: typographyStyles,
        }
      : createDesignSystemModel(
          boundedDesignSystemText(metadata.title, 80) ??
            designSystemName(designSystemSource),
          metadata.url,
          undefined,
          [],
          typographyStyles,
        );
}
export {
  parseColorDesignSystem,
  parseCompleteDesignSystem,
};
