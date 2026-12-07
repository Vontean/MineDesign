import type { ColorTheme, NormalizedTokens } from "../../contracts";
import { isDarkPreviewTheme } from "./theme";
import { isColorLiteral, resolveColorTokenValue } from "../../model/tokens";

const BACKGROUND_COLOR_TOKEN_PATTERNS: RegExp[] = [
  /^bg-?100$/,
  /^(background|bg|page|canvas|paper)$/,
  /^bg-?(base|page|default|primary)$/,
  /^(surface|bg)-?(1|base)$/,
];
const SURFACE_COLOR_TOKEN_PATTERNS: RegExp[] = [
  /^bg-?0{1,3}$/,
  /^(surface|card|panel)$/,
  /^(surface|bg)-?(0|raised|card|elevated)$/,
  /^bg-?(card|raised|surface)$/,
];/**
 * 为每个主题挑出预览区底色：页面底（well）与卡片面（card）。
 * 取 token 里名字符合约定的背景色（解析到该主题的值）；找不到就用深色或浅色的默认值。
 * @returns 以主题 id 为键的底色表
 */
function previewThemeGroundColors(
  tokens: NormalizedTokens,
  themes: ColorTheme[],
) {
  let findColor = (patterns: RegExp[], colorName: string) => {
      for (let value of patterns) {
        let token = tokens.color.tokens.find((candidate) =>
            value.test(candidate.name),
          ),
          tokenValue =
            token !== undefined
              ? resolveColorTokenValue(token, colorName, tokens)
              : undefined;
        if (tokenValue !== undefined && isColorLiteral(tokenValue)) {
          return tokenValue;
        }
      }
      return;
    },
    grounds: Record<
      string,
      {
        well: string;
        card: string;
      }
    > = {};
  for (let value of themes) {
    let isDarkTheme = isDarkPreviewTheme(value);
    grounds[value.id] = {
      well:
        findColor(BACKGROUND_COLOR_TOKEN_PATTERNS, value.id) ??
        (isDarkTheme ? "#1f1e1d" : "#f0eee6"),
      card:
        findColor(SURFACE_COLOR_TOKEN_PATTERNS, value.id) ??
        (isDarkTheme ? "#30302e" : "#ffffff"),
    };
  }
  return grounds;
}
export { previewThemeGroundColors };
