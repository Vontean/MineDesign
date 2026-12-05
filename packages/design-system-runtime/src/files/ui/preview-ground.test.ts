import { expect, it } from "vitest";
import { parseTokens } from "../../model/tokens";
import { previewThemeGroundColors } from "./preview-ground";

const themes = [{ id: "light", name: "浅色" }, { id: "dark", name: "深色" }];

it("取名字符合约定的背景 token，页面底与卡片面分别查找", () => {
  const tokens = parseTokens({
    color: {
      themes,
      tokens: [
        { name: "background", value: { light: "#F5F5F5", dark: "#101010" } },
        { name: "card", value: { light: "#FFFFFF", dark: "#202020" } },
      ],
    },
  });
  expect(previewThemeGroundColors(tokens, themes)).toEqual({
    light: { well: "#f5f5f5", card: "#ffffff" },
    dark: { well: "#101010", card: "#202020" },
  });
});

it("沿别名取到该主题下的值", () => {
  const tokens = parseTokens({
    color: { themes, tokens: [{ name: "paper", value: "{base}" }, { name: "base", value: { light: "#eeeeee", dark: "#111111" } }] },
  });
  expect(previewThemeGroundColors(tokens, themes).dark.well).toBe("#111111");
});

it("没有符合约定的 token 时按主题明暗给默认底色", () => {
  const tokens = parseTokens({ color: { themes, tokens: [{ name: "ink", value: "#000000" }] } });
  expect(previewThemeGroundColors(tokens, themes)).toEqual({
    light: { well: "#f0eee6", card: "#ffffff" },
    dark: { well: "#1f1e1d", card: "#30302e" },
  });
});
