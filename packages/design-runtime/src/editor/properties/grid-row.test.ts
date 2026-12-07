import { describe, expect, it } from "vitest";
import { parseGridSpan } from "./grid-row";

describe("网格跨度", () => {
  it("只解析 span N 形式，忽略大小写与空白", () => {
    expect(parseGridSpan(" span 3 ")).toBe(3);
    expect(parseGridSpan("SPAN 12")).toBe(12);
  });

  it("其他写法与小于 1 的值返回 null", () => {
    expect(parseGridSpan("3")).toBeNull();
    expect(parseGridSpan("span 0")).toBeNull();
    expect(parseGridSpan("span 100")).toBeNull();
    expect(parseGridSpan(null)).toBeNull();
  });
});
