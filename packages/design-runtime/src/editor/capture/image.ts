import { designAnalyticsEvents, healthReporter, reportExportOutcome } from "../../platform/health-and-analytics";
import { downloadsWithheld, saveThroughHost } from "../../platform/host-downloads";
import { reportExportBuilt, reportExportEvent, type ExportSummary } from "./analytics";
import { buildCaptureScript, type CaptureFrameBounds } from "./capture-script";
import { withCaptureViewport, type CaptureClient } from "./capture-viewport";
import {
  countMatchingExportWarnings,
  dataUrlToBytes,
  describeCaptureFailure,
  EMBED_FAILURE_WARNING_PHRASES,
  FONT_FALLBACK_WARNING_PHRASES,
} from "./capture-warnings";
import { exportDeliveryEventName, triggerBrowserDownload } from "./delivery";
import { exportFileName } from "./file-names";
import { classifyExportAbort, classifyExportFailure, classifyImageSaveOutcome } from "./outcomes";
import { artboardThumbnailWidth, exportImageMimeTypes } from "./paper-and-scale";
import { normalizeExportWarnings, selectionExportFileName, type ExportWarningCounts } from "./warnings";

/** 图片导出格式。 */
export type ImageExportFormat = "png" | "jpg";

/** 截图的取景与等待方式。 */
export interface CaptureImageOptions {
  /** 截图前先做的准备（如展开、滚动） */
  onBeforeCapture?: () => unknown;
  /** 取景框（画板尺寸）；`full` 取全长 */
  frame?: CaptureFrameBounds;
  /** 超出取景框的部分裁掉 */
  clipToFrame?: boolean;
  /** 取全长（流式画板） */
  fullLength?: boolean;
  /** 截图前先等页面安定 */
  settle?: boolean;
  /** 只截这个元素（CSS 选择器），空则截整页 */
  selectionRoot?: string;
}

/** 导出图片除取景外的选项。 */
export interface ExportImageOptions extends CaptureImageOptions {
  /** 并入分析上报的导出范围 */
  scope?: Pick<ExportSummary, "partial" | "singleOfMany" | "otherPages">;
  /** 指定输出文件名（含扩展名） */
  filename?: string;
  /** 画板标题，用于生成文件名 */
  title?: string;
}

export type CaptureImageResult =
  | { ok: false; softError: string }
  | {
      ok: true;
      /** data URL */
      uri: string;
      /** 没能嵌入、导出后显示为空白的图片数 */
      embedWarningCount: number;
      /** 页面报告的警告总数 */
      warnings: number;
      fontWarningCount?: number;
      /** 超出取景框的内容被裁掉 */
      clipped?: true;
      hiddenContent?: ExportWarningCounts;
      /** 等页面安定用掉的毫秒数（仅 `settle` 时有） */
      settleMs?: number;
    };

export type ExportImageResult =
  | { ok: false; softError: string }
  | {
      ok: true;
      saveOutcome: "saved" | "withheld" | "unsupported" | "declined";
      embedWarningCount?: number;
      clipped?: true;
      fontWarningCount?: number;
    };

/** 页面里截图脚本的返回：`e` 是软错误，`u` 整图 data URL，`pg` 分页图，`w` 警告，`pm` 是否被裁，`hc` 隐藏内容计数。 */
interface PageCaptureReply {
  e?: string;
  u?: string;
  pg?: string[];
  w?: string[];
  pm?: number;
  hc?: unknown;
}

/**
 * 把预览页里的画板截成图片。
 * 返回 `ok: true` 和 data URL；选区不存在或零尺寸时返回 `ok: false` 与 `softError`（`no-selection`、`zero-size`）。
 * 其他失败抛出带原因的 Error（页面没返回图、图片为空、截图超时等）。无论成败都清掉页面里的截图缓存。
 * `settleMs` 是输出缩放倍率（历史参数名）。
 */
