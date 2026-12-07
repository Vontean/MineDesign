import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { JsonValue } from "../contracts/storage";
import { CommentsValue } from "./comment-documents";
import { maxDocumentComments, parseDocumentComments } from "./comments";
import { DATABASE_ACCESS_DENIED_CODES, normalizeDatabaseError } from "./database-adapter";
import { normalizeDocumentTitle, normalizeNewDocumentTitle, type DocumentComment, type DocumentCommentDraft, type DocumentState } from "./database-document-store";
import { countRecordNulls, deepMerge, DELETE_DOCUMENT, diffRecord, dirname, isPlainRecord, mergeCompatibleRecords, removeNullValues, serializedDocumentBytes, structurallyEqual } from "./document-values";
import { recordEdit } from "./edit-count";
import { markDueWrites, selectNextWrite as selectNextWriteFrom } from "./live-document-write-order";
import { createSaveStateReporter, formatSyncTime, pluralizeSyncCount, type LiveLoadState, type LiveSaveState } from "./live-document-save-state";
import {
  applyPendingPatch,
  combinePendingPatches,
  createEffectiveDocuments,
  effectivePathValue as effectivePathValueOf,
  rebaseReplacementPatch,
  type DocumentValue,
  type PathState,
  type PendingWrite,
} from "./live-document-effective";

const liveDocumentFlushers = new Set<LiveDocumentFlusher>();
const LIVE_WRITE_DEBOUNCE_MS = 350;
const LIVE_WRITE_MAX_WAIT_MS = 1500;
const LIVE_INITIAL_LOAD_TIMEOUT_MS = 1e4;
const LIVE_RECONNECT_BACKOFF_MS = [2e3, 4e3, 8e3, 15e3, 3e4, 6e4];
const LIVE_RECENT_RECONNECT_DELAY_MS = 5e3;
const LIVE_RECENT_RECONNECT_WINDOW_MS = 3e5;
const LIVE_MAX_RECOVERY_RETRIES = 3;
const LIVE_WRITE_ACK_TIMEOUT_MS = 5e3;
const LIVE_STUCK_WRITE_TIMEOUT_MS = 6e4;
const LIVE_MAX_PATCH_PROPERTY_COUNT = 64;
const LIVE_CONFLICT_RETRY_MS = [300, 800];
const LIVE_WRITE_RETRY_INITIAL_BACKOFF_MS = 2e3;
const LIVE_MAX_WRITE_RETRY_BACKOFF_MS = 3e4;
const LIVE_RETRY_INITIAL_BACKOFF_MS = 1e3;
const LIVE_RETRY_MAX_BACKOFF_MS = 8e3;
const LIVE_ERROR_SURFACE_DELAY_MS = 3e4;
const LIVE_FRAME_FALLBACK_DELAY_MS = 16;
const LIVE_MAX_ACKNOWLEDGED_WRITES = 8;
const LIVE_EXTENDED_LOAD_TIMEOUT_MS = 35e3;
const LIVE_MAX_INFLIGHT_WRITES = 4;
const LIVE_SYNC_EXPLANATION = "Edits sync as you go; if two people change the same thing, the last change wins.";
/** 一条服务端变化：集合内文档的新增、修改或删除。 */
export interface LiveDocumentChange {
  type: "added" | "modified" | "removed";
  path: string;
  data?: DocumentValue;
  /** 来自本地缓存快照时标记 */
  cached?: boolean;
}

/** 集合快照的元信息：是否来自缓存、是否还有本地待同步写入。 */
export interface LiveSnapshotInfo {
  fromCache: boolean;
  hasPendingWrites: boolean;
}

/** 数据库端口：按集合订阅快照，按路径整篇写入、补丁写入或删除。 */
export interface LiveDocumentDatabase {
  subscribe(
    collection: string,
    onSnapshot: (changes: LiveDocumentChange[], snapshotInfo: LiveSnapshotInfo) => void,
    onError: (error: unknown) => void,
  ): () => void;
  set(path: string, body: DocumentValue): Promise<unknown>;
  update(path: string, body: DocumentValue): Promise<unknown>;
  del(path: string): Promise<unknown>;
}

/** 调度端口：定时器与随机数由入口注入，测试可完全控制时间。定时器句柄的类型随宿主而定。 */
export interface LiveDocumentTimers<Timer = ReturnType<typeof setTimeout>> {
  setTimeout(run: () => void, delayMs: number): Timer;
  clearTimeout(timer: Timer): void;
  now(): number;
  random(): number;
  frame?: (run: () => void) => unknown;
}

/** 一次已发出的写入；delete 不带载荷。 */
interface LiveWriteBase {
  path: string;
  op: PendingWrite;
  sent: number;
}
interface LiveWriteSet extends LiveWriteBase {
  verb: "set";
  body: DocumentValue;
}
interface LiveWriteUpdate extends LiveWriteBase {
  verb: "update";
  body: DocumentValue;
}
interface LiveWriteDelete extends LiveWriteBase {
  verb: "delete";
}
type LiveWrite = LiveWriteSet | LiveWriteUpdate | LiveWriteDelete;

/** 只带补丁的写入操作：待发、在途与递归分解共用。 */
interface PatchOperation {
  patch: DocumentValue;
  replace?: boolean;
}

/** 已确认的写入：另外记录发送、确认与投递时间；删除用 del 标记，补丁必为文档记录。 */
interface AcknowledgedWrite extends PatchOperation {
  del?: boolean;
  at: number;
  sent: number;
  since: number;
}

/** 入口维护的每路径状态；同步状态之外的字段只在本模块使用。 */
interface LivePathState extends Omit<PathState, "acked"> {
  /** 存储里是否存在该文档 */
  exists: boolean;
  failures: number;
  reAdd?: boolean;
  createBase?: DocumentValue;
  createTheirs?: DocumentValue;
  goneNoticed?: boolean;
  deliveredAt?: number;
  stuckSaid?: number;
  acked: AcknowledgedWrite[];
}

/** 最近一次同步错误：归类编号、说明与涉及的文档路径。 */
export interface LiveDocumentError {
  code: string;
  message: string;
  path?: string;
}

/** 批注的同步状态。 */
export interface CommentSyncState {
  status: "error" | "publishing" | "idle";
  pending: number;
  message?: string;
}

/** 写入进度概要，供调试与健康上报读取。 */
export interface SyncDetail {
  pending: number;
  inflight: string | null;
  flights: number;
  lastSyncedAt?: number;
  lastError?: LiveDocumentError;
}

/** 写入长时间得不到回显时的两种情形。 */
export type StuckReason = "ghost" | "stale";

/** 未落盘改动的刷新入口，页面卸载前由统一入口调用。 */
export interface LiveDocumentFlusher {
  dirty(): boolean;
  flushNow(): void;
}

/** 未落盘变化订阅者；远端变化时带 remote 标记。 */
export type ContentListener = (change?: { remote: true }) => void;

/** 编解码器分解时读取的状态：标题与内容；批注等字段由具体编解码器按需读取。 */
export interface DecomposeState {
  title: string;
  content: unknown;
}

/** 编解码器合成的结果：标题、内容、批注、跨次携带的状态与无法解析的路径。 */
export interface ComposedDocument {
  title?: unknown;
  content?: unknown;
  comments?: unknown;
  carry?: unknown;
  dangling: string[];
}

/** 作品文档的编解码器：集合与元数据路径、合成/分解、容量拒绝与整体替换策略。 */
export interface LiveDocumentCodec {
  collections: string[];
  metaPath: string;
  compose(documents: Map<string, DocumentValue>, carry: unknown): ComposedDocument;
  decompose(state: DecomposeState, previous: Map<string, DocumentValue>, carry: unknown): Iterable<[string, DocumentValue]>;
  /** 超过容量时的拒绝说明；undefined 表示接受 */
  refuse?(path: string, document: DocumentValue, collectionBytes: number): string | undefined;
  /** 该路径只能整篇替换 */
  replaceOnly?(path: string): boolean;
}

/** 实时文档的入口参数。 */
export interface LiveDocumentOptions<Timer = ReturnType<typeof setTimeout>> {
  codec: LiveDocumentCodec;
  db: LiveDocumentDatabase;
  timers?: LiveDocumentTimers<Timer>;
  canWrite: boolean;
  readOnlyReason?: string;
  defaultTitle?: string;
  initialContent: unknown;
  parseContent(raw: unknown): unknown;
  /** 远端内容暂不生效（正在本地编辑）时返回 true */
  holdRemote?(path: string, document: DocumentValue): boolean;
  onStoreUnavailable(reason: string): void;
  onNotice?(message: string): void;
}

/** 实时文档的对外接口。 */
export interface LiveDocument {
  saveMode(): "auto";
  state(): DocumentState;
  content(): unknown;
  title(): string;
  comments(): DocumentComment[];
  dirty(): boolean;
  readOnly(): boolean;
  saveState(): LiveSaveState;
  commentSync(): CommentSyncState;
  pendingCommentIds(): Set<string>;
  retryCommentPublish(): void;
  setContent(content: unknown): void;
  updateContent(update: (content: unknown) => unknown, updateOptions?: { auto?: boolean }): void;
  setTitle(title: string): void;
  addComment(commentDraft: DocumentCommentDraft): DocumentComment | undefined;
  removeComment(commentId: string): void;
  documentBytes(): number;
  save(): Promise<void>;
  stashOffer(): undefined;
  restoreStash(): undefined;
  discardStash(): void;
  restoreCount(): number;
  subscribe(listener: ContentListener): () => boolean;
  subscribeSave(listener: (state: LiveSaveState) => void): () => boolean;
  subscribeStuck(listener: (reason: StuckReason) => void): () => boolean;
  loadState(): LiveLoadState;
  shown(): boolean;
  cachedSettled(): boolean;
  subscribeLoad(listener: () => void): () => boolean;
  flushNow(): void;
  retryLoad(): void;
  storeUntouched(): boolean;
  releaseHold(path: string): void;
  syncDetail(): SyncDetail;
  dispose(): void;
}

