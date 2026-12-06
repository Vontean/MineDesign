/** PDF 文档：校验页面、编排文字层/链接/结构与字体，输出 PDF 字节。 */
import { buildPdfFigureOperators, mapPdfFigureLinks, type PdfFigureBlock } from "./figure-operators";
import { readJpegDimensions } from "./jpeg";
import { isLanguageTag } from "./language";
import { buildPdfLinkAnnotations, maxLinksPerDocument, type PdfLinkSpec } from "./link-annotations";
import { validateLosslessPicture } from "./lossless";
import { buildPdfOutline, maxOutlineTitleLength } from "./outline";
import {
  buildPdfStructureTree,
  collectPdfStructureRoles,
  type PdfStructureBlock,
  type PdfStructurePage,
} from "./structure";
import {
  createPdfUnicodeEncoder,
  encodeWinAnsiOperand,
  spaceOperands,
  type PdfTextEncoder,
} from "./text-encoding";
import {
  buildPdfTextOperators,
  buildPdfTextRuns,
  PdfTextOperatorsFreezeValue,
  allowedListStyles as pdfFreezeValues,
  maxListItemIndex as pdfTextOperatorsLimit,
  PdfTextOperatorsSubscribers,
  allowedListStyleSet as pdfTextOperatorSubscribers,
  textRunsNeedSpace,
  type PdfTextRun,
} from "./text-operators";
import {
  buildPdfFontObjects,
  pdfHexCodeUnit,
  PdfUnicodeFontConstant,
  type PdfUnicodeFontState,
} from "./unicode-font";

/** 页面边长下限（pt）。 */
export const PdfDocumentLimit = 3;
/** 页面边长上限（pt）。 */
export const maxPdfDimensionPt = 14400;
/** 坐标与块的绝对值上限（pt）。 */
export const PdfDocumentResolvedValue = 4 * maxPdfDimensionPt;

/** 无损图：与 JPEG 同尺寸的 zlib 压缩 RGB 流。 */
export interface PdfLosslessPicture {
  width: number;
  height: number;
  zlib: Uint8Array;
}

/** 结构块的完整形态：图片块带位置与替代文字。 */
export interface PdfDocumentBlock extends PdfStructureBlock {}

/** 一页输入：JPEG 图片、尺寸（pt）以及可选的文字层、链接、块与无损图。 */
export interface PdfDocumentPage {
  jpeg: Uint8Array;
  widthPt: number;
  heightPt: number;
  textRuns?: readonly PdfTextRun[];
  links?: readonly PdfLinkSpec[];
  blocks?: readonly PdfDocumentBlock[];
  lossless?: PdfLosslessPicture;
}

/** 文档选项：标题、文本编码、标签与语言、书签。 */
export interface PdfDocumentOptions {
  title?: string;
  textEncoding?: string;
  tagged?: boolean;
  lang?: string;
  outline?: boolean;
}

/** 把 ASCII 文本写成字节；出现非 ASCII 时抛错。 */
export function encodeAsciiBytes(text: string): Uint8Array {
  let bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index++) {
    let value = text.charCodeAt(index);
    if (value > 127) throw new Error("internal: non-ASCII in PDF structure");
    bytes[index] = value;
  }
  return bytes;
}

/** 数字保留两位小数（四舍五入）。 */
export function formatPdfNumber(numberValue: number): string {
  return String(Math.round(numberValue * 100) / 100);
}

/** 规整元数据文本：WinAnsi 只保留可打印 ASCII，其余编码保留全部 Unicode 并截断到 256 个字符。 */
export function sanitizePdfText(textInput: string, encoding: string): string {
  return encoding === "winansi"
    ? Array.from(
        textInput.slice(0, 256),
        (character: string): string =>
          /^[\x20-\x7e]$/.test(character) ? character : " ",
      ).join("")
    : truncatePdfText(textInput, 256);
}