export async function captureArtboardImage(
  preview: CaptureClient,
  format: ImageExportFormat,
  settleMs = 2,
  captureOptions?: CaptureImageOptions,
): Promise<CaptureImageResult> {
  try {
    await captureOptions?.onBeforeCapture?.();
    const frameBounds = captureOptions?.frame;
    const hasFrame = frameBounds !== undefined && Number.isFinite(frameBounds.w) && Number.isFinite(frameBounds.h) && frameBounds.w > 0 && frameBounds.h > 0;
    const clipRegion = captureOptions?.clipToFrame && hasFrame ? { h: frameBounds.h, max: 1, count: 1 } : null;
    const captureScript = buildCaptureScript(
      exportImageMimeTypes[format],
      format === "jpg" ? 0.92 : 1,
      0,
      settleMs,
      false,
      false,
      0,
      "",
      false,
      true,
      false,
      "",
      captureOptions?.selectionRoot ?? "",
      "",
      false,
      clipRegion !== null,
      hasFrame
        ? { w: frameBounds.w, h: frameBounds.h, full: captureOptions?.fullLength === true && clipRegion === null }
        : (captureOptions?.frame ?? null),
      clipRegion,
    );
    let captureResult: unknown;
    let index = 0;
    try {
      captureResult = await withCaptureViewport(
        preview,
        captureOptions?.frame,
        (elapsedMs) => ((index = elapsedMs), preview.executeJavaScript(captureScript, 15e3)),
        captureOptions?.settle === true,
      );
    } catch (error: unknown) {
      throw (console.error("[selection-export] capture failed:", error), new Error(describeCaptureFailure(error)));
    }
    if (typeof captureResult != "object" || captureResult === null) throw new Error("its preview returned no image; reload it and try again");
    const imageResult = captureResult as PageCaptureReply;
    if ("e" in imageResult) {
      if (imageResult.e !== "no-selection" && imageResult.e !== "zero-size")
        throw new Error("its preview returned no image; reload it and try again");
      return { ok: false, softError: imageResult.e };
    }
    const warningCount = Array.isArray(imageResult.w) ? imageResult.w.length : 0;
    warningCount && console.warn("[selection-export] capture warnings:", imageResult.w);
    const embedWarningCount = countMatchingExportWarnings(imageResult.w, EMBED_FAILURE_WARNING_PHRASES);
    const fontWarningCount = countMatchingExportWarnings(imageResult.w, FONT_FALLBACK_WARNING_PHRASES);
    const dataUrl = clipRegion ? (Array.isArray(imageResult.pg) ? imageResult.pg[0] : undefined) : imageResult.u;
    if (typeof dataUrl != "string" || !dataUrl.startsWith(`data:${exportImageMimeTypes[format]};base64,`))
      throw new Error("the image came back empty; it may be too large to export at this scale");
    const hiddenContent = normalizeExportWarnings(imageResult.hc);
    return {
      ok: true,
      uri: dataUrl,
      embedWarningCount,
      warnings: warningCount,
      ...(fontWarningCount ? { fontWarningCount } : {}),
      ...(clipRegion !== null && imageResult.pm === 1 ? { clipped: true as const } : {}),
      ...(Object.keys(hiddenContent).length > 0 ? { hiddenContent } : {}),
      ...(captureOptions?.settle ? { settleMs: index } : {}),
    };
  } finally {
    await preview.executeJavaScript("window.__omCaptureCache=undefined;null", 5e3).catch(() => {});
  }
}

/**
 * 截图并保存：优先交给宿主保存，宿主不支持时改用浏览器下载并派发"导出就绪"事件。
 * 宿主拒绝下载时不截图，返回 `saveOutcome: "withheld"`；选区不存在时返回 `ok: false`。
 * 截图失败会上报失败事件后原样抛出。
 */
export async function exportArtboardImage(
  preview: CaptureClient,
  filename: string,
  extension: ImageExportFormat,
  scale = 2,
  exportOptions?: ExportImageOptions,
): Promise<ExportImageResult> {
  if (await downloadsWithheld()) {
    healthReporter.report(...classifyExportAbort("image"));
    return { ok: true, saveOutcome: "withheld" };
  }
  try {
    const captureResult = await captureArtboardImage(preview, extension, scale, exportOptions);
    if (!captureResult.ok) {
      healthReporter.report(...classifyExportAbort("image"));
      return { ok: false, softError: captureResult.softError };
    }
    const { uri: dataUrl, embedWarningCount, clipped, fontWarningCount } = captureResult;
    reportExportBuilt({
      blankImages: embedWarningCount,
      clipped,
      fontFallback: fontWarningCount,
      ...exportOptions?.scope,
      ...captureResult.hiddenContent,
    });
    const outputFilename =
      exportOptions?.filename ??
      (exportOptions?.selectionRoot
        ? `${exportFileName(filename, exportOptions.title)}-element.${extension}`
        : selectionExportFileName(filename, extension, exportOptions?.title));
    const saveResult = embedWarningCount > 0 ? null : await saveThroughHost(dataUrlToBytes(dataUrl), outputFilename);
    const saveOutcome = saveResult?.outcome ?? "unsupported";
    saveOutcome === "unsupported" &&
      (triggerBrowserDownload(dataUrl, outputFilename),
      window.dispatchEvent(
        new CustomEvent(exportDeliveryEventName, {
          detail: {
            url: dataUrl,
            filename: outputFilename,
            embedWarningCount,
            mime: exportImageMimeTypes[extension],
            refusal: saveResult?.code,
          },
        }),
      ));
    reportExportOutcome(classifyImageSaveOutcome(saveResult), designAnalyticsEvents.exported[extension]);
    return {
      ok: true,
      saveOutcome,
      ...(embedWarningCount ? { embedWarningCount } : {}),
      ...(clipped ? { clipped } : {}),
      ...(fontWarningCount ? { fontWarningCount } : {}),
    };
  } catch (error: unknown) {
    throw (healthReporter.report(...classifyExportFailure("image")), reportExportEvent("failed"), error);
  }
}

/** 画板缩略图（宽 320px 的 PNG）；失败时 `ok: false`，不抛出。 */
export async function captureArtboardThumbnail(preview: CaptureClient): Promise<{ ok: false } | { ok: true; url: string }> {
  try {
    const value = buildCaptureScript("image/png", 1, artboardThumbnailWidth, 0, false, false, 0, "", false, true);
    const thumbnailResult = (await preview.executeJavaScript(value, 15e3)) as { u?: unknown } | null | undefined;
    return !thumbnailResult || !("u" in thumbnailResult) || typeof thumbnailResult.u != "string" || !thumbnailResult.u.startsWith("data:image/png")
      ? { ok: false }
      : { ok: true, url: thumbnailResult.u };
  } catch (value: unknown) {
    console.warn("[selection-export] preview capture failed:", value);
    return { ok: false };
  }
}
