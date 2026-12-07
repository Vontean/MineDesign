import { describe, expect, it } from "vitest";
import {
  changedStyleBag,
  clampStyleField,
  createStyleBagEditor,
  equalStyleBags,
  propertyEffectLabel,
  propertyResetPatch,
  removeStyleBagValue,
  replaceStyleBagValue,
} from "./style-bag";

describe("样式包", () => {
  it("递归比较对象与数组，不把不同结构视为相等", () => {
    expect(equalStyleBags({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] })).toBe(true);
    expect(equalStyleBags({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(equalStyleBags({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
    expect(equalStyleBags(null, undefined)).toBe(false);
  });

  it("删除最后一个字段时回到 undefined", () => {
    expect(removeStyleBagValue({ a: 1 }, "a")).toBeUndefined();
    expect(removeStyleBagValue({ a: 1, b: 2 }, "a")).toEqual({ b: 2 });
  });

  it("替换边框宽度时清掉对应的四边", () => {
    expect(replaceStyleBagValue({ borderTopWidth: 1, borderRightWidth: 2, color: "red" }, "borderWidth", 3)).toEqual({
      color: "red",
      borderWidth: 3,
    });
    expect(replaceStyleBagValue({ borderWidth: 3 }, "borderWidth", undefined)).toBeUndefined();
  });

  it("重置补丁同时写入关联字段", () => {
    expect(propertyResetPatch("borderWidth", undefined)).toEqual({
      borderTopWidth: undefined,
      borderRightWidth: undefined,
      borderBottomWidth: undefined,
      borderLeftWidth: undefined,
      borderWidth: undefined,
    });
  });

  it("数值按校验器类型取整并夹在范围内", () => {
    expect(clampStyleField({ kind: "len", lo: 0, hi: 10 }, 4.26)).toBe(4.3);
    expect(clampStyleField({ kind: "num", lo: 0, hi: 1 }, 0.123456)).toBe(0.1235);
    expect(clampStyleField({ kind: "int", lo: 0, hi: 10, step: 2 }, 5)).toBe(6);
    expect(clampStyleField({ kind: "num", lo: 2, hi: 3 }, 9)).toBe(3);
    expect(clampStyleField({ kind: "num", lo: 2, hi: 3 }, Number.NaN)).toBe(2);
  });

  it("没有配置的属性名按驼峰拆成可读标题", () => {
    expect(propertyEffectLabel("boxShadow")).toBe("Drop shadow");
    expect(propertyEffectLabel("someNewProp")).toBe("Some new prop");
  });

  it("提交编辑器只在值变化时回调，清除时合并重置补丁", () => {
    const commits: Array<[Record<string, unknown> | undefined, Record<string, unknown>]> = [];
    const editor = createStyleBagEditor({
      kind: "paragraph",
      bag: { color: "red", fontSize: 12 },
      onCommit: (bag, patch) => commits.push([bag, patch]),
      mixedKeys: new Set(["color"]),
    });
    editor.commit("color", "red");
    expect(commits).toEqual([[{ color: "red", fontSize: 12 }, { color: "red" }]]);
    editor.commit("fontSize", 14);
    expect(commits[1]).toEqual([{ color: "red", fontSize: 14 }, { fontSize: 14 }]);
    editor.clear(["color"]);
    expect(commits[2]).toEqual([{ fontSize: 12 }, { color: undefined }]);
  });

  it("变化检测返回新的样式包", () => {
    expect(changedStyleBag({ a: 1 }, "a", 1)).toBeUndefined();
    expect(changedStyleBag({ a: 1 }, "a", 2)).toEqual({ next: { a: 2 } });
  });
});
