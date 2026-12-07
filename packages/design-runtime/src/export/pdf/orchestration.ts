/** PDF 导出编排：逐画板捕获、生成文档、保存并通过提示与用户沟通结果。 */
import { reportExportBuilt, reportExportEvent, type ExportSummary } from "../../editor/capture/analytics";
import {
  captureSettleLimit,
  measureEmptyExportTail,
} from "../../editor/capture/capture-viewport";
import { exportDeliveryEventName } from "../../editor/capture/delivery";
import {
  downloadsWithheldMessage,
  downloadsWithheld,
  saveThroughHost,
} from "../../platform/host-downloads";
import { exportFileName, sanitizeExportFileName } from "../../editor/capture/file-names";
import { classifyExportFailure, classifyExportSaveOutcome } from "../../editor/capture/outcomes";
import {
  minEmptyExportTail,
  getArtboardPaperSize,
  isFillPagedExport,
  isFlowExport,
  paperHeightForWidth,
  paperSizes,
  type FlowExportOptions,
} from "../../editor/capture/paper-and-scale";
import {
  captureArtboardPdfPages,
  getPdfRasterScale,
  maxFlowPages as pdfCapturePageLimit,
  type PdfCaptureContext,
  type PdfCaptureResult,
  type PdfCapturedPage,
} from "./capture";
import {
  buildPdfDocument,
  type PdfDocumentOptions,
  type PdfDocumentPage,
} from "./document";
import { decodeJpegDataUrl, pixelsToPoints, readJpegDimensions } from "./jpeg";
import { artboardsInReadingOrder } from "../reading-order";
import {
  emptyExportTailMessage,
  fontSubstitutionWarnings,
  formatArtboardNames,
  type ExportWarningCounts,
} from "../../editor/capture/warnings";
import { designAnalyticsEvents, healthReporter, reportExportOutcome } from "../../platform/health-and-analytics";
import { createPreviewHandle, type PreviewHandle } from "../../preview/evaluation";
import {
  capturedBlocksToPdfPoints,
  capturedLinksToPdfPoints,
  capturedTextToPdfPoints,
  sharedExportLanguage,
} from "./points";

export {
  capturedBlocksToPdfPoints,
  capturedLinksToPdfPoints,
  capturedTextToPdfPoints,
  sharedExportLanguage,
} from "./points";

/** 组内最多连续等待页面的毫秒数。 */
export const PdfOrchestrationLimit = 6e3;
/** PDF 的 MIME 类型。 */
export const ApplicationPdfValue = "application/pdf";
/** 内容边长上限（pt）。 */
const maxPdfContentDimensionPt = 14400;

/** 可导出的画板：文件名、标题与尺寸，可选流式/填充语义。 */
export interface PdfExportArtboard {
  file: string;
  title?: string;
  w: number;
  h: number;
  x?: number;
  y?: number;
  expand?: "fill";
  print?: "flow";
}

/** 捕获规则；`settle` 为真时等待页面安定。 */
export interface PdfExportRules extends FlowExportOptions {
  settle?: boolean;
}

/** `collectPdfExportPages` 的选项。 */
export interface PdfExportOptions {
  capture?: typeof captureArtboardPdfPages;
  resolveHandle?: (iframe: HTMLIFrameElement) => PreviewHandle | null;
  measureTail?: typeof measureEmptyExportTail;
  signal?: AbortSignal;
  rules?: PdfExportRules;
  textEncoding?: string;
  tagged?: boolean;
}

/** 一份 PDF 导出结果，含字节。 */
export interface PdfExportResult {
  blob: Blob;
  exported: number;
  pages: number;
  clipped: string[];
  clippedFiles: string[];
  capped: string[];
  emptyTail: string[];
  emptyTailFiles: string[];
  emptyTailPx: number;
  boxed: string[];
  hidden: number;
  filename: string;
  embedWarningCount: number;
  fontWarningCount: number;
  scaledDown: number;
  textPartial: string[];
  hiddenContent: ExportWarningCounts;
}

