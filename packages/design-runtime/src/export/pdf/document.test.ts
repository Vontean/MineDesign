import { beforeAll, describe, expect, it } from "vitest";
import {
  buildPdfDocument,
  buildPdfXmpMetadata,
  encodeAsciiBytes,
  formatPdfNumber,
  normalizePdfTitle,
  pdfStringOperand,
  pdfTextOperand,
  sanitizePdfText,
  truncatePdfText,
} from "./document";
import { installExportPdfTextEncoding } from "./text-encoding";

beforeAll(() => {
  installExportPdfTextEncoding()();
});

// SOI + SOF0（8 位，高 50，宽 100，3 个分量）
const jpegBytes = Uint8Array.from([
  0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 50, 0, 100, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0,
]);

describe("PDF 文本与数字格式", () => {
  it("数字保留两位小数", () => {
    expect(formatPdfNumber(1.234)).toBe("1.23");
    expect(formatPdfNumber(1.235)).toBe("1.24");
  });

  it("ASCII 写成字节，非 ASCII 抛错", () => {
    expect(encodeAsciiBytes("ABC")).toEqual(new Uint8Array([65, 66, 67]));
    expect(() => encodeAsciiBytes("中")).toThrow("non-ASCII");
  });

  it("字符串操作数：可打印 ASCII 用字面串，其余用十六进制串", () => {
    expect(pdfStringOperand("a(b)")).toBe("(a\\(b\\))");
    expect(pdfStringOperand("中")).toBe("<feff4e2d>");
  });

  it("文本操作数按编码选择字面串或十六进制串", () => {
    expect(pdfTextOperand("Hi", "unicode")).toBe("(Hi)");
    expect(pdfTextOperand("中", "unicode")).toBe("<feff4e2d>");
    expect(pdfTextOperand("中", "winansi")).toBe("( )");
  });

  it("截断、清理控制字符并规整标题", () => {
    expect(truncatePdfText("a\u0001b", 10)).toBe("a b");
    expect(sanitizePdfText("a\u0001b", "winansi")).toBe("a b");
    expect(normalizePdfTitle("  Hello\n\nWorld  ", 100)).toBe("Hello World");
  });
});

describe("buildPdfXmpMetadata", () => {
  it("把标题转义后写进元数据流", () => {
    const parts = buildPdfXmpMetadata("A & <B>");
    const text = new TextDecoder().decode(parts[1]!);
    expect(text).toContain("<dc:title>");
    expect(text).toContain("A &amp; &lt;B&gt;");
  });
});

describe("buildPdfDocument", () => {
  it("没有页面时抛错", () => {
    expect(() => buildPdfDocument([])).toThrow("no pages were produced");
  });

  it("生成带图片页的 PDF", () => {
    const pdf = buildPdfDocument([{ jpeg: jpegBytes, widthPt: 100, heightPt: 50 }]);
    const text = new TextDecoder().decode(pdf);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("/Subtype /Image");
    expect(text).toContain("/DeviceRGB");
    expect(text).toContain("%%EOF");
  });

  it("标签模式写入结构树", () => {
    const pdf = buildPdfDocument(
      [
        {
          jpeg: jpegBytes,
          widthPt: 100,
          heightPt: 50,
          blocks: [{ role: "P" }],
          textRuns: [{ text: "Hi", xPt: 1, yPt: 2, sizePt: 8, widthPt: 8, block: 0 }],
        },
      ],
      { tagged: true, textEncoding: "unicode", lang: "en" },
    );
    const text = new TextDecoder().decode(pdf);
    expect(text.startsWith("%PDF-1.7")).toBe(true);
    expect(text).toContain("/StructTreeRoot");
    expect(text).toContain("/Lang (en)");
  });

  it("页面尺寸越界时抛错", () => {
    expect(() =>
      buildPdfDocument([{ jpeg: jpegBytes, widthPt: 1, heightPt: 50 }]),
    ).toThrow("out-of-range page size");
  });
});
