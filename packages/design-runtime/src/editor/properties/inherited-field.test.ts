import { describe, expect, it } from "vitest";
import {
  inheritedFieldForEdit,
  inheritedFieldsDisabledReason,
  isInheritedInspectorField,
  PropertiesInheritedFieldMixed,
  PropertiesInheritedFieldValue,
  summarizeInheritedFields,
} from "./inherited-field";

describe("继承字段", () => {
  it("有值或混合即视为有内容，混合且来自上层时不算可编辑继承", () => {
    expect(PropertiesInheritedFieldValue({ value: "1px" })).toBe(true);
    expect(PropertiesInheritedFieldValue({ value: "" })).toBe(false);
    expect(PropertiesInheritedFieldValue({ mixed: true })).toBe(true);
    expect(PropertiesInheritedFieldMixed({ value: "1px" })).toBe(true);
    expect(PropertiesInheritedFieldMixed({ mixed: true })).toBe(true);
    expect(PropertiesInheritedFieldMixed({ mixed: true, inheritedFrom: "card" })).toBe(false);
  });

  it("继承字段进入编辑态时清空作者值与来源", () => {
    const edited = inheritedFieldForEdit({ value: "1px", fallback: "2px", inheritedFrom: "card", mixed: false });
    expect(edited).toMatchObject({ value: null, fallback: "1px", companionValue: null });
    expect(isInheritedInspectorField({ value: "1px", inheritedFrom: "card" })).toBe(true);
    expect(isInheritedInspectorField({ value: "1px" })).toBe(false);
  });

  it("汇总继承来源，并区分部分继承", () => {
    expect(summarizeInheritedFields([
      { inheritedFrom: "card" },
      { inheritedFrom: "card, row" },
      { value: "1px" },
    ])).toEqual({ names: ["card", "row"], partly: true });
    expect(inheritedFieldsDisabledReason({ inheritedFrom: "card", disabled: true, whyDisabled: "锁定" })).toBe("锁定");
  });
});