/** 一份 PDF 导出的汇总（不含字节）。 */
export type PdfExportSummary = Omit<PdfExportResult, "blob">;

/** 提示函数；可接收文案、类型与附加说明/操作。 */
export type PdfExportNotify = (
  message: string,
  kind?: string,
  options?: { description?: string; action?: unknown; pinned?: boolean },
) => unknown;

/** 导出后可对裁切/空白尾部文件提供的"适应"操作。 */
export interface PdfFeedbackDetail {
  eligible: (file: string) => boolean;
  action: (files: string[], hasIneligibleFiles: boolean, unsupported: boolean) => unknown;
}

/** 保存后的提示选项。 */
export interface PdfExportFeedbackOptions extends PdfExportOptions {
  scope?: ExportSummary;
}

/** 导出文件名：清理后的标题（或 `design`）加 `.pdf`。 */
export function pdfExportFileName(fileNameInput: string): string {
  return (sanitizeExportFileName(fileNameInput) || "design") + ".pdf";
}

/** 解析画板预览：已有 iframe 时可直接返回，异步解析同样接受。 */
type PdfFileResolver = (file: string) => HTMLIFrameElement | null | Promise<HTMLIFrameElement | null>;

/**
 * 逐块画板捕获并生成 PDF。画板加载中、捕获失败、内容过小或尺寸越界时抛错；
 * 失败时会汇总被裁切、空白尾部、隐藏画板等提示。
 */
