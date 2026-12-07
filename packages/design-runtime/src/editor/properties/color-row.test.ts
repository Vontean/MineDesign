import { describe, expect, it } from "vitest";
import { backgroundWellValue } from "./color-row";

describe("颜色井", () => {
  it("混合时显示空井", () => {
    expect(backgroundWellValue({ prop: "color", mixed: true })).toEqual({ empty: true });
  });

  it("优先作者颜色，变量或非字面量颜色退回回退颜色", () => {
    expect(backgroundWellValue({ prop: "color", value: "#ff0000", fallback: "#00ff00" })).toEqual({ css: "#ff0000", empty: false });
    expect(backgroundWellValue({ prop: "color", value: "var(--brand)", fallback: "#00ff00" })).toEqual({ css: "#00ff00", empty: false });
    expect(backgroundWellValue({ prop: "color", value: "currentColor", fallback: "#00ff00" })).toEqual({ css: "currentColor", empty: false });
    expect(backgroundWellValue({ prop: "color", value: "", fallback: "" })).toEqual({ empty: true });
  });
});
