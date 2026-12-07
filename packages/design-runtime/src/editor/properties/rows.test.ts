import { describe, expect, it } from "vitest";
import {
  PropertiesRowsRgbaPattern,
  rangeFraction,
  rangeValue,
} from "./rows";

describe("范围比例", () => {
  it("把当前值映射到 0–1 并夹住边界", () => {
    expect(rangeFraction(50, 0, 100)).toBe(0.5);
    expect(rangeFraction(-10, 0, 100)).toBe(0);
    expect(rangeFraction(150, 0, 100)).toBe(1);
  });

  it("最大值不大于最小值时返回 0", () => {
    expect(rangeFraction(5, 10, 10)).toBe(0);
    expect(rangeFraction(5, 10, 0)).toBe(0);
  });

  it("缺少参与运算的数值时返回 NaN", () => {
    expect(Number.isNaN(rangeFraction(undefined, 0, 100))).toBe(true);
  });
});

describe("范围取值", () => {
  it("按比例换算并落在区间内", () => {
    expect(rangeValue(0.5, 0, 100, 1)).toBe(50);
    expect(rangeValue(2, 0, 10, 1)).toBe(10);
    expect(rangeValue(-1, 0, 10, 1)).toBe(0);
  });

  it("按步长吸附到最近的刻度", () => {
    expect(rangeValue(0.123, 0, 1, 0.1)).toBeCloseTo(0.1, 10);
  });

  it("步长为 0 或未给出时返回未取整结果", () => {
    expect(rangeValue(0.333, 0, 1, 0)).toBeCloseTo(0.333, 10);
    expect(rangeValue(0.333, 0, 1, undefined)).toBeCloseTo(0.333, 10);
  });

  it("缺少参与运算的数值时返回 NaN", () => {
    expect(Number.isNaN(rangeValue(0.5, undefined, 100, 1))).toBe(true);
  });
});

describe("颜色文本识别", () => {
  it("接受十六进制与 rgb/rgba 写法", () => {
    expect(PropertiesRowsRgbaPattern.test("#abc")).toBe(true);
    expect(PropertiesRowsRgbaPattern.test("#aabbcc")).toBe(true);
    expect(PropertiesRowsRgbaPattern.test("#aabbccdd")).toBe(true);
    expect(PropertiesRowsRgbaPattern.test("rgb(1, 2, 3)")).toBe(true);
    expect(PropertiesRowsRgbaPattern.test("rgba(1, 2, 3, 0.5)")).toBe(true);
  });

  it("拒绝其他颜色写法，非字符串按 test 原语义返回 false", () => {
    expect(PropertiesRowsRgbaPattern.test("red")).toBe(false);
    expect(PropertiesRowsRgbaPattern.test("var(--brand)")).toBe(false);
    expect(
      PropertiesRowsRgbaPattern.test(undefined as unknown as string),
    ).toBe(false);
  });
});
