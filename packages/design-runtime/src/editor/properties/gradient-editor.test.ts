import { describe, expect, it } from "vitest";
import {
  normalizedGradientStops,
  PropertiesGradientEditorLabel,
  PropertiesGradientEditorTest,
} from "./gradient-value";

describe("渐变色标", () => {
  it("首尾补 0 与 100，中间位置按比例补齐", () => {
    expect(normalizedGradientStops([{ color: "#000" }, { color: "#fff" }])).toEqual([0, 100]);
    expect(normalizedGradientStops([{ pos: 0 }, { color: "#888" }, { pos: 100 }])).toEqual([0, 50, 100]);
  });

  it("位置夹在 0–100 并保持不倒退", () => {
    expect(normalizedGradientStops([{ pos: 80 }, { pos: 20 }, { pos: 120 }])).toEqual([80, 80, 100]);
  });

  it("颜色文本规范成大写十六进制，其余保持原样", () => {
    expect(PropertiesGradientEditorTest(" #abc ")).toBe("#ABC");
    expect(PropertiesGradientEditorTest("var(--brand)")).toBe("var(--brand)");
  });

  it("没有标签时把名称首字母大写", () => {
    expect(PropertiesGradientEditorLabel({ name: "brand" })).toBe("Brand");
    expect(PropertiesGradientEditorLabel({ name: "brand", label: "品牌" })).toBe("品牌");
  });
});
