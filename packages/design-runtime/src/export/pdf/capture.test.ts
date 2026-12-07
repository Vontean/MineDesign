import { describe, expect, it } from "vitest";
import {
  clipCapturedLinks,
  getPdfRasterScale,
  normalizeCaptureLanguage,
  parseCapturedBlocks,
  parseCapturedFigure,
  parseCapturedLinks,
  parseCapturedTextRuns,
  remapCapturedTextBlocks,
} from "./capture";

describe("getPdfRasterScale", () => {
  it("按目标宽度选择 1、2 或 3 倍", () => {
    expect(getPdfRasterScale(3000)).toBe(1);
    expect(getPdfRasterScale(1275)).toBe(2);
    expect(getPdfRasterScale(1000)).toBe(3);
  });
});

describe("parseCapturedTextRuns", () => {
  it("保留合法的文字段，过滤越界或类型错误的段", () => {
    const { runs, capped } = parseCapturedTextRuns(
      [
        { t: "Hi", x: 10, y: 10, s: 12, w: 12, b: 0, i: 1, sp: true, a: 2 },
        { t: "out", x: 200, y: 10, s: 12, w: 12 },
        { t: "bad", x: 10, y: 10, s: 0, w: 12 },
        null,
      ],
      100,
      100,
    );
    expect(capped).toBe(false);
    expect(runs).toEqual([{ t: "Hi", x: 10, y: 10, s: 12, w: 12, b: 0, i: 1, sp: true, a: 2 }]);
  });
});

describe("parseCapturedFigure / parseCapturedBlocks", () => {
  it("图片块裁到页面内", () => {
    expect(
      parseCapturedFigure({ r: "Figure", x: -5, y: -5, w: 120, h: 120 }, 100, 100),
    ).toEqual({ r: "Figure", x: 0, y: 0, w: 100, h: 100 });
  });

  it("块角色字符串原样保留，无效项为 undefined", () => {
    expect(parseCapturedBlocks(["P", { r: "Figure", x: 1, y: 1, w: 2, h: 2 }, 3], 100, 100)).toEqual([
      "P",
      { r: "Figure", x: 1, y: 1, w: 2, h: 2 },
      undefined,
    ]);
  });
});

describe("remapCapturedTextBlocks", () => {
  it("块角色生成结构块，文字段的基线索引随之重排", () => {
    const result = remapCapturedTextBlocks(
      [{ t: "Hi", x: 0, y: 0, s: 10, w: 10, b: 0 }],
      ["P"],
    );
    expect(result.blocks).toEqual([{ role: "P" }]);
    expect(result.textRuns[0]!.b).toBe(0);
  });

  it("列表块缺少字体索引时不生成，文字段去掉基线", () => {
    const result = remapCapturedTextBlocks(
      [{ t: "Hi", x: 0, y: 0, s: 10, w: 10, b: 0 }],
      ["L"],
    );
    expect(result.blocks).toEqual([]);
    expect(result.textRuns[0]!.b).toBeUndefined();
  });
});

describe("parseCapturedLinks / clipCapturedLinks", () => {
  it("只保留 http(s) 链接并裁到页面内", () => {
    expect(
      parseCapturedLinks(
        [
          { u: "https://example.test/a", x: -5, y: 0, w: 20, h: 10 },
          { u: "javascript:alert(1)", x: 0, y: 0, w: 20, h: 10 },
        ],
        100,
        100,
      ),
    ).toEqual([{ u: "https://example.test/a", x: 0, y: 0, w: 15, h: 10 }]);
  });

  it("按页范围裁切并换算到页内坐标", () => {
    expect(
      clipCapturedLinks([{ u: "https://a.test/", x: 0, y: 0, w: 10, h: 4 }], 0, 5, 10),
    ).toEqual([{ u: "https://a.test/", x: 0, y: 10, w: 10, h: 4 }]);
    expect(clipCapturedLinks([{ u: "https://a.test/", x: 0, y: 10, w: 10, h: 4 }], 0, 5, 0)).toEqual([]);
  });
});

describe("normalizeCaptureLanguage", () => {
  it("只保留合法语言标签", () => {
    expect(normalizeCaptureLanguage("en")).toBe("en");
    expect(normalizeCaptureLanguage("ja-JP")).toBe("ja-JP");
    expect(normalizeCaptureLanguage("not a tag")).toBeUndefined();
  });
});
