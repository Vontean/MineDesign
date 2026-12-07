/** Restored application module; prepare first, initialize in original order. */

const TypographyFontFamilySerifSansSerifPattern: RegExp = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|ui-rounded|emoji|math|fangsong|-apple-system|BlinkMacSystemFont)$/i;
const TypographyFontFamilyEmojiSymbolPattern: RegExp = /emoji|symbol/i;
function firstFontFamily(fontStack: string): string {
  return fontStack
    .split(",")[0]
    .trim()
    .replace(/^['"]|['"]$/g, "");
}
function displayFontFamily(fontStack: string): string {
  let value = fontStack
    .split(",")
    .map(
      (fontName: string): string =>
        fontName.trim().replace(/^["']|["']$/g, ""),
    )
    .filter(Boolean);
  return (
    value.find(
      (fontName: string): boolean =>
        !TypographyFontFamilySerifSansSerifPattern.test(fontName) &&
        !TypographyFontFamilyEmojiSymbolPattern.test(fontName),
    ) ??
    value[0] ??
    ""
  );
}
export {
  displayFontFamily,
  firstFontFamily,
  TypographyFontFamilyEmojiSymbolPattern,
  TypographyFontFamilySerifSansSerifPattern,
};
