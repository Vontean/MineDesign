import { describe, expect, it } from "vitest";
import {
  clampPropStep,
  numericPropValue,
  primitivePropText,
  propColorEditorKind,
  propColorOptionKeys,
  propOptionItems,
  propOptionsFitSegments,
  propStepDecimalPlaces,
  restorePropColorOption,
} from "./prop-editors";

describe("属性值格式化", () => {
  it("只把基本类型转成文本", () => {
    expect(primitivePropText("a")).toBe("a");
    expect(primitivePropText(3)).toBe("3");
    expect(primitivePropText(null)).toBe("");
    expect(primitivePropText({ a: 1 })).toBe("");
  });

  it("数字属性接受数字与数字文本，其他值无效", () => {
    expect(numericPropValue("12.5")).toBe(12.5);
    expect(numericPropValue(4)).toBe(4);
    expect(numericPropValue("")).toBeUndefined();
    expect(numericPropValue("x")).toBeUndefined();
    expect(numericPropValue(Number.POSITIVE_INFINITY)).toBeUndefined();
  });
});

describe("刻度与步进", () => {
  it("按步长对齐并限制在 min 与 max 之间", () => {
    expect(clampPropStep(13, 0, 100, 5)).toBe(15);
    expect(clampPropStep(-4, 0, 100, 5)).toBe(0);
    expect(clampPropStep(104, 0, 100, 5)).toBe(100);
    expect(clampPropStep(1.234, 0, 10, 0.1)).toBe(1.2);
  });

  it("步长为 0 时只做范围限制", () => {
    expect(clampPropStep(7, 0, 5, 0)).toBe(5);
  });

  it("从步长文本读出小数位数", () => {
    expect(propStepDecimalPlaces(0.25)).toBe(2);
    expect(propStepDecimalPlaces(1)).toBe(0);
    expect(propStepDecimalPlaces(1e-7)).toBe(0);
  });
});

describe("选项与颜色", () => {
  it("枚举选项保留对象选项的值并用文本标签", () => {
    expect(propOptionItems(["a", 2, { value: "x", label: "X" }])).toEqual([
      { value: "a", label: "a" },
      { value: 2, label: "2" },
      { value: "x", label: "X" },
    ]);
  });

  it("只有纯字符串选项用单色输入，其余用调色板卡片", () => {
    expect(propColorEditorKind([])).toBe("color-well");
    expect(propColorEditorKind(["#fff", "#000"])).toBe("color-well");
    expect(propColorEditorKind([["#fff", "#000"]])).toBe("palette-cards");
  });

  it("颜色键把可解析的颜色归一，无法唯一标识的用占位键", () => {
    expect(propColorOptionKeys(["#FFF"])).toEqual(propColorOptionKeys(["#ffffff"]));
    expect(propColorOptionKeys(["var(--x)"])).toEqual(["\0unkeyable-0"]);
  });

  it("从归一颜色还原原始选项；找不到时退回小写颜色", () => {
    expect(restorePropColorOption(["#FFF"], propColorOptionKeys(["#FFF"]), "#ffffff")).toBe("#FFF");
    expect(restorePropColorOption(["#000"], ["#000000"], "#ABCDEF")).toBe("#abcdef");
  });

  it("分段控件只容纳少量短标签", () => {
    const items = (labels: string[]) => labels.map((label) => ({ value: label, label }));
    expect(propOptionsFitSegments(items(["a"]))).toBe(false);
    expect(propOptionsFitSegments(items(["a", "b"]))).toBe(true);
    expect(propOptionsFitSegments(items(["a".repeat(13), "b"]))).toBe(false);
  });
});
