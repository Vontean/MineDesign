import { describe, expect, it } from "vitest";
import { interpolateLabel, resolveLabel } from "./styles";

describe("表单标签", () => {
  it("用值替换占位符，缺失时保留原占位符", () => {
    expect(interpolateLabel("{count} items", { count: 3 })).toBe("3 items");
    expect(interpolateLabel("{count} items")).toBe("{count} items");
    expect(interpolateLabel("{count} of {total}", { count: 1 })).toBe(
      "1 of {total}",
    );
  });

  it("优先使用解析器结果，解析器缺失或返回空值时回退到文本", () => {
    expect(resolveLabel(() => "本地化", "key", "fallback", {})).toBe("本地化");
    expect(resolveLabel(undefined, "items", "{name} items", { name: "3" })).toBe(
      "3 items",
    );
    expect(resolveLabel(() => undefined, "key", "fallback")).toBe("fallback");
  });
});