function registerLiveDocumentFlusher(flush: LiveDocumentFlusher): () => void {
  liveDocumentFlushers.add(flush);
  return () => {
    liveDocumentFlushers.delete(flush);
  };
}
function createLiveDocumentTimers(): LiveDocumentTimers<ReturnType<typeof setTimeout>> {
  return {
    setTimeout: (run: () => void, delayMs: number) =>
      setTimeout(run, delayMs),
    clearTimeout: (timer: ReturnType<typeof setTimeout>) => clearTimeout(timer),
    now: () => Date.now(),
    random: () => Math.random(),
    frame:
      typeof requestAnimationFrame == "function"
        ? (run: () => void) =>
            requestAnimationFrame((): void => run())
        : undefined,
  };
}
function createLiveDocument<Timer = ReturnType<typeof setTimeout>>(liveOptions: LiveDocumentOptions<Timer>): LiveDocument {
  let { codec: codec, db: database }: LiveDocumentOptions<Timer> = liveOptions,
    // 断言：未注入计时器时使用默认实现，句柄类型随宿主（Timer 的默认值即默认实现的句柄）。
    timers: LiveDocumentTimers<Timer> = liveOptions.timers ?? (createLiveDocumentTimers() as LiveDocumentTimers<Timer>),
    collections: string[] = codec.collections,
    metaPath: string = codec.metaPath,
    canWrite: boolean = liveOptions.canWrite;
  function parseContentOrFallback(
    rawContent?: unknown,
    fallbackContent?: unknown,
  ): unknown {
    try {
      return liveOptions.parseContent(rawContent);
    } catch {
      return fallbackContent;
    }
  }
  function normalizeTitle(title: unknown, fallbackTitle: string): string {
    return (
      normalizeDocumentTitle(
        typeof title == "string" ? title.trim() : title,
      ) ?? fallbackTitle
    );
  }
  let state: DocumentState = {
      title: normalizeTitle(liveOptions.defaultTitle, "Appifact"),
      content: liveOptions.initialContent,
      comments: [],
    },
    pathStates: Map<string, LivePathState> = new Map(),
    decomposedDocuments: Map<string, DocumentValue> = new Map(),
    composeCarry: unknown,
    loadState: LiveLoadState = "loading",
    loadedCollections = new Set<string>(),
    collectionSubscriptions: (() => void)[] = [],
    subscriptionGeneration = 0,
    initialLoadTimer: Timer | undefined,
    reconnecting = false,
    hasCachedSnapshot = false,
    lastSnapshotAt = 0,
    refreshPathsByCollection: Map<string, Set<string>> | undefined,
    recreatedPaths = new Set<string>(),
    hasMetadataSnapshot = false,
    recoveryWaitingForMetadata = false,
    recoveryTimer: Timer | undefined,
    reconnectTimer: Timer | undefined,
    reconnectAttempts = 0,
    hasRetriedAfterWrite = false,
    hasUnresolvedDocuments = false,
    hasReceivedDocument = false,
    recoveryAttempts = 0,
    firstLiveAt: number | undefined,
    shouldKeepRecovering: () => boolean = (): boolean =>
      (!hasMetadataSnapshot || hasUnresolvedDocuments) && (!hasReceivedDocument || recoveryAttempts < LIVE_MAX_RECOVERY_RETRIES),
    liveSyncError: LiveDocumentError | undefined,
    inFlightWrites: Map<string, LiveWrite> = new Map(),
    parkedWrites: Map<string, string> = new Map(),
    writeSequence = 0,
    writeFlushTimer: Timer | undefined,
    needsDecompose = false,
    writesPausedUntil = 0,
    rateLimitFailures = 0,
    firstRateLimitAt: number | undefined,
    hasWriteBackoffError = false,
    collectionsWithPendingWrites = new Set<string>(),
    seenCollections = new Set<string>(),
    cachedCollections = new Set<string>(),
    hasShownContent = false,
    initialLoadExtended = false,
    cachedReconnectAvailable = false,
    cachedReconnectAvailabilityTimer: Timer | undefined,
    serializeWrites = false,
    lastAcknowledgedAt: number | undefined,
    lastWriteRetryAt: number | undefined,
    lastSyncedAt: number | undefined,
    lastError: LiveDocumentError | undefined,
    hasSyncedWrite = false,
    disposed = false,
    contentListeners = new Set<ContentListener>(),
    stuckListeners = new Set<(reason: StuckReason) => void>(),
    loadListeners = new Set<() => void>();
  function ensurePathState(path: string): LivePathState {
    let entry = pathStates.get(path);
    entry === undefined &&
      ((entry = {
        exists: false,
        removedSeen: false,
        acked: [],
        firstAt: 0,
        lastAt: 0,
        due: false,
        notBefore: 0,
        failures: 0,
        seq: 0,
        held: false,
      }),
      pathStates.set(path, entry));
    return entry;
  }
  // 本地视角的文档缓存；pathStates 由入口维护，这里只读取
  const effective = createEffectiveDocuments(pathStates);
  const effectiveDocuments: Map<string, DocumentValue> = effective.documents;
  function effectivePathValue(path: string): DocumentValue | undefined {
    return effectivePathValueOf(pathStates.get(path));
  }
  function updateEffectiveDocument(path: string): boolean {
    return effective.update(path);
  }
  function collectionContentSize(
    collectionPath: string,
    excludePath?: string | undefined,
  ): number {
    return effective.collectionContentSize(collectionPath, excludePath);
  }
  function isLoaded(): boolean {
    return loadState === "live" || loadState === "cached";
  }
  function pendingWriteCount(): number {
    let count = 0;
    for (let pathState of pathStates.values())
      pathState.pending !== undefined && (count += 1);
    for (let path of inFlightWrites.keys())
      pathStates.get(path)?.pending === undefined && (count += 1);
    return count + (needsDecompose ? 1 : 0);
  }
  // 保存状态的事实一律惰性读取；变量声明在本函数更靠前的 let 里
  const saveReporter = createSaveStateReporter(
    {
      canWrite,
      readOnlyReason: (): string | undefined => liveOptions.readOnlyReason,
      liveSyncEnded: () => liveSyncError !== undefined,
      loadState: (): LiveLoadState => loadState,
      reconnecting: (): boolean => reconnecting,
      pendingWriteCount,
      inFlightCount: (): number => inFlightWrites.size,
      parkedWrites: (): Map<string, string> => parkedWrites,
      collectionsWithPendingWritesCount: (): number => collectionsWithPendingWrites.size,
      lastErrorCode: (): string | undefined => lastError?.code,
      hasWriteBackoffError: (): boolean => hasWriteBackoffError,
      firstRateLimitAt: (): number | undefined => firstRateLimitAt,
      lastAcknowledgedAt: (): number | undefined => lastAcknowledgedAt,
      lastSyncedAt: (): number | undefined => lastSyncedAt,
      hasSyncedWrite: (): boolean => hasSyncedWrite,
      now: (): number => timers.now(),
      errorSurfaceDelayMs: () => LIVE_ERROR_SURFACE_DELAY_MS,
      writeAckTimeoutMs: () => LIVE_WRITE_ACK_TIMEOUT_MS,
      syncExplanation: () => LIVE_SYNC_EXPLANATION,
    },
    {
      setTimeout: (run: () => void, delayMs: number): Timer => timers.setTimeout(run, delayMs),
      clearTimeout: (timer: Timer): void => timers.clearTimeout(timer),
    },
  );
  function getSaveState() {
    return saveReporter.current();
  }
  function notifySaveState() {
    saveReporter.notify();
  }
  function notifyContent(isRemote?: boolean) {
    for (let listener of [...contentListeners])
      listener(
        isRemote
          ? {
              remote: true,
            }
          : undefined,
      );
    notifySaveState();
  }
  function setLoadState(nextLoadState: LiveLoadState) {
    if (loadState !== nextLoadState) {
      loadState = nextLoadState;
      for (let listener of [...loadListeners]) listener();
      notifySaveState();
    }
  }
  function composeDocument(isRemote?: boolean) {
    needsDecompose && decomposeChanges();
    let composition: ComposedDocument;
    try {
      composition = codec.compose(effectiveDocuments, composeCarry);
    } catch (error) {
      console.error(
        "appifact sync: compose failed; keeping the current content",
        error,
      );
      return;
    }
    composeCarry = composition.carry;
    hasUnresolvedDocuments = composition.dangling.some(
      (path) =>
        pathStates.get(path)?.removedSeen !== true,
    );
    loadState === "live" &&
      (hasUnresolvedDocuments && reconnectTimer === undefined && recoveryTimer === undefined
        ? schedulePeriodicRefresh()
        : !hasUnresolvedDocuments && hasMetadataSnapshot && !recoveryWaitingForMetadata && (clearReconnectTimer(), (reconnectAttempts = 0)));
    state = {
      title: normalizeTitle(composition.title, state.title),
      content: parseContentOrFallback(composition.content, state.content),
      comments: parseDocumentComments(composition.comments),
    };
    decomposedDocuments = new Map(
      codec.decompose(state, decomposedDocuments, composeCarry),
    );
    notifyContent(isRemote);
  }
  function changeDocument(nextDocument: DocumentState) {
    state = nextDocument;
    if (!needsDecompose) {
      needsDecompose = true;
      let isPageHidden =
        typeof document !== "undefined" &&
        (document).visibilityState === "hidden";
      timers.frame !== undefined && !isPageHidden
        ? timers.frame(decomposeChanges)
        : timers.setTimeout(decomposeChanges, LIVE_FRAME_FALLBACK_DELAY_MS);
    }
    notifyContent(false);
  }
  function decomposeChanges() {
    if (!needsDecompose || disposed) return;
    needsDecompose = false;
    let nextDocuments = new Map(
        codec.decompose(state, decomposedDocuments, composeCarry),
      ),
      previousDocuments: Map<string, DocumentValue> = decomposedDocuments;
    decomposedDocuments = nextDocuments;
    if (liveSyncError !== undefined || !canWrite || !isLoaded()) {
      notifySaveState();
      return;
    }
    let now: number = timers.now(),
      queuedWrites = false;
    for (let [path, document] of nextDocuments) {
      let previousDocument: DocumentValue | undefined = previousDocuments.get(path);
      if (previousDocument === document) continue;
      let patch = diffRecord(previousDocument, document);
      if (patch === null) continue;
      let pathState = pathStates.get(path),
        hasNoStoredDocument =
          pathState === undefined ||
          (pathState.server === undefined &&
            !pathState.exists &&
            !pathState.removedSeen &&
            pathState.inflight === undefined &&
            pathState.pending === undefined),
        isDeletedMetadata: boolean =
          path === metaPath &&
          pathState !== undefined &&
          pathState.removedSeen &&
          pathState.server === undefined &&
          !pathState.exists;
      previousDocument !== undefined && (hasNoStoredDocument || isDeletedMetadata)
        ? queueReplacement(
            path,
            document,
            now,
            hasNoStoredDocument ? previousDocument : undefined,
          )
        : previousDocument !== undefined && codec.replaceOnly?.(path) === true
          ? queueReplacement(path, document, now)
          : queuePatch(path, patch, previousDocument === undefined, now);
      queuedWrites = true;
    }
    for (let path of previousDocuments.keys())
      nextDocuments.has(path) ||
        (queueDeletion(path, now), (queuedWrites = true));
    queuedWrites ? scheduleWriteFlush() : notifySaveState();
  }
  function queuePatch(
    path: string,
    patch: DocumentValue,
    isNewDocument?: boolean,
    queuedAt?: number,
  ) {
    let pathState: LivePathState = ensurePathState(path),
      pending: PendingWrite | undefined = pathState.pending;
    touchPendingState(pathState, queuedAt, pending === undefined);
    pending === undefined || pending.patch === DELETE_DOCUMENT
      ? ((pathState.pending = {
          patch: patch,
          replace: pending !== undefined || isNewDocument,
        }),
        pathState.pending.replace && (pathState.reAdd = !pathState.exists))
        : pending.replace
        ? (pathState.pending = {
            patch: removeNullValues(
              // 断言：上面的分支已排除删除标记，待发补丁只可能是文档记录。
              deepMerge(pending.patch as DocumentValue, patch),
            ),
            replace: true,
          })
        : ((pathState.pending = undefined),
          (pathState.pending = combinePendingPatches(
            // 断言：同上，此分支的待发补丁不是删除标记。
            pending.patch as DocumentValue,
            patch,
            effectivePathValue(path),
          )),
          pathState.pending === undefined &&
            withdrawPendingWrite(path, pathState));
    pathState.pending !== undefined && validatePendingWrite(path, pathState);
    updateEffectiveDocument(path);
  }
  function queueReplacement(
    path: string,
    document: DocumentValue,
    queuedAt?: number,
    createBase?: DocumentValue,
  ) {
    let pathState: LivePathState = ensurePathState(path);
    touchPendingState(pathState, queuedAt, pathState.pending === undefined);
    pathState.pending = {
      patch: removeNullValues(document),
      replace: true,
    };
    pathState.reAdd = !pathState.exists;
    createBase !== undefined && (pathState.createBase ??= createBase);
    validatePendingWrite(path, pathState);
    updateEffectiveDocument(path);
  }
  function queueDeletion(path: string, queuedAt?: number) {
    let pathState: LivePathState = ensurePathState(path);
    touchPendingState(pathState, queuedAt, pathState.pending === undefined);
    pathState.pending = {
      patch: DELETE_DOCUMENT,
      replace: false,
    };
    pathState.parked = undefined;
    parkedWrites.delete(path);
    updateEffectiveDocument(path);
  }
  function touchPendingState(
    pathState: LivePathState,
    queuedAt: number | undefined,
    isFirstPendingWrite?: boolean,
  ) {
    isFirstPendingWrite &&
      // 断言：三个调用点都会传入入队时间（原实现直接写入该字段）。
      ((pathState.firstAt = queuedAt!),
      (pathState.seq = ++writeSequence),
      (pathState.notBefore = 0));
    // 断言：同上，入队时间由调用方提供。
    pathState.lastAt = queuedAt!;
    pathState.due = false;
  }
  function validatePendingWrite(
    path: string,
    pathState: LivePathState,
  ) {
    if (
      codec.refuse === undefined ||
      pathState.pending === undefined ||
      pathState.pending.patch === DELETE_DOCUMENT
    )
      return;
    let document: DocumentValue | undefined = effectivePathValue(path);
    if (document === undefined) return;
    let collectionBytes: number =
        collectionContentSize(dirname(path), path) +
        // 断言：文档记录来自 JSON 解码，容量按 JSON 值计算。
        serializedDocumentBytes(document as JsonValue),
      refusal: string | undefined = codec.refuse(path, document, collectionBytes);
    if (refusal === undefined) {
      pathState.parked !== undefined &&
        ((pathState.parked = undefined), parkedWrites.delete(path));
      return;
    }
    pathState.parked = refusal;
    parkedWrites.set(path, refusal);
    lastError = {
      code: "refused",
      message: refusal,
      path: path,
    };
  }
  function scheduleWriteFlush() {
    if (disposed || liveSyncError !== undefined) return;
    writeFlushTimer !== undefined &&
      (timers.clearTimeout(writeFlushTimer), (writeFlushTimer = undefined));
    let now: number = timers.now(),
      nextWakeAt: number = markDueWrites(pathStates.values(), now, {
        debounceMs: LIVE_WRITE_DEBOUNCE_MS,
        maxWaitMs: LIVE_WRITE_MAX_WAIT_MS,
      });
    writesPausedUntil > now && (nextWakeAt = Math.min(nextWakeAt, writesPausedUntil));
    flushDueWrites();
    nextWakeAt !== 1 / 0 &&
      writeFlushTimer === undefined &&
      (writeFlushTimer = timers.setTimeout(
        () => {
          writeFlushTimer = undefined;
          scheduleWriteFlush();
        },
        Math.max(0, nextWakeAt - timers.now()),
      ));
    notifySaveState();
  }
  function selectNextWrite() {
    return selectNextWriteFrom(pathStates, {
      now: timers.now(),
      collections,
      metaPath,
      isInFlight: (path: string): boolean => inFlightWrites.has(path),
    });
  }
  function shouldPauseWrites(): boolean {
    return (
      disposed ||
      liveSyncError !== undefined ||
      !canWrite ||
      !isLoaded() ||
      reconnecting ||
      inFlightWrites.size >= (serializeWrites ? 1 : LIVE_MAX_INFLIGHT_WRITES)
    );
  }
  function flushDueWrites() {
    let sentWrite = false;
    for (; !shouldPauseWrites() && writesPausedUntil <= timers.now(); ) {
      let path: string | undefined = selectNextWrite();
      if (path === undefined) break;
      sendWrite(path) && (sentWrite = true);
    }
    sentWrite && notifySaveState();
  }
  function sendWrite(path: string): boolean {
    // 断言：sendWrite 只由 selectNextWrite 选出的已有路径调用。
    let entry: LivePathState = pathStates.get(path)!,
      // 断言：选中的路径一定有待发改动。
      pending: PendingWrite = entry.pending!;
    entry.pending = undefined;
    let write: LiveWrite;
    if (pending.patch === DELETE_DOCUMENT)
      write = {
        path: path,
        verb: "delete",
        op: pending,
        sent: timers.now(),
      };
    else {
      if (
        !pending.replace &&
        entry.removedSeen &&
        !entry.exists &&
        entry.server === undefined
      ) {
        withdrawPendingWrite(path, entry);
        updateEffectiveDocument(path);
        composeDocument(true);
        entry.goneNoticed !== true &&
          liveOptions.onNotice?.(
            "An item you were editing was deleted by someone else.",
          );
        entry.goneNoticed = true;
        return false;
      }
      let documentAfterWrite: DocumentValue | undefined = previewInflightValue(path, entry, pending);
      if (documentAfterWrite === undefined) return false;
      let operation: PendingWrite = {
        patch: pending.patch,
        replace: pending.replace,
      };
      if (
        pending.replace &&
        entry.exists &&
        entry.server === undefined &&
        entry.removedSeen
      ) {
        let effectiveDocument: DocumentValue | undefined = effectivePathValue(path),
          recreatePatch =
            effectiveDocument === undefined
              ? undefined
              : diffRecord(
                  effectiveDocument,
                  removeNullValues(documentAfterWrite),
                );
        if (recreatePatch === null) return false;
        recreatePatch !== undefined &&
          (operation = {
            patch: recreatePatch,
            replace: false,
          });
      }
      let shouldCompactByReplacing =
          !operation.replace &&
          loadState === "live" &&
          !reconnecting &&
          !entry.held &&
          entry.acked.length === 0 &&
          entry.server !== undefined &&
          countRecordNulls(
            // 断言：拒绝的删除标记在前面已单独发送，这里的操作补丁是文档记录。
            deepMerge(entry.server, operation.patch as DocumentValue),
          ) > LIVE_MAX_PATCH_PROPERTY_COUNT,
        sentAt: number = timers.now();
      write = operation.replace
        ? {
            path: path,
            verb: "set",
            body: removeNullValues(documentAfterWrite),
            op: {
              patch: removeNullValues(documentAfterWrite),
              replace: true,
            },
            sent: sentAt,
          }
        : shouldCompactByReplacing
          ? {
              path: path,
              verb: "set",
              body: removeNullValues(documentAfterWrite),
              op: operation,
              sent: sentAt,
            }
          : {
              path: path,
              verb: "update",
              // 断言：上面已为删除标记单独发送，这里的操作补丁是文档记录。
              body: operation.patch as DocumentValue,
              op: operation,
              sent: sentAt,
            };
    }
    entry.inflight = write.op;
    entry.inflightEchoed = false;
    inFlightWrites.set(path, write);
    (write.verb === "set"
      ? database.set(path, write.body)
      : write.verb === "update"
        ? database.update(path, write.body)
        : database.del(path)
    ).then(
      (): void => handleWriteSuccess(write),
      (error?: unknown): void =>
        handleWriteFailure(
          write,
          normalizeDatabaseError(error),
        ),
    );
    return true;
  }
  function previewInflightValue(
    path: string,
    pathState: LivePathState,
    operation: PendingWrite,
  ): DocumentValue | undefined {
    let inflight: PendingWrite | undefined = pathState.inflight;
    pathState.inflight = operation;
    let document: DocumentValue | undefined = effectivePathValue(path);
    pathState.inflight = inflight;
    return document;
  }
  function handleWriteSuccess(write: LiveWrite) {
    if (disposed) return;
    let pathState: LivePathState = ensurePathState(write.path);
    inFlightWrites.delete(write.path);
    pathState.inflight = undefined;
    let alreadyEchoed = pathState.inflightEchoed === true;
    pathState.inflightEchoed = undefined;
    pathState.failures = 0;
    hasSyncedWrite = true;
    !hasReceivedDocument &&
      recoveryWaitingForMetadata &&
      !hasRetriedAfterWrite &&
      liveSyncError === undefined &&
      ((hasRetriedAfterWrite = true),
      (reconnectAttempts = 0),
      reconnecting || refreshCollectionSnapshots(),
      schedulePeriodicRefresh());
    lastSyncedAt = timers.now();
    lastAcknowledgedAt = lastSyncedAt;
    serializeWrites = false;
    clearRecoveredWriteError();
    let acknowledgedAt: number = timers.now();
    if (write.verb === "delete") {
      let existed: boolean = pathState.server !== undefined || pathState.exists;
      pathState.exists = false;
      existed
        ? (pathState.acked.push({
            patch: {},
            replace: false,
            del: true,
            at: acknowledgedAt,
            sent: write.sent,
            since: acknowledgedAt,
          }),
          scheduleStuckCheck(write.path))
        : (pathState.acked = []);
    } else {
      (write.verb === "set" ||
        pathState.server !== undefined ||
        !pathState.removedSeen) &&
        ((pathState.exists = true),
        (pathState.goneNoticed = undefined),
        (pathState.reAdd = undefined));
      if (
        pathState.createBase !== undefined &&
        pathState.createTheirs !== undefined &&
        write.verb === "set"
      ) {
        let rebasedDocument = deepMerge(
            pathState.createTheirs,
            rebaseReplacementPatch(
              pathState.createBase,
              write.body,
              pathState.createTheirs,
            ) ?? {},
          ),
          rebasedPatch = diffRecord(write.body, rebasedDocument);
        if (rebasedPatch !== null) {
          let pending: PendingWrite | undefined = pathState.pending;
          pathState.pending =
            pending === undefined
              ? {
                  patch: rebasedPatch,
                  replace: false,
                }
              : pending.patch === DELETE_DOCUMENT || pending.replace
                ? pending
                : combinePendingPatches(
                    rebasedPatch,
                    // 断言：上面的分支已排除删除标记。
                    pending.patch as DocumentValue,
                    write.body,
                  );
          pathState.pending !== undefined &&
            ((pathState.due = true),
            pathState.seq === 0 && (pathState.seq = ++writeSequence));
        }
      }
      pathState.createBase = pathState.createTheirs = undefined;
      let isReplacement = write.verb === "set",
        matchesServer: boolean =
          pathState.acked.length === 0 &&
          pathState.server !== undefined &&
          (isReplacement
            ? structurallyEqual(pathState.server, write.body)
            : containsServerPatch(pathState.server, write.body));
      if (alreadyEchoed || matchesServer) {
        for (let acknowledged of pathState.acked)
          advanceHeldBase(pathState, acknowledged);
        advanceHeldBase(pathState, {
          patch: write.body,
          replace: isReplacement,
          del: false,
          at: acknowledgedAt,
          sent: write.sent,
          since: acknowledgedAt,
        });
        pathState.acked = [];
      } else if (
        (pathState.acked.push({
          patch: write.body,
          replace: isReplacement,
          del: false,
          at: acknowledgedAt,
          sent: write.sent,
          since: acknowledgedAt,
        }),
        scheduleStuckCheck(write.path),
        pathState.acked.length > LIVE_MAX_ACKNOWLEDGED_WRITES)
      ) {
        let leadingDeletes: AcknowledgedWrite[] = pathState.acked[0].del
            ? pathState.acked.slice(0, 1)
            : [],
          [earlierWrite, laterWrite, ...remainingWrites] = pathState.acked.slice(
            leadingDeletes.length,
          ),
          combinedPatch =
            laterWrite.del || laterWrite.replace || earlierWrite.del
              ? undefined
              : earlierWrite.replace
                ? deepMerge(earlierWrite.patch, laterWrite.patch)
                : mergeCompatibleRecords(
                    earlierWrite.patch,
                    laterWrite.patch,
                  ),
          useDeliveryTime: boolean | undefined =
            earlierWrite.replace &&
            pathState.server === undefined &&
            pathState.removedSeen &&
            pathState.deliveredAt !== undefined &&
            earlierWrite.at <= pathState.deliveredAt &&
            pathState.deliveredAt < laterWrite.at,
          firstWriteTimes: { sent: number; since: number } = {
            sent: earlierWrite.sent,
            since: earlierWrite.since,
          },
          mergedWrite: AcknowledgedWrite | undefined = laterWrite.del
            ? {
                patch: {},
                replace: false,
                del: true,
                at: laterWrite.at,
                ...firstWriteTimes,
              }
            : laterWrite.replace || earlierWrite.del
              ? {
                  patch: laterWrite.patch,
                  replace: true,
                  del: false,
                  at: laterWrite.at,
                  ...firstWriteTimes,
                }
              : combinedPatch != null
                ? {
                    patch: combinedPatch,
                    replace: earlierWrite.replace,
                    del: false,
                    // 断言：useDeliveryTime 为真时 deliveredAt 已确定。
                    at: useDeliveryTime ? pathState.deliveredAt! : laterWrite.at,
                    ...firstWriteTimes,
                  }
                : undefined;
        mergedWrite !== undefined &&
          (pathState.acked = [...leadingDeletes, mergedWrite, ...remainingWrites]);
      }
    }
    pathState.acked.length > 0 && scheduleAckPruning();
    parkedWrites.size === 0 && (lastError = undefined);
    updateEffectiveDocument(write.path) && composeDocument(true);
    releaseDeferredEcho(write.path, write.op);
    scheduleWriteFlush();
  }
  let ackPruningTimer: Timer | undefined;
  function acknowledgementDeadline(
    pathState: LivePathState,
    acknowledgedWrite: AcknowledgedWrite,
  ): number | undefined {
    if (pathState.deliveredAt === undefined || pathState.deliveredAt < acknowledgedWrite.sent)
      return;
    if (pathState.server !== undefined || !pathState.removedSeen)
      return acknowledgedWrite.at + LIVE_WRITE_ACK_TIMEOUT_MS;
    if (
      reconnecting ||
      (pathState.inflight !== undefined &&
        pathState.inflight.patch !== DELETE_DOCUMENT)
    )
      return;
    let latestChangeAt = Math.max(pathState.deliveredAt, acknowledgedWrite.at);
    for (let write of pathState.acked)
      !write.del &&
        !write.replace &&
        (latestChangeAt = Math.max(latestChangeAt, write.at));
    return latestChangeAt + LIVE_WRITE_ACK_TIMEOUT_MS;
  }
  function pruneAcknowledgedWrites(
    path: string,
    pathState: LivePathState,
    now: number,
  ): boolean {
    let previousAckCount: number = pathState.acked.length,
      hasExpired: (write: AcknowledgedWrite) => boolean = (write) =>
        (acknowledgementDeadline(pathState, write) ?? 1 / 0) <= now;
    for (let write of pathState.acked)
      hasExpired(write) && advanceHeldBase(pathState, write);
    pathState.acked = pathState.acked.filter(
      (write) => !hasExpired(write),
    );
    pathState.server === undefined &&
      pathState.removedSeen &&
      pathState.exists &&
      (!pathState.acked.some((write) => write.replace) ||
        pathState.acked[pathState.acked.length - 1].del) &&
      ((pathState.exists = false),
      discardInvalidPending(path, pathState, true) &&
        pathState.goneNoticed !== true &&
        (liveOptions.onNotice?.(
          "An item you were editing was deleted by someone else.",
        ),
        (pathState.goneNoticed = true)));
    return (
      pathState.acked.length !== previousAckCount &&
      !pathState.held &&
      updateEffectiveDocument(path)
    );
  }
  function discardInvalidPending(
    path: string,
    pathState: LivePathState,
    discardReplacement?: boolean,
  ): boolean {
    return pathState.pending === undefined ||
      pathState.pending.patch === DELETE_DOCUMENT ||
      (pathState.pending.replace && !discardReplacement)
      ? false
      : (withdrawPendingWrite(path, pathState), true);
  }
  function advanceHeldBase(pathState: LivePathState, acknowledgedWrite: AcknowledgedWrite) {
    !pathState.held ||
      pathState.heldBase === undefined ||
      acknowledgedWrite.del ||
      (pathState.heldBase =
        applyPendingPatch(pathState.heldBase ?? undefined, acknowledgedWrite) ?? null);
  }
  function scheduleStuckCheck(path: string) {
    stuckListeners.size !== 0 &&
      timers.setTimeout(() => {
        let entry = pathStates.get(path);
        if (
          disposed ||
          liveSyncError !== undefined ||
          reconnecting ||
          loadState !== "live" ||
          entry === undefined ||
          entry.pending !== undefined ||
          entry.inflight !== undefined
        )
          return;
        let oldestPendingEchoAt: number | undefined = entry.acked.reduce<number | undefined>(
          (earliest, write) =>
            earliest === undefined || write.since < earliest
              ? write.since
              : earliest,
          undefined,
        );
        if (
          oldestPendingEchoAt === undefined ||
          oldestPendingEchoAt > timers.now() - LIVE_STUCK_WRITE_TIMEOUT_MS ||
          entry.stuckSaid === oldestPendingEchoAt
        )
          return;
        let effectiveDocument: DocumentValue | undefined = effectivePathValue(path),
          stuckReason: StuckReason | undefined =
            entry.server === undefined
              ? entry.removedSeen && effectiveDocument !== undefined
                ? "ghost"
                : undefined
              : structurallyEqual(effectiveDocument ?? null, entry.server)
                ? undefined
                : "stale";
        if (stuckReason !== undefined) {
          entry.stuckSaid = oldestPendingEchoAt;
          for (let listener of [...stuckListeners])
            listener(stuckReason);
        }
      }, LIVE_STUCK_WRITE_TIMEOUT_MS + LIVE_FRAME_FALLBACK_DELAY_MS);
  }
  function scheduleAckPruning() {
    if (ackPruningTimer !== undefined) return;
    let firstDeadline = 1 / 0,
      scheduledAt: number = timers.now();
    for (let pathState of pathStates.values())
      for (let write of pathState.acked)
        firstDeadline = Math.min(
          firstDeadline,
          acknowledgementDeadline(pathState, write) ?? 1 / 0,
        );
    firstDeadline !== 1 / 0 &&
      (ackPruningTimer = timers.setTimeout(
        () => {
          ackPruningTimer = undefined;
          let now: number = timers.now(),
            documentsChanged = false;
          for (let [path, pathState] of pathStates)
            pathState.acked.length > 0 &&
              pruneAcknowledgedWrites(path, pathState, now) &&
              (documentsChanged = true);
          documentsChanged && composeDocument(true);
          scheduleAckPruning();
        },
        Math.max(LIVE_FRAME_FALLBACK_DELAY_MS, firstDeadline - scheduledAt),
      ));
  }
  function clearRecoveredWriteError() {
    [...pathStates.values()].some(
      (pathState) =>
        pathState.failures > 0 &&
        (pathState.pending !== undefined || pathState.inflight !== undefined),
    ) ||
      ((hasWriteBackoffError = false),
      (lastWriteRetryAt = undefined),
      (rateLimitFailures = 0),
      (firstRateLimitAt = undefined));
  }
  function withdrawPendingWrite(
    path: string,
    pathState: LivePathState,
  ) {
    pathState.pending = undefined;
    pathState.parked = undefined;
    parkedWrites.delete(path);
    pathState.failures = 0;
    pathState.notBefore = 0;
    parkedWrites.size === 0 && (lastError = undefined);
    clearRecoveredWriteError();
  }
  function writeFailureBackoff(failures: number): number {
    return Math.min(
      LIVE_MAX_WRITE_RETRY_BACKOFF_MS,
      LIVE_WRITE_RETRY_INITIAL_BACKOFF_MS * 2 ** Math.max(0, failures - 2),
    );
  }
  function restoreFailedWrite(failedWrite: LiveWrite, pathState: LivePathState) {
    let pending: PendingWrite | undefined = pathState.pending;
    if (
      failedWrite.op.replace &&
      failedWrite.op.patch !== DELETE_DOCUMENT &&
      pathState.createBase !== undefined &&
      pathState.server !== undefined
    ) {
      let replacement: DocumentValue =
          pending !== undefined && pending.patch !== DELETE_DOCUMENT
            ? pending.replace
              ? // 断言：上面的条件已排除删除标记，待发补丁是文档记录。
                (pending.patch as DocumentValue)
              : removeNullValues(
                  // 断言：同上的删除标记排除，在途与待发补丁都是文档记录。
                  deepMerge(failedWrite.op.patch as DocumentValue, pending.patch as DocumentValue),
                )
            : // 断言：进入该分支前已排除删除标记。
              (failedWrite.op.patch as DocumentValue),
        rebasedPatch: DocumentValue | null = rebaseReplacementPatch(
          pathState.createBase,
          replacement,
          pathState.server,
        );
      pathState.createBase = pathState.createTheirs = undefined;
      pathState.pending =
        pending !== undefined && pending.patch === DELETE_DOCUMENT
          ? pending
          : rebasedPatch === null
            ? undefined
            : {
                patch: rebasedPatch,
                replace: false,
              };
      pathState.pending !== undefined &&
        ((pathState.due = true),
        pathState.seq === 0 && (pathState.seq = ++writeSequence));
      return;
    }
    if (failedWrite.op.patch === DELETE_DOCUMENT)
      pending === undefined && (pathState.pending = failedWrite.op);
    else if (pending === undefined) pathState.pending = failedWrite.op;
    else if (pending.patch !== DELETE_DOCUMENT)
      if (pending.replace) pathState.pending = pending;
      else if (failedWrite.op.replace)
        pathState.pending = {
          patch: removeNullValues(
            // 断言：外层分支已排除删除标记，两处补丁都是文档记录。
            deepMerge(failedWrite.op.patch as DocumentValue, pending.patch as DocumentValue),
          ),
          replace: true,
        };
      else {
        let server: DocumentValue | undefined = pathState.server;
        for (let write of pathState.acked)
          server = write.del
            ? undefined
            : applyPendingPatch(server, write);
        pathState.pending = combinePendingPatches(
          // 断言：上面的 else-if 已确认两处补丁都不是删除标记。
          failedWrite.op.patch as DocumentValue,
          pending.patch as DocumentValue,
          server,
        );
        pathState.pending === undefined &&
          withdrawPendingWrite(failedWrite.path, pathState);
      }
    pathState.pending !== undefined &&
      ((pathState.due = true),
      pathState.seq === 0 && (pathState.seq = ++writeSequence));
  }
  function handleWriteFailure(write: LiveWrite, error: LiveDocumentError): void {
    if (disposed) return;
    let pathState: LivePathState = ensurePathState(write.path),
      entry: LiveDocumentChange | undefined = deferredChanges.get(write.path),
      canRetry =
        error.code === "unavailable" ||
        error.code === "resource_exhausted";
    entry?.type === "removed"
      ? (deferredChanges.delete(write.path), pendingServerChanges.push(entry), applyServerChanges())
      : canRetry || deferredChanges.delete(write.path);
    inFlightWrites.delete(write.path);
    pathState.inflight = undefined;
    pathState.inflightEchoed = undefined;
    let failedAt: number = timers.now();
    if (DATABASE_ACCESS_DENIED_CODES.includes(error.code)) {
      restoreFailedWrite(write, pathState);
      return endLiveSync(error);
    }
    (error.code === "unavailable" ||
      error.code === "resource_exhausted") &&
      (serializeWrites = true);
    if (error.code === "unavailable") {
      pathState.failures += 1;
      restoreFailedWrite(write, pathState);
      if (pathState.pending !== undefined)
        if (pathState.failures === 1) {
          let [minRetryDelayMs, maxRetryDelayMs] = LIVE_CONFLICT_RETRY_MS;
          pathState.notBefore =
            failedAt + minRetryDelayMs + timers.random() * (maxRetryDelayMs - minRetryDelayMs);
        } else {
          hasWriteBackoffError = true;
          pathState.notBefore = failedAt + writeFailureBackoff(pathState.failures);
          lastWriteRetryAt = pathState.notBefore;
          lastError = {
            code: error.code,
            message: error.message,
            path: write.path,
          };
        }
    } else
      error.code === "resource_exhausted"
        ? (restoreFailedWrite(write, pathState),
          pathState.pending !== undefined &&
            ((rateLimitFailures += 1),
            (writesPausedUntil =
              failedAt +
              Math.min(
                LIVE_RETRY_MAX_BACKOFF_MS,
                LIVE_RETRY_INITIAL_BACKOFF_MS * 2 ** (rateLimitFailures - 1),
              )),
            (firstRateLimitAt ??= failedAt),
            (lastError = {
              code: error.code,
              message: error.message,
              path: write.path,
            })))
        : error.code === "invalid_argument" &&
            write.verb === "update" &&
            pathState.removedSeen &&
            pathState.server === undefined
          ? (pathState.pending !== undefined &&
            (pathState.pending.patch === DELETE_DOCUMENT ||
              (pathState.pending.replace && !pathState.exists))
              ? ((pathState.failures = 0), clearRecoveredWriteError())
              : withdrawPendingWrite(write.path, pathState),
            (pathState.exists = false),
            (pathState.acked = []),
            updateEffectiveDocument(write.path) && composeDocument(true),
            pathState.goneNoticed !== true &&
              liveOptions.onNotice?.(
                "An item you were editing was deleted by someone else.",
              ),
            (pathState.goneNoticed = true))
          : parkRejectedWrite(write, pathState, error);
    pathState.pending === undefined && deferredChanges.delete(write.path);
    updateEffectiveDocument(write.path) && composeDocument(true);
    pathState.acked.length > 0 && scheduleAckPruning();
    scheduleWriteFlush();
  }
  function parkRejectedWrite(
    write: LiveWrite,
    pathState: LivePathState,
    error: LiveDocumentError,
  ) {
    restoreFailedWrite(write, pathState);
    if (pathState.pending === undefined) return;
    let document: DocumentValue | undefined = effectivePathValue(write.path),
      reason: string =
        (document !== undefined
          ? codec.refuse?.(
              write.path,
              document,
              collectionContentSize(dirname(write.path)),
            )
          : undefined) ??
        "This change can\u2019t be stored (" + error.message + ").";
    pathState.parked = reason;
    parkedWrites.set(write.path, reason);
    lastError = {
      code: error.code,
      message: reason,
      path: write.path,
    };
  }
  function retryParkedWrites() {
    for (let [path, pathState] of pathStates)
      pathState.parked !== undefined &&
        ((pathState.parked = undefined),
        parkedWrites.delete(path),
        validatePendingWrite(path, pathState),
        pathState.parked === undefined && (pathState.due = true));
  }
  function flushPendingNow() {
    needsDecompose && decomposeChanges();
    let now: number = timers.now();
    for (let pathState of pathStates.values())
      pathState.pending !== undefined &&
        ((pathState.due = true),
        (pathState.notBefore = Math.min(pathState.notBefore, now)));
    writesPausedUntil = 0;
    scheduleWriteFlush();
  }
  function endLiveSync(error: LiveDocumentError): void {
    if (liveSyncError === undefined) {
      unsubscribeCollections();
      clearTimers();
      if (!hasShownContent) {
        disposed = true;
        removeLifecycleListeners();
        liveOptions.onStoreUnavailable(
          error.code + (error.message ? ": " + error.message : ""),
        );
        return;
      }
      liveSyncError = error;
      loadState === "cached" && (cachedReconnectAvailable = true);
      for (let listener of [...loadListeners]) listener();
      liveOptions.onNotice?.(
        "Live sync ended for this view. Reload the page to continue editing.",
      );
      notifyContent(false);
    }
  }
  function clearTimers() {
    for (let timer of [
      writeFlushTimer,
      initialLoadTimer,
      ackPruningTimer,
      resubscribeTimer,
      reconnectTimer,
      recoveryTimer,
      cachedReconnectAvailabilityTimer,
      cachedReconnectTimer,
    ])
      timer !== undefined && timers.clearTimeout(timer);
    writeFlushTimer =
      initialLoadTimer =
      ackPruningTimer =
      resubscribeTimer =
      reconnectTimer =
      recoveryTimer =
      cachedReconnectAvailabilityTimer =
      cachedReconnectTimer =
        undefined;
    saveReporter.clearTimer();
  }
  let pendingServerChanges: LiveDocumentChange[] = [],
    serverFlushScheduled = false,
    resumeWritesAfterReconnect = false,
    reconnectTimeoutExtended = false,
    cachedReconnectTimer: Timer | undefined,
    cachedReconnectAttempts = 0,
    deferredChanges: Map<string, LiveDocumentChange> = new Map(),
    deferredOperations: Map<string, PendingWrite> = new Map();
  function deferPendingServerEcho(
    change: LiveDocumentChange,
    snapshotInfo: LiveSnapshotInfo,
  ): boolean {
    if (!snapshotInfo.hasPendingWrites || !inFlightWrites.has(change.path))
      return false;
    if (
      change.type === "removed" &&
      // 断言：上面已确认该路径有在途写入。
      inFlightWrites.get(change.path)!.verb !== "delete"
    ) {
      deferredChanges.delete(change.path);
      return false;
    }
    deferredChanges.set(change.path, change);
    // 断言：同上，在途写入存在。
    deferredOperations.set(change.path, inFlightWrites.get(change.path)!.op);
    let entry = pathStates.get(change.path),
      inflight: PendingWrite | undefined = entry?.inflight;
    entry !== undefined &&
      entry.createBase !== undefined &&
      change.type !== "removed" &&
      inflight !== undefined &&
      inflight.patch !== DELETE_DOCUMENT &&
      inflight.replace &&
      !structurallyEqual(change.data ?? {}, inflight.patch) &&
      (entry.createTheirs = change.data ?? {});
    return true;
  }
  function releaseDeferredEcho(path: string, completedOperation: PendingWrite) {
    let entry: LiveDocumentChange | undefined = deferredChanges.get(path),
      deferredOperation: PendingWrite | undefined = deferredOperations.get(path);
    deferredChanges.delete(path);
    deferredOperations.delete(path);
    entry !== undefined &&
      ((deferredOperation !== undefined && !equalPendingOperations(deferredOperation, completedOperation)) ||
        (pendingServerChanges.push(entry), applyServerChanges()));
  }
  function equalPendingOperations(
    left: PendingWrite,
    right: PendingWrite,
  ): boolean {
    return left === right
      ? true
      : left.patch === DELETE_DOCUMENT ||
          right.patch === DELETE_DOCUMENT
        ? left.patch === right.patch
        : left.replace === right.replace &&
          structurallyEqual(left.patch, right.patch);
  }
  function handleCollectionSnapshot(
    collectionPath: string,
    changes: LiveDocumentChange[],
    snapshotInfo: LiveSnapshotInfo,
  ) {
    if (disposed || liveSyncError !== undefined) return;
    reconnecting && collectionSubscriptions.length > 0 && !snapshotInfo.fromCache
      ? ((reconnecting = false),
        (resubscribeAttempts = 0),
        resubscribeTimer !== undefined &&
          (timers.clearTimeout(resubscribeTimer), (resubscribeTimer = undefined)),
        (resumeWritesAfterReconnect = true),
        loadState === "cached" && cachedReconnectAvailable && scheduleCachedReconnect())
      : reconnecting &&
        collectionSubscriptions.length > 0 &&
        resubscribeTimer !== undefined &&
        !reconnectTimeoutExtended &&
        ((reconnectTimeoutExtended = true),
        scheduleReconnectTimeout(LIVE_EXTENDED_LOAD_TIMEOUT_MS));
    let applicableChanges: LiveDocumentChange[] = (
      snapshotInfo.fromCache
        ? changes.map(
            (change) => ({
              ...change,
              cached: true,
            }),
          )
        : changes
    ).filter(
      (change) => !deferPendingServerEcho(change, snapshotInfo),
    );
    for (let change of changes)
      (!snapshotInfo.hasPendingWrites || !inFlightWrites.has(change.path)) &&
        deferredChanges.delete(change.path);
    for (let change of applicableChanges) pendingServerChanges.push(change);
    snapshotInfo.fromCache ? (hasCachedSnapshot = true) : loadedCollections.add(collectionPath);
    if (snapshotInfo.fromCache) cachedCollections.add(collectionPath);
    else if (cachedCollections.delete(collectionPath)) {
      let deliveredAt: number = timers.now();
      for (let [path, pathState] of pathStates)
        dirname(path) === collectionPath &&
          (pathState.deliveredAt = deliveredAt);
    }
    seenCollections.add(collectionPath);
    snapshotInfo.hasPendingWrites ? collectionsWithPendingWrites.add(collectionPath) : collectionsWithPendingWrites.delete(collectionPath);
    applicableChanges.some((change) => change.type !== "removed") &&
      (hasReceivedDocument = true);
    !hasMetadataSnapshot &&
      applicableChanges.some(
        (change) =>
          change.type !== "removed" && change.path === metaPath,
      ) &&
      ((hasMetadataSnapshot = true), scheduleReconnectRecovery());
    (loadState === "loading" || loadState === "failed") &&
      scheduleInitialLoadTimeout();
    let refreshedPaths: Set<string> | undefined = refreshPathsByCollection?.get(collectionPath);
    if (refreshedPaths !== undefined) {
      for (let change of changes)
        change.type === "removed"
          ? refreshedPaths.delete(change.path)
          : refreshedPaths.add(change.path);
      snapshotInfo.fromCache || reconcileRemovedDocuments(collectionPath, refreshedPaths);
    }
    lastSnapshotAt = timers.now();
    serverFlushScheduled || ((serverFlushScheduled = true), queueMicrotask(applyServerChanges));
  }
  function resolveNestedServerPatch(
    previousServerDocument: DocumentValue,
    nextServerDocument: DocumentValue,
    patch: DocumentValue,
    queuedOperations: PatchOperation[] = [],
  ): DocumentValue | undefined {
    let resolvedPatch: DocumentValue | undefined,
      remainingFieldCount = 0;
    for (let key of Object.keys(patch)) {
      let patchValue: unknown = patch[key],
        previousValue: unknown = previousServerDocument[key],
        nextValue: unknown = nextServerDocument[key];
      if (
        isPlainRecord(patchValue) &&
        isPlainRecord(previousValue) &&
        !isPlainRecord(nextValue)
      ) {
        if (pendingWritesObjectField(queuedOperations, key)) {
          remainingFieldCount += 1;
          continue;
        }
        resolvedPatch ??= {
          ...patch,
        };
        delete resolvedPatch[key];
        continue;
      }
      if (
        isPlainRecord(patchValue) &&
        isPlainRecord(previousValue) &&
        isPlainRecord(nextValue)
      ) {
        let nestedPatch: DocumentValue | undefined = resolveNestedServerPatch(
          previousValue,
          nextValue,
          patchValue,
          pendingFieldPatches(queuedOperations, key),
        );
        nestedPatch !== patchValue &&
          ((resolvedPatch ??= {
            ...patch,
          }),
          nestedPatch === undefined
            ? delete resolvedPatch[key]
            : (resolvedPatch[key] = nestedPatch));
        nestedPatch !== undefined && (remainingFieldCount += 1);
        continue;
      }
      remainingFieldCount += 1;
    }
    return resolvedPatch === undefined ? patch : remainingFieldCount > 0 ? resolvedPatch : undefined;
  }
  function pendingWritesObjectField(
    operations: PatchOperation[],
    key: string,
  ): boolean {
    let lastWriteReplacesObject = false;
    for (let operation of operations)
      (operation.replace || Object.hasOwn(operation.patch, key)) &&
        (lastWriteReplacesObject = !isPlainRecord(operation.patch[key]));
    return lastWriteReplacesObject;
  }
  function pendingFieldPatches(operations: PatchOperation[], key: string): PatchOperation[] {
    let fieldOperations: PatchOperation[] = [];
    for (let operation of operations) {
      let fieldPatch: unknown = operation.patch[key];
      isPlainRecord(fieldPatch)
        ? fieldOperations.push({
            patch: fieldPatch,
            replace: operation.replace,
          })
        : (operation.replace || Object.hasOwn(operation.patch, key)) &&
          fieldOperations.push({
            patch: {},
            replace: true,
          });
    }
    return fieldOperations;
  }
  function containsServerPatch(serverDocument: DocumentValue, patch: DocumentValue): boolean {
    for (let key of Object.keys(patch)) {
      let patchValue: unknown = patch[key],
        serverValue: unknown = serverDocument[key];
      if (patchValue === null) {
        if (serverValue != null) return false;
      } else if (
        isPlainRecord(patchValue) &&
        isPlainRecord(serverValue)
      ) {
        if (!containsServerPatch(serverValue, patchValue)) return false;
      } else if (!structurallyEqual(patchValue, serverValue))
        return false;
    }
    return true;
  }
  function applyServerChanges(): void {
    serverFlushScheduled = false;
    let changes: LiveDocumentChange[] = pendingServerChanges;
    pendingServerChanges = [];
    if (disposed || liveSyncError !== undefined) return;
    let changedPaths = new Set<string>(),
      now: number = timers.now(),
      discardedLocalEdits = false;
    for (let change of changes) {
      let pathState: LivePathState = ensurePathState(change.path);
      (!change.cached || change.type === "removed") &&
        (pathState.deliveredAt = now);
      if (change.type === "removed") {
        let previouslyExisted: boolean = pathState.exists;
        pathState.server = undefined;
        pathState.removedSeen = true;
        pathState.createBase =
          pathState.createTheirs =
          pathState.heldBase =
            undefined;
        let lastLocalDeleteIndex: number = pathState.acked.findIndex(
          (write) =>
            write.del && now - write.at < LIVE_WRITE_ACK_TIMEOUT_MS,
        );
        if (recreatedPaths.delete(change.path) && lastLocalDeleteIndex < 0)
          for (
            let index = 0;
            index < pathState.acked.length;
            index++
          )
            pathState.acked[index].del && (lastLocalDeleteIndex = index);
        let wasLocalDeletion =
          lastLocalDeleteIndex >= 0 || pathState.inflight?.patch === DELETE_DOCUMENT;
        pathState.acked = lastLocalDeleteIndex < 0 ? [] : pathState.acked.slice(lastLocalDeleteIndex + 1);
        pathState.exists =
          pathState.acked.length > 0 &&
          !pathState.acked[pathState.acked.length - 1].del;
        !(
          wasLocalDeletion &&
          (pathState.exists ||
            (pathState.inflight !== undefined &&
              pathState.inflight.patch !== DELETE_DOCUMENT &&
              pathState.inflight.replace))
        ) &&
          discardInvalidPending(
            change.path,
            pathState,
            previouslyExisted &&
              !wasLocalDeletion &&
              pathState.reAdd !== true &&
              change.path !== metaPath,
          ) &&
          ((discardedLocalEdits = true), (pathState.goneNoticed = true));
      } else {
        let previousServerDocument: DocumentValue | undefined = pathState.server;
        pathState.server = change.data ?? {};
        pathState.exists = true;
        change.cached || (pathState.reAdd = undefined);
        pathState.removedSeen = false;
        pathState.goneNoticed = undefined;
        let nextServerDocument: DocumentValue = pathState.server,
          inflight: PendingWrite | undefined = pathState.inflight,
          matchesInflightWrite = false;
        inflight !== undefined &&
          inflight.patch !== DELETE_DOCUMENT &&
          pathState.inflightEchoed !== true &&
          ((pathState.inflightEchoed = inflight.replace
            ? structurallyEqual(nextServerDocument, inflight.patch)
            // 断言：上面的 && 链已排除删除标记，在途补丁是文档记录。
            : containsServerPatch(nextServerDocument, inflight.patch as DocumentValue)),
          (matchesInflightWrite = pathState.inflightEchoed === true));
        if (pathState.createBase !== undefined)
          if (pathState.inflightEchoed === true)
            pathState.createTheirs === undefined &&
              (pathState.createBase = undefined);
          else if (
            inflight !== undefined ||
            pathState.pending === undefined ||
            pathState.pending.patch === DELETE_DOCUMENT ||
            !pathState.pending.replace
          )
            inflight !== undefined
              ? (pathState.createTheirs = nextServerDocument)
              : (pathState.createBase = undefined);
          else {
            let rebasedPatch: DocumentValue | null = rebaseReplacementPatch(
              pathState.createBase,
              // 断言：进入该分支前已排除删除标记。
              pathState.pending.patch as DocumentValue,
              nextServerDocument,
            );
            pathState.createBase = undefined;
            rebasedPatch === null
              ? withdrawPendingWrite(change.path, pathState)
              : (pathState.pending = {
                  patch: rebasedPatch,
                  replace: false,
                });
          }
        let echoedWrites: AcknowledgedWrite[] = [],
          inflightAsAcknowledged: AcknowledgedWrite | undefined =
            inflight !== undefined &&
            inflight.patch !== DELETE_DOCUMENT
              ? {
                  // 断言：上面的 && 链已排除删除标记，在途补丁是文档记录。
                  patch: inflight.patch as DocumentValue,
                  replace: inflight.replace,
                  del: false,
                  at: 0,
                  sent: 0,
                  since: 0,
                }
              : undefined;
        if (pathState.inflightEchoed === true) {
          echoedWrites =
            inflightAsAcknowledged !== undefined
              ? [...pathState.acked, inflightAsAcknowledged]
              : pathState.acked;
          pathState.acked = [];
        } else {
          let lastMatchingWriteIndex = -1;
          pathState.acked.forEach(
            (write, index) => {
              !write.del &&
                (write.replace
                  ? structurallyEqual(nextServerDocument, write.patch)
                  : containsServerPatch(nextServerDocument, write.patch)) &&
                (lastMatchingWriteIndex = index);
            },
          );
          lastMatchingWriteIndex >= 0 &&
            ((echoedWrites = pathState.acked.slice(0, lastMatchingWriteIndex + 1)),
            (pathState.acked = pathState.acked.slice(lastMatchingWriteIndex + 1)));
        }
        if (
          previousServerDocument !== undefined &&
          pathState.pending !== undefined &&
          pathState.pending.patch !== DELETE_DOCUMENT &&
          !pathState.pending.replace
        ) {
          let applicableWrites: AcknowledgedWrite[] = echoedWrites.filter(
              (write) =>
                !write.del && (write !== inflightAsAcknowledged || matchesInflightWrite),
            ),
            resolvedPatch: DocumentValue | undefined = resolveNestedServerPatch(
              previousServerDocument,
              nextServerDocument,
              // 断言：上面的条件已排除删除标记。
              pathState.pending.patch as DocumentValue,
              applicableWrites,
            );
          resolvedPatch !== pathState.pending.patch &&
            ((discardedLocalEdits = true),
            resolvedPatch === undefined
              ? withdrawPendingWrite(change.path, pathState)
              : (pathState.pending = {
                  patch: resolvedPatch,
                  replace: false,
                }));
        }
        let held: boolean = pathState.held;
        pathState.held =
          isLoaded() &&
          liveOptions.holdRemote?.(change.path, pathState.server) === true;
        pathState.held &&
          (!held || pathState.heldBase === undefined) &&
          (pathState.heldBase =
            previousServerDocument ?? effectiveDocuments.get(change.path) ?? null);
        if (pathState.held)
          for (let write of echoedWrites)
            advanceHeldBase(pathState, write);
        else pathState.heldBase = undefined;
      }
      changedPaths.add(change.path);
    }
    recreatedPaths.clear();
    discardedLocalEdits &&
      isLoaded() &&
      liveOptions.onNotice?.(
        "An item you were editing was deleted by someone else.",
      );
    for (let change of changes) {
      if (change.type !== "removed") continue;
      let entry = pathStates.get(change.path);
      entry &&
        entry.pending === undefined &&
        entry.inflight === undefined &&
        entry.acked.length === 0 &&
        !effectiveDocuments.has(change.path) &&
        pathStates.delete(change.path);
    }
    ackPruningTimer !== undefined &&
      (timers.clearTimeout(ackPruningTimer), (ackPruningTimer = undefined));
    scheduleAckPruning();
    if (loadState !== "live") {
      loadState === "failed" && setLoadState("loading");
      if (
        collections.every(
          (collectionPath) => loadedCollections.has(collectionPath),
        )
      ) {
        enterLiveMode();
        return resumeWritesAfterSnapshot();
      }
      if (loadState !== "cached") return;
    }
    let changedEffectiveDocuments = false;
    for (let path of changedPaths)
      pathStates.get(path)?.held ||
        (updateEffectiveDocument(path) && (changedEffectiveDocuments = true));
    needsDecompose && decomposeChanges();
    changedEffectiveDocuments ? composeDocument(true) : notifySaveState();
    resumeWritesAfterSnapshot();
  }
  function resumeWritesAfterSnapshot() {
    resumeWritesAfterReconnect && ((resumeWritesAfterReconnect = false), scheduleWriteFlush());
  }
  function refreshEffectiveDocuments(): boolean {
    let documentsChanged = false,
      paths = new Set([
        ...pathStates.keys(),
        ...effectiveDocuments.keys(),
      ]);
    for (let path of paths)
      pathStates.get(path)?.held ||
        (updateEffectiveDocument(path) && (documentsChanged = true));
    return documentsChanged;
  }
  function enterCachedMode() {
    initialLoadTimer !== undefined &&
      (timers.clearTimeout(initialLoadTimer), (initialLoadTimer = undefined));
    needsDecompose && decomposeChanges();
    loadState = "cached";
    hasShownContent = true;
    cachedReconnectAvailabilityTimer = timers.setTimeout(() => {
      cachedReconnectAvailabilityTimer = undefined;
      if (!(loadState !== "cached" || disposed)) {
        cachedReconnectAvailable = true;
        for (let listener of [...loadListeners]) listener();
        scheduleCachedReconnect();
      }
    }, LIVE_EXTENDED_LOAD_TIMEOUT_MS - LIVE_INITIAL_LOAD_TIMEOUT_MS);
    refreshEffectiveDocuments();
    composeDocument(true);
    for (let listener of [...loadListeners]) listener();
  }
  function composeCachedSnapshot(): boolean {
    if (
      !hasCachedSnapshot ||
      !hasMetadataSnapshot ||
      !collections.every((collectionPath) => seenCollections.has(collectionPath))
    )
      return false;
    let cachedDocuments: Map<string, DocumentValue> = new Map();
    for (let path of pathStates.keys()) {
      let document: DocumentValue | undefined = effectivePathValue(path);
      document !== undefined &&
        cachedDocuments.set(path, removeNullValues(document));
    }
    try {
      return codec
        .compose(cachedDocuments, undefined)
        .dangling.every(
          (path) =>
            pathStates.get(path)?.removedSeen === true,
        );
    } catch {
      return false;
    }
  }
  function enterLiveMode() {
    initialLoadTimer !== undefined &&
      (timers.clearTimeout(initialLoadTimer), (initialLoadTimer = undefined));
    needsDecompose && decomposeChanges();
    hasShownContent = true;
    cachedReconnectAvailabilityTimer !== undefined &&
      (timers.clearTimeout(cachedReconnectAvailabilityTimer), (cachedReconnectAvailabilityTimer = undefined));
    cachedReconnectTimer !== undefined &&
      (timers.clearTimeout(cachedReconnectTimer), (cachedReconnectTimer = undefined));
    cachedReconnectAttempts = 0;
    firstLiveAt === undefined && (firstLiveAt = timers.now());
    loadState = "live";
    hasMetadataSnapshot || schedulePeriodicRefresh();
    refreshEffectiveDocuments();
    composeDocument(true);
    for (let listener of [...loadListeners]) listener();
  }
  let resubscribeTimer: Timer | undefined,
    resubscribeAttempts = 0;
  function clearReconnectTimer() {
    reconnectTimer !== undefined && timers.clearTimeout(reconnectTimer);
    reconnectTimer = undefined;
  }
  function reconnectDelay(): number {
    let backoffMs =
        LIVE_RECONNECT_BACKOFF_MS[
          Math.min(reconnectAttempts, LIVE_RECONNECT_BACKOFF_MS.length - 1)
        ],
      isPageHidden =
        typeof document !== "undefined" &&
        (document).visibilityState === "hidden";
    return !hasReceivedDocument &&
      !isPageHidden &&
      firstLiveAt !== undefined &&
      timers.now() - firstLiveAt < LIVE_RECENT_RECONNECT_WINDOW_MS
      ? Math.min(backoffMs, LIVE_RECENT_RECONNECT_DELAY_MS)
      : backoffMs;
  }
  function schedulePeriodicRefresh(delayMs: number = reconnectDelay()) {
    clearReconnectTimer();
    !(!shouldKeepRecovering() || disposed || liveSyncError !== undefined) &&
      (hasMetadataSnapshot || (recoveryWaitingForMetadata = true),
      (reconnectTimer = timers.setTimeout(() => {
        reconnectTimer = undefined;
        if (!shouldKeepRecovering() || disposed || liveSyncError !== undefined) return;
        let isPageHidden =
          typeof document !== "undefined" &&
          (document).visibilityState === "hidden";
        loadState === "live" &&
          !reconnecting &&
          !isPageHidden &&
          ((reconnectAttempts += 1),
          hasReceivedDocument && (recoveryAttempts += 1),
          refreshCollectionSnapshots());
        schedulePeriodicRefresh();
      }, delayMs)));
  }
  function scheduleReconnectRecovery() {
    recoveryWaitingForMetadata &&
      ((recoveryWaitingForMetadata = false),
      clearReconnectTimer(),
      (recoveryTimer = timers.setTimeout(() => {
        recoveryTimer = undefined;
        !disposed &&
          liveSyncError === undefined &&
          loadState === "live" &&
          !reconnecting &&
          refreshCollectionSnapshots();
        reconnectAttempts = 0;
        hasUnresolvedDocuments && schedulePeriodicRefresh();
      }, 250)));
  }
  function subscribeCollections() {
    unsubscribeCollections();
    loadedCollections.clear();
    seenCollections.clear();
    collectionsWithPendingWrites.clear();
    let generation: number = subscriptionGeneration;
    collectionSubscriptions = collections.map(
      (collectionPath): (() => void) =>
        database.subscribe(
          collectionPath,
          (changes, snapshotInfo) => {
            generation === subscriptionGeneration &&
              handleCollectionSnapshot(collectionPath, changes, snapshotInfo);
          },
          (error) => {
            // 断言：订阅错误由数据库适配层归一化为 { code, message }。
            generation === subscriptionGeneration && handleStoreError(error as LiveDocumentError);
          },
        ),
    );
    loadState === "loading" && scheduleInitialLoadTimeout();
  }
  function scheduleInitialLoadTimeout() {
    initialLoadTimer !== undefined && timers.clearTimeout(initialLoadTimer);
    initialLoadTimer = timers.setTimeout(
      (): void => {
        initialLoadTimer = undefined;
        if (loadState === "loading") {
          if (composeCachedSnapshot()) return enterCachedMode();
          if (hasCachedSnapshot && !initialLoadExtended) {
            initialLoadExtended = true;
            return scheduleInitialLoadTimeout();
          }
          lastError = {
            code: "timeout",
            get message() { return uiMessage("canvas.liveDocument.initialSnapshotsDidNotArrive"); },
          };
          setLoadState("failed");
        }
      },
      initialLoadExtended
        ? LIVE_EXTENDED_LOAD_TIMEOUT_MS - LIVE_INITIAL_LOAD_TIMEOUT_MS
        : LIVE_INITIAL_LOAD_TIMEOUT_MS,
    );
  }
  function unsubscribeCollections() {
    subscriptionGeneration += 1;
    for (let unsubscribe of collectionSubscriptions) unsubscribe();
    collectionSubscriptions = [];
    resubscribeTimer !== undefined &&
      (timers.clearTimeout(resubscribeTimer), (resubscribeTimer = undefined));
  }
  function handleStoreError(error: LiveDocumentError): void {
    if (!disposed) {
      if (DATABASE_ACCESS_DENIED_CODES.includes(error.code))
        return endLiveSync(error);
      if (loadState !== "failed") {
        lastError = {
          code: error.code,
          message: error.message,
        };
        unsubscribeCollections();
        if (loadState === "loading") {
          initialLoadTimer !== undefined && timers.clearTimeout(initialLoadTimer);
          initialLoadTimer = undefined;
          setLoadState("failed");
          return;
        }
        reconnecting = true;
        resubscribeAttempts += 1;
        resubscribeTimer = timers.setTimeout(
          () => {
            resubscribeTimer = undefined;
            !(disposed || liveSyncError !== undefined || !reconnecting) &&
              restartSubscriptions();
          },
          Math.min(
            LIVE_MAX_WRITE_RETRY_BACKOFF_MS,
            LIVE_WRITE_RETRY_INITIAL_BACKOFF_MS * 2 ** (resubscribeAttempts - 1),
          ),
        );
        notifySaveState();
      }
    }
  }
  function refreshCollectionSnapshots() {
    refreshPathsByCollection = new Map(
      collections.map((collectionPath): [string, Set<string>] => [collectionPath, new Set<string>()]),
    );
    subscribeCollections();
  }
  function restartSubscriptions() {
    refreshPathsByCollection = new Map(
      collections.map((collectionPath): [string, Set<string>] => [collectionPath, new Set<string>()]),
    );
    subscribeCollections();
    reconnectTimeoutExtended = false;
    scheduleReconnectTimeout(LIVE_INITIAL_LOAD_TIMEOUT_MS);
    notifySaveState();
    scheduleWriteFlush();
  }
  function scheduleReconnectTimeout(timeoutMs: number) {
    resubscribeTimer !== undefined && timers.clearTimeout(resubscribeTimer);
    resubscribeTimer = timers.setTimeout(() => {
      resubscribeTimer = undefined;
      !(!reconnecting || disposed || liveSyncError !== undefined) &&
        ((reconnecting = false),
        handleStoreError({
          code: "unavailable",
          get message() { return uiMessage("canvas.liveDocument.reSubscribeStayedSilent"); },
        }));
    }, timeoutMs);
  }
  function reconcileRemovedDocuments(
    collectionPath: string,
    refreshedPaths: Set<string>,
  ) {
    // 断言：刷新路径表由 refreshCollectionSnapshots 在调用前建立。
    refreshPathsByCollection!.delete(collectionPath);
    let now: number = timers.now();
    for (let [path, pathState] of pathStates) {
      if (
        dirname(path) !== collectionPath ||
        pathState.server === undefined ||
        refreshedPaths.has(path)
      )
        continue;
      let lastDeleteIndex = -1;
      for (let index = 0; index < pathState.acked.length; index++)
        pathState.acked[index].del && (lastDeleteIndex = index);
      let willWriteAgain =
          (pathState.inflight !== undefined &&
            pathState.inflight.patch !== DELETE_DOCUMENT) ||
          (pathState.pending !== undefined &&
            pathState.pending.patch !== DELETE_DOCUMENT &&
            pathState.parked === undefined),
        hasRecentReplacement: boolean =
          (lastDeleteIndex >= 0 && willWriteAgain) ||
          pathState.acked.some(
            (write, index) =>
              index > lastDeleteIndex &&
              (write.replace || lastDeleteIndex >= 0) &&
              now - write.at < LIVE_WRITE_ACK_TIMEOUT_MS,
          );
      hasRecentReplacement && lastDeleteIndex >= 0 && recreatedPaths.add(path);
      !(pathState.inflight !== undefined || (hasRecentReplacement && lastDeleteIndex < 0)) &&
        (pendingServerChanges.some(
          (change) =>
            change.type === "removed" && change.path === path,
        ) ||
          pendingServerChanges.push({
            type: "removed",
            path: path,
          }));
    }
    // 断言：同上，刷新路径表在调用前已建立。
    refreshPathsByCollection!.size === 0 && (refreshPathsByCollection = undefined);
  }
  function retryLiveSync() {
    disposed ||
      liveSyncError !== undefined ||
      (loadState === "failed"
        ? ((hasCachedSnapshot = false),
          (initialLoadExtended = false),
          setLoadState("loading"),
          subscribeCollections())
        : reconnecting
          ? restartSubscriptions()
          : loadState === "cached" &&
            cachedReconnectAvailable &&
            ((cachedReconnectAttempts = 0),
            refreshCollectionSnapshots(),
            scheduleCachedReconnect()));
  }
  function scheduleCachedReconnect() {
    cachedReconnectTimer !== undefined && timers.clearTimeout(cachedReconnectTimer);
    let delayMs =
      LIVE_RECONNECT_BACKOFF_MS[
        Math.min(cachedReconnectAttempts, LIVE_RECONNECT_BACKOFF_MS.length - 1)
      ];
    cachedReconnectTimer = timers.setTimeout(() => {
      cachedReconnectTimer = undefined;
      !(loadState !== "cached" || disposed || liveSyncError !== undefined || reconnecting) &&
        ((cachedReconnectAttempts += 1),
        refreshCollectionSnapshots(),
        scheduleCachedReconnect());
    }, delayMs);
  }
  function releaseHeldDocument(path: string) {
    let entry = pathStates.get(path);
    entry === undefined ||
      !entry.held ||
      ((entry.held = false),
      (entry.heldBase = undefined),
      updateEffectiveDocument(path),
      composeDocument(true));
  }
  let onVisibilityChange: () => void = () => {
      if (
        typeof document !== "undefined" &&
        (document).visibilityState === "visible"
      ) {
        reconnectTimer !== undefined && schedulePeriodicRefresh(LIVE_RECONNECT_BACKOFF_MS[0]);
        return;
      }
      flushPendingNow();
    },
    onPageHide: () => void = (): void => flushPendingNow(),
    onBeforeUnload: (event: BeforeUnloadEvent) => void = (event) => {
      (pendingWriteCount() === 0 && inFlightWrites.size === 0) ||
        (event.preventDefault(), (event.returnValue = ""));
    },
    canListenToVisibility =
      typeof document !== "undefined" &&
      typeof (document).addEventListener == "function";
  typeof addEventListener == "function" &&
    (canListenToVisibility &&
      (document).addEventListener("visibilitychange", onVisibilityChange),
    addEventListener("pagehide", onPageHide),
    canWrite && addEventListener("beforeunload", onBeforeUnload));
  let unregisterFlusher: (() => void) | undefined = canWrite
    ? registerLiveDocumentFlusher({
        dirty: () =>
          pendingWriteCount() > 0 || inFlightWrites.size > 0,
        flushNow: flushPendingNow,
      })
    : undefined;
  function removeLifecycleListeners() {
    unregisterFlusher?.();
    typeof removeEventListener == "function" &&
      (canListenToVisibility &&
        (document).removeEventListener(
          "visibilitychange",
          onVisibilityChange,
        ),
      removeEventListener("pagehide", onPageHide),
      removeEventListener("beforeunload", onBeforeUnload));
  }
  subscribeCollections();
  let commentsPathPrefix = CommentsValue + "/";
  function unsavedCommentPaths(): string[] {
    let paths: string[] = [];
    for (let [path, pathState] of pathStates)
      path.startsWith(commentsPathPrefix) &&
        (pathState.pending !== undefined || pathState.inflight !== undefined) &&
        paths.push(path);
    return paths;
  }
  return {
    saveMode: () => "auto",
    state: (): DocumentState => state,
    content: (): unknown => state.content,
    title: (): string => state.title,
    comments: (): DocumentComment[] => state.comments,
    dirty: () => pendingWriteCount() > 0 || inFlightWrites.size > 0,
    readOnly: () => !canWrite || liveSyncError !== undefined,
    saveState: getSaveState,
    commentSync(): CommentSyncState {
      let pendingPaths: string[] = unsavedCommentPaths(),
        rejectedPath: string | undefined = [...parkedWrites.keys()].find(
          (path): boolean => path.startsWith(commentsPathPrefix),
        );
      return rejectedPath !== undefined
        ? {
            status: "error",
            pending: pendingPaths.length,
            message: parkedWrites.get(rejectedPath),
          }
        : pendingPaths.length > 0
          ? {
              status: "publishing",
              pending: pendingPaths.length,
            }
          : {
              status: "idle",
              pending: 0,
            };
    },
    pendingCommentIds() {
      return new Set(
        unsavedCommentPaths().map(
          (path): string => path.slice(commentsPathPrefix.length),
        ),
      );
    },
    retryCommentPublish() {
      retryParkedWrites();
      flushPendingNow();
    },
    setContent(content: unknown) {
      content !== state.content &&
        (changeDocument({
          ...state,
          content: content,
        }),
        recordEdit());
    },
    updateContent(update: (content: unknown) => unknown, updateOptions?: { auto?: boolean }) {
      let content: unknown = update(state.content);
      content !== state.content &&
        (changeDocument({
          ...state,
          content: content,
        }),
        updateOptions?.auto !== true && recordEdit());
    },
    setTitle(newTitle: string) {
      let title: string = normalizeNewDocumentTitle(newTitle);
      title.length === 0 ||
        title === state.title ||
        (changeDocument({
          ...state,
          title: title,
        }),
        recordEdit());
    },
    addComment(commentDraft: DocumentCommentDraft): DocumentComment | undefined {
      if (state.comments.length >= maxDocumentComments) return;
      let comment: DocumentComment | undefined = parseDocumentComments([
        {
          ...commentDraft,
          id: crypto.randomUUID().slice(0, 8),
          at: Date.now(),
        },
      ])[0];
      if (comment) {
        changeDocument({
          ...state,
          comments: [...state.comments, comment].sort(
            (left, right) =>
              left.at - right.at,
          ),
        });
        return comment;
      }
    },
    removeComment(commentId: string) {
      state.comments.some(
        (comment) => comment.id === commentId,
      ) &&
        changeDocument({
          ...state,
          comments: state.comments.filter(
            (comment) => comment.id !== commentId,
          ),
        });
    },
    documentBytes() {
      return effective.totalBytes();
    },
    async save(): Promise<void> {
      (loadState === "failed" ||
        reconnecting ||
        (loadState === "cached" && cachedReconnectAvailable)) &&
        retryLiveSync();
      retryParkedWrites();
      flushPendingNow();
    },
    stashOffer: () => {},
    restoreStash: () => {},
    discardStash: () => {},
    restoreCount: () => 0,
    subscribe(listener: ContentListener): () => boolean {
      contentListeners.add(listener);
      return (): boolean => contentListeners.delete(listener);
    },
    subscribeSave(listener: (state: LiveSaveState) => void) {
      return saveReporter.subscribe(listener);
    },
    subscribeStuck(listener: (reason: StuckReason) => void): () => boolean {
      stuckListeners.add(listener);
      return (): boolean => stuckListeners.delete(listener);
    },
    loadState: (): LiveLoadState => loadState,
    shown: (): boolean => isLoaded(),
    cachedSettled: (): boolean => cachedReconnectAvailable,
    subscribeLoad(listener: () => void): () => boolean {
      loadListeners.add(listener);
      return (): boolean => loadListeners.delete(listener);
    },
    flushNow: flushPendingNow,
    retryLoad: retryLiveSync,
    storeUntouched: () =>
      loadState === "live" &&
      !hasReceivedDocument &&
      !hasSyncedWrite &&
      inFlightWrites.size === 0 &&
      pendingWriteCount() === 0,
    releaseHold: releaseHeldDocument,
    syncDetail: (): SyncDetail => ({
      pending: pendingWriteCount(),
      inflight: inFlightWrites.keys().next().value ?? null,
      flights: inFlightWrites.size,
      ...(lastSyncedAt !== undefined
        ? {
            lastSyncedAt: lastSyncedAt,
          }
        : {}),
      ...(lastError !== undefined
        ? {
            lastError: lastError,
          }
        : {}),
    }),
    dispose() {
      disposed = true;
      unsubscribeCollections();
      clearTimers();
      removeLifecycleListeners();
    },
  };
}
export {
  createLiveDocument,
  createLiveDocumentTimers,
  formatSyncTime,
  LIVE_CONFLICT_RETRY_MS,
  LIVE_ERROR_SURFACE_DELAY_MS,
  LIVE_EXTENDED_LOAD_TIMEOUT_MS,
  LIVE_FRAME_FALLBACK_DELAY_MS,
  LIVE_INITIAL_LOAD_TIMEOUT_MS,
  LIVE_MAX_ACKNOWLEDGED_WRITES,
  LIVE_MAX_INFLIGHT_WRITES,
  LIVE_MAX_PATCH_PROPERTY_COUNT,
  LIVE_MAX_RECOVERY_RETRIES,
  LIVE_MAX_WRITE_RETRY_BACKOFF_MS,
  LIVE_RECENT_RECONNECT_DELAY_MS,
  LIVE_RECENT_RECONNECT_WINDOW_MS,
  LIVE_RECONNECT_BACKOFF_MS,
  LIVE_RETRY_INITIAL_BACKOFF_MS,
  LIVE_RETRY_MAX_BACKOFF_MS,
  LIVE_STUCK_WRITE_TIMEOUT_MS,
  LIVE_SYNC_EXPLANATION,
  LIVE_WRITE_ACK_TIMEOUT_MS,
  LIVE_WRITE_DEBOUNCE_MS,
  LIVE_WRITE_MAX_WAIT_MS,
  LIVE_WRITE_RETRY_INITIAL_BACKOFF_MS,
  liveDocumentFlushers,
  pluralizeSyncCount,
  registerLiveDocumentFlusher,
};
