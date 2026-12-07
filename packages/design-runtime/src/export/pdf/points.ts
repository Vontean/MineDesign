/** 把捕获结果换算成 PDF 坐标与共享语言。 */
import { inferPdfLanguage } from "./language";
import type { PdfDocumentBlock, PdfDocumentPage } from "./document";
import type { PdfLinkSpec } from "./link-annotations";
import type { PdfTextRun } from "./text-operators";
import type { CapturedBlock, CapturedLink, CapturedTextRun } from "./capture";

/** 把捕获的文字换算成 PDF 点坐标。 */
export function capturedTextToPdfPoints(
  textRuns: readonly CapturedTextRun[],
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
): PdfTextRun[] {
  let widthScale = targetWidth / sourceWidth,
    heightScale = targetHeight / sourceHeight;
  return textRuns.map(
    (run: CapturedTextRun): PdfTextRun => ({
      text: run.t,
      xPt: Math.min(targetWidth, run.x * widthScale),
      yPt: Math.max(0, targetHeight - run.y * heightScale),
      sizePt: Math.min(targetHeight, run.s * heightScale),
      widthPt: run.w * widthScale,
      ...(run.b !== undefined
        ? {
            block: run.b,
          }
        : {}),
      ...(run.i !== undefined
        ? {
            item: run.i,
          }
        : {}),
      ...(run.sp !== undefined
        ? {
            spaceBefore: run.sp,
          }
        : {}),
      ...(run.a !== undefined
        ? {
            link: run.a,
          }
        : {}),
    }),
  );
}

/** 把捕获的块换算成 PDF 点坐标；图片块带上裁切后的位置。 */
export function capturedBlocksToPdfPoints(
  blocks: readonly CapturedBlock[],
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
): PdfDocumentBlock[] {
  let widthScale = targetWidth / sourceWidth,
    heightScale = targetHeight / sourceHeight;
  return blocks.map(
    (block: CapturedBlock): PdfDocumentBlock =>
      block.role !== "Figure"
        ? {
            role: block.role,
          }
        : {
            role: "Figure",
            ...(block.alt !== undefined
              ? {
                  alt: block.alt,
                }
              : {}),
            ...(block.link !== undefined
              ? {
                  link: block.link,
                }
              : {}),
            box: {
              xPt: block.x! * widthScale,
              yPt: targetHeight - (block.y! + block.h!) * heightScale,
              widthPt: block.w! * widthScale,
              heightPt: block.h! * heightScale,
            },
          },
  );
}

/** 把捕获的链接换算成 PDF 点坐标。 */
export function capturedLinksToPdfPoints(
  links: readonly CapturedLink[],
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
): PdfLinkSpec[] {
  let widthScale = targetWidth / sourceWidth,
    heightScale = targetHeight / sourceHeight;
  return links.map(
    (link: CapturedLink): PdfLinkSpec => ({
      uri: link.u,
      xPt: link.x * widthScale,
      yPt: targetHeight - (link.y + link.h) * heightScale,
      widthPt: link.w * widthScale,
      heightPt: link.h * heightScale,
      ...(link.a !== undefined
        ? {
            anchor: link.a,
          }
        : {}),
    }),
  );
}

/**
 * 选出文档的语言：所有画板共用同一语言时直接用它，否则按文字内容推断；
 * `fallbackLanguage` 是文档标题，用于补充文字样本。
 */
export function sharedExportLanguage(
  languages: readonly (string | undefined)[],
  fallbackLanguage: string,
  items: readonly PdfDocumentPage[],
): string {
  let callback = (languageTag: string): string =>
      languageTag.split("-")[0].toLowerCase(),
    value = languages.filter(
      (languageTag: string | undefined): languageTag is string => languageTag !== undefined,
    ),
    commonLanguage =
      value.length > 0 &&
      value.every(
        (languageTag: string): boolean =>
          callback(languageTag) === callback(value[0]!),
      )
        ? value[0]
        : undefined,
    languageText =
      fallbackLanguage +
      `
` +
      items.flatMap(
        (block: PdfDocumentPage): string[] =>
          (block.textRuns ?? []).map(
            (run: PdfTextRun): string => run.text,
          ),
      ).join(`
`),
    inferredLanguage =
      value.length === 0
        ? inferPdfLanguage(languageText)
        : inferPdfLanguage(languageText, commonLanguage ?? "und");
  return commonLanguage === undefined
    ? inferredLanguage
    : callback(inferredLanguage) === callback(commonLanguage) ||
        (callback(commonLanguage) !== "en" &&
          callback(
            inferPdfLanguage(
              languageText.replace(/[^\p{L}]+/gu, ""),
              commonLanguage,
            ),
          ) === callback(commonLanguage))
      ? commonLanguage
      : inferredLanguage;
}
