/** Restored application module; prepare first, initialize in original order. */

interface IdleSchedulerOptions {
  front?: boolean;
}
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
const idleTaskScheduler = class IdleTaskScheduler<T> {
  constructor(
    work: (item: T) => void,
    timeoutMs = 1e3,
    timers: IdleTimers = defaultIdleTimers,
  ) {
    this.work = work;
    this.timeoutMs = timeoutMs;
    this.timers = timers;
  }
  work: (item: T) => void;
  timeoutMs: number;
  timers: IdleTimers;
  items: T[] = [];
  cancel: (() => void) | null = null;
  get pending(): T[] {
    return this.items;
  }
  add(items: Iterable<T>, queueOptions?: IdleSchedulerOptions) {
    let uniqueItems = [...new Set(items)];
    this.items = queueOptions?.front
      ? [
          ...uniqueItems,
          ...this.items.filter(
            (item: T) => !uniqueItems.includes(item),
          ),
        ]
      : [
          ...this.items,
          ...uniqueItems.filter(
            (item: T) => !this.items.includes(item),
          ),
        ];
    this.schedule();
  }
  retain(shouldKeep: (item: T) => boolean) {
    this.items = this.items.filter(shouldKeep);
  }
  dispose() {
    this.cancel?.();
    this.cancel = null;
    this.items = [];
  }
  static MIN_SLICE_MS: number = 10;
  schedule(previousDeadline?: IdleDeadline) {
    if (this.cancel !== null || this.items.length === 0) return;
    let idleSliceEnded = (deadline: IdleDeadline): boolean =>
        deadline.didTimeout || deadline.timeRemaining() <= IdleTaskScheduler.MIN_SLICE_MS,
      runNextItem = (
        deadline?: IdleDeadline,
        respectDeadline = false,
      ): void => {
        this.cancel = null;
        if (respectDeadline && deadline !== undefined && idleSliceEnded(deadline))
          return this.schedule();
        let item = this.items.shift();
        try {
          item !== undefined && this.work(item);
        } finally {
          this.schedule(deadline);
        }
      },
      timers = this.timers;
    if (previousDeadline !== undefined && !idleSliceEnded(previousDeadline)) {
      if (timers.immediate !== undefined)
        this.cancel = timers.immediate(
          (): void => runNextItem(previousDeadline, true),
        );
      else {
        let timeoutId = timers.setTimeout(
          (): void => runNextItem(previousDeadline, true),
          0,
        );
        this.cancel = (): void => timers.clearTimeout(timeoutId);
      }
    } else if (typeof timers.requestIdleCallback == "function") {
      let idleCallbackId = timers.requestIdleCallback(runNextItem, {
        timeout: this.timeoutMs,
      });
      this.cancel = (): void => timers.cancelIdleCallback?.(idleCallbackId);
    } else {
      let timeoutId = timers.setTimeout(
        (): void => runNextItem(),
        0,
      );
      this.cancel = (): void => timers.clearTimeout(timeoutId);
    }
  }
};
function scheduleMessageChannelTask(run: () => void): () => void {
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
