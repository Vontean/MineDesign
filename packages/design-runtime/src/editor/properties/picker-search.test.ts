import { describe, expect, it } from "vitest";
import { pickerSearchInitialIndex, pickerSearchMatches } from "./picker-search";

describe("选择器搜索", () => {
  it("空搜索词匹配全部，忽略大小写并跳过未提供的候选", () => {
    expect(pickerSearchMatches("", "Alpha")).toBe(true);
    expect(pickerSearchMatches("  ", "Alpha")).toBe(true);
    expect(pickerSearchMatches("ph", "Alpha", undefined)).toBe(true);
    expect(pickerSearchMatches("PH", undefined, "Alpha")).toBe(true);
    expect(pickerSearchMatches("beta", "Alpha")).toBe(false);
  });

  it("优先完全匹配，其次前缀匹配，否则落到第一项", () => {
    expect(pickerSearchInitialIndex("small caps", ["Small", "Small Caps", "Large"])).toBe(1);
    expect(pickerSearchInitialIndex("sma", ["Large", "Small", "Small Caps"])).toBe(1);
    expect(pickerSearchInitialIndex("missing", ["A", "B"])).toBe(0);
  });
});
