import { describe, expect, it } from "vitest";
import { PropertiesInspectorFieldReplace, PropertiesInspectorFieldTest } from "./inspector-field";

describe("属性字段名", () => {
  it("把连字符属性转成 DOM 属性名", () => {
    expect(PropertiesInspectorFieldReplace("border-top-width")).toBe("borderTopWidth");
    expect(PropertiesInspectorFieldTest("font-size")).toBe("fontSize");
  });

  it("aria/data 属性保持原名", () => {
    expect(PropertiesInspectorFieldTest("aria-label")).toBe("aria-label");
    expect(PropertiesInspectorFieldTest("data-state")).toBe("data-state");
  });
});
