import { describe, expect, it } from "vitest";
import {
  activeBorderSides,
  designSwatchCssVariable,
  editListToStylePairs,
  matchingDesignSwatchName,
  parseOptionalPixelValue,
  readBorderSideWidths,
  serializeOptionalPixelValue,
  sideStyleChanges,
  uniformNonzeroBorderWidth,
  valueForDesignSwatch,
  type QuickPanelStyleIo,
} from "./quick-panel-bindings";

const styleIo = (values: Record<string, string>): QuickPanelStyleIo => ({
  get: (prop) => values[prop],
  set: () => {},
  settle: () => {},
});

describe("像素值", () => {
  it("读取可选的像素值", () => {
    expect(parseOptionalPixelValue("12px")).toBe(12);
    expect(parseOptionalPixelValue(" -3.5 ")).toBe(-3.5);
    expect(parseOptionalPixelValue(undefined)).toBeUndefined();
    expect(parseOptionalPixelValue("auto")).toBeUndefined();
  });

  it("写回像素时保留一位小数", () => {
    expect(serializeOptionalPixelValue(12)).toBe("12px");
    expect(serializeOptionalPixelValue(1.26)).toBe("1.3px");
    expect(serializeOptionalPixelValue(undefined)).toBeUndefined();
  });
});

describe("边框宽度", () => {
  it("缺少单边宽度时退回统一宽度", () => {
    const widths = readBorderSideWidths(
      styleIo({ "border-width": "2px", "border-top-width": "5px" }),
    );
    expect(widths).toEqual({ top: 5, right: 2, bottom: 2, left: 2 });
  });

  it("只在四个非零宽度一致时给出统一值", () => {
    expect(
      uniformNonzeroBorderWidth({ top: 2, right: 2, bottom: 2, left: 2 }),
    ).toBe(2);
    expect(
      uniformNonzeroBorderWidth({ top: 2, right: 3, bottom: 2, left: 2 }),
    ).toBeUndefined();
    expect(uniformNonzeroBorderWidth({ top: 0, right: 0, bottom: 0, left: 0 })).toBeUndefined();
  });

  it("区分全部有边框、没有边框与部分边框", () => {
    expect(activeBorderSides({ top: 1, right: 1, bottom: 1, left: 1 })).toBeUndefined();
    expect(activeBorderSides({ top: 0, right: 0, bottom: 0, left: 0 })).toBeUndefined();
    expect(activeBorderSides({ top: 1, right: 0, bottom: 1, left: 0 })).toEqual([
      "top",
      "bottom",
    ]);
  });
});

describe("样式编辑与色板", () => {
  it("把编辑对象转成样式对", () => {
    expect(
      editListToStylePairs([{ prop: "color", value: "red" }, { prop: "height", value: null }]),
    ).toEqual([
      ["color", "red"],
      ["height", undefined],
    ]);
  });

  it("只输出传入侧边的样式变化", () => {
    expect(sideStyleChanges("padding", { top: 4, left: undefined })).toEqual([
      ["padding-top", "4px"],
      ["padding-left", undefined],
    ]);
  });

  it("设计系统色板名映射到 CSS 变量", () => {
    expect(designSwatchCssVariable("ds:0:accent")).toBe("--accent");
    expect(designSwatchCssVariable("plain")).toBeUndefined();
  });

  it("按颜色或 CSS 变量找回画板色板名", () => {
    const swatches = [
      { name: "accent", color: "#ff0000" },
      { name: "ds:0:accent", color: "#00ff00" },
    ];
    expect(matchingDesignSwatchName(swatches, "#ff0000")).toBe("accent");
    expect(matchingDesignSwatchName(swatches, "var(--accent)")).toBe("ds:0:accent");
    expect(matchingDesignSwatchName(swatches, "#123456")).toBeNull();
  });

  it("有重复变量冲突时使用色板自身的颜色", () => {
    const swatches = [
      { name: "ds:0:accent", color: "#00ff00" },
      { name: "ds:1:accent", color: "#0000ff" },
    ];
    expect(valueForDesignSwatch(swatches, "ds:0:accent", new Set(["--accent"]))).toBe("#00ff00");
    expect(valueForDesignSwatch([{ name: "ds:0:accent", color: "#00ff00" }], "ds:0:accent", new Set(["--accent"]))).toBe(
      "var(--accent)",
    );
  });
});
