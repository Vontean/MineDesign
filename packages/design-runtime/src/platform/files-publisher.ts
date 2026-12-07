/** Restored application module; prepare first, initialize in original order. */
import type {
  DesignFilesPort,
  PortFileEntry,
  PortVersion,
  PublishFailure,
  PublishOptions,
  PublishResult,
  RemoteChangeSet,
  RemoteFileChange,
} from "./design-files-port";
import { listWritableFiles, retryAccessFailure } from "./access-retry";
import { DAMAGED_INDEX_RETRY_DELAY_MS } from "./boot-reader";
import { extractPortFileText } from "./crash-stash";
import { describeInvalidFile, describeOversizedFile, getRawFileBytes, hashFileMap, hasInjectedRuntime, isNarrowedFileContext, roomPeersStore, splitPublishBatches } from "./file-content";
import { IndexFileError } from "./index-state";
import { isProjectMetadataFile } from "./project-paths";

/** 发布器处理的文件内容：原始文本 / Blob、端口条目，或 null 表示删除。 */
export type PublisherFileValue = string | Blob | PortFileEntry | null;
/** 发布器用到的计时器；随机数可缺省。 */
export interface PublisherTimers {
  setTimeout(run: () => void, delayMs?: number): ReturnType<typeof setTimeout>;
  clearTimeout(timer: ReturnType<typeof setTimeout>): void;
  now(): number;
  random?(): number;
}
/** 发布器依赖的索引状态子集：路径、基准哈希、重载合并与保存标记。 */
export interface PublisherIndexState {
  readonly path: string;
  baseSha(): string | null;
  reloadAndMerge(): Promise<string[]>;
  markSaved(text: string, sha256: string | null): void;
  bind?(listener: (filePath: string, serialize: () => string, baseSha: string | null) => void): void;
}
/** 房间成员在发布器里只关心是否同标签页。 */
export interface PublisherPeer {
  sameTab?: boolean;
}
/** 房间成员订阅。 */
export interface PublisherPeers {
  getSnapshot(): readonly PublisherPeer[];
  subscribe(listener: () => void): () => unknown;
}
/** 崩溃暂存的一条待存改动。 */
export interface PublisherStashEntry {
  path: string;
  text: string | null;
  base: string | null;
}
/** 崩溃暂存端口；运行时有 put/clear，部分调用方只声明了 clearOffered。 */
export interface PublisherStash {
  put?(entries: PublisherStashEntry[], version: string): Promise<boolean> | boolean;
  clear?(): Promise<unknown> | unknown;
  clearOffered?(): Promise<unknown> | unknown;
}
/** 发布成功后推进读版本号的钩子。 */
export interface PublisherTokens {
  advance?(filePath: string, sha256: string): void;
}
/** 一次冲突：本地内容与远端哈希。 */
export interface PublisherConflict {
  path: string;
  base: string | null;
  mine: PublisherFileValue;
  theirsSha: string | null;
  unreadable?: true;
}
/** 被拒绝发布的改动条目。 */
export interface PublisherProblem {
  why: string;
  cause: string;
}
/** 文件端口上发布器额外探测的校验钩子。 */
export interface PublisherPort extends DesignFilesPort {
  publish(files: Record<string, PublisherFileValue>, options?: PublishOptions): Promise<PublishResult>;
  entryProblemDetail?(filePath: string, file: PublisherFileValue): PublisherProblem | undefined;
  entryProblem?(filePath: string, file: PublisherFileValue): string | undefined;
}
/** 暂停状态的对外描述。 */
export interface PublisherStuckState {
  [key: string]: unknown;
  code: string;
  since: number;
  attempts: number;
  paths: string[];
  retryable: boolean;
  stashed: boolean;
  nextRetryAt?: number;
  file?: string;
}
/** 未能发送的改动。 */
export interface PublisherUnsendableEdit {
  path: string;
  why: string;
  cause: string;
}
/** 发布器上报的同步状态，形状与文件型文档的状态接口兼容。 */
export interface PublisherSyncState {
  dirty: number;
  inFlight: boolean;
  lastError?: string;
  backoffUntil?: number;
  stuck?: PublisherStuckState;
  unsendable?: PublisherUnsendableEdit[];
  unsendableStashed?: boolean;
}
/** 发布计数。 */
export interface PublisherMetrics {
  publishes: number;
  pathsSent: number;
  conflicts: number;
  retries: number;
  rateLimited: number;
  bytesSent: number;
  lastPublishMs: number;
  surfaced: number;
}
/** 发布器入口参数。 */
export interface PublisherOptions {
  port: PublisherPort;
  index?: PublisherIndexState;
  timers?: PublisherTimers;
  stash?: PublisherStash;
  paced?: unknown;
  peers?: PublisherPeers;
  retryBudgetMs?: number;
  stuckRetryMs?: number;
  minGapMs?: number;
  onState?(state: PublisherSyncState): void;
  onConflict(conflict: PublisherConflict): void;
  onUnsendable?(filePath: string, why: string): void;
  onShared?(): void;
  onIndexMerged?(fields: string[]): void;
  tokens?: PublisherTokens;
}
/** 发布器对外接口。 */
export interface FilesPublisherHandle {
  markDirty(filePath: string, readValue: () => PublisherFileValue, baseSha?: string | null): void;
  commit(): void;
  unsendable(): Map<string, string>;
  withdraw(filePath: string): void;
  conflicted(): Map<string, PublisherConflict>;
  resolveConflict(filePath: string, resolution: string): void;
  flushNow(): void;
  dispose(): Promise<void>;
  settle(): Promise<void>;
  retryNow(): void;
  stashRestored(): void;
  stashHandedOff(): void;
  state(): PublisherSyncState;
  counters: PublisherMetrics;
  pending(): boolean;
  isOwnEcho(change: RemoteFileChange): boolean;
  solo(): boolean;
  withdrawn(): Set<string>;
}
/** 一次重试窗口。 */
interface RetryWindow {
  since: number;
  refusals: number;
  budgetMs: number;
}
/** 一段冲突重试窗口。 */
interface ConflictWindow {
  since: number;
  attempts: number;
}
/** 待发布的本地改动。 */
interface DirtyEdit {
  value: () => PublisherFileValue;
  base: string | null;
  gen: number;
}
/** 未能发送的改动（含读取函数）。 */
interface StoredUnsendableEdit {
  value: () => PublisherFileValue;
  base: string | null;
  why: string;
  cause: string;
}
/** 写入崩溃暂存的待存条目：路径、读取函数与基准哈希。 */
type StashEditEntry = [string, () => PublisherFileValue, string | null];