/** 截断到 `maxLength` 个字符，控制字符写成空格，孤立代理项写成替换字符。 */
export function truncatePdfText(textInput: string, maxLength: number): string {
  return Array.from(textInput.slice(0, 2 * maxLength))
    .slice(0, maxLength)
    .map((character: string): string => {
      let value = character.codePointAt(0)!;
      return value < 32 || (value >= 127 && value <= 159)
        ? " "
        : value >= 55296 && value <= 57343
          ? String.fromCharCode(PdfUnicodeFontConstant)
          : character;
    })
    .join("");
}

/** 把标题里的空白与控制字符折成单个空格后截断。 */
export function normalizePdfTitle(titleInput: string, maxLength: number): string {
  return truncatePdfText(
    titleInput.replace(/[\s\p{Cc}]+/gu, " ").trim(),
    maxLength,
  ).trimEnd();
}

/** PDF 字符串操作数：可打印 ASCII 用字面串，其余用带 BOM 的十六进制串。 */
export function pdfStringOperand(items: string): string {
  if (/^[\x20-\x7e]*$/.test(items))
    return "(" + items.replace(/[\\()]/g, "\\$&") + ")";
  let text = "feff";
  for (let index = 0; index < items.length; index++)
    text += pdfHexCodeUnit(items.charCodeAt(index));
  return "<" + text + ">";
}

/** PDF 文本操作数：ASCII（或 WinAnsi）用字面串，其余用带 BOM 的十六进制串。 */
export function pdfTextOperand(textInput: string, encoding: string): string {
  if (textInput === "") return "";
  let value = sanitizePdfText(textInput, encoding);
  if (
    encoding === "winansi" ||
    Array.from(textInput)
      .slice(0, 256)
      .every((character: string): boolean => /^[\x20-\x7e]$/.test(character))
  )
    return "(" + value.replace(/[\\()]/g, "\\$&") + ")";
  let text = "feff";
  for (let index = 0; index < value.length; index++)
    text += pdfHexCodeUnit(value.charCodeAt(index));
  return "<" + text + ">";
}

/** 生成 XMP 元数据流对象（含标题）。 */
export function buildPdfXmpMetadata(metadataInput: string): Uint8Array[] {
  let value =
      `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
` +
      [
        "<dc:format>application/pdf</dc:format>",
        ...(metadataInput === ""
          ? []
          : [
              '<dc:title><rdf:Alt><rdf:li xml:lang="x-default">' +
                ((character: string): string =>
                  character
                    .replace(
                      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,
                      "\uFFFD",
                    )
                    .replace(/&/g, "&amp;")
                    .replace(/</g, "&lt;")
                    .replace(/>/g, "&gt;"))(metadataInput) +
                "</rdf:li></rdf:Alt></dc:title>",
            ]),
      ].join(`
`) +
      `
</rdf:Description>
</rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`,
    metadataBytes = new TextEncoder().encode(value);
  return [
    encodeAsciiBytes(
      "<< /Type /Metadata /Subtype /XML /Length " +
        String(metadataBytes.length) +
        ` >>
stream
`,
    ),
    metadataBytes,
    encodeAsciiBytes(`
endstream`),
  ];
}

/**
 * 校验页面并生成 PDF 字节。没有页面、页面尺寸越界、JPEG 无法解析、标签结构非法时抛错；
 * 标签写入失败时由调用方决定是否退回不带标签的版本。
 */
