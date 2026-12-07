/** Restored application module; prepare first, initialize in original order. */

type SyncSaveStatus = "loading" | "error" | "saving" | "ready" | "readonly";
interface HealthSyncState {
  status: SyncSaveStatus;
  leftOut?: { id: string; cause: string }[];
  code?: string;
}
/** 健康监控读取的文档接口；与文件型文档的实际实现同形。 */
interface HealthMonitoredDocument {
  loadState(): string;
  cachedSettled?(): boolean;
  syncDetail(): { lastError?: { code?: string } };
  subscribeLoad(listener: () => void): () => void;
  saveState(): HealthSyncState;
  subscribeStuck?(listener: () => void): () => void;
  subscribeSave(listener: (state: HealthSyncState) => void): () => void;
  dirty(): boolean;
}

const SYNC_FAILURE_CODE_CATEGORIES: Readonly<Record<PropertyKey, string>> = {
  refused: "too_large",
  quota_exceeded: "too_large",
  invalid_argument: "invalid_content",
  transform_error: "invalid_content",
  resource_exhausted: "backpressure",
  unavailable: "transient",
  timeout: "timeout",
  revoked: "capability_denied",
  not_granted: "capability_denied",
  capability_disabled: "capability_denied",
  capability_removed: "capability_denied",
};
const FILES_SYNC_FAILURE_CODE_CATEGORIES: Readonly<Record<PropertyKey, string>> = {
  conflict: "conflict",
  too_large: "too_large",
  invalid_content: "invalid_content",
  index_damaged: "invalid_content",
  index_newer_build: "internal",
  upstream_error: "transient",
  rate_limited: "backpressure",
  read_only_path: "internal",
  not_writer: "capability_denied",
  not_declared: "capability_denied",
  capability_disabled: "capability_denied",
};
const INDEX_USER_ERROR_CATEGORIES: Readonly<Record<string, string>> = {
  size: "too_large",
  kind: "validation",
  name: "user_error",
  damaged_text: "user_error",
  gone: "internal",
  unreadable: "internal",
  other: "invalid_content",
};
const UNSAVED_SYNC_STATUSES = new Set(["dirty", "saving", "error"]);
const ACTIVE_SYNC_STATUSES = new Set(["ready", "dirty", "saving"]);
function classifySyncFailure(code?: PropertyKey | undefined): string {
  return code === undefined
    ? "unknown"
    : Object.hasOwn(SYNC_FAILURE_CODE_CATEGORIES, code)
      ? SYNC_FAILURE_CODE_CATEGORIES[code]
      : Object.hasOwn(FILES_SYNC_FAILURE_CODE_CATEGORIES, code)
        ? FILES_SYNC_FAILURE_CODE_CATEGORIES[code]
        : "unknown";
}
function classifyRenderOutcome(
  loadState?: string,
  errorCode?: string,
): string[] {
  return loadState === "live"
    ? ["render", "success"]
    : loadState === "saved_copy"
      ? ["render", "success", "saved_copy"]
      : [
          "render",
          "failure",
          errorCode === "timeout" ? "timeout" : "capability_error",
        ];
}
function monitorDocumentLoadHealth(
  doc: HealthMonitoredDocument,
  report: (metric: string[]) => void,
): () => void {
  let finished = false,
    unsubscribe: (() => void) | undefined,
    inspectLoadState = () => {
      if (finished) return;
      let value = doc.loadState();
      value !== "loading" &&
        ((value === "cached" && doc.cachedSettled?.() !== true) ||
          ((finished = true),
          unsubscribe?.(),
          reportSyncHealthSafely(
            report,
            classifyRenderOutcome(
              value === "cached" ? "saved_copy" : value,
              doc.syncDetail().lastError?.code,
            ),
          )));
    };
  unsubscribe = doc.subscribeLoad(inspectLoadState);
  inspectLoadState();
  return () => {
    finished = true;
    unsubscribe?.();
  };
}
function monitorDocumentSaveHealth(
  doc: HealthMonitoredDocument,
  report: (metric: string[]) => void,
): () => void {
  let lastSaveStatus: SyncSaveStatus = doc.saveState().status,
    reportedLeftOutItems: Map<string, string> = new Map(),
    unsubscribeStuck: () => void =
      doc.subscribeStuck?.(
        () =>
          reportSyncHealthSafely(report, ["sync", "failure", "timeout"]),
      ) ?? (() => {}),
    unsubscribeSave: () => void = doc.subscribeSave(
      (state: HealthSyncState) => {
        let status = state.status;
        if (status === lastSaveStatus) return;
        let value = lastSaveStatus;
        lastSaveStatus = status;
        if (doc.loadState() === "live")
          if (
            (status === "ready" && (reportedLeftOutItems = new Map()),
            status === "ready" && UNSAVED_SYNC_STATUSES.has(value))
          )
            reportSyncHealthSafely(report, ["sync", "success"]);
          else if (status === "error" && ACTIVE_SYNC_STATUSES.has(value)) {
            let errorCode = doc.syncDetail().lastError?.code;
            if (errorCode !== undefined || state.leftOut === undefined) {
              reportSyncHealthSafely(report, [
                "sync",
                "failure",
                classifySyncFailure(errorCode ?? state.code),
              ]);
              return;
            }
            let values: Set<string> = new Set();
            for (let omittedItem of state.leftOut)
              reportedLeftOutItems.get(omittedItem.id) !== omittedItem.cause &&
                values.add(INDEX_USER_ERROR_CATEGORIES[omittedItem.cause]);
            reportedLeftOutItems = new Map(
              state.leftOut.map(
                (omittedItem: { id: string; cause: string }): [string, string] => [omittedItem.id, omittedItem.cause],
              ),
            );
            for (let failureCategory of values)
              reportSyncHealthSafely(report, ["sync", "failure", failureCategory]);
          } else
            status === "readonly" &&
              UNSAVED_SYNC_STATUSES.has(value) &&
              doc.dirty() &&
              reportSyncHealthSafely(report, [
                "sync",
                "failure",
                "capability_denied",
              ]);
      },
    );
  return () => {
    unsubscribeStuck();
    unsubscribeSave();
  };
}
function reportSyncHealthSafely(
  report: (metric: string[]) => void,
  metric: string[],
): void {
  try {
    report(metric);
  } catch (value) {
    console.error(
      "appifact sync health: reporter threw; report dropped",
      value,
    );
  }
}
export {
  ACTIVE_SYNC_STATUSES,
  classifyRenderOutcome,
  classifySyncFailure,
  FILES_SYNC_FAILURE_CODE_CATEGORIES,
  INDEX_USER_ERROR_CATEGORIES,
  monitorDocumentLoadHealth,
  monitorDocumentSaveHealth,
  reportSyncHealthSafely,
  SYNC_FAILURE_CODE_CATEGORIES,
  UNSAVED_SYNC_STATUSES,
};