const FILE_PUBLISH_PACING = {
  solo: {
    gapMs: 1e4,
    maxWaitMs: 1e4,
  },
  shared: {
    gapMs: 0,
    maxWaitMs: 1500,
  },
  recentMs: 5 * 6e4,
};
const FILE_REMOTE_UPDATE_WAIT_MS = 5e3;
const FILE_FLUSH_TIMEOUT_MS = 15e3;
const FILE_PUBLISH_INITIAL_BACKOFF_MS = 2e3;
const FILE_PUBLISH_MAX_BACKOFF_MS = 3e4;
const FILE_PUBLISH_RETRY_BUDGET_MS = 1e4;
const FILE_PUBLISH_RETRY_JITTER_MS = 200;
const FILE_CONFLICT_MAX_JITTER_MS = 3e3;
const FILE_PUBLISH_STUCK_RETRY_MS = 2e3;
const MAX_FILE_CONFLICTS_PER_WINDOW = 3;
const FILE_CONFLICT_HISTORY_WINDOW_MS = 6e4;
const FILE_CONFLICT_RETRY_COOLDOWN_MS = 2e4;
const FILE_PUBLISH_MAX_RETRIES = 20;
const FILE_PUBLISH_RECOVERY_LIMIT_MS = 5 * 6e4;
const MAX_FILE_VERSION_ADOPTION_WAITS = 4;
const MAX_OWN_PUBLISHED_VERSIONS = 64;
const FILE_PUBLISH_MIN_RETRY_GAP_MS = 1e3;
const FILE_PUBLISH_CONFLICT_RETRY_MS = [300, 800];
const FILE_PUBLISH_SETTLE_RETRY_MS = [150, 300, 600, 1e3, 2e3];
const PERMANENT_PUBLISH_ERROR_CODES = new Set([
  "not_writer",
  "not_declared",
  "capability_disabled",
  "too_large",
  "invalid_content",
  "read_only_path",
  "index_newer_build",
  "index_damaged",
]);
const isIndexPublishFailure = (errorCode?: string) =>
  errorCode === "index_newer_build" || errorCode === "index_damaged";
