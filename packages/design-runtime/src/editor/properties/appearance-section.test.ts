import { describe, expect, it } from "vitest";
import {
  filterLongTailProperties,
  isLongTailPropertyVisible,
  PropertiesAppearanceSectionFallback,
  type AppearanceRow,
} from "./appearance-section";

const row = (overrides: Partial<AppearanceRow>): AppearanceRow => ({ prop: "x", ...overrides });

describe("外观区块的长尾属性", () => {
  it("普通属性始终显示，长尾属性只在有值、混合或强制显示时出现", () => {
    expect(isLongTailPropertyVisible(row({}), new Set())).toBe(true);
    const longTail = row({ spec: { longTail: true } });
    expect(isLongTailPropertyVisible(longTail, new Set())).toBe(false);
    expect(isLongTailPropertyVisible({ ...longTail, value: "1px" }, new Set())).toBe(true);
    expect(isLongTailPropertyVisible({ ...longTail, mixed: true }, new Set())).toBe(true);
    expect(isLongTailPropertyVisible(longTail, new Set(["x"]))).toBe(true);
  });

  it("过滤后得到可添加的隐藏长尾行，includeVisible 时返回全部", () => {
    const rows = [
      row({ prop: "color" }),
      row({ prop: "width", spec: { longTail: true } }),
      row({ prop: "height", spec: { longTail: true }, value: "10px" }),
    ];
    expect(filterLongTailProperties(rows, new Set()).map(({ prop }) => prop)).toEqual(["width"]);
    expect(filterLongTailProperties(rows, new Set(), true).map(({ prop }) => prop)).toEqual(["color", "width", "height"]);
  });

  it("回退值按默认单位格式化", () => {
    expect(PropertiesAppearanceSectionFallback(row({ fallback: "4px" }), "px")).toBe("4");
    expect(PropertiesAppearanceSectionFallback(row({ fallback: "4rem" }), "px")).toBe("4rem");
    expect(PropertiesAppearanceSectionFallback(row({ fallback: "" }), "px")).toBe("");
  });
});
