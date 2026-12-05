import { frameAnalyticsReporter, sendStaggeredAnalytics } from "../../platform/health-and-analytics";

/** 一次导出完成后上报的摘要：每个字段对应一个附加事件。 */
export interface ExportSummary {
  /** 用户在选择条里挑过画板 */
  picked?: boolean;
  partial?: boolean;
  singleOfMany?: boolean;
  otherPages?: boolean;
  blankImages?: number;
  clipped?: boolean;
  flowOverflow?: boolean;
  hiddenSkipped?: number;
  fontFallback?: number;
  scaledDown?: boolean;
  innerClipped?: number;
  scrollRegion?: number;
  collapsed?: number;
  unrevealed?: number;
}

type AnalyticsReporter = (event: string) => void;
type AnalyticsScheduler = Pick<typeof globalThis, "setTimeout">;

export const exportAnalyticsEvents = {
  built: "frame_design_export_built",
  htmlBuilt: "frame_design_export_html_built",
  failed: "frame_design_export_failed",
  tooLarge: "frame_design_export_too_large",
  timedOut: "frame_design_export_timed_out",
  refused: "frame_design_export_refused",
  pickBuilt: "frame_design_export_pick_built",
  blankImages: "frame_design_export_blank_images",
  clipped: "frame_design_export_clipped",
  flowOverflow: "frame_design_export_flow_overflow",
  hiddenSkipped: "frame_design_export_hidden_skipped",
  fontFallback: "frame_design_export_font_fallback",
  scaledDown: "frame_design_export_scaled_down",
  partial: "frame_design_export_partial",
  singleOfMany: "frame_design_export_single_of_many",
  otherPages: "frame_design_export_other_pages",
  innerClipped: "frame_design_export_inner_clipped",
  scrollRegion: "frame_design_export_scroll_region",
  collapsed: "frame_design_export_collapsed",
  unrevealed: "frame_design_export_unrevealed",
} as const;

export const exportDeliveryAnalyticsEvents = {
  opened: "frame_design_export_pick_opened",
  chosen: "frame_design_export_pick_chosen",
  cancelled: "frame_design_export_pick_cancelled",
  left: "frame_design_export_pick_left",
  lapsed: "frame_design_export_pick_lapsed",
  dropped: "frame_design_export_pick_dropped",
} as const;

/** 导出范围：整份设计里只导出了一部分、多张里只导出一张，以及其他页还有可导出内容。 */
export function describeExportScope(
  pageNumber: number,
  scope: "whole" | "one",
  pageSummary: { printable: number; otherPages: number },
): Pick<ExportSummary, "partial" | "singleOfMany" | "otherPages"> {
  return {
    partial: scope === "whole" && pageNumber < pageSummary.printable,
    singleOfMany: scope === "one" && pageSummary.printable > 1,
    otherPages: pageSummary.otherPages > 0,
  };
}

/** 导出摘要对应的事件列表：基础事件加上摘要里成立的附加事件。 */
export function exportBuildAnalyticsEvents(exportSummary: ExportSummary): string[] {
  const value: string[] =
    exportSummary.picked === true ? [exportAnalyticsEvents.built, exportAnalyticsEvents.pickBuilt] : [exportAnalyticsEvents.built];
  exportSummary.partial === true && value.push(exportAnalyticsEvents.partial);
  exportSummary.singleOfMany === true && value.push(exportAnalyticsEvents.singleOfMany);
  exportSummary.otherPages === true && value.push(exportAnalyticsEvents.otherPages);
  (exportSummary.blankImages ?? 0) > 0 && value.push(exportAnalyticsEvents.blankImages);
  exportSummary.clipped === true && value.push(exportAnalyticsEvents.clipped);
  exportSummary.flowOverflow === true && value.push(exportAnalyticsEvents.flowOverflow);
  (exportSummary.hiddenSkipped ?? 0) > 0 && value.push(exportAnalyticsEvents.hiddenSkipped);
  (exportSummary.fontFallback ?? 0) > 0 && value.push(exportAnalyticsEvents.fontFallback);
  exportSummary.scaledDown === true && value.push(exportAnalyticsEvents.scaledDown);
  (exportSummary.innerClipped ?? 0) > 0 && value.push(exportAnalyticsEvents.innerClipped);
  (exportSummary.scrollRegion ?? 0) > 0 && value.push(exportAnalyticsEvents.scrollRegion);
  (exportSummary.collapsed ?? 0) > 0 && value.push(exportAnalyticsEvents.collapsed);
  (exportSummary.unrevealed ?? 0) > 0 && value.push(exportAnalyticsEvents.unrevealed);
  return value;
}

/** 上报一次成功的导出：各事件间隔 300ms 依次发出；上报出错不影响导出。 */
export function reportExportBuilt(
  exportSummary: ExportSummary,
  reporter: AnalyticsReporter = frameAnalyticsReporter,
  scheduler: AnalyticsScheduler = globalThis,
): void {
  try {
    sendStaggeredAnalytics(exportBuildAnalyticsEvents(exportSummary), reporter, scheduler);
  } catch {}
}

/** 上报单个导出事件（如 failed、tooLarge）；上报出错不影响导出。 */
export function reportExportEvent(eventName: keyof typeof exportAnalyticsEvents, reporter: AnalyticsReporter = frameAnalyticsReporter): void {
  try {
    reporter(exportAnalyticsEvents[eventName]);
  } catch {}
}

/** 上报选择画板过程中的阶段（打开、确认、取消等）；上报出错不影响导出。 */
export function reportExportDeliveryEvent(
  eventName: keyof typeof exportDeliveryAnalyticsEvents,
  reporter: AnalyticsReporter = frameAnalyticsReporter,
): void {
  try {
    reporter(exportDeliveryAnalyticsEvents[eventName]);
  } catch {}
}