function createPublishTimers(): PublisherTimers {
  return {
    setTimeout: (run: () => void, delayMs?: number | undefined) =>
      setTimeout(run, delayMs),
    clearTimeout: (timer: ReturnType<typeof setTimeout>) => clearTimeout(timer),
    now: () => Date.now(),
    random: () => Math.random(),
  };
}
function createFilesPublisher(publisherOptions: PublisherOptions): FilesPublisherHandle {
  let { port: originalPort } = publisherOptions,
    port: PublisherPort = originalPort,
    timers: PublisherTimers = publisherOptions.timers ?? createPublishTimers(),
    indexState = publisherOptions.index,
    indexPath = indexState?.path,
    isIndexPath = (filePath: string): boolean =>
      indexPath !== undefined
        ? filePath === indexPath
        : isProjectMetadataFile(filePath),
    dirtyEdits: Map<string, DirtyEdit> = new Map(),
    inFlightEdits: Map<string, PublisherConflict> = new Map(),
    conflictHistory: Map<string, number[]> = new Map(),
    surfacedConflictsAt: Map<string, number> = new Map(),
    conflictLimitedPaths: Set<string> = new Set(),
    withdrawnPaths: Set<string> = new Set(),
    remoteHashes: Map<string, string | null | undefined> = new Map(),
    unsendableReasons: Map<string, string> = new Map(),
    unsendableEdits: Map<string, StoredUnsendableEdit> = new Map(),
    unsendableStashed = false,
    ownPublishedHashes: Map<string, string | null> = new Map(),
    ownChangedPaths: Set<string> = new Set(),
    remoteVersion: string | undefined,
    hasAdoptedKnownVersion = () =>
      remoteVersion === originalPort.version().version ||
      originalPort.version().version === lastPublishedVersion,
    lastPublishedVersion: string | undefined,
    ownPublishedVersions: Set<string> = new Set(),
    metrics: PublisherMetrics = {
      publishes: 0,
      pathsSent: 0,
      conflicts: 0,
      retries: 0,
      rateLimited: 0,
      bytesSent: 0,
      lastPublishMs: 0,
      surfaced: 0,
    },
    editGeneration = 0,
    inFlight = false,
    flushRequested = false,
    disposed = false,
    lastError: string | undefined,
    backoffUntil: number | undefined,
    backoffMs = FILE_PUBLISH_INITIAL_BACKOFF_MS,
    flushTimer: ReturnType<typeof setTimeout> | undefined,
    lastPublishAt = -1 / 0,
    idleWaiters: (() => void)[] = [],
    retriedWithoutRemoteUpdate = false,
    retryWhenRemoteChanges = false,
    remoteChangeCount = 0,
    retryWindow: RetryWindow | undefined,
    retryBudgetMs: number =
      publisherOptions.retryBudgetMs ?? FILE_PUBLISH_RETRY_BUDGET_MS,
    conflictWindow: ConflictWindow | undefined,
    stuckState: PublisherStuckState | undefined,
    retryTimer: ReturnType<typeof setTimeout> | undefined,
    stuckRetryMs: number =
      publisherOptions.stuckRetryMs ?? FILE_PUBLISH_STUCK_RETRY_MS,
    stashDirty = false,
    stashOffered = false,
    retryNotBefore = 0,
    hasServerRetryDelay = false,
    firstDirtyAt: number | undefined,
    maxWaitTimer: ReturnType<typeof setTimeout> | undefined,
    bypassPacing = false,
    indexNeedsRebase: boolean = false,
    lastDamagedIndexAt = -1 / 0,
    interruptWait: (() => void) | undefined,
    waitIsInterruptible = false,
    random: () => number = (): number => timers.random?.() ?? Math.random(),
    jitterDelay: (baseDelayMs: number) => number = (baseDelayMs: number) =>
      Math.round(baseDelayMs / 2 + random() * (baseDelayMs / 2)),
    getRetryBudget: () => number = (): number =>
      publisherOptions.retryBudgetMs ?? FILE_PUBLISH_RETRY_BUDGET_MS;
  function interruptibleDelay(
    delayMs: number,
    canInterrupt = false,
  ): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let delayTimer: ReturnType<typeof setTimeout> = timers.setTimeout(() => {
        interruptWait = undefined;
        resolve(false);
      }, delayMs);
      waitIsInterruptible = canInterrupt;
      interruptWait = () => {
        timers.clearTimeout(delayTimer);
        interruptWait = undefined;
        resolve(true);
      };
    });
  }
  let currentLiveHash: (filePath: string) => string | null | undefined = (filePath: string): string | null | undefined =>
      remoteHashes.has(filePath)
        ? remoteHashes.get(filePath)
        : port.liveSha?.(filePath),
    getSyncState: () => PublisherSyncState = (): PublisherSyncState => ({
      dirty: dirtyEdits.size,
      inFlight: inFlight,
      ...(lastError !== undefined
        ? {
            lastError: lastError,
          }
        : {}),
      ...(backoffUntil !== undefined
        ? {
            backoffUntil: backoffUntil,
          }
        : {}),
      ...(stuckState !== undefined
        ? {
            stuck: {
              ...stuckState,
              paths: [...stuckState.paths],
            },
          }
        : {}),
      ...(unsendableEdits.size > 0
        ? {
            unsendable: [...unsendableEdits].map(
              ([filePath, unsendableEdit]: [string, StoredUnsendableEdit]): PublisherUnsendableEdit => ({
                path: filePath,
                why: unsendableEdit.why,
                cause: unsendableEdit.cause,
              }),
            ),
            ...(unsendableStashed
              ? {
                  unsendableStashed: true,
                }
              : {}),
          }
        : {}),
    }),
    notifyState = () => {
      try {
        publisherOptions.onState?.(getSyncState());
      } catch {}
      if (
        !inFlight &&
        flushTimer === undefined &&
        (dirtyEdits.size === 0 || isStoppedByError())
      ) {
        let waiters: (() => void)[] = idleWaiters;
        idleWaiters = [];
        for (let resolveIdle of waiters) resolveIdle();
      }
    },
    isStoppedByError = () =>
      lastError !== undefined &&
      backoffUntil === undefined &&
      !flushRequested,
    isOwnPublishedHash = (change: RemoteFileChange): boolean =>
      ownPublishedHashes.has(change.path) &&
      ownPublishedHashes.get(change.path) === change.sha256,
    lastRemoteActivityAt = -1 / 0,
    peers: PublisherPeers = publisherOptions.peers ?? roomPeersStore,
    hasOtherTabs = (): boolean =>
      peers.getSnapshot().some((peer: PublisherPeer) => !peer.sameTab),
    hasRecentRemoteActivity = () =>
      timers.now() - lastRemoteActivityAt < FILE_PUBLISH_PACING.recentMs,
    isSoloPaced = () =>
      publisherOptions.paced === true && !hasOtherTabs() && !hasRecentRemoteActivity(),
    getPacing = () =>
      publisherOptions.paced !== true
        ? undefined
        : isSoloPaced()
          ? FILE_PUBLISH_PACING.solo
          : FILE_PUBLISH_PACING.shared;
  function switchToSharedPacing() {
    if (!disposed) {
      scheduleMaxWait();
      flushTimer !== undefined &&
        (timers.clearTimeout(flushTimer), (flushTimer = undefined));
      schedulePublish();
      try {
        publisherOptions.onShared?.();
      } catch {}
    }
  }
  function noteRemoteActivity() {
    let wasSoloPaced = isSoloPaced();
    lastRemoteActivityAt = timers.now();
    wasSoloPaced && switchToSharedPacing();
  }
  let previouslyHadOtherTabs: boolean = publisherOptions.paced === true && hasOtherTabs(),
    unsubscribePeers: (() => unknown) | undefined =
      publisherOptions.paced !== true
        ? undefined
        : peers.subscribe(() => {
            let hasPeers: boolean = hasOtherTabs(),
              peerJoined: boolean = hasPeers && !previouslyHadOtherTabs;
            previouslyHadOtherTabs = hasPeers;
            peerJoined && !hasRecentRemoteActivity() && switchToSharedPacing();
          });
  function scheduleMaxWait() {
    maxWaitTimer !== undefined &&
      (timers.clearTimeout(maxWaitTimer), (maxWaitTimer = undefined));
    let pacing: { gapMs: number; maxWaitMs: number } | undefined = getPacing();
    pacing === undefined ||
      firstDirtyAt === undefined ||
      disposed ||
      (maxWaitTimer = timers.setTimeout(
        () => {
          maxWaitTimer = undefined;
          if (dirtyEdits.size === 0) {
            firstDirtyAt = undefined;
            return;
          }
          stuckState === undefined &&
            ((flushRequested = true), schedulePublish());
        },
        Math.max(0, firstDirtyAt + pacing.maxWaitMs - timers.now()),
      ));
  }
  let unsubscribeRemoteChange: () => void = originalPort.onRemoteChange(
    (update: RemoteChangeSet) => handleRemoteChange(update),
  );
  function handleRemoteChange(update: RemoteChangeSet): void {
    remoteChangeCount += 1;
    let isOwnChange = (change: RemoteFileChange): boolean =>
        isOwnPublishedHash(change) ||
        (ownChangedPaths.has(change.path) &&
          change.sha256 !== null &&
          ownPublishedVersions.has(update.to.version)),
      hasForeignChange: boolean = update.changed.some(
        (change: RemoteFileChange) => !isOwnChange(change),
      );
    for (let change of update.changed) {
      remoteHashes.set(change.path, change.sha256);
      ownChangedPaths.delete(change.path);
      ownPublishedHashes.has(change.path) &&
        ownPublishedHashes.get(change.path) !== change.sha256 &&
        ownPublishedHashes.delete(change.path);
    }
    remoteVersion = update.to.version;
    hasForeignChange && noteRemoteActivity();
    let indexChangedAfterFailure: boolean =
        isIndexPublishFailure(stuckState?.code) &&
        indexPath !== undefined &&
        update.changed.some(
          (change: RemoteFileChange) => change.path === indexPath,
        ),
      indexRetryDelayMs =
        indexChangedAfterFailure && !retryWhenRemoteChanges
          ? DAMAGED_INDEX_RETRY_DELAY_MS - (timers.now() - lastDamagedIndexAt)
          : 0;
    if (indexRetryDelayMs > 0) {
      retryTimer === undefined &&
        !disposed &&
        (retryTimer = timers.setTimeout(() => {
          retryTimer = undefined;
          retryStuck(getRetryBudget());
        }, indexRetryDelayMs));
      return;
    }
    (retryWhenRemoteChanges || indexChangedAfterFailure) &&
      !inFlight &&
      !disposed &&
      retryStuck(getRetryBudget());
  }
  indexState?.bind?.(
    (filePath: string, readValue: () => string, baseSha: string | null) =>
      markDirty(filePath, readValue, baseSha),
  );
  function recordConflict(filePath: string): void {
    let now: number = timers.now();
    conflictHistory.set(filePath, [
      ...(conflictHistory.get(filePath) ?? []).filter(
        (timestamp: number) =>
          now - timestamp < FILE_CONFLICT_HISTORY_WINDOW_MS,
      ),
      now,
    ]);
  }
  function markDirty(
    filePath: string,
    readValue: () => PublisherFileValue,
    baseSha?: string | null,
  ): void {
    if (disposed) return;
    let entry: DirtyEdit | undefined = dirtyEdits.get(filePath);
    editGeneration += 1;
    let matchesOwnPublish: boolean =
        ownPublishedHashes.has(filePath) &&
        (currentLiveHash(filePath) === undefined ||
          currentLiveHash(filePath) === ownPublishedHashes.get(filePath)),
      editBaseSha: string | null =
        baseSha !== undefined
          ? baseSha
          : entry !== undefined
            ? entry.base
            : matchesOwnPublish
              // 运行时保证：matchesOwnPublish 为 true 时 has() 已确认键存在。
              ? ownPublishedHashes.get(filePath)!
              : (port.heldSha?.(filePath) ?? currentLiveHash(filePath) ?? null);
    unsendableReasons.delete(filePath);
    unsendableEdits.delete(filePath);
    dirtyEdits.set(filePath, {
      value: readValue,
      base: editBaseSha,
      gen: editGeneration,
    });
    firstDirtyAt === undefined && ((firstDirtyAt = timers.now()), scheduleMaxWait());
    withdrawnPaths.delete(filePath);
    if (baseSha !== undefined) {
      let surfacedAt: number | undefined = surfacedConflictsAt.get(filePath);
      surfacedAt !== undefined &&
        timers.now() - surfacedAt < FILE_CONFLICT_HISTORY_WINDOW_MS &&
        recordConflict(filePath);
      surfacedConflictsAt.delete(filePath);
      inFlightEdits.delete(filePath);
    }
    stuckState !== undefined &&
      (stuckState = {
        ...stuckState,
        paths: [...dirtyEdits.keys()],
      });
    stashHandedOff = false;
    scheduleCrashStash();
    notifyState();
  }
  function flushNow(): void {
    if (!(disposed && dirtyEdits.size === 0) && dirtyEdits.size !== 0) {
      if (stuckState !== undefined) {
        inFlight ? (flushRequested = true) : retryStuck(getRetryBudget());
        return;
      }
      flushRequested = true;
      schedulePublish();
    }
  }
  function retryStuck(budgetMs: number, ignoreLocalCooldown = false): void {
    if (disposed || inFlight) return;
    let remainingDelayMs = retryNotBefore - timers.now();
    if (remainingDelayMs > 0 && (hasServerRetryDelay || !ignoreLocalCooldown)) {
      retryTimer === undefined &&
        (retryTimer = timers.setTimeout(() => {
          retryTimer = undefined;
          retryStuck(budgetMs);
        }, remainingDelayMs));
      return;
    }
    retryTimer !== undefined &&
      (timers.clearTimeout(retryTimer), (retryTimer = undefined));
    bypassPacing = true;
    flushTimer !== undefined &&
      (timers.clearTimeout(flushTimer), (flushTimer = undefined));
    retryWindow = undefined;
    retryBudgetMs = budgetMs;
    retryWhenRemoteChanges = false;
    lastError = undefined;
    if (dirtyEdits.size === 0) {
      notifyState();
      return;
    }
    flushRequested = true;
    schedulePublish();
  }
  function schedulePublish(): void {
    if (inFlight || !flushRequested) return;
    if (flushTimer !== undefined) {
      scheduleCrashStash(0);
      return;
    }
    if (dirtyEdits.size === 0) {
      flushRequested = false;
      notifyState();
      return;
    }
    let remainingGapMs =
      Math.max(publisherOptions.minGapMs ?? 0, bypassPacing ? 0 : (getPacing()?.gapMs ?? 0)) -
      (timers.now() - lastPublishAt);
    if (remainingGapMs > 0) {
      flushTimer = timers.setTimeout(() => {
        flushTimer = undefined;
        schedulePublish();
      }, remainingGapMs);
      scheduleCrashStash(0);
      return;
    }
    flushRequested = false;
    bypassPacing = false;
    publishBatch();
  }
  function rebaseDirtyEdits(): void {
    conflictLimitedPaths.clear();
    for (let [filePath, edit] of [...dirtyEdits]) {
      if (isIndexPath(filePath)) continue;
      let liveSha: string | null | undefined = currentLiveHash(filePath);
      if (liveSha === undefined || liveSha === edit.base) continue;
      if (
        ownPublishedHashes.has(filePath) &&
        ownPublishedHashes.get(filePath) === liveSha
      ) {
        edit.base = liveSha;
        continue;
      }
      if (
        ownChangedPaths.has(filePath) &&
        typeof liveSha == "string" &&
        hasAdoptedKnownVersion()
      ) {
        ownChangedPaths.delete(filePath);
        ownPublishedHashes.set(filePath, liveSha);
        edit.base = liveSha;
        continue;
      }
      let now: number = timers.now();
      if (
        (conflictHistory.get(filePath) ?? []).filter(
          (timestamp: number) =>
            now - timestamp < FILE_CONFLICT_HISTORY_WINDOW_MS,
        ).length >= MAX_FILE_CONFLICTS_PER_WINDOW
      ) {
        conflictLimitedPaths.add(filePath);
        continue;
      }
      let localFile: PublisherFileValue,
        cannotReadLocalFile = false;
      try {
        localFile = edit.value();
      } catch {
        localFile = null;
        cannotReadLocalFile = true;
      }
      let conflict: PublisherConflict = {
        path: filePath,
        base: edit.base,
        mine: localFile,
        theirsSha: liveSha,
        ...(cannotReadLocalFile
          ? {
              unreadable: true,
            }
          : {}),
      };
      dirtyEdits.delete(filePath);
      inFlightEdits.set(filePath, conflict);
      surfacedConflictsAt.set(filePath, now);
      metrics.surfaced += 1;
      publisherOptions.stash !== undefined && ((stashDirty = true), (stashHandedOff = false));
      try {
        publisherOptions.onConflict(conflict);
      } catch {}
    }
  }
  function beginRetryAttempt(): RetryWindow {
    let now: number = timers.now();
    retryWindow ??= {
      since: now,
      refusals: 0,
      budgetMs: retryBudgetMs,
    };
    retryWindow.refusals += 1;
    conflictWindow ??= {
      since: now,
      attempts: 0,
    };
    conflictWindow.attempts += 1;
    return retryWindow;
  }
  async function publishBatch(): Promise<void> {
    inFlight = true;
    lastPublishAt = timers.now();
    let remoteChangesAtStart = remoteChangeCount;
    rebaseDirtyEdits();
    if (indexState && indexPath !== undefined && dirtyEdits.has(indexPath)) {
      let liveIndexSha: string | null | undefined = currentLiveHash(indexPath),
        indexMergeStatus: string =
          (liveIndexSha != null &&
            liveIndexSha !== indexState.baseSha() &&
            ownPublishedHashes.get(indexPath) !== liveIndexSha) ||
          indexNeedsRebase
            ? await reloadAndMergeIndex()
            : "merged";
      if (indexMergeStatus !== "merged" && indexMergeStatus !== "unread") {
        beginRetryAttempt();
        return surfaceStuckState(indexMergeStatus, false, undefined, indexPath);
      }
      if (indexMergeStatus === "unread") {
        lastError = "conflict";
        beginRetryAttempt();
        notifyState();
        return backoffAndRetry("conflict", true);
      }
    }
    let filesToPublish: Record<string, PublisherFileValue> = {},
      sentGenerations: Map<string, number> = new Map(),
      baseShas: Record<string, string | null> = {};
    for (let [filePath, edit] of [...dirtyEdits]) {
      if (conflictLimitedPaths.has(filePath)) continue;
      let file: PublisherFileValue;
      try {
        file = edit.value();
      } catch {
        continue;
      }
      let fileProblem: PublisherProblem | undefined;
      try {
        if (port.entryProblemDetail !== undefined)
          fileProblem = port.entryProblemDetail(filePath, file);
        else if (port.entryProblem !== undefined) {
          let reason: string | undefined = port.entryProblem(filePath, file);
          fileProblem =
            reason === undefined
              ? undefined
              : {
                  why: reason,
                  cause: "other",
                };
        } else fileProblem = describeInvalidFile(filePath, file);
      } catch {
        fileProblem = describeInvalidFile(filePath, file);
      }
      if (fileProblem === undefined) {
        let sizeProblem: string | undefined = describeOversizedFile(file);
        sizeProblem !== undefined &&
          (fileProblem = {
            why: sizeProblem,
            cause: "size",
          });
      }
      if (fileProblem !== undefined && file === null) {
        dirtyEdits.delete(filePath);
        unsendableReasons.delete(filePath);
        unsendableEdits.delete(filePath);
        continue;
      }
      if (fileProblem !== undefined) {
        dirtyEdits.delete(filePath);
        unsendableReasons.set(filePath, fileProblem.why);
        unsendableEdits.set(filePath, {
          value: edit.value,
          base: edit.base,
          why: fileProblem.why,
          cause: fileProblem.cause,
        });
        unsendableStashed = false;
        publisherOptions.stash !== undefined && ((stashDirty = true), (stashHandedOff = false));
        try {
          publisherOptions.onUnsendable?.(filePath, fileProblem.why);
        } catch {}
        continue;
      }
      filesToPublish[filePath] = file;
      sentGenerations.set(filePath, edit.gen);
      baseShas[filePath] = edit.base;
    }
    if (sentGenerations.size === 0) {
      if (dirtyEdits.size === 0) {
        resetRetryState();
        return;
      }
      return [...dirtyEdits.keys()].every(
        (filePath: string) => conflictLimitedPaths.has(filePath),
      )
        ? surfaceStuckState(
            "conflict",
            false,
            FILE_CONFLICT_RETRY_COOLDOWN_MS,
          )
        : (beginRetryAttempt(), surfaceStuckState("invalid_content", false));
    }
    notifyState();
    // 运行时保证：splitPublishBatches 只是按大小切分输入映射，值仍是 PublisherFileValue。
    let batches: Record<string, PublisherFileValue>[] = splitPublishBatches(
        filesToPublish,
        isIndexPath,
      ) as Record<string, PublisherFileValue>[],
      failure: PublishFailure | undefined;
    for (let batch of batches) {
      let publishStartedAt: number = timers.now(),
        result: PublishResult,
        ifMatch: Record<string, string | null> = Object.fromEntries(
          Object.keys(batch)
            .filter(
              (filePath: string) =>
                !(
                  ownChangedPaths.has(filePath) &&
                  baseShas[filePath] === ownPublishedHashes.get(filePath)
                ),
            )
            .map(
              (filePath: string): [string, string | null] => [filePath, baseShas[filePath] ?? null],
            ),
        ),
        version: string = originalPort.version().version;
      try {
        result = await originalPort.publish(batch, {
          ifMatch: ifMatch,
        });
      } catch {
        result = {
          ok: false,
          code: "upstream_error",
        };
      }
      result.ok &&
        result.unchanged !== true &&
        result.version === version &&
        (result = {
          ...result,
          unchanged: true,
        });
      if (!result.ok) {
        failure = result;
        break;
      }
      if (result.changed)
        for (let change of result.changed)
          change.path in batch ||
            (remoteHashes.set(change.path, change.sha256),
            ownChangedPaths.delete(change.path));
      let allPreconditionsChecked =
        result.preconditionsChecked === true &&
        Object.keys(batch).every(
          (filePath: string) => Object.hasOwn(ifMatch, filePath),
        );
      result.unchanged === true ||
        (allPreconditionsChecked && result.changed === undefined) ||
        ((lastPublishedVersion = result.version),
        ownPublishedVersions.add(result.version),
        ownPublishedVersions.size > MAX_OWN_PUBLISHED_VERSIONS &&
          // 运行时保证：set 非空时 values() 的第一个值一定存在。
          ownPublishedVersions.delete(
            ownPublishedVersions.values().next().value!,
          ));
      metrics.publishes += 1;
      metrics.pathsSent += Object.keys(batch).length;
      metrics.lastPublishMs = timers.now() - publishStartedAt;
      let publishedShas: Record<string, string | null> =
        result.shas ?? (await hashFileMap(batch));
      for (let [filePath, file] of Object.entries(batch)) {
        let sha: string | null =
          file === null ? null : (publishedShas[filePath] ?? null);
        metrics.bytesSent += getRawFileBytes(file);
        ownPublishedHashes.set(filePath, sha);
        remoteHashes.set(filePath, sha);
        !(
          result.shas?.[filePath] !== undefined &&
          result.computed?.includes(filePath) !== true
        ) &&
        sha !== null &&
        hasInjectedRuntime(file)
          ? ownChangedPaths.add(filePath)
          : ownChangedPaths.delete(filePath);
        sha !== null &&
          result.unchanged !== true &&
          publisherOptions.tokens?.advance?.(filePath, sha);
        let entry: DirtyEdit | undefined = dirtyEdits.get(filePath);
        entry !== undefined && entry.gen === sentGenerations.get(filePath)
          ? (dirtyEdits.delete(filePath), surfacedConflictsAt.delete(filePath))
          : entry !== undefined && (entry.base = sha);
        indexState &&
          filePath === indexPath &&
          sha !== null &&
          indexState.markSaved(
            extractPortFileText(file),
            sha,
          );
      }
    }
    if (failure === undefined) {
      let hasConflictLimitedEdits = [...conflictLimitedPaths].some(
        (filePath: string): boolean => dirtyEdits.has(filePath),
      );
      resetRetryState(!hasConflictLimitedEdits, !hasConflictLimitedEdits);
      let hasOtherDirtyEdits = [...dirtyEdits.keys()].some(
        (filePath: string) => !conflictLimitedPaths.has(filePath),
      );
      hasConflictLimitedEdits &&
        surfaceStuckState(
          "conflict",
          false,
          hasOtherDirtyEdits ? 0 : FILE_CONFLICT_RETRY_COOLDOWN_MS,
          undefined,
          hasOtherDirtyEdits ? getRetryBudget() : 0,
        );
      return;
    }
    await handlePublishFailure(failure, remoteChangesAtStart);
  }
  function resetRetryState(
    scheduleNextPublish = true,
    notify = true,
  ): void {
    retriedWithoutRemoteUpdate = false;
    retryWhenRemoteChanges = false;
    lastError = undefined;
    backoffUntil = undefined;
    backoffMs = FILE_PUBLISH_INITIAL_BACKOFF_MS;
    retryWindow = undefined;
    conflictWindow = undefined;
    retryBudgetMs = getRetryBudget();
    stuckState = undefined;
    stuckRetryMs = publisherOptions.stuckRetryMs ?? FILE_PUBLISH_STUCK_RETRY_MS;
    retryNotBefore = 0;
    hasServerRetryDelay = false;
    retryTimer !== undefined &&
      (timers.clearTimeout(retryTimer), (retryTimer = undefined));
    clearSettledStash();
    firstDirtyAt = dirtyEdits.size === 0 ? undefined : timers.now();
    scheduleMaxWait();
    inFlight = false;
    notify && notifyState();
    scheduleNextPublish && schedulePublish();
  }
  async function handlePublishFailure(
    failure: PublishFailure,
    remoteChangesAtStart?: number,
  ): Promise<void> {
    lastError = failure.code;
    if (failure.code === "conflict") {
      metrics.conflicts += 1;
      if (failure.changed)
        for (let change of failure.changed) {
          remoteHashes.set(change.path, change.sha256);
          ownChangedPaths.delete(change.path);
        }
      if (failure.paths)
        for (let conflictPath of failure.paths) {
          remoteHashes.set(conflictPath.path, conflictPath.liveSha);
          ownChangedPaths.delete(conflictPath.path);
        }
      let retry: RetryWindow = beginRetryAttempt();
      for (
        indexState &&
          indexPath !== undefined &&
          dirtyEdits.has(indexPath) &&
          (indexNeedsRebase = true),
          notifyState();
        ;

      ) {
        let remoteUpdateArrived: boolean =
          remoteChangeCount !== remoteChangesAtStart ||
          (failure.live !== undefined &&
            originalPort.version().version === failure.live)
            ? true
            : await waitForRemoteUpdate();
        for (
          let adoptionWaits = 0;
          remoteUpdateArrived &&
          ownChangedPaths.size > 0 &&
          !hasAdoptedKnownVersion() &&
          adoptionWaits < MAX_FILE_VERSION_ADOPTION_WAITS &&
          !disposed;
          adoptionWaits++
        )
          await waitForRemoteUpdate();
        let hashesRefreshed: boolean = await refreshLiveHashes();
        if (disposed) {
          inFlight = false;
          notifyState();
          return;
        }
        if (remoteUpdateArrived && !hashesRefreshed && remoteChangeCount === remoteChangesAtStart) {
          if (timers.now() - retry.since >= retry.budgetMs)
            return surfaceStuckState("conflict", false);
          let delayMs = Math.min(
            jitterDelay(FILE_PUBLISH_RETRY_JITTER_MS * 2),
            Math.max(1, retry.budgetMs - (timers.now() - retry.since)),
          );
          backoffUntil = timers.now() + delayMs;
          notifyState();
          await interruptibleDelay(delayMs);
          backoffUntil = undefined;
          continue;
        }
        rebaseDirtyEdits();
        if (
          indexState &&
          indexPath !== undefined &&
          dirtyEdits.has(indexPath)
        ) {
          let indexMergeStatus: string = await reloadAndMergeIndex();
          if (indexMergeStatus !== "merged" && indexMergeStatus !== "unread")
            return surfaceStuckState(indexMergeStatus, false, undefined, indexPath);
        }
        if (dirtyEdits.size === 0) {
          resetRetryState();
          return;
        }
        if (!remoteUpdateArrived) {
          if (retriedWithoutRemoteUpdate) return surfaceStuckState("conflict", true);
          retriedWithoutRemoteUpdate = true;
        }
        return backoffAndRetry("conflict", remoteUpdateArrived);
      }
    }
    if (failure.code === "rate_limited") {
      metrics.rateLimited += 1;
      let retry: RetryWindow = beginRetryAttempt(),
        serverDelayMs: number | undefined =
          failure.retryAfterMs !== undefined &&
          Number.isFinite(failure.retryAfterMs) &&
          failure.retryAfterMs >= 0
            ? Math.min(
                Math.max(failure.retryAfterMs, FILE_PUBLISH_MIN_RETRY_GAP_MS),
                FILE_PUBLISH_RECOVERY_LIMIT_MS,
              )
            : undefined,
        retryDelayMs = serverDelayMs ?? backoffMs;
      backoffMs = Math.min(FILE_PUBLISH_MAX_BACKOFF_MS, backoffMs * 2);
      retryNotBefore = timers.now() + retryDelayMs;
      hasServerRetryDelay = serverDelayMs !== undefined;
      backoffUntil = retryNotBefore;
      notifyState();
      let remainingBudgetMs =
          retry.budgetMs - (timers.now() - retry.since),
        wasInterrupted = await interruptibleDelay(
          Math.max(0, Math.min(retryDelayMs, remainingBudgetMs)),
          hasServerRetryDelay,
        );
      if (disposed) {
        inFlight = false;
        notifyState();
        return;
      }
      return !wasInterrupted &&
        (timers.now() < retryNotBefore ||
          timers.now() - retry.since >= retry.budgetMs)
        ? surfaceStuckState(
            "rate_limited",
            false,
            Math.max(
              retryNotBefore - timers.now(),
              FILE_PUBLISH_MIN_RETRY_GAP_MS,
            ),
          )
        : ((retryNotBefore = 0),
          (backoffUntil = undefined),
          (metrics.retries += 1),
          (lastError = undefined),
          publishBatch());
    }
    if (failure.code === "upstream_error") {
      beginRetryAttempt();
      notifyState();
      return backoffAndRetry("upstream_error", true);
    }
    beginRetryAttempt();
    surfaceStuckState(failure.code, false);
  }
  async function backoffAndRetry(
    errorCode: string,
    canRetryWithoutRemoteChange: boolean,
  ): Promise<void> {
    // 运行时保证：调用前已执行 beginRetryAttempt()，重试窗口必定存在。
    let retry: RetryWindow = retryWindow!,
      elapsedMs = timers.now() - retry.since;
    if (elapsedMs >= retry.budgetMs)
      return surfaceStuckState(errorCode, !canRetryWithoutRemoteChange);
    let refusals: number = retry.refusals,
      delayMs: number;
    refusals <= 1
      ? (delayMs =
          errorCode === "upstream_error"
            ? FILE_PUBLISH_CONFLICT_RETRY_MS[0] +
              Math.floor(
                random() *
                  (FILE_PUBLISH_CONFLICT_RETRY_MS[1] -
                    FILE_PUBLISH_CONFLICT_RETRY_MS[0]),
              )
            : 0)
      : (delayMs = jitterDelay(
          Math.min(
            FILE_CONFLICT_MAX_JITTER_MS,
            FILE_PUBLISH_RETRY_JITTER_MS * 2 ** (refusals - 2),
          ),
        ));
    delayMs = Math.min(delayMs, retry.budgetMs - elapsedMs);
    metrics.retries += 1;
    delayMs > 0 &&
      ((backoffUntil = timers.now() + delayMs),
      notifyState(),
      await interruptibleDelay(delayMs),
      (backoffUntil = undefined));
    if (disposed) {
      inFlight = false;
      notifyState();
      return;
    }
    lastError = undefined;
    return publishBatch();
  }
  function surfaceStuckState(
    errorCode: string,
    waitForRemoteChange: boolean,
    delayOverrideMs?: number | undefined,
    filePath?: string,
    nextRetryBudgetMs = 0,
  ): void {
    let now: number = timers.now();
    lastError = errorCode;
    let conflictRetriesExhausted =
      errorCode === "conflict" &&
      (conflictWindow?.attempts ?? 0) >= FILE_PUBLISH_MAX_RETRIES;
    retryWhenRemoteChanges = waitForRemoteChange || conflictRetriesExhausted;
    backoffUntil = undefined;
    flushRequested = false;
    inFlight = false;
    retryWindow = undefined;
    let retryable = !PERMANENT_PUBLISH_ERROR_CODES.has(errorCode),
      nextRetryAt: number | undefined,
      configuredRetryMs: number = publisherOptions.stuckRetryMs ?? FILE_PUBLISH_STUCK_RETRY_MS;
    if (
      retryable &&
      !waitForRemoteChange &&
      !conflictRetriesExhausted &&
      (configuredRetryMs > 0 || delayOverrideMs !== undefined)
    ) {
      let delayMs: number = delayOverrideMs ?? jitterDelay(stuckRetryMs);
      delayOverrideMs === undefined &&
        (stuckRetryMs = Math.min(
          FILE_PUBLISH_MAX_BACKOFF_MS,
          stuckRetryMs * 2,
        ));
      nextRetryAt = now + delayMs;
      retryTimer !== undefined && timers.clearTimeout(retryTimer);
      retryTimer = timers.setTimeout(() => {
        retryTimer = undefined;
        retryStuck(nextRetryBudgetMs);
      }, delayMs);
    }
    stuckState = {
      code: errorCode,
      since: conflictWindow?.since ?? now,
      attempts: conflictWindow?.attempts ?? 1,
      paths: [...dirtyEdits.keys()],
      retryable: retryable,
      stashed: stuckState?.stashed ?? false,
      ...(nextRetryAt !== undefined
        ? {
            nextRetryAt: nextRetryAt,
          }
        : {}),
      ...(filePath !== undefined
        ? {
            file: filePath,
          }
        : {}),
    };
    stashHandedOff = false;
    writeCrashStash();
    notifyState();
  }
  let stashGeneration = 0,
    pendingStashWork: Promise<unknown> = Promise.resolve();
  function serializeStashWork<T>(run: () => T | Promise<T>): Promise<T> {
    let work = pendingStashWork.then(run);
    pendingStashWork = work.catch(() => {});
    return work;
  }
  let writingStash = false,
    stashWriteRequested = false;
  function writeCrashStash(): void {
    if (publisherOptions.stash === undefined || stashHandedOff) return;
    if (writingStash) {
      stashWriteRequested = true;
      return;
    }
    let stashEntries: PublisherStashEntry[] = [],
      capturedAllEdits = true,
      pendingEdits: StashEditEntry[] = [...dirtyEdits].map(
        ([filePath, edit]: [string, DirtyEdit]): StashEditEntry => [
          filePath,
          edit.value,
          edit.base,
        ],
      );
    for (let [filePath, conflict] of inFlightEdits)
      if (!dirtyEdits.has(filePath)) {
        if (conflict.unreadable === true) {
          capturedAllEdits = false;
          continue;
        }
        pendingEdits.push([filePath, (): PublisherFileValue => conflict.mine, conflict.base]);
      }
    for (let [filePath, edit] of unsendableEdits)
      !dirtyEdits.has(filePath) &&
        !inFlightEdits.has(filePath) &&
        pendingEdits.push([filePath, edit.value, edit.base]);
    if (pendingEdits.length === 0) return;
    for (let [filePath, readValue, baseSha] of pendingEdits) {
      let file: PublisherFileValue;
      try {
        file = readValue();
      } catch {
        capturedAllEdits = false;
        continue;
      }
      let text: string | Blob | null =
        file === null
          ? null
          : typeof file == "object" &&
              !(typeof Blob !== "undefined" && file instanceof Blob)
            // 运行时保证：上面的 instanceof 已排除 Blob，剩下的是带 content 的端口条目。
            ? (file as PortFileEntry).content
            : file;
      if (text !== null && typeof text != "string") {
        capturedAllEdits = false;
        continue;
      }
      stashEntries.push({
        path: filePath,
        text: text,
        base: baseSha,
      });
    }
    stashDirty = true;
    writingStash = true;
    let generation = ++stashGeneration,
      stash: PublisherStash = publisherOptions.stash,
      version: string = originalPort.version().version;
    // 运行时保证：有 stash 时宿主提供完整暂存接口（crash-stash 的 put/clear）。
    serializeStashWork((): boolean | Promise<boolean> => stash.put!(stashEntries, version))
      .finally(() => {
        writingStash = false;
        stashWriteRequested && ((stashWriteRequested = false), writeCrashStash());
      })
      .then((saved: boolean) => {
        generation !== stashGeneration ||
          disposed ||
          (stuckState === undefined && unsendableEdits.size === 0) ||
          (stuckState !== undefined &&
            (stuckState = {
              ...stuckState,
              stashed: saved && capturedAllEdits,
            }),
          (unsendableStashed = unsendableEdits.size > 0 && saved && capturedAllEdits),
          notifyState());
      });
  }
  function clearSettledStash(): void {
    if (!stashDirty) return;
    if (
      dirtyEdits.size > 0 ||
      inFlightEdits.size > 0 ||
      unsendableEdits.size > 0
    ) {
      scheduleCrashStash(0);
      return;
    }
    stashDirty = false;
    let stash: PublisherStash | undefined = publisherOptions.stash,
      hadOfferedStash = stashOffered;
    stashOffered = false;
    // 运行时保证：有 stash 时宿主提供完整暂存接口（crash-stash 的 clear/clearOffered）。
    stash !== undefined &&
      serializeStashWork(async (): Promise<void> => {
        await stash!.clear!();
        hadOfferedStash && (await stash!.clearOffered!());
      });
  }
  let stashHandedOff = false,
    handoffTimeout: ReturnType<typeof setTimeout> | undefined,
    stashTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleCrashStash(delayMs = 1e3): void {
    if (!(publisherOptions.stash === undefined || disposed)) {
      if (stashTimer !== undefined) {
        if (delayMs > 0) return;
        timers.clearTimeout(stashTimer);
      }
      stashTimer = timers.setTimeout(() => {
        stashTimer = undefined;
        !disposed &&
          (dirtyEdits.size > 0 ||
            inFlightEdits.size > 0 ||
            unsendableEdits.size > 0) &&
          writeCrashStash();
      }, delayMs);
    }
  }
  function clearStuckIfClean(): void {
    dirtyEdits.size > 0 ||
      stuckState === undefined ||
      inFlight ||
      resetRetryState();
  }
  function waitForRemoteUpdate(): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let finished = false,
        finish = (receivedUpdate: boolean) => {
          finished ||
            ((finished = true),
            unsubscribe(),
            timers.clearTimeout(updateTimeout),
            resolve(receivedUpdate));
        },
        unsubscribe: () => void = originalPort.onRemoteChange(
          () => finish(true),
        ),
        updateTimeout: ReturnType<typeof setTimeout> = timers.setTimeout(
          () => finish(false),
          FILE_REMOTE_UPDATE_WAIT_MS,
        );
    });
  }
  async function refreshLiveHashes(): Promise<boolean> {
    try {
      let listedFiles = await retryAccessFailure(
        (): Promise<unknown> => listWritableFiles(originalPort),
        timers,
        undefined,
        FILE_PUBLISH_SETTLE_RETRY_MS,
      );
      if (isNarrowedFileContext(listedFiles, originalPort))
        return false;
      let listedShas: Map<string, string> = new Map(
        listedFiles.map((file: { path: string; sha256: string }): [string, string] => [file.path, file.sha256]),
      );
      for (let filePath of dirtyEdits.keys())
        remoteHashes.set(filePath, listedShas.get(filePath) ?? null);
      indexPath !== undefined &&
        remoteHashes.set(indexPath, listedShas.get(indexPath) ?? null);
      return true;
    } catch {
      return false;
    }
  }
  async function reloadAndMergeIndex(): Promise<string> {
    if (!indexState) return "merged";
    try {
      let mergedFields: string[] = await retryAccessFailure(
        (): Promise<string[]> => indexState.reloadAndMerge(),
        timers,
        undefined,
        FILE_PUBLISH_SETTLE_RETRY_MS,
      );
      indexNeedsRebase = false;
      if (mergedFields.length > 0)
        try {
          publisherOptions.onIndexMerged?.(mergedFields);
        } catch {}
      let entry: DirtyEdit | undefined = dirtyEdits.get(indexState.path);
      entry !== undefined && (entry.base = indexState.baseSha());
      return "merged";
    } catch (error) {
      if (
        error instanceof IndexFileError &&
        error.code !== "not_found"
      ) {
        lastDamagedIndexAt = timers.now();
        return error.code === "newer_version"
          ? "index_newer_build"
          : "index_damaged";
      }
      // 运行时保证：非 Error 值按可选的 status 读取，原逻辑同样直接取用。
      if (
        (error as { status?: number } | null)?.status === 404 &&
        currentLiveHash(indexState.path) === null
      ) {
        indexNeedsRebase = false;
        let entry: DirtyEdit | undefined = dirtyEdits.get(indexState.path);
        entry !== undefined && (entry.base = null);
        return "merged";
      }
      return "unread";
    }
  }
  function requestImmediatePublish(): void {
    if (dirtyEdits.size !== 0) {
      if (stuckState !== undefined) {
        retryStuck(getRetryBudget());
        return;
      }
      bypassPacing = true;
      flushRequested = true;
      flushTimer !== undefined &&
        (timers.clearTimeout(flushTimer), (flushTimer = undefined));
      schedulePublish();
    }
  }
  function waitUntilIdle(): Promise<void> {
    dirtyEdits.size > 0 &&
      !inFlight &&
      !isStoppedByError() &&
      requestImmediatePublish();
    return !inFlight &&
      flushTimer === undefined &&
      (dirtyEdits.size === 0 || isStoppedByError())
      ? Promise.resolve()
      : new Promise<void>((resolve) => idleWaiters.push(resolve));
  }
  return {
    markDirty: markDirty,
    commit: flushNow,
    settle: waitUntilIdle,
    async dispose(): Promise<void> {
      requestImmediatePublish();
      await waitUntilIdle();
      disposed = true;
      unsubscribeRemoteChange();
      unsubscribePeers?.();
      maxWaitTimer !== undefined &&
        (timers.clearTimeout(maxWaitTimer), (maxWaitTimer = undefined));
      flushTimer !== undefined &&
        (timers.clearTimeout(flushTimer), (flushTimer = undefined));
      retryTimer !== undefined &&
        (timers.clearTimeout(retryTimer), (retryTimer = undefined));
      handoffTimeout !== undefined &&
        (timers.clearTimeout(handoffTimeout), (handoffTimeout = undefined));
      stashTimer !== undefined &&
        (timers.clearTimeout(stashTimer),
        (stashTimer = undefined),
        writeCrashStash());
      interruptWait?.();
    },
    counters: metrics,
    state: getSyncState,
    conflicted: (): Map<string, PublisherConflict> => inFlightEdits,
    unsendable: (): Map<string, string> => unsendableReasons,
    resolveConflict(filePath: string, resolution: string): void {
      let entry: PublisherConflict | undefined = inFlightEdits.get(filePath);
      // 运行时保证：entry 已确认存在，稍后的箭头读取同一对象。
      entry !== undefined &&
        ((resolution === "mine" && entry.unreadable === true) ||
          (inFlightEdits.delete(filePath),
          resolution === "mine"
            ? markDirty(filePath, (): PublisherFileValue => entry!.mine, entry!.theirsSha)
            : clearSettledStash()));
    },
    pending: () =>
      dirtyEdits.size > 0 ||
      inFlight ||
      inFlightEdits.size > 0 ||
      unsendableReasons.size > 0,
    isOwnEcho: isOwnPublishedHash,
    solo: isSoloPaced,
    withdraw(filePath: string): void {
      let removedDirtyEdit: boolean = dirtyEdits.delete(filePath),
        removedConflict: boolean = inFlightEdits.delete(filePath),
        removedUnsendableEdit: boolean = unsendableReasons.delete(filePath);
      unsendableEdits.delete(filePath);
      (removedDirtyEdit || removedConflict) && withdrawnPaths.add(filePath);
      dirtyEdits.size === 0 && ((firstDirtyAt = undefined), scheduleMaxWait());
      (removedDirtyEdit || removedConflict || removedUnsendableEdit) && notifyState();
      clearStuckIfClean();
      clearSettledStash();
    },
    withdrawn: () => withdrawnPaths,
    retryNow() {
      if (!(disposed || dirtyEdits.size === 0)) {
        conflictHistory.clear();
        if (interruptWait !== undefined) {
          waitIsInterruptible || interruptWait();
          return;
        }
        inFlight || retryStuck(getRetryBudget(), true);
      }
    },
    flushNow: requestImmediatePublish,
    stashRestored() {
      publisherOptions.stash !== undefined &&
        ((stashDirty = true), (stashOffered = true));
    },
    stashHandedOff(): void {
      if (
        publisherOptions.stash === undefined ||
        ((stashHandedOff = true),
        stashTimer !== undefined &&
          (timers.clearTimeout(stashTimer), (stashTimer = undefined)),
        handoffTimeout !== undefined && timers.clearTimeout(handoffTimeout),
        (handoffTimeout = timers.setTimeout(() => {
          handoffTimeout = undefined;
          !(!stashHandedOff || disposed) &&
            ((stashHandedOff = false),
            (dirtyEdits.size > 0 ||
              inFlightEdits.size > 0 ||
              unsendableEdits.size > 0) &&
              writeCrashStash());
        }, FILE_FLUSH_TIMEOUT_MS)),
        !stashDirty)
      )
        return;
      stashDirty = false;
      let stash: PublisherStash = publisherOptions.stash,
        hadOfferedStash = stashOffered;
      stashOffered = false;
      // 运行时保证：有 stash 时宿主提供完整暂存接口（crash-stash 的 clear/clearOffered）。
      serializeStashWork(async (): Promise<void> => {
        await stash.clear!();
        hadOfferedStash && (await stash.clearOffered!());
      });
    },
  };
}
export {
  createFilesPublisher,
  createPublishTimers,
  FILE_CONFLICT_HISTORY_WINDOW_MS,
  FILE_CONFLICT_MAX_JITTER_MS,
  FILE_CONFLICT_RETRY_COOLDOWN_MS,
  FILE_FLUSH_TIMEOUT_MS,
  FILE_PUBLISH_CONFLICT_RETRY_MS,
  FILE_PUBLISH_INITIAL_BACKOFF_MS,
  FILE_PUBLISH_MAX_BACKOFF_MS,
  FILE_PUBLISH_MAX_RETRIES,
  FILE_PUBLISH_MIN_RETRY_GAP_MS,
  FILE_PUBLISH_PACING,
  FILE_PUBLISH_RECOVERY_LIMIT_MS,
  FILE_PUBLISH_RETRY_BUDGET_MS,
  FILE_PUBLISH_RETRY_JITTER_MS,
  FILE_PUBLISH_SETTLE_RETRY_MS,
  FILE_PUBLISH_STUCK_RETRY_MS,
  FILE_REMOTE_UPDATE_WAIT_MS,
  isIndexPublishFailure,
  MAX_FILE_CONFLICTS_PER_WINDOW,
  MAX_FILE_VERSION_ADOPTION_WAITS,
  MAX_OWN_PUBLISHED_VERSIONS,
  PERMANENT_PUBLISH_ERROR_CODES,
};
