import { describe, expect, it } from "vitest";
import { describeTweakValue, hasTweakValueEditor } from "./artboard-tweaks";

describe("Tweaks 芯片描述", () => {
  it("颜色值给出可渲染的颜色", () => {
    expect(describeTweakValue({ editor: "color" }, " #ff0000 ")).toEqual({
      color: "#ff0000",
    });
    expect(describeTweakValue({ editor: "color" }, ["#00ff00", "#000000"])).toEqual({
      color: "#00ff00",
    });
    expect(describeTweakValue({ editor: "color" }, null)).toEqual({ color: null });
  });

  it("布尔值显示 On 或 Off", () => {
    expect(describeTweakValue({ editor: "boolean" }, true)).toEqual({ text: "On" });
    expect(describeTweakValue({ editor: "boolean" }, false)).toEqual({ text: "Off" });
  });

  it("枚举按选项标签显示，未知值退回文本", () => {
    const meta = { editor: "enum", options: [{ value: "sm", label: "Small" }, "lg"] };
    expect(describeTweakValue(meta, "sm")).toEqual({ text: "Small" });
    expect(describeTweakValue(meta, "md")).toEqual({ text: "md" });
  });

  it("数字带单位显示，无效数字显示破折号", () => {
    expect(describeTweakValue({ editor: "float", unit: "px" }, 12)).toEqual({ text: "12 px" });
    expect(describeTweakValue({ editor: "int" }, "x")).toEqual({ text: "\u2014" });
    expect(describeTweakValue({ editor: "range" }, undefined)).toEqual({ text: "\u2014" });
  });

  it("文本与其他类型不出现在芯片值里", () => {
    expect(describeTweakValue({ editor: "text" }, "hello")).toEqual({});
  });
});

describe("Tweaks 值编辑器", () => {
  it("颜色与文本不用专门的值编辑器", () => {
    expect(hasTweakValueEditor({ editor: "color" })).toBe(false);
    expect(hasTweakValueEditor({ editor: "text" })).toBe(false);
    expect(hasTweakValueEditor({})).toBe(false);
  });

  it("布尔、数字、范围与枚举使用专门编辑器", () => {
    for (const editor of ["boolean", "int", "float", "range", "enum"])
      expect(hasTweakValueEditor({ editor })).toBe(true);
  });
});
