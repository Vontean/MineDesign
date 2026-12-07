/** Restored application module; prepare first, initialize in original order. */
import { CanvasWorkingStateConstant } from "./working-state";
import { load_react } from "../dependencies";
import { openAbortedReport } from "../editor/capture/outcomes";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";
import { claudeActivityStore } from "../platform/claude-activity";
import { embedMemoryPrefix } from "../platform/file-content";
import { healthReporter } from "../platform/health-and-analytics";

interface ErrorReporterActivity {
  get(): string;
  subscribe(listener: () => void): () => void;
}
interface ArtboardErrorReporterOptions {
  hosted: boolean;
  activity: ErrorReporterActivity;
  after(delayMs: number, onTimeout: () => void): () => void;
  report(...args: readonly (string | undefined)[]): void;
}
interface ArtboardErrorReporter {
  shown(shouldShow: boolean): void;
}
var react_MCt: ModuleNamespace<typeof import("react")>;
const artboardErrorReportDelayMs: number = 5e3;
const scheduleArtboardErrorReport: (delayMs: number, onTimeout: () => void) => () => void = (
  delayMs: number,
  onTimeout: () => void,
): (() => void) => {
  let timerId: ReturnType<typeof setTimeout> = setTimeout(onTimeout, delayMs);
  return (): void => clearTimeout(timerId);
};
var artboardErrorReporter: ArtboardErrorReporter;
function createArtboardErrorReporter(reporterOptions: ArtboardErrorReporterOptions): ArtboardErrorReporter {
  if (reporterOptions.hosted)
    return {
      shown(): void {},
    };
  let isShown: boolean = false,
    isWorking: boolean = false,
    hasReported: boolean = false,
    cancelWorkingDelay: (() => void) | undefined,
    cancelReportTimer: (() => void) | undefined,
    unsubscribeActivity: (() => void) | undefined,
    scheduleReport: () => void = (): void => {
      isShown && !isWorking && !hasReported
        ? (cancelReportTimer ??= reporterOptions.after(
            artboardErrorReportDelayMs,
            (): void => {
              hasReported = true;
              unsubscribeActivity?.();
              reporterOptions.report(...openAbortedReport);
            },
          ))
        : (cancelReportTimer?.(), (cancelReportTimer = undefined));
    },
    syncWithActivity: () => void = (): void => {
      reporterOptions.activity.get() === "working"
        ? (cancelWorkingDelay?.(), (cancelWorkingDelay = undefined), (isWorking = true))
        : isWorking &&
          (cancelWorkingDelay ??= reporterOptions.after(
            CanvasWorkingStateConstant,
            (): void => {
              cancelWorkingDelay = undefined;
              isWorking = false;
              scheduleReport();
            },
          ));
      scheduleReport();
    };
  return {
    shown(shouldShow: boolean): void {
      hasReported ||
        ((isShown = shouldShow),
        isShown && (unsubscribeActivity ??= reporterOptions.activity.subscribe(syncWithActivity)),
        syncWithActivity());
    },
  };
}
function useArtboardErrorReporting(shown: boolean): void {
  (0, react_MCt.useEffect)((): (() => void) => {
    artboardErrorReporter ??= createArtboardErrorReporter({
      hosted: embedMemoryPrefix() !== "",
      activity: claudeActivityStore,
      after: scheduleArtboardErrorReport,
      report: (...reportArgs: readonly (string | undefined)[]): void =>
        healthReporter.report(...reportArgs),
    });
    let reporter: ArtboardErrorReporter = artboardErrorReporter;
    reporter.shown(shown);
    return (): void => reporter.shown(false);
  }, [shown]);
}
export {
  artboardErrorReportDelayMs,
  artboardErrorReporter,
  createArtboardErrorReporter,
  react_MCt,
  scheduleArtboardErrorReport,
  useArtboardErrorReporting,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installCanvasErrorReporting(): () => void {
  return () => {
    react_MCt = toModuleNamespace(load_react(), 1);
  };
}
