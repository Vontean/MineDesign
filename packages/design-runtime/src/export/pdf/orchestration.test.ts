import { describe, expect, it } from "vitest";
import {
  capturedBlocksToPdfPoints,
  capturedLinksToPdfPoints,
  capturedTextToPdfPoints,
  pdfExportFileName,
  pdfExportMessage,
  pdfExportWarnings,
  sharedExportLanguage,
  type PdfExportSummary,
} from "./orchestration";

const summary = (extra: Partial<PdfExportSummary> = {}): PdfExportSummary => ({
  exported: 1,
  pages: 1,
  clipped: [],
  clippedFiles: [],
  capped: [],
  emptyTail: [],
  emptyTailFiles: [],
  emptyTailPx: 0,
  boxed: [],
  hidden: 0,
  filename: "design.pdf",
  embedWarningCount: 0,
  fontWarningCount: 0,
  scaledDown: 0,
  textPartial: [],
  hiddenContent: { innerClipped: 0, scrollRegion: 0, collapsed: 0, unrevealed: 0 },
  ...extra,
});

describe("capturedTextToPdfPoints", () => {
  it("按比例换算坐标、字号与宽度，并映射块、列表项、空格与链接", () => {
    expect(
      capturedTextToPdfPoints(
        [{ t: "Hi", x: 10, y: 10, s: 10, w: 20, b: 1, i: 2, sp: true, a: 3 }],
        100,
        100,
        200,
        200,
      ),
    ).toEqual([
      {
        text: "Hi",
        xPt: 20,
        yPt: 180,
        sizePt: 20,
        widthPt: 40,
        block: 1,
        item: 2,
        spaceBefore: true,
        link: 3,
      },
    ]);
  });
});

describe("capturedBlocksToPdfPoints", () => {
  it("普通块只保留角色，图片块换算位置", () => {
    expect(
      capturedBlocksToPdfPoints(
        [
          { role: "P" },
          { role: "Figure", alt: "A", link: 1, x: 10, y: 20, w: 30, h: 40 },
        ],
        100,
        100,
        200,
        200,
      ),
    ).toEqual([
      { role: "P" },
      {
        role: "Figure",
        alt: "A",
        link: 1,
        box: { xPt: 20, yPt: 80, widthPt: 60, heightPt: 80 },
      },
    ]);
  });
});

describe("capturedLinksToPdfPoints", () => {
  it("换算链接区域并保留锚点", () => {
    expect(
      capturedLinksToPdfPoints([{ u: "https://a.test/", x: 10, y: 20, w: 30, h: 40, a: 1 }], 100, 100, 200, 200),
    ).toEqual([{ uri: "https://a.test/", xPt: 20, yPt: 80, widthPt: 60, heightPt: 80, anchor: 1 }]);
  });
});

describe("sharedExportLanguage", () => {
  it("所有画板语言一致时直接用它", () => {
    expect(sharedExportLanguage(["en", undefined, "en"], "design", [])).toBe("en");
  });
});

describe("pdfExportFileName", () => {
  it("清理标题并加 .pdf", () => {
    expect(pdfExportFileName("My/Design")).toBe("My Design.pdf");
    expect(pdfExportFileName("")).toBe("design.pdf");
  });
});

describe("pdfExportWarnings", () => {
  it("把汇总转成上报事件", () => {
    expect(
      pdfExportWarnings(
        summary({ clipped: ["a"], capped: ["b"], hidden: 1, embedWarningCount: 2, fontWarningCount: 3, scaledDown: 1 }),
      ),
    ).toEqual({
      blankImages: 2,
      clipped: true,
      flowOverflow: true,
      hiddenSkipped: 1,
      fontFallback: 3,
      scaledDown: true,
      innerClipped: 0,
      scrollRegion: 0,
      collapsed: 0,
      unrevealed: 0,
    });
  });
});

describe("pdfExportMessage", () => {
  it("隐藏画板、裁切与嵌入失败各自生成提示", () => {
    const messages = pdfExportMessage(
      summary({ exported: 1, hidden: 1, clipped: ["a"], embedWarningCount: 1, fontWarningCount: 1 }),
      2,
      { embeds: true, fitOffered: true },
    );
    expect(messages[0]).toContain("Exported 1 of 2 artboards");
    expect(messages[1]).toContain("1 image could not be embedded");
    expect(messages).toContain(
      '"a" runs past its frame, so the PDF keeps one page.',
    );
  });

  it("没有问题时只有字体提示", () => {
    expect(pdfExportMessage(summary({ fontWarningCount: 1 }), 1)).toEqual([
      "Some text in this export may be in a substitute font: one of the design’s web fonts could not be used.",
    ]);
  });
});