export function buildPdfDocument(
  items: readonly PdfDocumentPage[],
  documentOptions?: PdfDocumentOptions,
): Uint8Array<ArrayBuffer> {
  if (items.length === 0)
    throw new Error("nothing to export \u2014 no pages were produced");
  let value = items.map(
      (page: PdfDocumentPage, pageIndex: number) => {
        if (
          !Number.isFinite(page.widthPt) ||
          !Number.isFinite(page.heightPt) ||
          page.widthPt < PdfDocumentLimit ||
          page.heightPt < PdfDocumentLimit ||
          page.widthPt > maxPdfDimensionPt ||
          page.heightPt > maxPdfDimensionPt
        )
          throw new Error(
            "page " + String(pageIndex + 1) + " has an out-of-range page size",
          );
        try {
          let jpegDimensions = readJpegDimensions(page.jpeg);
          page.lossless != null &&
            validateLosslessPicture(page.lossless, jpegDimensions);
          if (documentOptions?.tagged === true && page.blocks != null) {
            if (!Array.isArray(page.blocks))
              throw new Error("its blocks are not a list");
            if (page.blocks.length > pdfTextOperatorsLimit)
              throw new Error(
                "it has more than " +
                  String(pdfTextOperatorsLimit) +
                  " blocks",
              );
            let invalidBlockIndex = page.blocks.findIndex(
              (block: PdfDocumentBlock): boolean =>
                typeof block != "object" ||
                block === null ||
                !PdfTextOperatorsSubscribers.has(block.role!),
            );
            if (invalidBlockIndex >= 0)
              throw new Error(
                "block " +
                  String(invalidBlockIndex + 1) +
                  " has a role other than " +
                  PdfTextOperatorsFreezeValue.join(", "),
              );
            let invalidFigureIndex = page.blocks.findIndex(
                (block: PdfDocumentBlock): boolean =>
                  block.role === "Figure" &&
                  !(
                    typeof block.box == "object" &&
                    block.box !== null &&
                    [
                      block.box.xPt,
                      block.box.yPt,
                      block.box.widthPt,
                      block.box.heightPt,
                    ].every(
                      (coordinate: number): boolean =>
                        Number.isFinite(coordinate) &&
                        Math.abs(coordinate) <= PdfDocumentResolvedValue,
                    ) &&
                    (block.alt === undefined ||
                      typeof block.alt == "string")
                  ),
              ),
              invalidTableIndex = page.blocks.findIndex(
                (block: PdfDocumentBlock): boolean =>
                  block.role === "Table" &&
                  !(
                    Number.isInteger(block.cols) &&
                    Number.isInteger(block.rows) &&
                    block.cols! >= 1 &&
                    block.rows! >= 1 &&
                    block.cols! * block.rows! <=
                      pdfTextOperatorsLimit &&
                    (block.headerRows == null ||
                      (Number.isInteger(block.headerRows) &&
                        block.headerRows >= 0 &&
                        block.headerRows <= block.rows!))
                  ),
              );
            if (invalidTableIndex >= 0) {
              let tableBlock = page.blocks[invalidTableIndex]!,
                formatTableValue = (tableValue: unknown): string =>
                  String(tableValue).slice(0, 20);
              throw new Error(
                "block " +
                  String(invalidTableIndex + 1) +
                  " is a table with rows " +
                  formatTableValue(tableBlock.rows) +
                  ", cols " +
                  formatTableValue(tableBlock.cols) +
                  ", headerRows " +
                  formatTableValue(tableBlock.headerRows) +
                  ": rows and cols must be whole numbers from 1 with rows \xD7 cols at most " +
                  String(pdfTextOperatorsLimit) +
                  ", and headerRows, when given, a whole number from 0 to rows",
              );
            }
            if (
              page.blocks.reduce(
                (blockIndex: number, block: PdfDocumentBlock): number =>
                  blockIndex +
                  (block.role === "Table"
                    ? block.rows! * block.cols!
                    : 0),
                0,
              ) > pdfTextOperatorsLimit
            )
              throw new Error(
                "its tables hold more than " +
                  String(pdfTextOperatorsLimit) +
                  " cells in all",
              );
            if (invalidFigureIndex >= 0)
              throw new Error(
                "block " +
                  String(invalidFigureIndex + 1) +
                  " is a figure with a bad box (xPt, yPt, widthPt and heightPt must each be a finite number of at most " +
                  String(PdfDocumentResolvedValue) +
                  ") or an alt that is not a string",
              );
            let invalidLinkIndex = page.blocks.findIndex(
              (block: PdfDocumentBlock): boolean =>
                block.role === "Figure" &&
                block.link !== undefined &&
                !(Number.isInteger(block.link) && block.link >= 0),
            );
            if (invalidLinkIndex >= 0) {
              let link = page.blocks[invalidLinkIndex]!.link;
              throw new Error(
                "block " +
                  String(invalidLinkIndex + 1) +
                  " is a figure with link " +
                  (typeof link == "string"
                    ? JSON.stringify(link)
                    : String(link)
                  ).slice(0, 20) +
                  "; it must be a whole number, 0 or more",
              );
            }
            let invalidNumberingIndex = page.blocks.findIndex(
              (block: PdfDocumentBlock): boolean =>
                block.numbering != null &&
                !(
                  typeof block.numbering == "string" &&
                  pdfTextOperatorSubscribers.has(block.numbering)
                ),
            );
            if (invalidNumberingIndex >= 0)
              throw new Error(
                "block " +
                  String(invalidNumberingIndex + 1) +
                  " has list numbering " +
                  JSON.stringify(
                    String(page.blocks[invalidNumberingIndex]!.numbering).slice(0, 40),
                  ) +
                  "; allowed: " +
                  pdfFreezeValues.join(", "),
              );
          }
          return jpegDimensions;
        } catch (documentError) {
          throw new Error(
            "page " +
              String(pageIndex + 1) +
              ": " +
              (documentError instanceof Error ? documentError.message : String(documentError)),
          );
        }
      },
    ),
    callback = (pageNumber: number): number => 4 + 3 * pageNumber,
    pageResourceObjectNumber = (pageNumber: number): number => 5 + 3 * pageNumber,
    pageContentObjectNumber = (pageNumber: number): number => 6 + 3 * pageNumber,
    hasTextContent = items.some(
      (page: PdfDocumentPage): boolean => (page.textRuns?.length ?? 0) > 0,
    ),
    textEncoding: "unicode" | "winansi" =
      documentOptions?.textEncoding === "unicode" ? "unicode" : "winansi",
    state: PdfUnicodeFontState = {
      astral: new Map(),
      highBytes: new Set(),
    },
    fontObjectNumber: PdfTextEncoder =
      textEncoding === "unicode"
        ? createPdfUnicodeEncoder(state)
        : encodeWinAnsiOperand,
    baseObjectNumber = 4 + 3 * items.length,
    fontObjectOffset = hasTextContent ? (textEncoding === "unicode" ? 6 : 1) : 0,
    isTagged = documentOptions?.tagged === true,
    documentLanguage = documentOptions?.lang;
  if (isTagged && documentLanguage !== undefined && !isLanguageTag(documentLanguage))
    throw new Error(
      "the document language " +
        JSON.stringify(String(documentLanguage).slice(0, 40)) +
        ' is not a language tag such as "en" or "ja-JP"',
    );
  let normalizedPages = items.map(
      (page: PdfDocumentPage, pageIndex: number) =>
        (page.textRuns?.length ?? 0) > 0
          ? buildPdfTextRuns(
              page.textRuns!,
              pageIndex,
              page.widthPt,
              page.heightPt,
              fontObjectNumber,
              page.blocks,
              isTagged,
            )
          : [],
    ),
    textOperators = normalizedPages.map(
      (page, pageIndex) =>
        isTagged
          ? mapPdfFigureLinks(
              items[pageIndex]!.blocks as unknown as readonly PdfFigureBlock[],
              page,
              items[pageIndex]!.widthPt,
              items[pageIndex]!.heightPt,
            )
          : new Map<unknown, number>(),
    ),
    pageOutlines = normalizedPages.map(
      (pageLinks, pageIndex) => {
        let entries = new Map<number, { text: string; last: PdfTextRun }>();
        for (let linkIndex of pageLinks as unknown as { link?: number; run: PdfTextRun }[]) {
          if (linkIndex.link === undefined) continue;
          let entry = entries.get(linkIndex.link);
          entry === undefined
            ? entries.set(linkIndex.link, {
                text: linkIndex.run.text,
                last: linkIndex.run,
              })
            : entries.set(linkIndex.link, {
                text:
                  entry.text +
                  (textRunsNeedSpace(entry.last, linkIndex.run)
                    ? " "
                    : "") +
                  linkIndex.run.text,
                last: linkIndex.run,
              });
        }
        let outlineTitles = new Map<unknown, string>();
        for (let [linkIndex, linkTarget] of entries) {
          let normalizedTitle = normalizePdfTitle(
            linkTarget.text,
            maxOutlineTitleLength,
          );
          normalizedTitle !== "" && outlineTitles.set(linkIndex, normalizedTitle);
        }
        for (let [linkIndex, blockIndex] of textOperators[pageIndex]!) {
          let altText = items[pageIndex]!.blocks![blockIndex]!.alt,
            normalizedAltText =
              typeof altText == "string"
                ? normalizePdfTitle(altText, maxOutlineTitleLength)
                : "";
          normalizedAltText !== "" && outlineTitles.set(linkIndex, normalizedAltText);
        }
        return (linkIndex: unknown): string | undefined => outlineTitles.get(linkIndex);
      },
    ),
    remainingLinkSlots = maxLinksPerDocument,
    flag = false,
    index = 0,
    pageLinkAnnotations = items.map(
      (page: PdfDocumentPage, pageIndex: number) => {
        let linkAnnotations = buildPdfLinkAnnotations(
          page.links,
          page.widthPt,
          page.heightPt,
          remainingLinkSlots,
          (): void => {
            flag = true;
          },
          isTagged ? items.length + index : undefined,
          isTagged ? pageOutlines[pageIndex] : undefined,
        );
        remainingLinkSlots -= linkAnnotations.dicts.length;
        index += linkAnnotations.dicts.length;
        return linkAnnotations;
      },
    );
  flag &&
    console.warn(
      "[pdf] the file holds " +
        String(maxLinksPerDocument) +
        " links; any further ones are not clickable",
    );
  let nextObjectNumber = baseObjectNumber + fontObjectOffset,
    pageAnnotationRefs = pageLinkAnnotations.map(
      (annotationGroup): number[] => annotationGroup.dicts.map((): number => nextObjectNumber++),
    ),
    pageAnnotationObjects = pageAnnotationRefs.map(
      (annotationRef): string =>
        annotationRef
          .map((objectNumber: number): string => String(objectNumber) + " 0 R")
          .join(" "),
    ),
    taggedPageRefs = isTagged
      ? collectPdfStructureRoles(items, normalizedPages)
      : items.map((): (string | undefined)[] => []),
    pageTextObjects = normalizedPages.map(
      (page, pageIndex) =>
        buildPdfTextOperators(
          page,
          spaceOperands[textEncoding]!,
          isTagged,
          taggedPageRefs[pageIndex]!,
          items[pageIndex]!.blocks,
          new Set(
            pageLinkAnnotations[pageIndex]!.anchors.filter(
              (anchorIndex): anchorIndex is number => anchorIndex !== undefined,
            ),
          ),
        ),
    ),
    pageContentObjects = items.map(
      (page: PdfDocumentPage, pageIndex: number) =>
        buildPdfFigureOperators(
          page.blocks as unknown as readonly PdfFigureBlock[],
          page.widthPt,
          page.heightPt,
          pageTextObjects[pageIndex]!.marks.length,
          isTagged,
        ),
    );
  isTagged && textEncoding === "unicode" && state.highBytes.add(0);
  let outlineObjects = isTagged
      ? buildPdfStructureTree(
          nextObjectNumber,
          items,
          pageTextObjects,
          pageContentObjects,
          taggedPageRefs,
          pageAnnotationRefs,
          pageLinkAnnotations.map((page) => page.anchors),
          textOperators,
          callback,
        )
      : undefined,
    outlineCatalog =
      outlineObjects !== undefined && documentOptions?.outline === true
        ? buildPdfOutline(
            outlineObjects.nextObj,
            normalizedPages,
            taggedPageRefs,
            callback,
          )
        : undefined,
    pagesObjectNumber =
      outlineObjects !== undefined
        ? (outlineCatalog?.nextObj ?? outlineObjects.nextObj)
        : undefined,
    lastObjectNumber = pagesObjectNumber ?? nextObjectNumber - 1,
    documentItems = items
      .map(
        (item: PdfDocumentPage, itemIndex: number): string =>
          String(callback(itemIndex)) + " 0 R",
      )
      .join(" "),
    titleOperand = pdfTextOperand(documentOptions?.title ?? "", textEncoding),
    pdfObjects: Uint8Array[][] = [];
  pdfObjects.push([
    encodeAsciiBytes(
      outlineObjects === undefined
        ? "<< /Type /Catalog /Pages 2 0 R >>"
        : "<< /Type /Catalog /Pages 2 0 R /MarkInfo << /Marked true >> /ViewerPreferences << /DisplayDocTitle true >> /Lang (" +
            (documentLanguage ?? "und") +
            ") /StructTreeRoot " +
            String(outlineObjects.rootObj) +
            " 0 R" +
            (outlineCatalog !== undefined
              ? " /Outlines " + String(outlineCatalog.rootObj) + " 0 R"
              : "") +
            " /Metadata " +
            String(pagesObjectNumber) +
            " 0 R >>",
    ),
  ]);
  pdfObjects.push([
    encodeAsciiBytes(
      "<< /Type /Pages /Kids [" +
        documentItems +
        "] /Count " +
        String(items.length) +
        " >>",
    ),
  ]);
  pdfObjects.push([
    encodeAsciiBytes(
      "<<" + (titleOperand === "" ? "" : " /Title " + titleOperand) + " >>",
    ),
  ]);
  items.forEach((item: PdfDocumentPage, itemIndex: number) => {
    let jpegDimensions = value[itemIndex]!,
      losslessData =
        item.lossless != null &&
        item.lossless.zlib.length + 2 < item.jpeg.length
          ? item.lossless
          : undefined,
      widthOperand = formatPdfNumber(item.widthPt),
      heightOperand = formatPdfNumber(item.heightPt),
      hasTextRuns = (item.textRuns?.length ?? 0) > 0;
    pdfObjects.push([
      encodeAsciiBytes(
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " +
          widthOperand +
          " " +
          heightOperand +
          "] /Resources << /XObject << /Im0 " +
          String(pageContentObjectNumber(itemIndex)) +
          " 0 R >> " +
          (hasTextRuns ? "/Font << /F0 " + String(baseObjectNumber) + " 0 R >> " : "") +
          "/ProcSet [/PDF /ImageC" +
          (hasTextRuns ? " /Text" : "") +
          "] >> /Contents " +
          String(pageResourceObjectNumber(itemIndex)) +
          " 0 R" +
          (pageAnnotationObjects[itemIndex] === ""
            ? ""
            : " /Annots [" + pageAnnotationObjects[itemIndex] + "]") +
          (outlineObjects === undefined
            ? ""
            : " /StructParents " + String(itemIndex) + " /Tabs /S") +
          " >>",
      ),
    ]);
    let contentStream =
        `q
` +
        widthOperand +
        " 0 0 " +
        heightOperand +
        ` 0 0 cm
/Im0 Do
Q
`,
      compressedContent =
        (outlineObjects === undefined
          ? contentStream
          : `/Artifact BMC
` +
            contentStream +
            `EMC
`) +
        pageTextObjects[itemIndex]!.ops +
        pageContentObjects[itemIndex]!.ops;
    pdfObjects.push([
      encodeAsciiBytes(
        "<< /Length " +
          String(compressedContent.length) +
          ` >>
stream
` +
          compressedContent +
          "endstream",
      ),
    ]);
    let imageBytes = losslessData !== undefined ? losslessData.zlib : item.jpeg;
    pdfObjects.push([
      encodeAsciiBytes(
        "<< /Type /XObject /Subtype /Image /Width " +
          String(jpegDimensions.width) +
          " /Height " +
          String(jpegDimensions.height) +
          " /ColorSpace " +
          (losslessData !== undefined || jpegDimensions.components === 3
            ? "/DeviceRGB"
            : "/DeviceGray") +
          " /BitsPerComponent 8 /Filter " +
          (losslessData !== undefined ? "/FlateDecode" : "/DCTDecode") +
          " /Length " +
          String(imageBytes.length) +
          ` >>
stream
`,
      ),
      imageBytes,
      encodeAsciiBytes(`
endstream`),
    ]);
  });
  hasTextContent && textEncoding === "unicode"
    ? pdfObjects.push(...buildPdfFontObjects(baseObjectNumber, state))
    : hasTextContent &&
      pdfObjects.push([
        encodeAsciiBytes(
          "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        ),
      ]);
  for (let annotationGroup of pageLinkAnnotations)
    for (let annotationDictionary of annotationGroup.dicts)
      pdfObjects.push([encodeAsciiBytes(annotationDictionary)]);
  if (outlineObjects !== undefined) {
    for (let outlineBody of outlineObjects.bodies)
      pdfObjects.push([encodeAsciiBytes(outlineBody)]);
    for (let catalogBody of outlineCatalog?.bodies ?? [])
      pdfObjects.push([encodeAsciiBytes(catalogBody)]);
    pdfObjects.push(
      buildPdfXmpMetadata(sanitizePdfText(documentOptions?.title ?? "", textEncoding)),
    );
  }
  let contentStreams: Uint8Array[] = [],
    xrefPosition = 0,
    appendContentStream = (contentChunk: Uint8Array): void => {
      contentStreams.push(contentChunk);
      xrefPosition += contentChunk.length;
    };
  appendContentStream(
    encodeAsciiBytes(
      outlineObjects === undefined
        ? `%PDF-1.4
`
        : `%PDF-1.7
`,
    ),
  );
  appendContentStream(Uint8Array.from([37, 226, 227, 207, 211, 10]));
  let objectOffsets: number[] = [];
  pdfObjects.forEach((objectParts, objectIndex) => {
    objectOffsets.push(xrefPosition);
    appendContentStream(
      encodeAsciiBytes(
        String(objectIndex + 1) +
          ` 0 obj
`,
      ),
    );
    for (let objectPart of objectParts) appendContentStream(objectPart);
    appendContentStream(
      encodeAsciiBytes(`
endobj
`),
    );
  });
  let xrefOffset = xrefPosition,
    formatXrefOffset = (objectOffset: number): string =>
      String(objectOffset).padStart(10, "0");
  appendContentStream(
    encodeAsciiBytes(
      `xref
0 ` +
        String(lastObjectNumber + 1) +
        `
0000000000 65535 f 
` +
        objectOffsets
          .map(
            (objectOffset): string =>
              formatXrefOffset(objectOffset) +
              ` 00000 n 
`,
          )
          .join("") +
        `trailer
<< /Size ` +
        String(lastObjectNumber + 1) +
        ` /Root 1 0 R /Info 3 0 R >>
startxref
` +
        String(xrefOffset) +
        `
%%EOF
`,
    ),
  );
  let bodyLength = contentStreams.reduce(
      (currentLength: number, contentChunk: Uint8Array): number => currentLength + contentChunk.length,
      0,
    ),
    pdfBytes = new Uint8Array(bodyLength),
    contentOffset = 0;
  for (let contentChunk of contentStreams) {
    pdfBytes.set(contentChunk, contentOffset);
    contentOffset += contentChunk.length;
  }
  return pdfBytes;
}
