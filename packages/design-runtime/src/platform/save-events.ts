/** Restored application module; prepare first, initialize in original order. */

/** 保存事件：开始、落盘、被拒与自定义事件。 */
type SaveEvent =
  | { type: "started"; n: number; paths: string[] }
  | { type: "landed"; n: number; paths: string[] }
  | { type: "refused"; n: number; paths: string[]; code?: string }
  | { type: "event"; name: string; data: unknown };
interface SaveEndResult {
  ok: boolean;
  code?: string;
}
interface SaveEventDebugReporter {
  saveStart(paths: unknown, bytes: unknown): unknown;
  saveEnd(saveId: unknown, result: unknown): unknown;
  event(name: unknown, data: unknown): unknown;
}
interface SaveEventReporter {
  saveStart(paths: Iterable<string>, bytes: number): number;
  saveEnd(saveId: number, result: SaveEndResult): void;
  event(eventName: string, data: unknown): void;
}

const PlatformSaveEventsSubscribers: Set<(event: SaveEvent) => void> = new Set();
const PlatformSaveEventsHandler = (event: SaveEvent): void => {
  for (let value of [...PlatformSaveEventsSubscribers])
    try {
      value(event);
    } catch {}
};
let saveReporterActive = false;
const isSaveReporterActive = (): boolean => saveReporterActive;
function subscribeSaveEvents(
  listener: (event: SaveEvent) => void,
): () => void {
  PlatformSaveEventsSubscribers.add(listener);
  return () => {
    PlatformSaveEventsSubscribers.delete(listener);
  };
}
function createSaveEventReporter(
  debugReporter: SaveEventDebugReporter,
): SaveEventReporter {
  let entries: Map<number, { n: unknown; paths: string[] }> = new Map(),
    count = 1;
  saveReporterActive = true;
  return {
    saveStart(paths: Iterable<string>, bytes: number) {
      let value = count++;
      entries.set(value, {
        n: debugReporter.saveStart(paths, bytes),
        paths: [...paths],
      });
      PlatformSaveEventsHandler({
        type: "started",
        n: value,
        paths: [...paths],
      });
      return value;
    },
    saveEnd(saveId: number, result: SaveEndResult) {
      let entry = entries.get(saveId);
      entries.delete(saveId);
      debugReporter.saveEnd(entry?.n ?? saveId, result);
      PlatformSaveEventsHandler(
        result.ok
          ? {
              type: "landed",
              n: saveId,
              paths: entry?.paths ?? [],
            }
          : {
              type: "refused",
              n: saveId,
              paths: entry?.paths ?? [],
              ...(result.code !== undefined
                ? {
                    code: result.code,
                  }
                : {}),
            },
      );
    },
    event(eventName: string, data: unknown) {
      debugReporter.event(eventName, data);
      PlatformSaveEventsHandler({
        type: "event",
        name: eventName,
        data: data,
      });
    },
  };
}
export {
  createSaveEventReporter,
  PlatformSaveEventsHandler,
  isSaveReporterActive,
  PlatformSaveEventsSubscribers,
  saveReporterActive,
  subscribeSaveEvents,
};
