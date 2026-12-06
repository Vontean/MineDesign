import { describe, expect, it } from "vitest";
import { mergeDesignSystemSwatches, normalizeColorSwatches, normalizedPaintKey, samePaint } from "./color-swatches";

describe("配色选项", () => {
  it("同一颜色的不同写法得到同一个键", () => {
    expect(samePaint("#000000", "#000")).toBe(true);
    expect(samePaint("rgb(0, 0, 0)", "#000000ff")).toBe(true);
    expect(samePaint("#000000", "#ffffff")).toBe(false);
    expect(normalizedPaintKey("#000")).toBe(normalizedPaintKey("black"));
  });

  it("统一字符串、value 形式与标准配色，可前置「无」", () => {
    const normalized = normalizeColorSwatches(["red", { name: "primary", value: "#111111", picks: "brand" }], true, "本项不可用");
    expect(normalized.map((swatch) => [swatch.name, swatch.color])).toEqual([
      [":none", "transparent"],
      ["red", "red"],
      ["primary", "#111111"],
    ]);
    expect(normalized[0].empty).toBe(true);
    expect(normalized[0].disabledReason).toBe("本项不可用");
    expect(normalized[2].picks).toBe("brand");
  });

  it("设计系统里实际用到的变量颜色带 picks 并入，并按变量名匹配已有配色", () => {
    const swatches = normalizeColorSwatches([{ name: "--brand", value: "#ff0000", label: "--brand" }, { name: "other", value: "#00ff00" }]);
    const merged = mergeDesignSystemSwatches(
      { label: "设计系统", colors: ["var(--brand, #ff0000)", "#123456"] },
      swatches,
    );
    expect(merged.map((swatch) => swatch.name)).toEqual(["used:--brand", "--brand", "other"]);
    expect(merged[0].picks).toBe("--brand");
    expect(merged[0].group).toBe("设计系统");
  });

  it("没有设计系统颜色时原样返回", () => {
    const swatches = normalizeColorSwatches(["red"]);
    expect(mergeDesignSystemSwatches(undefined, swatches)).toEqual(swatches);
    expect(mergeDesignSystemSwatches({ colors: [] }, swatches)).toEqual(swatches);
  });
});