export async function collectPdfExportPages(
  designFile: readonly PdfExportArtboard[],
  resolveFile: PdfFileResolver,
  documentTitle: string,
  exportOptions: PdfExportOptions = {},
): Promise<PdfExportResult> {
  let capturePages = exportOptions.capture ?? captureArtboardPdfPages,
    resolveHandle = exportOptions.resolveHandle ?? createPreviewHandle,
    measureTail = exportOptions.measureTail ?? measureEmptyExportTail,
    index = 0,
    captureCount = 0,
    items: PdfDocumentPage[] = [],
    exportedPages: string[] = [],
    clippedPages: string[] = [],
    clippedFiles: string[] = [],
    cappedPages: string[] = [],
    boxedPages: string[] = [],
    emptyTailPages: string[] = [],
    emptyTailFiles: string[] = [],
    emptyTailPixels = 0,
    hiddenCount = 0,
    embedWarningCount = 0,
    fontWarningCount = 0,
    scaledDownCount = 0,
    textPartialPages: string[] = [],
    state: Required<ExportWarningCounts> = {
      innerClipped: 0,
      scrollRegion: 0,
      collapsed: 0,
      unrevealed: 0,
    },
    languages: (string | undefined)[] = [];
  for (let artboard of artboardsInReadingOrder(designFile)) {
    exportOptions.signal?.throwIfAborted();
    let fileName = exportFileName(
        artboard.file,
        artboard.title,
      ),
      fileHandle = await resolveFile(artboard.file);
    exportOptions.signal?.throwIfAborted();
    if (fileHandle && fileHandle.getBoundingClientRect().width === 0) {
      hiddenCount += 1;
      continue;
    }
    let previewHandle = fileHandle ? resolveHandle(fileHandle) : null;
    if (!previewHandle)
      throw new Error(
        '"' + fileName + '" is still loading \u2014 try again in a moment',
      );
    let isFlow = isFlowExport(
        {
          expand: artboard.expand,
        },
        exportOptions.rules,
      ),
      flowScale = isFlowExport(artboard, exportOptions.rules)
        ? getArtboardPaperSize(artboard)
        : null,
      captureResult: PdfCaptureResult;
    try {
      let pageHeight = flowScale
        ? paperHeightForWidth(artboard.w, flowScale)
        : 0;
      captureResult = await capturePages(
        previewHandle,
        {
          w: artboard.w,
          h: artboard.h,
        },
        (flowScale
          ? {
              flow: true,
              pageH: pageHeight,
              ...(isFlow
                ? {
                    maxScale: getPdfRasterScale(artboard.w),
                    ifScrolls: artboard.print !== "flow" && artboard.h <= pageHeight,
                  }
                : {}),
            }
          : {
              flow: false,
            }) as PdfCaptureContext,
        exportOptions.rules?.settle === true &&
          captureCount < captureSettleLimit,
      );
    } catch (captureError) {
      throw new Error(
        '"' +
          fileName +
          '" could not be captured: ' +
          (captureError instanceof Error ? captureError.message : String(captureError)),
      );
    }
    if (!captureResult.ok) {
      if (captureResult.softError === "zero-size") {
        hiddenCount += 1;
        continue;
      }
      throw new Error('"' + fileName + '" could not be captured');
    }
    captureResult.atFrame && (flowScale = null);
    let jpegImages = captureResult.pages.map((page: PdfCapturedPage): Uint8Array => {
        let jpegBytes = decodeJpegDataUrl(page.uri);
        try {
          if (jpegBytes === undefined) throw new Error("not a JPEG data URI");
          readJpegDimensions(jpegBytes);
        } catch (decodeError) {
          throw new Error(
            '"' +
              fileName +
              '" produced an unreadable capture: ' +
              (decodeError instanceof Error ? decodeError.message : String(decodeError)),
          );
        }
        return jpegBytes;
      }),
      contentWidth = flowScale
        ? paperSizes[flowScale].wPt
        : pixelsToPoints(captureResult.cssW),
      contentHeight = flowScale
        ? paperSizes[flowScale].hPt
        : pixelsToPoints(captureResult.cssH),
      maxContentSize = Math.max(contentWidth, contentHeight);
    maxContentSize > maxPdfContentDimensionPt &&
      (contentWidth >= contentHeight
        ? ((contentHeight = Math.min(
            maxPdfContentDimensionPt,
            (contentHeight * maxPdfContentDimensionPt) / maxContentSize,
          )),
          (contentWidth = maxPdfContentDimensionPt))
        : ((contentWidth = Math.min(
            maxPdfContentDimensionPt,
            (contentWidth * maxPdfContentDimensionPt) / maxContentSize,
          )),
          (contentHeight = maxPdfContentDimensionPt)));
    if (!(contentWidth >= 3 && contentHeight >= 3))
      throw new Error(
        '"' + fileName + '" is too small to export as a PDF page',
      );
    embedWarningCount += captureResult.embedWarningCount;
    fontWarningCount += captureResult.fontWarningCount ?? 0;
    captureCount += captureResult.settleMs ?? 0;
    captureResult.scaledDown && (scaledDownCount += 1);
    captureResult.textPartial && textPartialPages.push(fileName);
    for (let hiddenCategory of [
      "innerClipped",
      "scrollRegion",
      "collapsed",
      "unrevealed",
    ] as const)
      (captureResult.hiddenContent?.[hiddenCategory] ?? 0) > 0 && (state[hiddenCategory] += 1);
    captureResult.linksPartial &&
      console.warn(
        '[pdf-export] "' +
          fileName +
          '": some links are not clickable in the PDF',
      );
    captureResult.overflowed
      ? (flowScale
          ? captureResult.pages.length >= pdfCapturePageLimit
            ? cappedPages
            : boxedPages
          : clippedPages
        ).push(fileName)
      : captureResult.boxed && boxedPages.push(fileName);
    captureResult.overflowed && !flowScale && clippedFiles.push(artboard.file);
    if (
      isFlow &&
      captureResult.atFrame === true &&
      !captureResult.overflowed &&
      isFillPagedExport(artboard) &&
      index < PdfOrchestrationLimit
    ) {
      let tailMeasurementStartedAt = Date.now(),
        emptyTailPx = await measureTail(previewHandle, {
          w: artboard.w,
          h: artboard.h,
        }).catch((): null => null);
      index += Date.now() - tailMeasurementStartedAt;
      exportOptions.signal?.throwIfAborted();
      emptyTailPx !== null &&
        emptyTailPx >= minEmptyExportTail &&
        (emptyTailPages.push(fileName),
        emptyTailFiles.push(artboard.file),
        (emptyTailPixels = Math.max(emptyTailPixels, emptyTailPx)));
    }
    exportedPages.push(fileName);
    languages.push(captureResult.lang);
    captureResult.pages.forEach((page: PdfCapturedPage, pageIndex: number) => {
      items.push({
        jpeg: jpegImages[pageIndex]!,
        widthPt: contentWidth,
        heightPt: contentHeight,
        textRuns: capturedTextToPdfPoints(
          page.textRuns,
          captureResult.cw,
          captureResult.ch,
          contentWidth,
          contentHeight,
        ),
        links: capturedLinksToPdfPoints(
          page.links ?? [],
          captureResult.cw,
          captureResult.ch,
          contentWidth,
          contentHeight,
        ),
        ...(page.blocks !== undefined
          ? {
              blocks: capturedBlocksToPdfPoints(
                page.blocks,
                captureResult.cw,
                captureResult.ch,
                contentWidth,
                contentHeight,
              ),
            }
          : {}),
      });
    });
  }
  if (items.length === 0)
    throw new Error(
      hiddenCount > 0
        ? "every artboard is hidden while one is expanded \u2014 collapse it to export"
        : "there are no artboards to export",
    );
  let outputFileName = pdfExportFileName(documentTitle),
    documentState: PdfDocumentOptions = {
      title: documentTitle,
      textEncoding: exportOptions.textEncoding,
    },
    documentOptions: PdfDocumentOptions =
      exportOptions.tagged === true
        ? {
            ...documentState,
            tagged: true,
            lang: sharedExportLanguage(languages, documentTitle, items),
          }
        : documentState,
    pdfBytes: Uint8Array<ArrayBuffer>;
  try {
    pdfBytes = buildPdfDocument(items, documentOptions);
  } catch (buildError) {
    try {
      if (documentOptions === documentState) throw buildError;
      pdfBytes = buildPdfDocument(items, documentState);
      console.warn(
        "[pdf-export] the PDF writer rejected the accessibility tags; the file was written without them:",
        buildError,
      );
    } catch (saveError) {
      if (
        !items.some(
          (page: PdfDocumentPage): boolean =>
            page.textRuns !== undefined && page.textRuns.length > 0,
        )
      )
        throw saveError;
      pdfBytes = buildPdfDocument(
        items.map(
          (page: PdfDocumentPage): PdfDocumentPage => ({
            jpeg: page.jpeg,
            widthPt: page.widthPt,
            heightPt: page.heightPt,
            links: page.links,
          }),
        ),
        documentState,
      );
      textPartialPages = exportedPages.slice();
    }
  }
  return {
    blob: new Blob([pdfBytes.slice().buffer], {
      type: ApplicationPdfValue,
    }),
    exported: exportedPages.length,
    pages: items.length,
    clipped: clippedPages,
    clippedFiles: clippedFiles,
    capped: cappedPages,
    emptyTail: emptyTailPages,
    emptyTailFiles: emptyTailFiles,
    emptyTailPx: emptyTailPixels,
    boxed: boxedPages,
    hidden: hiddenCount,
    filename: outputFileName,
    embedWarningCount: embedWarningCount,
    fontWarningCount: fontWarningCount,
    scaledDown: scaledDownCount,
    textPartial: textPartialPages,
    hiddenContent: state,
  };
}

