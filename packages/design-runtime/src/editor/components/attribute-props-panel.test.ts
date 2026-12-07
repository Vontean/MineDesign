import { describe, expect, it } from "vitest";
import {
  inferComponentAttributeMetadata,
  mergeComponentAttributeValues,
  mixedComponentAttributeKeys,
  normalizeComponentColorOptions,
  parseComponentAttributeValue,
  resolveComponentAttributeName,
  serializeComponentAttributeValue,
} from "./attribute-props-panel";

describe("未声明属性的元数据", () => {
  it("按绑定表达式推断布尔、数字与文本", () => {
    expect(
      inferComponentAttributeMetadata({
        selected: "{{ true }}",
        count: "{{ 3 }}",
        label: "{{ title }}",
        "data-id": "42",
      }),
    ).toEqual({
      selected: { editor: "boolean" },
      count: { editor: "float" },
      label: { editor: "text" },
      "data-id": { editor: "text" },
    });
  });
});

describe("属性层的合并", () => {
  it("以第一层为底，绑定值覆盖普通值", () => {
    expect(
      mergeComponentAttributeValues([
        { label: "A", count: "1" },
        { label: "B" },
      ]),
    ).toEqual({ label: "A", count: "1" });
  });

  it("列出各层取值不同的键", () => {
    expect(
      [...mixedComponentAttributeKeys([{ a: "1", b: "2" }, { a: "1", b: "3" }])],
    ).toEqual(["b"]);
  });
});

describe("属性名与值的解析", () => {
  it("已存在的属性沿用原名，否则把大写转成连字符", () => {
    expect(resolveComponentAttributeName("ariaLabel", { ariaLabel: "x" })).toBe("ariaLabel");
    expect(resolveComponentAttributeName("ariaLabel", {})).toBe("aria-label");
  });

  it("解析绑定、字面量与普通文本", () => {
    expect(parseComponentAttributeValue("{{ true }}", {})).toEqual({ value: true, bound: false });
    expect(parseComponentAttributeValue("{{ 12 }}", {})).toEqual({ value: 12, bound: false });
    expect(parseComponentAttributeValue("{{ title }}", {})).toEqual({
      value: undefined,
      bound: true,
    });
    expect(parseComponentAttributeValue("hello", {})).toEqual({ value: "hello", bound: false });
    expect(parseComponentAttributeValue(null, {})).toEqual({ value: undefined, bound: false });
  });

  it("已声明属性按编辑器种类解析", () => {
    expect(parseComponentAttributeValue("false", { editor: "boolean" })).toEqual({
      value: false,
      bound: false,
    });
    expect(parseComponentAttributeValue("2.5", { editor: "float" })).toEqual({
      value: 2.5,
      bound: false,
    });
    expect(parseComponentAttributeValue("off", { editor: "boolean" }, true)).toEqual({
      value: true,
      bound: false,
    });
  });

  it("写回文本：布尔与数字用表达式，数组与空值不写", () => {
    expect(serializeComponentAttributeValue(true)).toBe("{{ true }}");
    expect(serializeComponentAttributeValue(3)).toBe("{{ 3 }}");
    expect(serializeComponentAttributeValue("x")).toBe("x");
    expect(serializeComponentAttributeValue(undefined)).toBeNull();
    expect(serializeComponentAttributeValue([])).toBeNull();
  });

  it("调色板颜色选项不进入单色输入", () => {
    const palette = { editor: "color", options: [["#fff", "#000"], "#f00"] };
    expect(normalizeComponentColorOptions(palette)).toEqual({
      editor: "color",
      options: ["#f00"],
    });
    expect(normalizeComponentColorOptions({ editor: "color", options: ["#f00"] })).toEqual({
      editor: "color",
      options: ["#f00"],
    });
  });
});
