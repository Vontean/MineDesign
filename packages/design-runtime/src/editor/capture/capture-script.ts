import { imageCaptureRuntimeScript } from "./capture-runtime";
import { adjustCaptureTextMetrics } from "./capture-text-metrics";

/** 浏览器缩放与设备像素比的测量结果（0 表示不可用）。 */
export interface BrowserZoomMetrics {
  zoom: number;
  dpr: number;
}

/** 截图范围：固定尺寸的画板框，`full` 表示取全长。 */
export interface CaptureFrameBounds {
  w: number;
  h: number;
  full?: boolean;
}

/** 分页截图：每页高度、最多页数，以及页边距、起始页、页数和已知分页位置。 */
export interface CapturePagination {
  h: number;
  max: number;
  margin?: number;
  from?: number;
  count?: number;
  tops?: number[];
}

let zoomMetricsCache: (BrowserZoomMetrics & { until: number }) | null = null;

/** 测浏览器缩放与像素比；测得 1 或与像素比一致才可信。结果缓存：不可信时 5 秒，可信时一直有效，像素比变了重测。 */
export function getBrowserZoomMetrics(): BrowserZoomMetrics {
  if (typeof document === "undefined" || typeof window === "undefined") return { zoom: 0, dpr: 0 };
  const value = window.devicePixelRatio || 1;
  if (zoomMetricsCache && zoomMetricsCache.dpr === value && Date.now() < zoomMetricsCache.until) return zoomMetricsCache;
  const measuredZoom = adjustCaptureTextMetrics(document, value);
  zoomMetricsCache = {
    zoom: measuredZoom,
    dpr: value,
    until: measuredZoom === value ? 1 / 0 : Date.now() + 5e3,
  };
  return zoomMetricsCache;
}

/**
 * 生成注入预览页执行的截图脚本：把参数写进脚本模板的占位符。
 * 参数依次为：输出格式（MIME）、质量、最大边、缩放、是否含视口、是否裁到选区、像素上限、底色、
 * 是否等动画安定、是否含选区、是否冻结动画、选区背景、选区根选择器、叠层、选区是否可见、是否含文字层、
 * 画板框、分页、缩放测量（默认现测）。
 */
export function buildCaptureScript(
  capturePayload: string,
  quality: number,
  maxDimension: number,
  scale = 0,
  includeViewport = false,
  cropToSelection = false,
  captureLimit = 0,
  matteColor = "",
  settleAnimations = false,
  includeSelection = false,
  freezeAnimations = false,
  selectionBackground = "",
  selectionRoot = "",
  overlay = "",
  selectionVisible = false,
  includeText = false,
  frameBounds: CaptureFrameBounds | null = null,
  pagination: CapturePagination | null = null,
  zoomMetrics: BrowserZoomMetrics = getBrowserZoomMetrics(),
): string {
  const state: Record<string, string> = {
    __FMT__: JSON.stringify(capturePayload),
    __Q__: String(quality),
    __MAX__: String(maxDimension),
    __SCALE__: String(scale),
    __VP__: includeViewport ? "1" : "0",
    __CROP__: cropToSelection ? "1" : "0",
    __CAP__: String(captureLimit),
    __MATTE__: JSON.stringify(matteColor),
    __SETTLE__: settleAnimations ? "1" : "0",
    __SEL__: includeSelection ? "1" : "0",
    __FREEZE__: freezeAnimations ? "1" : "0",
    __SELBG__: JSON.stringify(selectionBackground),
    __SELROOT__: JSON.stringify(selectionRoot),
    __OVERLAY__: JSON.stringify(overlay),
    __SELVIS__: selectionVisible ? "1" : "0",
    __TEXT__: includeText ? "1" : "0",
    __FRAME__:
      frameBounds &&
      typeof frameBounds.w == "number" &&
      typeof frameBounds.h == "number" &&
      Number.isFinite(frameBounds.w) &&
      Number.isFinite(frameBounds.h) &&
      frameBounds.w > 0 &&
      frameBounds.h > 0
        ? JSON.stringify({
            w: frameBounds.w,
            h: frameBounds.h,
            ...(frameBounds.full === true ? { full: true } : {}),
          })
        : "null",
    __PAGES__:
      pagination &&
      Number.isFinite(pagination.h) &&
      pagination.h > 0 &&
      Number.isInteger(pagination.max) &&
      pagination.max > 0
        ? JSON.stringify({
            h: pagination.h,
            max: pagination.max,
            m: Math.max(0, Number(pagination.margin) || 0),
            from: Math.max(0, Math.floor(Number(pagination.from) || 0)),
            n: Math.max(0, Math.floor(Number(pagination.count) || 0)),
            tops: (pagination.tops ?? []).filter((isFiniteValue) => Number.isFinite(isFiniteValue)),
          })
        : "null",
    __LAYOUT__: JSON.stringify(
      [zoomMetrics.zoom, zoomMetrics.dpr].every(
        (isValidDimension) => typeof isValidDimension == "number" && Number.isFinite(isValidDimension) && isValidDimension > 0 && isValidDimension <= 8,
      ) &&
        (zoomMetrics.zoom === 1 || zoomMetrics.zoom === zoomMetrics.dpr)
        ? { zoom: zoomMetrics.zoom, dpr: zoomMetrics.dpr }
        : { zoom: 0, dpr: 0 },
    ),
  };
  return imageCaptureRuntimeScript.replace(/__[A-Z]+__/g, (placeholder) => state[placeholder] ?? placeholder);
}