/** 把导出汇总转成上报事件。 */
export function pdfExportWarnings(result: PdfExportSummary): ExportSummary {
  return {
    blankImages: result.embedWarningCount,
    clipped: result.clipped.length > 0,
    flowOverflow: result.capped.length > 0 || result.boxed.length > 0,
    hiddenSkipped: result.hidden,
    fontFallback: result.fontWarningCount,
    scaledDown: result.scaledDown > 0,
    ...result.hiddenContent,
  };
}

/** 生成并保存 PDF；用户不能下载时返回 `withheld`，其余结果附带保存结果。 */
export async function exportPdf(
  items: readonly PdfExportArtboard[],
  resolveFile: PdfFileResolver,
  documentTitle: string,
  extraOptions: PdfExportFeedbackOptions = {},
): Promise<PdfExportSummary & { saveOutcome: string }> {
  if (await downloadsWithheld())
    return {
      exported: 0,
      pages: 0,
      clipped: [],
      clippedFiles: [],
      capped: [],
      boxed: [],
      emptyTail: [],
      emptyTailFiles: [],
      emptyTailPx: 0,
      hidden: 0,
      filename: pdfExportFileName(documentTitle),
      embedWarningCount: 0,
      fontWarningCount: 0,
      scaledDown: 0,
      textPartial: [],
      hiddenContent: {
        innerClipped: 0,
        scrollRegion: 0,
        collapsed: 0,
        unrevealed: 0,
      },
      saveOutcome: "withheld",
    };
  let { blob: pdfBlob, ...exportSummary } = await collectPdfExportPages(
    items,
    resolveFile,
    documentTitle,
    extraOptions,
  );
  reportExportBuilt({
    ...pdfExportWarnings(exportSummary),
    ...extraOptions.scope,
  });
  let { filename: fileName, embedWarningCount: embedWarningCount } = exportSummary,
    saveResult =
      embedWarningCount > 0 ? null : await saveThroughHost(pdfBlob, fileName),
    saveOutcome = saveResult?.outcome ?? "unsupported";
  if (saveOutcome === "unsupported") {
    try {
      let downloadLink = document.createElement("a");
      downloadLink.href = URL.createObjectURL(pdfBlob);
      downloadLink.download = fileName;
      downloadLink.rel = "noopener";
      downloadLink.style.display = "none";
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      setTimeout((): void => URL.revokeObjectURL(downloadLink.href), 6e4);
    } catch {}
    window.dispatchEvent(
      new CustomEvent(exportDeliveryEventName, {
        detail: {
          url: "",
          filename: fileName,
          embedWarningCount: embedWarningCount,
          file: {
            blob: pdfBlob,
            mime: ApplicationPdfValue,
          },
          refusal: saveResult?.code,
        },
      }),
    );
  }
  return {
    ...exportSummary,
    saveOutcome: saveOutcome,
  };
}

