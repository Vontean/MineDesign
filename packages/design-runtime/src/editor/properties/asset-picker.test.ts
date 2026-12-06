import { describe, expect, it } from "vitest";
import { escapeCssUrl, resolveAssetPreviewUrl } from "./asset-picker";

describe("素材预览", () => {
  it("引号、括号、反斜杠和空白转成百分号编码", () => {
    expect(escapeCssUrl('a"b(c) d\\e')).toBe("a%22b%28c%29%20d%5ce");
  });

  it("远程、data 与 blob 地址原样返回，空值为 null", () => {
    expect(resolveAssetPreviewUrl("/project", "https://example.com/a.png")).toBe("https://example.com/a.png");
    expect(resolveAssetPreviewUrl("/project", "data:image/png;base64,abc")).toBe("data:image/png;base64,abc");
    expect(resolveAssetPreviewUrl("/project", "blob:abc")).toBe("blob:abc");
    expect(resolveAssetPreviewUrl("/project", "")).toBeNull();
    expect(resolveAssetPreviewUrl("/project", undefined)).toBeNull();
  });
});
