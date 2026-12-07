// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  bundleStandaloneDesignHtml,
  containsProjectServeAccessToken,
  decodeBinaryBase64,
  decodeExportPathEscapes,
  encodeBinaryBase64,
  formatExportByteSize,
  hasCompressedFileSignature,
  isSuspiciousExportAssetPath,
  parseExportRuntimeAssetPaths,
  parseExportSrcset,
  redactProjectServeAccessToken,
  resolveExportAssetUrl,
  sanitizeExportColor,
} from "./standalone-html";

const tokenPath = `/a/${"a".repeat(64)}.${"1".repeat(8)}-1111-1111-1111-${"1".repeat(12)}.${"2".repeat(8)}-2222-2222-2222-${"2".repeat(12)}.1700000000`;

describe("sanitizeExportColor", () => {
  it("放行 hex、rgb、hsl 与颜色名，其余返回后备值", () => {
    expect(sanitizeExportColor(" #fff ", "x")).toBe("#fff");
    expect(sanitizeExportColor("rgba(0, 0, 0, .5)", "x")).toBe("rgba(0, 0, 0, .5)");
    expect(sanitizeExportColor("red", "x")).toBe("red");
    expect(sanitizeExportColor("url(javascript:1)", "x")).toBe("x");
    expect(sanitizeExportColor(null, "x")).toBe("x");
  });
});

describe("base64 与字节格式", () => {
  it("编码与解码互逆，支持超过一个分块的数据", () => {
    const bytes = new Uint8Array(70000).map((_, index) => index % 251);
    expect(Array.from(decodeBinaryBase64(encodeBinaryBase64(bytes)))).toEqual(Array.from(bytes));
  });
  it("formatExportByteSize 按量级输出", () => {
    expect(formatExportByteSize(12)).toBe("12 B");
    expect(formatExportByteSize(2048)).toBe("2 KB");
    expect(formatExportByteSize(3 * 1024 * 1024)).toBe("3.0 MB");
    expect(formatExportByteSize(1024 * 1024 * 1.01, { ceil: true, binary: true })).toBe("1.1 MiB");
  });
  it("hasCompressedFileSignature 认出 png 与 zip，普通文本不算", () => {
    const png = new Uint8Array([137, 80, 78, 71, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(hasCompressedFileSignature(png)).toBe(true);
    expect(hasCompressedFileSignature(new TextEncoder().encode("hello world, hello"))).toBe(false);
    expect(hasCompressedFileSignature(new Uint8Array(4))).toBe(false);
  });
});

describe("路径与令牌", () => {
  it("parseExportSrcset 拆出候选项", () => {
    expect(parseExportSrcset("a.png 1x, b.png 2x")).toEqual(["a.png 1x", "b.png 2x"]);
    expect(parseExportSrcset("a.png,  b.png")).toEqual(["a.png", "b.png"]);
  });
  it("resolveExportAssetUrl 解析相对引用并保留外部地址", () => {
    expect(resolveExportAssetUrl("img/a.png#x", "pages/index.html")).toBe("pages/img/a.png");
    expect(resolveExportAssetUrl("../a.png", "pages/sub/index.html")).toBe("pages/a.png");
    expect(resolveExportAssetUrl("/root.png", "pages/index.html")).toBe("/root.png");
    expect(resolveExportAssetUrl("https://x.test/a.png", "pages/index.html")).toBe("https://x.test/a.png");
    expect(resolveExportAssetUrl("a.png", "https://x.test/p/index.html")).toBe("https://x.test/p/a.png");
  });
  it("decodeExportPathEscapes 解开实体与转义", () => {
    expect(decodeExportPathEscapes("a&amp;b")).toBe("a&b");
    expect(decodeExportPathEscapes("\\u0041")).toBe("A");
    expect(decodeExportPathEscapes("%41", true)).toBe("A");
  });
  it("识别并抹掉项目服务访问令牌", () => {
    expect(containsProjectServeAccessToken(tokenPath)).toBe(true);
    expect(containsProjectServeAccessToken("/a/b.png")).toBe(false);
    expect(redactProjectServeAccessToken(`/x/_t/${tokenPath.slice(3, tokenPath.length)}/y.png`)).toBe("/x/y.png");
    expect(redactProjectServeAccessToken("/x/y.png?" + tokenPath)).toBe("/x/y.png");
  });
  it("isSuspiciousExportAssetPath 拦截转义与不可见字符", () => {
    expect(isSuspiciousExportAssetPath("a/b.png")).toBe(false);
    expect(isSuspiciousExportAssetPath("a/%2e%2e/b.png")).toBe(true);
    expect(isSuspiciousExportAssetPath("a/​b.png")).toBe(true);
  });
  it("parseExportRuntimeAssetPaths 读出资源路径列表，格式不符返回 null", () => {
    expect(parseExportRuntimeAssetPaths("for (const p of ['a.css', \"b.css\"]) {}")).toEqual(["a.css", "b.css"]);
    expect(parseExportRuntimeAssetPaths("nothing here")).toBeNull();
  });
});

describe("bundleStandaloneDesignHtml", () => {
  it("把图片资源收进清单并让页面引用资源 ID，取不到的资源进入警告", async () => {
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
    const requested: string[] = [];
    const { html, warnings } = await bundleStandaloneDesignHtml(
      '<html><head><title>Hi</title></head><body><img src="a.png"><img src="missing.png"></body></html>',
      "index.html",
      async (url) => {
        requested.push(url);
        return url === "a.png" ? { data: png, mime: "image/png" } : null;
      },
    );
    expect(requested).toEqual(["a.png", "missing.png"]);
    expect(warnings).toEqual(["asset not found: missing.png"]);
    expect(html).toContain("<title>Hi</title>");
    expect(html).toContain('<script type="__bundler/manifest">');
    expect(html).toMatch(/"image\/png","compressed":false/);
  });
  it("拒绝非 https 的外部地址由解析器决定；data: 与锚点不请求", async () => {
    const requested: string[] = [];
    await bundleStandaloneDesignHtml('<html><body><img src="data:image/png;base64,AA=="><img src="#x"></body></html>', "index.html", async (url) => {
      requested.push(url);
      return null;
    });
    expect(requested).toEqual([]);
  });
});