/** 生成用户可读的 PDF 导出提示：隐藏画板、嵌入失败、文字不可选、裁切与空白尾部等。 */
export function pdfExportMessage(
  summary: PdfExportSummary,
  errorDetail: number,
  {
    embeds: embeds = false,
    fitOffered: fitOffered = false,
    fitAdvice: fitAdvice = false,
    fonts: fonts = true,
  }: {
    embeds?: boolean;
    fitOffered?: boolean;
    fitAdvice?: boolean;
    fonts?: boolean;
  } = {},
): string[] {
  let items: string[] = [];
  summary.hidden > 0 &&
    items.push(
      "Exported " +
        String(summary.exported) +
        " of " +
        String(errorDetail) +
        " artboards \u2014 " +
        String(summary.hidden) +
        (summary.hidden === 1 ? " is" : " are") +
        " hidden while an artboard is expanded (collapse to export all).",
    );
  embeds &&
    summary.embedWarningCount > 0 &&
    items.push(
      summary.embedWarningCount === 1
        ? "1 image could not be embedded and renders blank in the PDF."
        : String(summary.embedWarningCount) +
            " images could not be embedded and render blank in the PDF.",
    );
  let value = formatArtboardNames;
  summary.textPartial.length > 0 &&
    items.push(
      "Some text on " +
        value(summary.textPartial) +
        " can't be selected in the PDF (it still shows on the page).",
    );
  if (summary.clipped.length > 0) {
    let hasSingleClippedFile = summary.clipped.length === 1;
    items.push(
      value(summary.clipped) +
        (hasSingleClippedFile
          ? " runs past its frame, so the PDF keeps one page"
          : " run past their frames, so the PDF keeps one page each") +
        (fitOffered ? "." : " \u2014 set Print mode to Flow to paginate."),
    );
  }
  summary.capped.length > 0 &&
    items.push(
      value(summary.capped) +
        " stopped at " +
        String(pdfCapturePageLimit) +
        " pages.",
    );
  summary.emptyTail.length > 0 &&
    items.push(
      emptyExportTailMessage(
        summary.emptyTail,
        summary.emptyTailPx,
        fitAdvice,
      ),
    );
  fonts &&
    items.push(
      ...fontSubstitutionWarnings(summary.fontWarningCount),
    );
  summary.boxed.length > 0 &&
    items.push(
      value(summary.boxed) +
        (summary.boxed.length === 1 ? " has" : " have") +
        " content past the frame that isn\u2019t in the PDF (it sits where pages can\u2019t reach: clipped, or positioned outside the flow).",
    );
  return items;
}

