/** Restored application module; prepare first, initialize in original order. */
import { canHotRestart } from "./files-hot-reload";
import { clearMigrationInputBlocker } from "./migration-input";
import { announceReopenedArtifact, scheduleTypingAwareAnnouncement } from "./reopen-announcement";
import { getMovedToMarker } from "./storage-migration";

interface MigrationTimers {
  setTimeout(run: () => void, delayMs?: number): ReturnType<typeof setTimeout>;
  clearTimeout(timer: ReturnType<typeof setTimeout>): void;
  now(): number;
}
interface MigrationHotCapability {
  restart(options: { note: string }): unknown;
}
/** 重开迁移画布时编辑器层提供的提示、播报与保存排空回调。 */
interface MigrationRestartOptions {
  hot?: MigrationHotCapability;
  toast?: (message?: string) => void;
  show?: (message?: string) => void;
  actionToast: (message?: string, action?: unknown) => void;
  say: (message?: string) => void;
  canReopen?: () => boolean;
  quiet?: boolean;
  onStranded?: () => void;
  timers?: MigrationTimers;
  store?: Pick<globalThis.Storage, "setItem"> | null;
  isTyping?: () => boolean;
  flush?: () => void;
  drained?: () => boolean;
  focus?: string;
}
interface MigrationReopenOptions {
  store?: Pick<globalThis.Storage, "getItem" | "removeItem"> | null;
  now?: number;
  say: (message: string) => void;
  canWrite?: boolean;
  focus: (id: string) => void;
}

let PlatformMigrationStateAlias = false;
let migrationStateLoaded = false;
const PlatformMigrationStateSubscribers: Set<() => void> = new Set();
const MovedToFilesValue = "moved_to_files";
const PlatformMigrationStateHandler = (): boolean => canHotRestart();
const ThisCanvasNowSavesInAMessage = "This canvas now saves in a newer way. Reload the page to keep editing it.";
const MIGRATION_REOPENING_MESSAGE = "This canvas now saves in a newer way. It reopens here in a moment.";
const ThisCanvasIsOpenAgainYouMessage = "This canvas is open again. You can keep editing.";
const ThisCanvasIsOpenAgainMessage = "This canvas is open again.";
const YourLastChangeIsNotSavedMessage = "Your last change is not saved yet, so this canvas stays open. It reopens by itself once that change is saved.";
const ThatChangeIsSavedThisCanvasMessage = "That change is saved. This canvas reopens in a moment.";
const SAVE_DRAIN_POLL_MS = 2e3;
const REOPEN_FALLBACK_DELAY_MS = 2e4;
let lastMigrationEventAt = -1 / 0;
const markMigrationEvent = (now = Date.now()) => {
  lastMigrationEventAt = now;
};
const wasMigrationEventRecent = (now = Date.now()) =>
  now - lastMigrationEventAt < 1500;
const getSessionStorageOrUndefined = (): Storage | undefined => {
  try {
    return typeof sessionStorage === "undefined"
      ? undefined
      : sessionStorage;
  } catch {
    return;
  }
};
const restartFallbackListeners: Set<() => void> = new Set();
let migrationRestartHandlerInstalled = false;
function updateMovedToFilesState(metadata?: unknown): void {
  let movedToFiles = getMovedToMarker(metadata) !== null,
    shouldNotifyMove =
      migrationStateLoaded && movedToFiles && !PlatformMigrationStateAlias;
  PlatformMigrationStateAlias = movedToFiles;
  if (!!shouldNotifyMove)
    for (let listener of [...PlatformMigrationStateSubscribers])
      try {
        listener();
      } catch {}
}
function markMigrationLoaded(): void {
  migrationStateLoaded = true;
}
function subscribeMovedToFiles(listener: () => void): () => void {
  PlatformMigrationStateSubscribers.add(listener);
  return () => {
    PlatformMigrationStateSubscribers.delete(listener);
  };
}
function subscribeMigrationRestart(listener: () => void): () => void {
  restartFallbackListeners.add(listener);
  return () => restartFallbackListeners.delete(listener);
}
/**
 * 迁移后重新打开画布。提示与播报由编辑器层提供：toast（普通提示）、actionToast（重载兜底提示）、say（读屏播报）；
 * show 同时覆盖两种提示。
 */
