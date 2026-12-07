/** Restored application module; prepare first, initialize in original order. */

interface HealthReporter {
  report(...args: readonly (string | undefined)[]): void;
  track<Result>(
    event: string,
    run: () => Promise<Result>,
    detail?: unknown,
  ): Promise<Result>;
}
interface FrameAnalyticsTransport {
  framed(): boolean;
  post(message?: unknown): void;
}

const ChatColumnOverlayActionsSlotValue = "chat-column-overlay-actions-slot";
const AppifactHealthValue = "__appifact_health";
var healthReporter: HealthReporter;
const disabledFrameAnalyticsTransport = {
  framed: (): boolean => false,
  post: (_message?: unknown): void => {},
};
var frameAnalyticsReporter: (eventName: string) => void;
var reportExportOutcome: (
  healthArgs: readonly (string | undefined)[] | undefined,
  eventName: string,
) => void;
const designAnalyticsEvents = {
  artboardInserted: "frame_design_artboard_inserted",
  artboardDeleted: "frame_design_artboard_deleted",
  exported: {
    png: "frame_design_export_png",
    jpg: "frame_design_export_jpg",
    pdf: "frame_design_export_pdf",
    html: "frame_design_export_html",
    zip: "frame_design_export_zip",
  },
};
function getHealthReporter(): HealthReporter | undefined {
  // globalThis 是对象，这里是页面注入的健康上报器。
  let globalReporter: unknown = (globalThis as Record<string, unknown>)[
    AppifactHealthValue
  ];
  if (typeof globalReporter != "object" || globalReporter === null) return;
  // 下面的 typeof 检查确认 report 与 track 都存在。
  let reporter = globalReporter as HealthReporter;
  return typeof reporter.report == "function" &&
    typeof reporter.track == "function"
    ? (globalReporter as HealthReporter)
    : undefined;
}
function createFrameAnalyticsReporter(
  transport: FrameAnalyticsTransport,
): (eventName: string) => void {
  let reportedEvents: Set<string> = new Set(),
    nextEventId = 0;
  return (eventName: string) => {
    if (!reportedEvents.has(eventName)) {
      reportedEvents.add(eventName);
      try {
        if (!transport.framed()) return;
        transport.post({
          __frame_cap: true,
          cap: "analytics",
          id: "t" + String(++nextEventId),
          method: "track",
          args: [eventName],
        });
      } catch {}
    }
  };
}
function createExportAnalyticsReporter(
  reportHealth: (...args: readonly (string | undefined)[]) => void,
  trackFrameEvent: (eventName: string) => void,
): (
  healthArgs: readonly (string | undefined)[] | undefined,
  eventName: string,
) => void {
  return (
    healthArgs: readonly (string | undefined)[] | undefined,
    eventName: string,
  ) => {
    // 调用方保证成功上报时带有分类结果；undefined 时沿用原有展开行为。
    reportHealth(...healthArgs!);
    healthArgs![1] === "success" && trackFrameEvent(eventName);
  };
}
/** 逐个上报分析事件，每条间隔 300 ms；单条上报失败不影响其余。 */
function sendStaggeredAnalytics<Event>(
  analyticsEvents: readonly Event[],
  reportEvent: (event: Event) => void,
  scheduler: Pick<typeof globalThis, "setTimeout"> = globalThis,
): void {
  analyticsEvents.forEach((eventName, eventIndex) =>
    scheduler.setTimeout(() => {
      try {
        reportEvent(eventName);
      } catch {}
    }, eventIndex * 300),
  );
}
export {
  AppifactHealthValue,
  ChatColumnOverlayActionsSlotValue,
  createExportAnalyticsReporter,
  createFrameAnalyticsReporter,
  designAnalyticsEvents,
  frameAnalyticsReporter,
  getHealthReporter,
  healthReporter,
  disabledFrameAnalyticsTransport as PlatformHealthAndAnalyticsFramedPostConfig,
  reportExportOutcome,
  sendStaggeredAnalytics,
};
export function installPlatformHealthAndAnalytics(): () => void {
  return () => {
    healthReporter = {
      report(event: string, outcome: string, detail?: string): void {
        try {
          getHealthReporter()?.report(event, outcome, detail);
        } catch {}
      },
      async track<Result>(
        event: string,
        run: () => Promise<Result>,
        detail?: unknown,
      ): Promise<Result> {
        let reporter = getHealthReporter();
        if (reporter === undefined) return await run();
        let trackedResult: Promise<Result>;
        try {
          trackedResult = reporter.track(event, run, detail);
        } catch {
          return await run();
        }
        return await trackedResult;
      },
    };
    frameAnalyticsReporter = createFrameAnalyticsReporter(
      disabledFrameAnalyticsTransport,
    );
    reportExportOutcome = createExportAnalyticsReporter(
      (...reportArgs: readonly (string | undefined)[]): void => healthReporter.report(...reportArgs),
      frameAnalyticsReporter,
    );
  };
}
