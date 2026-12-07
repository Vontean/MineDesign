import { describe, expect, it } from "vitest";
import {
  collectCaptureWarnings,
  countMatchingExportWarnings,
  dataUrlToBytes,
  describeCaptureFailure,
  EMBED_FAILURE_WARNING_PHRASES,
  FONT_FALLBACK_WARNING_PHRASES,
  mergeExportWarnings,
} from "./capture-warnings";

describe("dataUrlToBytes", () => {
  it("解码 base64 data URL", () => {
    expect(Array.from(dataUrlToBytes("data:image/png;base64,AQID"))).toEqual([1, 2, 3]);
  });
  it("不是 base64 或解码失败时返回空数组", () => {
    expect(dataUrlToBytes("data:text/plain,abc")).toHaveLength(0);
    expect(dataUrlToBytes("data:image/png;base64,***")).toHaveLength(0);
    expect(dataUrlToBytes("nothing")).toHaveLength(0);
  });
});

describe("警告匹配", () => {
  const warnings = ["image could not be embedded: a.png", "fonts may fall back", "other", 3];
  it("按关键词逐条计数，非数组为 0", () => {
    expect(countMatchingExportWarnings(warnings, EMBED_FAILURE_WARNING_PHRASES)).toBe(1);
    expect(countMatchingExportWarnings(warnings, FONT_FALLBACK_WARNING_PHRASES)).toBe(1);
    expect(countMatchingExportWarnings(undefined, EMBED_FAILURE_WARNING_PHRASES)).toBe(0);
  });
  it("mergeExportWarnings 只追加多出来的次数", () => {
    expect(mergeExportWarnings(["a"], ["a", "a", "b"])).toEqual(["a", "a", "b"]);
  });
  it("collectCaptureWarnings 并入截图结果里匹配的警告", () => {
    expect(collectCaptureWarnings([], { w: warnings }, EMBED_FAILURE_WARNING_PHRASES)).toEqual(["image could not be embedded: a.png"]);
    expect(collectCaptureWarnings(["x"], null, EMBED_FAILURE_WARNING_PHRASES)).toEqual(["x"]);
  });
});

describe("describeCaptureFailure", () => {
  it("把截图失败翻译成给用户的原因", () => {
    expect(describeCaptureFailure(new Error("executeJavaScript timed out"))).toContain("too long");
    expect(describeCaptureFailure(new Error("preview is blocked"))).toContain("stopped");
    expect(describeCaptureFailure(new Error("svg load failed"))).toContain("HTML");
    expect(describeCaptureFailure("x")).toContain("hit an error");
  });
});