/**
 * 导出 PDF 并反馈结果：成功时提示保存文件名或第一条警告，失败时上报并提示错误；
 * 可给裁切/空白尾部的文件提供"适应"操作。
 */
export async function exportPdfWithFeedback(
  items: readonly PdfExportArtboard[],
  resolveFile: PdfFileResolver,
  documentTitle: string,
  notify: PdfExportNotify,
  feedbackOptions: PdfExportFeedbackOptions = {},
  feedbackDetail?: PdfFeedbackDetail,
): Promise<void> {
  try {
    let exportResult = await exportPdf(items, resolveFile, documentTitle, feedbackOptions);
    reportExportOutcome(
      classifyExportSaveOutcome("pdf", exportResult.saveOutcome),
      designAnalyticsEvents.exported.pdf,
    );
    if (exportResult.saveOutcome === "withheld") {
      notify(downloadsWithheldMessage);
      return;
    }
    let problemFiles = [...exportResult.clippedFiles, ...exportResult.emptyTailFiles],
      eligibleFiles = feedbackDetail ? problemFiles.filter(feedbackDetail.eligible) : [],
      hasIneligibleFiles = eligibleFiles.length < problemFiles.length,
      feedbackAction =
        feedbackDetail && eligibleFiles.length > 0
          ? feedbackDetail.action(
              eligibleFiles,
              hasIneligibleFiles,
              exportResult.saveOutcome === "unsupported",
            )
          : undefined,
      messages = pdfExportMessage(exportResult, items.length, {
        fitOffered: eligibleFiles.length > 0 && !hasIneligibleFiles,
        fonts: exportResult.saveOutcome !== "declined",
      }),
      message: string | undefined =
        exportResult.saveOutcome === "saved"
          ? "Saved " + exportResult.filename + "."
          : messages.shift();
    if (message === undefined) return;
    notify(
      message,
      exportResult.saveOutcome === "saved" ? "success" : undefined,
      messages.length > 0 || feedbackAction !== undefined
        ? {
            ...(messages.length > 0
              ? {
                  description: messages.join(" "),
                }
              : {}),
            ...(feedbackAction !== undefined
              ? {
                  action: feedbackAction,
                  pinned: true,
                }
              : {}),
          }
        : undefined,
    );
  } catch (exportError) {
    healthReporter.report(
      ...classifyExportFailure("pdf"),
    );
    reportExportEvent("failed");
    notify(
      "PDF export failed \u2014 " +
        (exportError instanceof Error ? exportError.message : String(exportError)) +
        ".",
      "error",
    );
  }
}
