/** Worker entry: disable network/storage APIs, cap console output and dispatch input. */
import { createEditRuntime, DEFAULT_LIMITS } from "./runtime";
import type { EditRuntime, EmitWorkerMessage, WorkerCommand } from "./types";
interface SandboxScope {
  postMessage(message: Parameters<EmitWorkerMessage>[0]): void;
  setInterval(handler: (...args: unknown[]) => void, timeout?: number): number;
  onmessage: ((event: MessageEvent<WorkerCommand | null>) => void) | null;
  navigator: Navigator;
  console: unknown;
}
try {
  Function("");
} catch (value: unknown) {
  throw Error(
    "eval is blocked in the sandbox Worker (the page CSP must allow unsafe-eval for the frame)",
  );
}
// 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
var sendWorkerMessage: EmitWorkerMessage = (self as SandboxScope).postMessage.bind(self);
// 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
var scheduleHeartbeat: (handler: (...args: unknown[]) => void, timeout?: number) => number = (self as SandboxScope).setInterval.bind(self);
var BLOCKED_WORKER_CAPABILITIES: string[] = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "WebSocketStream",
  "WebTransport",
  "EventSource",
  "FontFace",
  "importScripts",
  "Worker",
  "SharedWorker",
  "BroadcastChannel",
  "indexedDB",
  "caches",
  "RTCPeerConnection",
  "Request",
  "createImageBitmap",
];
for (let value of BLOCKED_WORKER_CAPABILITIES) {
  for (
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    let globalPrototype: Record<string, unknown> | null = self as Record<string, unknown>;
    globalPrototype && globalPrototype !== Object.prototype;
    globalPrototype = Object.getPrototypeOf(globalPrototype)
  )
    try {
      delete globalPrototype[value];
    } catch (propertyDeleteError: unknown) {}
  try {
    Object.defineProperty(self, value, {
      value: undefined,
      writable: false,
      configurable: false,
    });
  } catch (definePropertyError: unknown) {}
}
try {
  // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
  let value: Record<string, unknown> = Object.getPrototypeOf((self as SandboxScope).navigator);
  delete value.sendBeacon;
  delete value.serviceWorker;
  delete value.storage;
  delete value.locks;
} catch (value: unknown) {}
var consoleLogCount = 0;
var createConsoleLogger: (logLevel?: string, ..._extraArguments: unknown[]) => (...consoleArguments: unknown[]) => void =
  (logLevel?: string, ..._extraArguments: unknown[]): ((...consoleArguments: unknown[]) => void) =>
  (...consoleArguments: unknown[]): void => {
    if (consoleLogCount++ >= DEFAULT_LIMITS.maxLogs) return;
    let value: string;
    try {
      value = consoleArguments
        .map(
          (loggedValue?: unknown, ..._unusedArguments: unknown[]): string =>
            typeof loggedValue === "string"
              ? loggedValue
              : (JSON.stringify(loggedValue) ?? String(loggedValue)),
        )
        .join(" ");
    } catch (serializationError: unknown) {
      value = consoleArguments.map(String).join(" ");
    }
    sendWorkerMessage({
      kind: "log",
      message: (logLevel === "log" ? "" : logLevel + ": ") + value.slice(0, 1500),
    });
  };
// 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
(self as SandboxScope).console = {
  log: createConsoleLogger("log"),
  info: createConsoleLogger("log"),
  debug: createConsoleLogger("log"),
  warn: createConsoleLogger("warn"),
  error: createConsoleLogger("error"),
  trace(): void {},
  table: createConsoleLogger("log"),
  group(): void {},
  groupEnd(): void {},
  assert(): void {},
  time(): void {},
  timeEnd(): void {},
};
var editRuntime: EditRuntime = createEditRuntime(sendWorkerMessage);
scheduleHeartbeat(
  (..._unusedArguments: unknown[]): void =>
    sendWorkerMessage({
      kind: "beat",
    }),
  500,
);
// 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
(self as SandboxScope).onmessage = (
  messageEvent: MessageEvent<WorkerCommand | null>,
  ..._unusedArguments: unknown[]
): void => {
  let data: WorkerCommand | null = messageEvent.data;
  if (!data || typeof data !== "object") return;
  try {
    if (data.kind === "init")
      editRuntime.init(
        data.html,
        data.deck || null,
        data.verbs || null,
        data.sdk || null,
        {
          previewMs: data.previewMs,
          pace: data.pace,
          chains: data.chains,
        },
      );
    else if (data.kind === "chunk" && typeof data.text === "string")
      editRuntime.chunk(data.text);
    else if (data.kind === "flush") editRuntime.flush();
    else if (data.kind === "view") editRuntime.view(data.id, data.req);
    else if (data.kind === "handles") editRuntime.handles(data.since, data.req);
    else if (data.kind === "end") editRuntime.end();
  } catch (value: unknown) {
    sendWorkerMessage({
      kind: "error",
      message: ("sandbox: " + String(value)).slice(0, 500),
      stmt: "",
    });
  }
};
