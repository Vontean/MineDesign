/** PDF 的 Unicode 字体：把文本编码成字形码，并生成 ToUnicode 与字体对象。 */
import { encodeAsciiBytes } from "./document";
import { decodeBase64Bytes } from "./jpeg";
import { helveticaCharacterWidths } from "./winansi";

/** 字形码从代理区之后开始分配。 */
export const PdfUnicodeFontLimit = 55296;
/** 代理区大小，也是可分配的星形平面字形数。 */
const surrogateRangeSize = 2048;
/** 无法表示的字（含孤立代理项）统一映射到这个字形码。 */
export const PdfUnicodeFontConstant = 65533;
/** 内置的无字形字体（TrueType）。 */
export const pdfFallbackFontBase64 =
  "AAEAAAAKAIAAAwAgT1MvMkSQQzcAAAEoAAAAYGNtYXAADABGAAABkAAAACxnbHlmVRS2+AAAAcQAAAAaaGVhZGELQt8AAACsAAAANmhoZWEExAEoAAAA5AAAACRobXR4AfQAAAAAAYgAAAAIbG9jYQANAAAAAAG8AAAABm1heHAABAAGAAABCAAAACBuYW1lA4cLdQAAAeAAAAA+cG9zdAADAAAAAAIgAAAAIAABAAAAAQAAm3oJWV8PPPUAAwPoAAAAAAAAAAAAAAAAAAAAAAAA/zEB9ALOAAAAAwACAAAAAAAAAAEAAALO/zEAAAH0AAAAAAH0AAEAAAAAAAAAAAAAAAAAAAACAAEAAAACAAQAAQAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAwH0AZAABQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPz8/PwAAAAAAAALO/zEAAALOAM8AAAAAAAAAAAAAAAAAAAAgAAAAAAAAAfQAAAAAAAIAAAADAAAAFAADAAEAAAAUAAQAGAAAAAIAAgAAAAD//wAA//8AAQAAAAAAAAANAAAAAQAA/zEB9ALOAAMAABURIREB9M8DnfxjAAAAAAAAAgAeAAMAAQQJAAEAEgAAAAMAAQQJAAIADgASAEcAbAB5AHAAaABsAGUAcwBzAFIAZQBnAHUAbABhAHIAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
/** 字体的压缩字形数据。 */
export const pdfFallbackGlyphData =
  "eNrtwgEJAAAAAqD6fzpoh2gaAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgBsA/wAQ";
/** 内置字体覆盖的字形区间：起止码点与字宽。 */
export const PdfUnicodeFontItems: ReadonlyArray<readonly [number, number]> = [
  [11904, 40959],
  [44032, 55203],
  [55296, 57343],
  [63744, 64255],
  [65281, 65376],
];
/** 内置字体的默认字宽。 */
const fallbackFontWidth = 556;

/** 文档的 Unicode 字体状态：星形平面码点 → 字形码，出现的高字节。 */
export interface PdfUnicodeFontState {
  astral: Map<number, number>;
  highBytes: Set<number>;
}

/** 一个字形码的宽度（千分之一 em）：ASCII 用 Helvetica 字宽，其他覆盖字符用 1000，其余用默认字宽。 */
export function unicodeGlyphWidth(codePoint: number): number {
  return codePoint >= 32 && codePoint <= 126
    ? helveticaCharacterWidths[codePoint - 32]
    : PdfUnicodeFontItems.some(
          ([start, end]) => codePoint >= start && codePoint <= end,
        )
      ? 1e3
      : fallbackFontWidth;
}

/** 把 UTF-16 码元写成四位十六进制。 */
export function pdfHexCodeUnit(codeUnit: number): string {
  return codeUnit.toString(16).padStart(4, "0");
}

/**
 * 把文本编码成 Unicode 字形码；全由空白或控制字符组成时返回 undefined（交给 WinAnsi）。
 * 同时登记星形平面映射与出现的高字节。
 */
export function encodePdfUnicode(
  text: string,
  fontMap: PdfUnicodeFontState,
): number[] | undefined {
  let items: number[] = [],
    hasNonAscii = false;
  for (let value of text) {
    let codePoint = value.codePointAt(0)!,
      encodedCodePoint: number;
    if (codePoint < 32 || (codePoint >= 127 && codePoint <= 159)) encodedCodePoint = 32;
    else if (codePoint >= 55296 && codePoint <= 57343) {
      encodedCodePoint = PdfUnicodeFontConstant;
      hasNonAscii = true;
    } else if (codePoint > 65535) {
      let entry = fontMap.astral.get(codePoint);
      entry === undefined &&
        fontMap.astral.size < surrogateRangeSize &&
        ((entry = PdfUnicodeFontLimit + fontMap.astral.size),
        fontMap.astral.set(codePoint, entry));
      encodedCodePoint = entry ?? PdfUnicodeFontConstant;
      hasNonAscii = true;
    } else {
      encodedCodePoint = codePoint;
      value.trim() !== "" && (hasNonAscii = true);
    }
    items.push(encodedCodePoint);
    (encodedCodePoint < PdfUnicodeFontLimit ||
      encodedCodePoint >= PdfUnicodeFontLimit + surrogateRangeSize) &&
      fontMap.highBytes.add(encodedCodePoint >> 8);
  }
  return hasNonAscii ? items : undefined;
}

