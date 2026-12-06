import { describe, expect, it } from "vitest";
import {
  hasSelectionQuickActions,
  parseQuickActionNumber,
  propertySidebarActionState,
  quickActionPaintAndSeed,
  toggleUnderlineDecoration,
} from "./selection-quick-actions";

describe("属性侧栏按钮状态", () => {
  it("侧栏已显示时隐藏，跨文件时禁用并说明原因", () => {
    expect(propertySidebarActionState(true, false)).toBe("hidden");
    expect(propertySidebarActionState(false, true)).toBe("disabled-with-reason");
    expect(propertySidebarActionState(false, false)).toBe("enabled");
  });
});

describe("是否需要快捷操作条", () => {
  const empty = {
    text: 0,
    shape: 0,
    line: 0,
    sidebarVisible: false,
  };

  it("有文字编辑、跨文件或任意类型选中时显示", () => {
    expect(hasSelectionQuickActions({ ...empty, textEdit: { formats: {} } })).toBe(true);
    expect(hasSelectionQuickActions({ ...empty, crossFile: {} })).toBe(true);
    expect(hasSelectionQuickActions({ ...empty, text: 1 })).toBe(true);
    expect(hasSelectionQuickActions({ ...empty, box: 1 })).toBe(true);
    expect(hasSelectionQuickActions({ ...empty, image: 1 })).toBe(true);
    expect(hasSelectionQuickActions({ ...empty, other: 1 })).toBe(true);
  });

  it("没有选中内容时由属性按钮是否可见决定", () => {
    expect(hasSelectionQuickActions(empty)).toBe(true);
    expect(hasSelectionQuickActions({ ...empty, sidebarVisible: true })).toBe(false);
  });
});

describe("颜色画笔与色板", () => {
  it("显式颜色优先于继承颜色", () => {
    expect(quickActionPaintAndSeed("#ff0000", "#00ff00", "#000000")).toEqual({
      paint: "#ff0000",
      seed: "#ff0000",
    });
  });

  it("非字面量颜色退回继承颜色与种子", () => {
    expect(quickActionPaintAndSeed("var(--x)", "#00ff00", "#000000")).toEqual({
      paint: "#00ff00",
      seed: "#00ff00",
    });
    expect(quickActionPaintAndSeed(undefined, undefined, "#123456")).toEqual({
      paint: undefined,
      seed: "#123456",
    });
  });

  it("透明颜色不画笔，但仍保留字面量种子", () => {
    expect(quickActionPaintAndSeed("rgba(0,0,0,0)", "#00ff00", "#000000")).toEqual({
      paint: undefined,
      seed: "rgba(0,0,0,0)",
    });
  });

});

describe("小的文本工具", () => {
  it("读取数字或数字文本", () => {
    expect(parseQuickActionNumber("12px")).toBe(12);
    expect(parseQuickActionNumber(3)).toBe(3);
    expect(parseQuickActionNumber(null)).toBeUndefined();
  });

  it("切换下划线时保留删除线与上划线", () => {
    expect(toggleUnderlineDecoration("none")).toBe("underline");
    expect(toggleUnderlineDecoration("underline line-through")).toBe("line-through");
    expect(toggleUnderlineDecoration("overline")).toBe("underline overline");
  });
});
