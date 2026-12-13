import { uniqueExportFileNames } from "../editor/capture/file-names";
import { waitForPendingMermaidRenders } from "../editor/notes/design-note-markdown";
import type { ExportWarningCounts } from "../editor/capture/warnings";
import { artboardsInReadingOrder } from "./reading-order";
import { createStoredZip } from "./stored-zip";
import type { Artboard } from "../contracts/canvas";
import type { OwnedBytes } from "../contracts/export";

/** 一次 PNG 截图的结果：字节、没能嵌入而留白的图片数、是否裁掉了内容、字体回退数与被隐藏内容的计数。 */
export interface ExportCapturedImage {
  bytes: Uint8Array;
  blank: number;
  clipped?: boolean;
  fontFallback?: number;
  hiddenContent?: ExportWarningCounts;
}

/** 选哪张画板导出：`chosen` 表示用户明确选定；没有可用画板时 `artboard` 为 `null`，`covered` 表示被全屏页面盖住。 */
export type ExportCaptureSelection<T> =
  | { artboard: T; chosen: boolean }
  | { artboard: null; covered: boolean };

export type DrainCaptureOutcome<Scale> =
  | ({ ok: true; scale: Scale; steppedDown: "failed" | "too_large" | null } & ExportCapturedImage)
  | { ok: false; reason: "no_time"; after: "failed" | "too_large" }
  | { ok: false; reason: "nothing" | "too_large" };

/** 批量导出 PNG 的汇总（zip 与各类警告）。 */
export interface ExportCaptureBatch {
  blob: Blob;
  /** 内容被裁掉的画板名 */
  clipped: string[];
  /** 留白的图片总数 */
  blank: number;
  fontFallback: number;
  /** 各类被隐藏内容的画板数 */
  hiddenContent: Required<ExportWarningCounts>;
}

/**
 * 决定单张导出用哪块画板：有聚焦画板时只认它（不在列表里则 `covered: true`）；
 * 否则恰好选中一块就用它；否则回退到当前页画板或第一块。找不到时 `artboard` 为 `null`。
 */
export function selectExportCaptureArtboard<T extends Pick<Artboard, "file">>(
  artboards: readonly T[],
  focusedFile: string | null,
  selectedFiles: ReadonlySet<string>,
  pageId: string | null,
): ExportCaptureSelection<T> {
  let callback = (fileId: string | null): T | undefined =>
    fileId === null ? undefined : artboards.find((artboard) => artboard.file === fileId);
  if (focusedFile !== null) {
    let focusedArtboard = callback(focusedFile);
    return focusedArtboard
      ? {
          artboard: focusedArtboard,
          chosen: true,
        }
      : {
          artboard: null,
          covered: true,
        };
  }
  let value = artboards.filter((artboard) => selectedFiles.has(artboard.file));
  if (value.length === 1)
    return {
      artboard: value[0],
      chosen: true,
    };
  let fallbackArtboard = callback(pageId) ?? artboards[0];
  return fallbackArtboard
    ? {
        artboard: fallbackArtboard,
        chosen: artboards.length === 1,
      }
    : {
        artboard: null,
        covered: false,
      };
}
/**
 * 按 `scales` 的顺序逐个尝试截图，返回第一张不超过 `maxBytes` 的结果（`steppedDown` 记录是否因失败或过大退而求其次）。
 * 失败原因：`nothing` 截图返回空；`too_large` 全部尝试都超限；`no_time` 剩余时间不足 `reserveMs`（默认 25 秒）。
 * 截图为空字节抛 Error；最后一个尝试也失败时抛出它的错误。
 */
export async function drainArtboardExportCaptures<Scale>(
  capture: (scale: Scale) => Promise<ExportCapturedImage | null>,
  scales: readonly Scale[],
  maxBytes: number,
  timeLimit: number,
  { reserveMs: reserveMs = 25e3, now: now = Date.now }: { reserveMs?: number; now?: () => number } = {},
): Promise<DrainCaptureOutcome<Scale>> {
  await waitForPendingMermaidRenders();
  let value: "failed" | "too_large" | null = null;
  for (let [artboardIndex, scale] of scales.entries()) {
    if (value !== null && now() + reserveMs > timeLimit)
      return {
        ok: false,
        reason: "no_time",
        after: value,
      };
    let captureResult: ExportCapturedImage | null;
    try {
      captureResult = await capture(scale);
    } catch (error: unknown) {
      if (artboardIndex === scales.length - 1) throw error;
      value = "failed";
      continue;
    }
    if (captureResult === null)
      return {
        ok: false,
        reason: "nothing",
      };
    if (captureResult.bytes.length === 0)
      throw new Error("the image came back empty");
    if (captureResult.bytes.length <= maxBytes)
      return {
        ok: true,
        scale,
        steppedDown: value,
        ...captureResult,
      };
    value = "too_large";
  }
  return {
    ok: false,
    reason: "too_large",
  };
}
/**
 * 按阅读顺序逐块截图并打成 zip（文件名取画板标题、重名自动加后缀）。
 * `signal` 中止时抛出中止原因；截图为空字节、或没有画板可导出时抛 Error。
 */
export async function captureExportArtboards<T extends Pick<Artboard, "file" | "title" | "h"> & { x?: number; y?: number }>(
  artboards: readonly T[],
  capture: (artboard: T) => Promise<ExportCapturedImage>,
  { signal: abortSignal }: { signal?: AbortSignal } = {},
): Promise<ExportCaptureBatch> {
  await waitForPendingMermaidRenders();
  let value = uniqueExportFileNames(),
    items: { name: string; data: OwnedBytes }[] = [],
    clippedNames: string[] = [],
    index = 0,
    fontFallbackCount = 0,
    state: Required<ExportWarningCounts> = {
      innerClipped: 0,
      scrollRegion: 0,
      collapsed: 0,
      unrevealed: 0,
    };
  for (let artboard of artboardsInReadingOrder(artboards)) {
    abortSignal?.throwIfAborted();
    let fileName = value(artboard.file, artboard.title),
      captureResult = await capture(artboard);
    if (captureResult.bytes.length === 0)
      throw new Error('"' + fileName + '" came back empty');
    items.push({
      name: fileName + ".png",
      data: captureResult.bytes as OwnedBytes,
    });
    captureResult.clipped && clippedNames.push(fileName);
    index += captureResult.blank;
    fontFallbackCount += captureResult.fontFallback ?? 0;
    for (let warningType of [
      "innerClipped",
      "scrollRegion",
      "collapsed",
      "unrevealed",
    ] as const)
      (captureResult.hiddenContent?.[warningType] ?? 0) > 0 && (state[warningType] += 1);
  }
  if (items.length === 0) throw new Error("no artboards to export");
  return {
    blob: createStoredZip(items),
    clipped: clippedNames,
    blank: index,
    fontFallback: fontFallbackCount,
    hiddenContent: state,
  };
}
/** 把批量截图汇总转成导出分析上报需要的警告摘要；`scaledDownCount` 大于 0 表示有画板被缩小导出。 */
export function describeExportCaptureWarnings(
  capture: ExportCaptureBatch,
  scaledDownCount: number,
): { blankImages: number; clipped: boolean; fontFallback: number; scaledDown: boolean } & ExportCaptureBatch["hiddenContent"] {
  return {
    blankImages: capture.blank,
    clipped: capture.clipped.length > 0,
    fontFallback: capture.fontFallback,
    scaledDown: scaledDownCount > 0,
    ...capture.hiddenContent,
  };
}
