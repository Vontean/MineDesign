/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../runtime-types";

interface IdleTimers {
  requestIdleCallback: ((run: IdleRequestCallback, idleOptions?: IdleRequestOptions) => number) | undefined;
  cancelIdleCallback: (idleCallbackId: number) => void;
  immediate: ((run: () => void) => () => void) | undefined;
  setTimeout: (run: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (timeoutId: ReturnType<typeof setTimeout>) => void;
}
// 求值时只读取全局计时 API 与本文件的函数声明
const defaultIdleTimers: IdleTimers = {
  requestIdleCallback:
    typeof globalThis.requestIdleCallback == "function"
      ? (run: IdleRequestCallback, idleOptions?: IdleRequestOptions) =>
          globalThis.requestIdleCallback(run, idleOptions)
      : undefined,
  cancelIdleCallback: (idleCallbackId: number) =>
    globalThis.cancelIdleCallback?.(idleCallbackId),
  immediate:
    typeof MessageChannel == "function"
      ? scheduleMessageChannelTask
      : undefined,
  setTimeout: (run: () => void, delayMs: number) =>
    globalThis.setTimeout(run, delayMs),
  clearTimeout: (timeoutId: ReturnType<typeof setTimeout>) =>
    globalThis.clearTimeout(timeoutId),
};
const idleTaskScheduler = class IdleTaskScheduler {
  constructor(
    work: Dynamic,
    timeoutMs = 1e3,
    timers: Dynamic = defaultIdleTimers,
  ) {
    this.work = work;
    this.timeoutMs = timeoutMs;
    this.timers = timers;
  }
  work: Dynamic;
  timeoutMs: Dynamic;
  timers: Dynamic;
  items: Dynamic = [];
  cancel: Dynamic = null;
  get pending(): Dynamic {
    return this.items;
  }
  add(items: Dynamic, queueOptions: Dynamic) {
    let uniqueItems = [...new Set(items)];
    this.items = queueOptions?.front
      ? [
          ...uniqueItems,
          ...this.items.filter(
            (item?: Dynamic) => !uniqueItems.includes(item),
          ),
        ]
      : [
          ...this.items,
          ...uniqueItems.filter(
            (item?) => !this.items.includes(item),
          ),
        ];
    (this.schedule as Dynamic)();
  }
  retain(shouldKeep: Dynamic) {
    this.items = this.items.filter(shouldKeep);
  }
  dispose() {
    this.cancel?.();
    this.cancel = null;
    this.items = [];
  }
  static MIN_SLICE_MS: Dynamic = 10;
  schedule(previousDeadline: Dynamic) {
    if (this.cancel !== null || this.items.length === 0) return;
    let idleSliceEnded: Dynamic = (deadline?: Dynamic): Dynamic =>
        deadline.didTimeout || deadline.timeRemaining() <= IdleTaskScheduler.MIN_SLICE_MS,
      runNextItem: Dynamic = (
        deadline?: Dynamic,
        respectDeadline = false,
      ): Dynamic => {
        this.cancel = null;
        if (respectDeadline && deadline !== undefined && idleSliceEnded(deadline))
          return (this.schedule as Dynamic)();
        let item: Dynamic = this.items.shift();
        try {
          item !== undefined && this.work(item);
        } finally {
          this.schedule(deadline);
        }
      },
      timers: Dynamic = this.timers;
    if (previousDeadline !== undefined && !idleSliceEnded(previousDeadline)) {
      if (timers.immediate !== undefined)
        this.cancel = timers.immediate(
          (): Dynamic => runNextItem(previousDeadline, true),
        );
      else {
        let timeoutId: Dynamic = timers.setTimeout(
          (): Dynamic => runNextItem(previousDeadline, true),
          0,
        );
        this.cancel = (): Dynamic => timers.clearTimeout(timeoutId);
      }
    } else if (typeof timers.requestIdleCallback == "function") {
      let idleCallbackId: Dynamic = timers.requestIdleCallback(runNextItem, {
        timeout: this.timeoutMs,
      });
      this.cancel = (): Dynamic => timers.cancelIdleCallback?.(idleCallbackId);
    } else {
      let timeoutId: Dynamic = timers.setTimeout(
        (): Dynamic => runNextItem(),
        0,
      );
      this.cancel = (): Dynamic => timers.clearTimeout(timeoutId);
    }
  }
};
function scheduleMessageChannelTask(run?: Dynamic) {
  let channel = new MessageChannel(),
    active = true;
  channel.port1.onmessage = () => {
    channel.port1.close();
    active && run();
  };
  channel.port2.postMessage(null);
  return () => {
    active = false;
    channel.port1.close();
  };
}
export {
  idleTaskScheduler,
  defaultIdleTimers as PlatformIdleSchedulerRequestIdleCallbackCancelIdleCallbackImmediateConfig,
  scheduleMessageChannelTask,
};