// 默认空对象只用于缺少编辑器回调时立即走兜底提示，调用方总会传入所需字段。
function installMigrationRestartHandler(
  restartOptions: MigrationRestartOptions = {} as MigrationRestartOptions,
): void {
  if (migrationRestartHandlerInstalled) return;
  migrationRestartHandlerInstalled = true;
  let hotCapability:
      | MigrationHotCapability
      | undefined =
      restartOptions.hot !== undefined
        ? restartOptions.hot
        // MineDesign: the host is globalThis.designHost (packages/design/src/editor/design-host.ts), not globalThis.claude.
        : (globalThis as { designHost?: { hot?: MigrationHotCapability } })
            .designHost?.hot,
    // 调用方保证至少提供 show 或 toast 之一。
    showToast: (message?: string) => void =
      (restartOptions.show ?? restartOptions.toast) as (
        message?: string
      ) => void,
    speakFallback: (message?: string) => void =
      restartOptions.say,
    showReloadFallback: () => void = (): void => {
      (
        restartOptions.show ??
        ((message?: string): void => {
          restartOptions.actionToast(message, null);
        })
      )(ThisCanvasNowSavesInAMessage);
      try {
        speakFallback(ThisCanvasNowSavesInAMessage);
      } catch {}
      clearMigrationInputBlocker();
      try {
        restartOptions.onStranded?.();
      } catch {}
      for (let listener of [...restartFallbackListeners])
        try {
          listener();
        } catch {}
    };
  if (
    !(
      typeof hotCapability?.restart == "function" &&
      (restartOptions.hot !== undefined
        ? restartOptions.canReopen?.() !== false
        : (restartOptions.canReopen ?? PlatformMigrationStateHandler)())
    )
  )
    return showReloadFallback();
  let timers: MigrationTimers = restartOptions.timers ?? {
      setTimeout: (run: () => void, delayMs?: number | undefined): ReturnType<typeof setTimeout> =>
        setTimeout(run, delayMs),
      clearTimeout: (timer: ReturnType<typeof setTimeout>): void => clearTimeout(timer),
      now: (): number => Date.now(),
    },
    restart: () => void = (): void => {
      try {
        // 上面的检查已确认 restart 是函数。
        (hotCapability as MigrationHotCapability).restart({
          note: "canvas keeps its content as files",
        });
      } catch {
        return showReloadFallback();
      }
      timers.setTimeout(showReloadFallback, REOPEN_FALLBACK_DELAY_MS);
    };
  if (restartOptions.quiet === true) return restart();
  let say: (message?: string) => void =
      restartOptions.say,
    reopenTimers: MigrationTimers = timers,
    storage: Pick<globalThis.Storage, "setItem"> | null | undefined =
      restartOptions.store ?? getSessionStorageOrUndefined(),
    waitingForSave = false,
    requestedFlush = false,
    reopenAfterSaving: () => void = (): void => {
      if (!requestedFlush) {
        requestedFlush = true;
        try {
          restartOptions.flush?.();
        } catch {}
      }
      let isDrained = true;
      try {
        isDrained = restartOptions.drained === undefined || restartOptions.drained();
      } catch {}
      if (!isDrained) {
        waitingForSave ||
          ((waitingForSave = true),
          showToast(YourLastChangeIsNotSavedMessage),
          say(YourLastChangeIsNotSavedMessage));
        reopenTimers.setTimeout(reopenAfterSaving, SAVE_DRAIN_POLL_MS);
        return;
      }
      if (!waitingForSave) return restart();
      waitingForSave = false;
      showToast(ThatChangeIsSavedThisCanvasMessage);
      scheduleTypingAwareAnnouncement({
        say: say,
        message: ThatChangeIsSavedThisCanvasMessage,
        ...(restartOptions.isTyping !== undefined
          ? {
              isTyping: restartOptions.isTyping,
            }
          : {}),
        reopen: reopenAfterSaving,
        timers: reopenTimers,
        note: {
          store: storage,
          why: MovedToFilesValue,
          ...(restartOptions.focus !== undefined
            ? {
                focus: restartOptions.focus,
              }
            : {}),
        },
      });
    };
  showToast(MIGRATION_REOPENING_MESSAGE);
  scheduleTypingAwareAnnouncement({
    say: say,
    message: MIGRATION_REOPENING_MESSAGE,
    ...(restartOptions.isTyping !== undefined
      ? {
          isTyping: restartOptions.isTyping,
        }
      : {}),
    reopen: reopenAfterSaving,
    timers: reopenTimers,
    note: {
      store: storage,
      why: MovedToFilesValue,
      ...(restartOptions.focus !== undefined
        ? {
            focus: restartOptions.focus,
          }
        : {}),
    },
  });
}
function announceMigrationReopen(
  reopenOptions: MigrationReopenOptions,
): boolean {
  return announceReopenedArtifact({
    store: reopenOptions.store ?? getSessionStorageOrUndefined(),
    now: reopenOptions.now ?? Date.now(),
    say: reopenOptions.say,
    message: () =>
      reopenOptions.canWrite
        ? ThisCanvasIsOpenAgainYouMessage
        : ThisCanvasIsOpenAgainMessage,
    // 恢复焦点失败时传入 undefined，编辑器层会回退到上次的视口状态。
    focus: (focusTarget?: string): void =>
      reopenOptions.focus(focusTarget as string),
  });
}
export {
  announceMigrationReopen,
  installMigrationRestartHandler,
  markMigrationLoaded,
  migrationRestartHandlerInstalled,
  migrationStateLoaded,
  MovedToFilesValue,
  PlatformMigrationStateAlias,
  SAVE_DRAIN_POLL_MS as PlatformMigrationStateConstant,
  PlatformMigrationStateHandler,
  getSessionStorageOrUndefined,
  markMigrationEvent as PlatformMigrationStateNow,
  wasMigrationEventRecent,
  PlatformMigrationStateSubscribers,
  subscribeMigrationRestart,
  subscribeMovedToFiles,
  ThatChangeIsSavedThisCanvasMessage,
  ThisCanvasIsOpenAgainMessage,
  ThisCanvasIsOpenAgainYouMessage,
  ThisCanvasNowSavesInAMessage,
  updateMovedToFilesState,
  YourLastChangeIsNotSavedMessage,
};