/** 把字形码按 CMap 的段格式分组，每段最多 100 项。 */
export function buildCmapEntries(
  startCode: string,
  items: readonly string[],
): string {
  let text = "";
  for (let index = 0; index < items.length; index += 100) {
    let value = items.slice(index, index + 100);
    text +=
      String(value.length) +
      " begin" +
      startCode +
      `
` +
      value.join("") +
      "end" +
      startCode +
      `
`;
  }
  return text;
}

/** 生成 ToUnicode CMap：高字节的 bfrange 与星形平面的 bfchar。 */
export function buildUnicodeCmap(cmap: PdfUnicodeFontState): string {
  let value = [...cmap.highBytes]
      .sort((left: number, right: number) => left - right)
      .map(
        (highByte: number) =>
          "<" +
          pdfHexCodeUnit(highByte << 8) +
          "> <" +
          pdfHexCodeUnit((highByte << 8) | 255) +
          "> <" +
          pdfHexCodeUnit(highByte << 8) +
          `>
`,
      ),
    items: string[] = [];
  for (let [codePoint, glyphCode] of cmap.astral) {
    let astralOffset = codePoint - 65536;
    items.push(
      "<" +
        pdfHexCodeUnit(glyphCode) +
        "> <" +
        pdfHexCodeUnit(55296 + (astralOffset >> 10)) +
        pdfHexCodeUnit(56320 + (astralOffset & 1023)) +
        `>
`,
    );
  }
  return (
    `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Adobe-Identity-UCS def
/CMapType 2 def
1 begincodespacerange
<0000> <ffff>
endcodespacerange
` +
    buildCmapEntries("bfrange", value) +
    buildCmapEntries("bfchar", items) +
    `endcmap
CMapName currentdict /CMap defineresource pop
end
end
`
  );
}

/** 生成 Unicode 字体对象（字体、CID 字体、描述、字体文件、ToUnicode），供文档按对象号引用。 */
export function buildPdfFontObjects(
  fontIndex: number,
  fontData: PdfUnicodeFontState,
): Uint8Array[][] {
  let callback = (objectOffset: number): string =>
      String(fontIndex + objectOffset) + " 0 R",
    makeStreamObject = (
      dictionary: string,
      items: Uint8Array,
    ): Uint8Array[] => [
      encodeAsciiBytes(
        dictionary +
          " /Length " +
          String(items.length) +
          ` >>
stream
`,
      ),
      items,
      encodeAsciiBytes(`
endstream`),
    ],
    value = decodeBase64Bytes(pdfFallbackFontBase64),
    fontObjects =
      "/DW " +
      String(fallbackFontWidth) +
      " /W [32 [" +
      helveticaCharacterWidths.join(" ") +
      "] " +
      PdfUnicodeFontItems.map(
        ([glyphCode, width]) => String(glyphCode) + " " + String(width) + " 1000",
      ).join(" ") +
      "]";
  return [
    [
      encodeAsciiBytes(
        "<< /Type /Font /Subtype /Type0 /BaseFont /Glyphless /Encoding /Identity-H /DescendantFonts [" +
          callback(1) +
          "] /ToUnicode " +
          callback(5) +
          " >>",
      ),
    ],
    [
      encodeAsciiBytes(
        "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Glyphless /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor " +
          callback(2) +
          " " +
          fontObjects +
          " /CIDToGIDMap " +
          callback(4) +
          " >>",
      ),
    ],
    [
      encodeAsciiBytes(
        "<< /Type /FontDescriptor /FontName /Glyphless /Flags 4 /FontBBox [0 -207 500 718] /ItalicAngle 0 /Ascent 718 /Descent -207 /CapHeight 718 /StemV 80 /FontFile2 " +
          callback(3) +
          " >>",
      ),
    ],
    makeStreamObject("<< /Length1 " + String(value.length), value),
    makeStreamObject(
      "<< /Filter /FlateDecode",
      decodeBase64Bytes(pdfFallbackGlyphData),
    ),
    makeStreamObject("<<", encodeAsciiBytes(buildUnicodeCmap(fontData))),
  ];
}
