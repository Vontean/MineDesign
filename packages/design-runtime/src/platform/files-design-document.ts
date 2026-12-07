import { createBoardClashes } from "./board-clash";
import type { BoardClashes } from "./board-clash";
import type { Artboard, BoardMerge, CanvasAnnotation, CanvasMetadata, CanvasPage } from "../contracts/canvas";
import type { IndexFileState } from "../contracts/storage";
import { createDesignStashOffer } from "./design-stash-offer";
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { DataRecord } from "../contracts/storage";
import type { DesignFilesListing, DesignFilesPort, PortBytes, PortFileEntry, PortFileMap, PortListedFile, PortVersion, PortReadText, PublishOptions, PublishResult, RemoteChangeSet, RemoteFileChange } from "./design-files-port";
/** Restored application module; prepare first, initialize in original order. */
import { refreshDesignSystemFileOverlay } from "../design-system/file-overlay";
import { setDesignSystems } from "../design-system/store";
import { retryAccessFailure } from "./access-retry";
import { classifyBootstrapFailure, getBootstrapRetryDelay, getRestartDelay, readBootFiles } from "./boot-reader";
import { normalizeDocumentTitle, normalizeNewDocumentTitle } from "./database-document-store";
import { buildDesignDocumentFromIndex, buildSelectedBoardsDocument, createEmptyDesignIndex, FILES_INDEX_MERGE_POLICY, INDEX_DESIGN_SYSTEM_TOKENS_KEY, INDEX_LEFT_OUT_KEY, INDEX_SOURCE_KEY, mergeDesignPages, normalizeDesignIndex, orderedDesignMapKeys, parseIndexDeletionSets, updateDesignIndexFromDocument } from "./design-index";
import { updateDesignSourceFile } from "./design-source";
import { recordEdit } from "./edit-count";
import { artboardStorePath, canvasMetadataFile, getMimeTypeForPath, hashFileMap, isArtboardFile, isDesignSystemFile, isNarrowedFileContext, isSafeProjectPath, isSupportedProjectAsset, parseCanvasMetadata, PlatformFileContentFilesValue as MAX_LISTED_PROJECT_FILES, defaultDocumentFileBytes as MAX_DESIGN_FILE_BYTES, PlatformFileContentWebpAvifPattern as BINARY_IMAGE_PATTERN } from "./file-content";
import { PlatformFilesHotReloadItems as FILE_READ_RETRY_DELAYS_MS } from "./files-hot-reload";
import { createFilesPublisher } from "./files-publisher";
import { cloneIndexValue, replaceIndexObjectProperties } from "./index-merge";
import { createIndexFileState, stringifyCanonicalIndex } from "./index-state";
import { fromProjectContentPath, isReservedProjectPath, projectMetadataPaths, projectPathPrefix, toProjectContentPath } from "./project-paths";
import { applyCrashStashEdits, describeStuckSave, describeUnsendableEdits } from "./save-notices";
import { CreatedOnFilesValue, getStorageMigrationMarker, migrationTimestampMarker } from "./storage-migration";
import { CANVAS_READ_ERROR_REASON } from "./write-access";

type DesignFileTextMap = Record<string, string>;
type ContentListener = (change?: { remote: true }) => void;

interface FilesDocumentTimers {
  setTimeout(run: () => void, delayMs?: number): ReturnType<typeof setTimeout>;
  clearTimeout(timer: ReturnType<typeof setTimeout>): void;
  now(): number;
}

interface DesignDocumentState {
  title: string;
  content: { files: DesignFileTextMap };
  comments: unknown[];
}

interface UnsendableEdit {
  path: string;
  cause?: string;
}
interface StuckSave {
  code: string;
  stashed?: boolean;
  file?: string;
  why?: string;
  [key: string]: unknown;
}
interface DocumentSyncState {
  dirty: number;
  inFlight: boolean;
  stuck?: StuckSave;
  lastError?: string;
  backoffUntil?: number;
  unsendable?: UnsendableEdit[];
  unsendableStashed?: boolean;
}
interface SaveState {
  status: "loading" | "error" | "saving" | "ready" | "readonly";
  message?: string;
  leftOut?: { id: string; cause?: string }[];
  atBoot?: boolean;
}
type LoadState = "loading" | "live" | "failed";

interface IndexPage {
  id: string;
  name?: string;
}
interface DesignIndexData {
  v: number;
  title: string;
  boards: Record<string, unknown>;
  order: string[];
  notes: Record<string, unknown>;
  pages?: IndexPage[];
  launch?: Record<string, unknown>;
  designSystems?: unknown[];
  attachments?: Record<string, unknown>;
  cover?: unknown;
  migrated?: unknown;
  [key: string]: unknown;
}
interface IndexDeletionSets {
  boards: Set<string>;
  notes: Set<string>;
  pages: Set<string>;
}
interface ParsedManifest {
  manifest: CanvasMetadata;
  keepBoards: Set<string>;
  keepNotes: Set<string>;
  keepPages: Set<string>;
}
interface BootReadIndex {
  text: string;
  sha256: string | null;
}
interface BootReadResult {
  listing: DesignFilesListing;
  index?: BootReadIndex;
  files: Map<string, PortReadText>;
  narrowed?: boolean;
}
interface CrashStashEdit {
  path: string;
  base: string | null;
  text: string | null;
}
interface CrashStashState {
  at: number;
  edits: CrashStashEdit[];
  [key: string]: unknown;
}
interface DesignDocumentDebug {
  saveStart(files: string[], bytes: number): unknown;
  saveEnd(id: unknown, result: unknown): void;
  event(name: string, payload?: unknown): void;
}
interface DocumentSaveStash {
  clearOffered(): Promise<unknown>;
  clearArtifact(): Promise<unknown>;
}
interface FilesDesignDocumentOptions {
  port: DesignFilesPort;
  timers?: FilesDocumentTimers;
  canWrite?: boolean;
  defaultTitle?: unknown;
  readOnlyReason?: string;
  holdRemote?(relativePath: string): boolean;
  sameBoardRule?: "first" | "last";
  boardMerge: BoardMerge;
  onNotice?(message?: string): void;
  onBoardClash?: unknown;
  onSaveDropped?: unknown;
  onStashOffer?(offer: unknown): void;
  saveStash?: DocumentSaveStash;
  paced?: unknown;
  debug?: DesignDocumentDebug;
}
interface FilesPublisher {
  markDirty(absolutePath: string, encode: () => PortFileEntry | null, baseSha: string | null): void;
  commit(): void;
  unsendable(): Map<string, unknown>;
  withdraw(absolutePath: string): void;
  conflicted?(): Map<string, unknown>;
  flushNow(): void;
  dispose(): void;
  settle(): Promise<void>;
  retryNow(): unknown;
  stashRestored(): void;
  state(): DocumentSyncState;
}
interface SyncDetail {
  pending: number;
  inflight: string | null;
  flights: number;
  lastSyncedAt?: number;
  lastError?: { code: string; message: string };
}
interface HealthSyncDetail {
  lastError?: { code: string };
}
interface DocumentHealthSource {
  loadState(): LoadState;
  cachedSettled(): boolean;
  subscribeLoad(listener: () => void): () => void;
  saveState(): SaveState;
  subscribeSave(listener: (state: SaveState) => void): () => void;
  syncDetail(): HealthSyncDetail;
  dirty(): boolean;
}
interface DebugFileDetail {
  path: string;
  sha: string | null;
  liveSha?: string | null;
  size?: number;
  state: string;
}
interface DebugQueueState {
  dirty: string[];
  inFlight: boolean;
  lastError?: string;
  conflicted: string[];
  note: string;
}
interface DebugState {
  files: DebugFileDetail[];
  queue: DebugQueueState;
}
interface BoardClashOffer {
  p: string;
  treePath: string;
  theirsSha: string;
  theirs: string | undefined;
}
interface BoardEdit {
  p: string;
  text: string;
}
interface FilesDesignDocument {
  saveMode(): string;
  state(): DesignDocumentState;
  content(): { files: DesignFileTextMap };
  title(): string;
  comments(): unknown[];
  dirty(): boolean;
  readOnly(): boolean;
  saveState(): SaveState;
  commentSync(): { status: "idle"; pending: number };
  pendingCommentIds(): Set<unknown>;
  retryCommentPublish(): void;
  setContent(content: { files: DesignFileTextMap }): void;
  updateContent(update: (content: { files: DesignFileTextMap }) => { files: DesignFileTextMap }, updateOptions?: { auto?: boolean }): void;
  setTitle(newTitle: string): void;
  addComment(): void;
  removeComment(): void;
  documentBytes(): number;
  save(): Promise<void>;
  stashOffer(): { at: number } | undefined;
  restoreStash(): void;
  discardStash(): void;
  restoreCount(): number;
  subscribe(listener: ContentListener): () => void;
  subscribeSave(listener: (state: SaveState) => void): () => void;
  debugState(): DebugState;
  reconciles(): unknown[];
  editorSaw(manifest: CanvasMetadata): void;
  retrySave(): unknown;
  maxFileBytes: number;
  loadState(): LoadState;
  shown(): boolean;
  cachedSettled(): boolean;
  subscribeLoad(listener: () => void): () => void;
  healthSource(): DocumentHealthSource;
  flushNow(): void;
  retryLoad(isManualRetry?: boolean): void;
  storeUntouched(): boolean;
  releaseHold(focusedPath?: string): void;
  theirsOnItsWay(relativePath: string): boolean;
  syncDetail(): SyncDetail;
  dispose(): void;
  ready: Promise<void>;
  applyRemote(update: RemoteChangeSet): Promise<void>;
  heldShas(): Map<string, string | null | undefined>;
  settle(): Promise<void>;
  queue: FilesPublisher;
  index(): DesignIndexData;
  indexSaved(): boolean;
  listedBoards(): { listed: Set<string>; awaited: Artboard[] };
}

const hasUnstashedUnsendableEdits = (saveState: Pick<DocumentSyncState, "unsendable" | "unsendableStashed">): boolean =>
  saveState.unsendable !== undefined && saveState.unsendableStashed !== true;
const filesDocumentTimers: FilesDocumentTimers = {
  setTimeout: (run: () => void, delayMs?: number | undefined) =>
    setTimeout(run, delayMs),
  clearTimeout: (timer?: ReturnType<typeof setTimeout>) => clearTimeout(timer),
  now: () => Date.now(),
};
var DESIGN_FILE_MIME_TYPES: Record<string, string>;
const canSaveDesignFile = (filePath?: string): boolean =>
  getDesignFileContentType(filePath as /* 运行时保证：调用方传入的是文件路径 */ string) !== null;
const describeUnsupportedDesignFile = (filePath?: string) =>
  "\u201C" +
  filePath +
  "\u201D can\u2019t be saved with this canvas. Add it as a PNG, JPEG, WebP or SVG instead.";
const isMissingRequiredDesignFile = (filePath: string): boolean =>
  isReservedProjectPath(
    "design",
    projectPathPrefix + filePath,
  );
const describeReservedDesignFilename = (filePath?: string) =>
  "\u201C" +
  filePath +
  "\u201D won\u2019t be saved under that name. Give the file another name.";
const describeMissingDesignFile = (filePath?: string) =>
  "\u201C" +
  filePath +
  "\u201D is missing from this canvas. Add it again under another name.";
const describeUnsavableDesignFile = (filePath: string) =>
  isMissingRequiredDesignFile(filePath)
    ? describeMissingDesignFile(filePath)
    : describeUnsupportedDesignFile(filePath);
var DESIGN_INDEX_FILE_PATH: string;
const DESIGN_RESTART_MAX_ATTEMPTS = 6;
const DESIGN_RESTART_DELAY_MS = 5e3;
const DESIGN_BOOT_MAX_ATTEMPTS = 6;
const DESIGN_BOOT_MAX_WAIT_MS = 15e3;
const bytesToBase64 = (items: Uint8Array<ArrayBuffer>): string => {
  let text = "";
  for (let index = 0; index < items.length; index += 32768)
    text += String.fromCharCode(...items.subarray(index, index + 32768));
  return btoa(text);
};
const base64ToBytes = (base64: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(
    atob(base64),
    (character: string): number => character.charCodeAt(0),
  );
const FILE_READ_MAX_RETRIES = 3;
const FILE_READ_TIMEOUT_MS = 3e4;
var FILES_ERROR_DATABASE_ALIASES: Record<string, string>;
function getDesignFileContentType(path: string): string | null {
  let extension: string = path
    .slice(path.lastIndexOf(".") + 1)
    .toLowerCase();
  return (
    getMimeTypeForPath(path) ??
    (Object.hasOwn(DESIGN_FILE_MIME_TYPES, extension)
      ? DESIGN_FILE_MIME_TYPES[extension]
      : null)
  );
}
function validateListedDesignFile(file: { path: string; size: number }): string | null {
  let relativePath: string | undefined = fromProjectContentPath(
    file.path,
    "design",
  );
  return relativePath === undefined ||
    relativePath === canvasMetadataFile ||
    !isSafeProjectPath(relativePath) ||
    (!isArtboardFile(relativePath) &&
      !isSupportedProjectAsset(relativePath)) ||
    file.size > MAX_DESIGN_FILE_BYTES
    ? null
    : relativePath;
}
function encodeDesignPortFile(path: string, text: unknown): PortFileEntry {
  let contentType: string = getDesignFileContentType(path) ?? "text/plain";
  if (!BINARY_IMAGE_PATTERN.test(path))
    return {
      content: text as /* 运行时保证：文本文件内容由调用方以字符串传入 */ string,
      contentType: contentType,
    };
  try {
    return {
      content: new Blob([base64ToBytes(text as /* 运行时保证：端口文件内容由调用方以字符串传入 */ string)], {
        type: contentType,
      }),
      contentType: contentType,
    };
  } catch {
    return {
      content: text as /* 运行时保证：文本文件内容由调用方以字符串传入 */ string,
      contentType: "text/plain",
    };
  }
}
function countPortContentBytes(files: Record<string, PortFileEntry | string | Blob | null>): number {
  let bytes: number = 0;
  for (let file of Object.values(files)) {
    let content: string | Blob | null =
      file !== null && typeof file == "object" && !(file instanceof Blob)
        ? file.content
        : file;
    typeof content == "string"
      ? (bytes += content.length)
      : content != null &&
        typeof content.size == "number" &&
        (bytes += content.size);
  }
  return bytes;
}
function describeSamePropertyConflict(
  conflict: string,
  details: unknown[],
  describeField: BoardMerge["describeField"],
): string {
  let properties = [
      ...new Set(details.map((detail) => describeField(detail))),
    ],
    propertySummary =
      properties.slice(0, 3).join(", ") +
      (properties.length > 3
        ? " and " + String(properties.length - 3) + " more"
        : "");
  return (
    "Someone else changed the same thing you just changed on \u201C" +
    conflict.replace(/\.dc\.html$/, "") +
    "\u201D (" +
    propertySummary +
    "). Theirs replaced yours."
  );
}
function createFilesDesignDocument(documentOptions: FilesDesignDocumentOptions): FilesDesignDocument {
  let timers: FilesDocumentTimers = documentOptions.timers ?? filesDocumentTimers,
    canWrite: boolean = (documentOptions.canWrite ?? true) && documentOptions.port.canWrite,
    hasPartialListing: boolean = false,
    notice: (message?: string) => void = (message?: string): void => documentOptions.onNotice?.(message),
    defaultTitle: string =
      normalizeDocumentTitle(documentOptions.defaultTitle) ?? "Design",
    state: DesignDocumentState = {
      title: defaultTitle,
      content: {
        files: {},
      },
      comments: [],
    },
    loadState: LoadState = "loading",
    disposed: boolean = false,
    lastSaveAt: number | undefined,
    lastSaveError: { code: string; message: string } | undefined,
    syncState: DocumentSyncState = {
      dirty: 0,
      inFlight: false,
    },
    liveHashes: Map<string, string | null | undefined> = new Map(),
    publishedHashes: Map<string, string | null | undefined> = new Map(),
    loadedFiles: DesignFileTextMap = {},
    missingBoards: Set<string> = new Set(),
    savedFiles: DesignFileTextMap = {},
    ownChangedHashes: Map<string, string | null> = new Map(),
    undoHistory: unknown[] = [],
    fileDirtyVersions: Map<string, unknown> = new Map(),
    keptNoteIds: Set<string> = new Set(),
    keptPageIds: Set<string> = new Set(),
    knownArtboardFiles: Set<string> = new Set(),
    clashes: BoardClashes = createBoardClashes({
      documentOptions: documentOptions,
      timers: timers,
      liveHashes: liveHashes as /* 冲突流程只读写 string|null，undefined 由文档层处理 */ Map<string, string | null>,
      publishedHashes: publishedHashes as /* 冲突流程只读写 string|null，undefined 由文档层处理 */ Map<string, string | null>,
      fileDirtyVersions: fileDirtyVersions,
      knownArtboardFiles: knownArtboardFiles,
      undoHistory: undoHistory,
      get disposed() { return disposed; },
      get state() { return state; },
      get loadedFiles() { return loadedFiles; },
      get savedFiles() { return savedFiles; },
      get publisher() { return publisher; },
      get indexState() { return indexState; },
      get bootMaxAttempts() { return DESIGN_BOOT_MAX_ATTEMPTS; },
      get bootMaxWaitMs() { return DESIGN_BOOT_MAX_WAIT_MS; },
      get restartDelayMs() { return DESIGN_RESTART_DELAY_MS; },
      notice: notice,
      portVersion: (): PortVersion => trackedPort.version(),
      readFiles: (paths: string[]): Promise<DesignFileTextMap> => readFiles(paths),
      adoptRemoteFiles: (files: DesignFileTextMap): void => adoptRemoteFiles(files),
      replaceDocument: (nextDocument: DesignDocumentState): void => replaceDocument(nextDocument),
      scheduleLocalSave: (): void => scheduleLocalSave(),
      handleRemoteUpdate: (update: RemoteChangeSet): Promise<void> => handleRemoteUpdate(update),
      shouldHoldRemoteFile: (relativePath: string): boolean => shouldHoldRemoteFile(relativePath),
      hasUnsavedFileEdits: (relativePath: string): boolean => hasUnsavedFileEdits(relativePath),
      describeSamePropertyConflict: (conflict: string, details: unknown[]): string =>
        describeSamePropertyConflict(conflict, details, documentOptions.boardMerge.describeField),
    }),
    rememberArtboards: (files: DesignFileTextMap) => void = (files: DesignFileTextMap): void => {
      for (let filePath of Object.keys(files))
        isArtboardFile(filePath) &&
          knownArtboardFiles.add(filePath);
    },
    removedNoteIds: Set<string> = new Set(),
    removedPageIds: Set<string> = new Set(),
    contentListeners: Set<ContentListener> = new Set(),
    saveListeners: Set<(state: SaveState) => void> = new Set(),
    loadListeners: Set<() => void> = new Set(),
    notifyContent: (isRemote?: boolean) => void = (isRemote?: boolean): void => {
      for (let listener of [...contentListeners])
        listener(
          isRemote
            ? {
                remote: true,
              }
            : undefined,
        );
    },
    notifySave: () => void = (): void => {
      let saveState: SaveState = getSaveState();
      for (let listener of [...saveListeners]) listener(saveState);
    },
    trackedPort: DesignFilesPort = Object.create(documentOptions.port, {
      publish: {
        value: async (
          filesToPublish: PortFileMap,
          publishOptions?: PublishOptions,
        ): Promise<PublishResult> => {
          let debugSaveId: unknown = documentOptions.debug?.saveStart(
              Object.keys(filesToPublish),
              countPortContentBytes(filesToPublish),
            ),
            publishResult: PublishResult,
            version: string = documentOptions.port.version().version;
          try {
            publishResult = await documentOptions.port.publish(filesToPublish, publishOptions);
          } catch (error: unknown) {
            throw (
              debugSaveId !== undefined &&
                documentOptions.debug?.saveEnd(debugSaveId, {
                  ok: false,
                  code: "threw",
                  raw:
                    error instanceof Error
                      ? error.message
                      : String(error),
                }),
              error
            );
          }
          let isOwnVersion: boolean =
            publishResult.ok &&
            publishResult.unchanged !== true &&
            publishResult.version !== version &&
            documentOptions.port.version().version === publishResult.version &&
            (publishResult.changed === undefined
              ? publishResult.preconditionsChecked !== true
              : publishResult.changed.length === 0);
          debugSaveId !== undefined &&
            documentOptions.debug?.saveEnd(
              debugSaveId,
              publishResult.ok
                ? {
                    ok: true,
                    version: publishResult.version,
                    ...(isOwnVersion
                      ? {
                          own: isOwnVersion,
                        }
                      : {}),
                  }
                : {
                    ok: false,
                    code: publishResult.code,
                    raw: publishResult,
                  },
            );
          if (publishResult.ok) {
            let computedShas: Record<string, string> =
              publishResult.shas === undefined
                ? await hashFileMap(filesToPublish)
                : {};
            for (let [absolutePath, file] of Object.entries(filesToPublish)) {
              if (file === null) {
                liveHashes.delete(absolutePath);
                publishedHashes.set(absolutePath, null);
                let removedPath: string | undefined = fromProjectContentPath(
                  absolutePath,
                  "design",
                );
                removedPath !== undefined && clashes.forgetOverwrittenEdit(removedPath);
                continue;
              }
              let sha: string =
                publishResult.shas?.[absolutePath] ?? computedShas[absolutePath];
              if (sha === undefined) continue;
              liveHashes.set(absolutePath, sha);
              publishedHashes.set(absolutePath, sha);
              let fileText: string | Blob | PortFileEntry =
                  file !== null &&
                  typeof file == "object" &&
                  !(file instanceof Blob)
                    ? file.content
                    : file,
                relativePath: string | undefined = fromProjectContentPath(
                  absolutePath,
                  "design",
                );
              typeof fileText == "string" &&
                relativePath !== undefined &&
                (isArtboardFile(relativePath) &&
                  savedFiles[relativePath] !== undefined &&
                  savedFiles[relativePath] !== fileText &&
                  documentOptions.sameBoardRule !== "last" &&
                  clashes.rememberOverwrittenEdit({
                    file: relativePath,
                    base: savedFiles[relativePath],
                    mine: fileText,
                    at: timers.now(),
                  }),
                (savedFiles[relativePath] = fileText));
            }
            for (let [absolutePath, file] of Object.entries(filesToPublish))
              ownChangedHashes.set(
                absolutePath,
                file === null ? null : (liveHashes.get(absolutePath) ?? null),
              );
            lastSaveAt = timers.now();
            lastSaveError = undefined;
          }
          return publishResult;
        },
      },
    }),
    indexState: IndexFileState<DesignIndexData> = createIndexFileState<DesignIndexData>({
      path: DESIGN_INDEX_FILE_PATH,
      port: trackedPort,
      schema: FILES_INDEX_MERGE_POLICY,
      empty: (): DesignIndexData => createEmptyDesignIndex(),
    }),
    serializeIndex: () => string = indexState.serialize.bind(indexState);
  indexState.serialize = (): string => (
    indexState.baseSha() === null &&
      getStorageMigrationMarker(indexState.get()) === null &&
      (indexState.get()[CreatedOnFilesValue] = migrationTimestampMarker({
        at: new Date().toISOString(),
      })),
    serializeIndex()
  );
  let mergeIndex: (remoteIndex: DesignIndexData) => DesignIndexData = indexState.mergeFrom.bind(indexState),
    pagesOverlap: boolean = false;
  indexState.mergeFrom = (remoteIndex: DesignIndexData): DesignIndexData => {
    let baseIndex: DesignIndexData = indexState.base(),
      localIndex: DesignIndexData = indexState.get();
    trackMergedDeletions(baseIndex, localIndex, remoteIndex);
    let pageMerge: { pages: IndexPage[]; overlap: boolean } = mergeDesignPages(
      readIndexPages(baseIndex.pages),
      readIndexPages(localIndex.pages),
      readIndexPages(remoteIndex.pages),
    );
    pagesOverlap = pageMerge.overlap;
    let mergedIndex: DesignIndexData = mergeIndex(remoteIndex);
    Array.isArray(mergedIndex.pages)
      ? mergedIndex.pages.splice(0, mergedIndex.pages.length, ...pageMerge.pages)
      : (mergedIndex.pages = pageMerge.pages);
    return mergedIndex;
  };
  let readIndexPages: (pages?: unknown) => IndexPage[] = (pages?: unknown): IndexPage[] =>
      Array.isArray(pages)
        ? pages.filter(
            (page: IndexPage): boolean =>
              typeof page == "object" &&
              page !== null &&
              typeof page.id == "string",
          )
        : [],
    readIndexKeys: (table?: unknown) => string[] = (table?: unknown): string[] =>
      typeof table == "object" && table !== null && !Array.isArray(table)
        ? Object.keys(table)
        : [];
  function trackMergedDeletions(
    baseIndex: DesignIndexData,
    localIndex: DesignIndexData,
    remoteIndex: DesignIndexData,
  ): void {
    let remoteBoardPaths: Set<string> = new Set(readIndexKeys(remoteIndex.boards)),
      remoteNoteIds: Set<string> = new Set(readIndexKeys(remoteIndex.notes)),
      remotePageIds: Set<string> = new Set(
        readIndexPages(remoteIndex.pages).map((page: IndexPage): string => page.id),
      ),
      baseBoardPaths: Set<string> = new Set(readIndexKeys(baseIndex.boards)),
      baseNoteIds: Set<string> = new Set(readIndexKeys(baseIndex.notes)),
      basePageIds: Set<string> = new Set(
        readIndexPages(baseIndex.pages).map((page: IndexPage): string => page.id),
      );
    for (let boardPath of baseBoardPaths)
      !remoteBoardPaths.has(boardPath) &&
        !fileDirtyVersions.has(boardPath) &&
        fileDirtyVersions.set(
          boardPath,
          cloneIndexValue(
            localIndex.boards?.[boardPath] ?? baseIndex.boards[boardPath],
          ),
        );
    for (let noteId of baseNoteIds)
      remoteNoteIds.has(noteId) ||
        (keptNoteIds.add(noteId), removedNoteIds.delete(noteId));
    for (let pageId of basePageIds)
      remotePageIds.has(pageId) ||
        (keptPageIds.add(pageId), removedPageIds.delete(pageId));
    for (let boardPath of remoteBoardPaths)
      baseBoardPaths.has(boardPath) || fileDirtyVersions.delete(boardPath);
    for (let noteId of remoteNoteIds)
      baseNoteIds.has(noteId) || keptNoteIds.delete(noteId);
    for (let pageId of remotePageIds)
      basePageIds.has(pageId) || keptPageIds.delete(pageId);
  }
  let notifyIndexMerge: (conflictKeys: string[]) => void = (conflictKeys: string[]): void => {
      if (documentOptions.sameBoardRule === "last") return;
      let visibleConflicts: string[] = conflictKeys.filter(
        (key: string): boolean =>
          (key !== "pages" || pagesOverlap) &&
          !key.startsWith(CreatedOnFilesValue + "/"),
      );
      visibleConflicts.length > 0 &&
        notice(
          "Someone else changed " +
            describeIndexConflictTarget(visibleConflicts) +
            " at the same moment; their change was kept.",
        );
    },
    publisher: FilesPublisher = createFilesPublisher({
      port: trackedPort,
      index: indexState,
      timers: timers,
      ...(documentOptions.saveStash !== undefined
        ? {
            stash: documentOptions.saveStash,
          }
        : {}),
      ...(documentOptions.paced !== undefined
        ? {
            paced: documentOptions.paced,
          }
        : {}),
      onConflict: (conflict: { path: string; theirsSha: string | null }): void => {
        clashes.handleBoardClash(conflict.path, conflict.theirsSha, "save-refused");
      },
      onIndexMerged: notifyIndexMerge,
      onState(nextSyncState: DocumentSyncState): void {
        syncState = nextSyncState;
        nextSyncState.lastError !== undefined &&
          (lastSaveError = {
            code: "refused",
            message: nextSyncState.lastError,
          });
        nextSyncState.stuck === undefined && (reportedStuckSave = false);
        let isIdle: boolean =
          nextSyncState.dirty === 0 && !nextSyncState.inFlight && nextSyncState.stuck === undefined;
        if (isIdle)
          for (let filePath of reportedUnsendablePaths)
            (nextSyncState.unsendable ?? []).some(
              (edit: UnsendableEdit): boolean => edit.path === filePath,
            ) || reportedUnsendablePaths.delete(filePath);
        ((nextSyncState.stuck !== undefined && !reportedStuckSave) ||
          (hasNewUnsendableEdits(nextSyncState) && (isIdle || nextSyncState.stuck !== undefined))) &&
          scheduleSaveStatusUpdate();
        notifySave();
      },
    }),
    reportedStuckSave: boolean = false,
    reportedUnsendablePaths: Set<string> = new Set(),
    hasNewUnsendableEdits: (saveState: Pick<DocumentSyncState, "unsendable">) => boolean = (saveState: Pick<DocumentSyncState, "unsendable">): boolean =>
      (saveState.unsendable ?? []).some(
        (edit: UnsendableEdit): boolean => !reportedUnsendablePaths.has(edit.path),
      ),
    describeLeftOutEdits: (restSaved?: boolean) => string = (restSaved?: boolean): string =>
      describeUnsendableEdits(syncState.unsendable ?? [], {
        restSaved: restSaved,
        stashed: syncState.unsendableStashed === true,
      }),
    describeSaveFailure: (stuckSave?: StuckSave) => string = (stuckSave?: StuckSave): string =>
      describeStuckSave(stuckSave, timers.now()) +
      (syncState.unsendable !== undefined ? " " + describeLeftOutEdits(false) : ""),
    saveStatusTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleSaveStatusUpdate(): void {
    saveStatusTimer === undefined &&
      (saveStatusTimer = timers.setTimeout((): void => {
        saveStatusTimer = undefined;
        let latestSyncState: DocumentSyncState = syncState;
        if (
          !(
            disposed ||
            (latestSyncState.stuck === undefined &&
              (latestSyncState.dirty > 0 || latestSyncState.inFlight))
          )
        ) {
          if (latestSyncState.stuck !== undefined && !reportedStuckSave)
            notice(describeSaveFailure(latestSyncState.stuck));
          else if (hasNewUnsendableEdits(latestSyncState))
            notice(describeLeftOutEdits(latestSyncState.stuck === undefined));
          else return;
          latestSyncState.stuck !== undefined && (reportedStuckSave = true);
          for (let edit of latestSyncState.unsendable ?? [])
            reportedUnsendablePaths.add(edit.path);
        }
      }, 1e3));
  }
  function describeIndexConflictTarget(conflictKeys: string[]): string {
    let firstKey: string = conflictKeys[0] ?? "",
      boardMatch: RegExpExecArray | null = /^boards\/(.+)\/[^/]+$/.exec(firstKey);
    return boardMatch
      ? "\u201C" + boardMatch[1].replace(/\.dc\.html$/, "") + "\u201D"
      : "the canvas layout";
  }
  function getSaveState(): SaveState {
    return loadState === "loading"
      ? {
          status: "loading",
        }
      : canWrite
        ? syncState.stuck !== undefined
          ? {
              status: "error",
              message: describeSaveFailure(syncState.stuck),
            }
          : syncState.lastError !== undefined && syncState.dirty > 0
            ? {
                status: "error",
                get message() { return uiMessage("canvas.filesDesignDocument.changesAreWaitingToSave"); },
              }
            : syncState.inFlight ||
                syncState.dirty > 0 ||
                localSaveTimer !== undefined
              ? {
                  status: "saving",
                }
              : syncState.unsendable !== undefined
                ? {
                    status: "error",
                    message: describeLeftOutEdits(true),
                    leftOut: syncState.unsendable.map(
                      (edit: UnsendableEdit): { id: string; cause?: string } => ({
                        id: edit.path,
                        cause: edit.cause,
                      }),
                    ),
                  }
                : {
                    status: "ready",
                  }
        : {
            status: "readonly",
            message:
              hasPartialListing && (documentOptions.canWrite ?? true)
                ? CANVAS_READ_ERROR_REASON
                : (documentOptions.readOnlyReason ??
                  "You can view this canvas but not edit it."),
            atBoot: true,
          };
  }
  function readWithRetry<T>(read: () => Promise<T>): Promise<T> {
    return retryAccessFailure(
      read,
      timers,
      undefined,
      FILE_READ_RETRY_DELAYS_MS,
    );
  }
  async function readFile(relativePath: string): Promise<string> {
    let absolutePath: string = toProjectContentPath(relativePath);
    if (BINARY_IMAGE_PATTERN.test(relativePath)) {
      let binaryFile: PortBytes = await readWithRetry(
        (): Promise<PortBytes> => trackedPort.readBytes(absolutePath),
      );
      return bytesToBase64(binaryFile.bytes);
    }
    return (await readWithRetry((): Promise<PortReadText> => trackedPort.readText(absolutePath)))
      .text;
  }
  async function readFiles(pathsToRead: string[]): Promise<DesignFileTextMap> {
    let files: DesignFileTextMap = {},
      nextIndex: number = 0,
      readNextBatch: () => Promise<void> = async (): Promise<void> => {
        for (; nextIndex < pathsToRead.length; ) {
          let filePath: string = pathsToRead[nextIndex++];
          try {
            files[filePath] = await readFile(filePath);
          } catch (error: unknown) {
            console.warn(
              "design (files): could not read " +
                toProjectContentPath(filePath) +
                " \u2014 " +
                (error instanceof Error
                  ? error.message
                  : String(error)),
            );
          }
        }
      };
    await Promise.all(
      Array.from(
        {
          length: Math.min(DESIGN_RESTART_MAX_ATTEMPTS, pathsToRead.length),
        },
        readNextBatch,
      ),
    );
    return files;
  }
  function composeFromFiles(files: DesignFileTextMap): { files: DesignFileTextMap } {
    let normalizedIndex: DesignIndexData = normalizeDesignIndex(
      indexState.get(),
    );
    setDesignSystems(
      refreshDesignSystemFileOverlay(
        normalizedIndex,
        files,
        normalizedIndex[INDEX_DESIGN_SYSTEM_TOKENS_KEY],
      ),
    );
    updateDesignSourceFile(normalizedIndex[INDEX_SOURCE_KEY]);
    missingBoards.clear();
    for (let boardPath of Object.keys(normalizedIndex.boards))
      files[boardPath] === undefined && missingBoards.add(boardPath);
    rememberArtboards(files);
    let { [canvasMetadataFile]: _previousCanvasMetadata, ...contentFiles }: DesignFileTextMap =
        files,
      indexWithLocalBoards: DesignIndexData = normalizedIndex;
    for (let [boardPath, localBoard] of fileDirtyVersions)
      contentFiles[boardPath] === undefined ||
        boardPath in normalizedIndex.boards ||
        localBoard === undefined ||
        (indexWithLocalBoards === normalizedIndex &&
          (indexWithLocalBoards = {
            ...normalizedIndex,
            boards: {
              ...normalizedIndex.boards,
            },
            order: [...normalizedIndex.order],
          }),
        (indexWithLocalBoards.boards[boardPath] = localBoard),
        indexWithLocalBoards.order.push(boardPath));
    lastComposedCanvasMetadata = buildDesignDocumentFromIndex(indexWithLocalBoards, contentFiles);
    return {
      files: {
        ...contentFiles,
        [canvasMetadataFile]: lastComposedCanvasMetadata,
      },
    };
  }
  let lastComposedCanvasMetadata: string,
    loadRetryCount: number = 0,
    loadRetryTimer: ReturnType<typeof setTimeout> | undefined,
    lastLoadFailure: { error: unknown; at: number } | undefined,
    firstLoadFailureAt: number | undefined,
    loadRetryAt: number = 0;
  function scheduleLoadRetry(delayMs: number): void {
    if (!disposed) {
      if (loadRetryTimer !== undefined) {
        if (timers.now() + delayMs >= loadRetryAt) return;
        timers.clearTimeout(loadRetryTimer);
      }
      loadRetryAt = timers.now() + delayMs;
      documentOptions.debug?.event("load-retry", {
        inMs: delayMs,
        attempt: loadRetryCount,
        error: lastSaveError?.message,
      });
      loadRetryTimer = timers.setTimeout((): void => {
        loadRetryTimer = undefined;
        retryFailedLoad();
      }, delayMs);
    }
  }
  const stashOffer = createDesignStashOffer({
    latestFileSha: (path) => latestFileSha(path),
    canRestore: () => canWrite && loadState === "live" && !disposed,
    show: (offer) => documentOptions.onStashOffer?.(offer),
    restore: (stash) => applyStashedContent(stash as /* 运行时保证：stash 条目由崩溃暂存提供并包含 text */ CrashStashState),
    discard: () => {
      documentOptions.saveStash?.clearOffered();
      notifyContent(false);
    },
  });
  async function loadFiles(isManualRetry: boolean = false): Promise<void> {
    let loadStartedAt: number = timers.now();
    try {
      let bootFiles: BootReadResult = await readBootFiles({
        port: trackedPort,
        indexPath: DESIGN_INDEX_FILE_PATH,
        timers: timers,
        wants: (file: PortListedFile): boolean => {
          let relativePath: string | null = validateListedDesignFile(file);
          return (
            relativePath !== null &&
            !BINARY_IMAGE_PATTERN.test(relativePath)
          );
        },
        mayWrite: documentOptions.canWrite ?? true,
        onEvent: (event: { type: string; [key: string]: unknown }): void =>
          documentOptions.debug?.event(event.type, event),
      }).catch(async (bootError: { narrowed?: boolean; [key: string]: unknown }): Promise<BootReadResult> => {
        if (classifyBootstrapFailure(bootError) !== "no_index")
          throw bootError;
        let listing: DesignFilesListing = await trackedPort.list(),
          isPartialListing: boolean =
            bootError.narrowed ??
            isNarrowedFileContext(listing, trackedPort);
        if (isPartialListing && (documentOptions.canWrite ?? true))
          throw Object.assign(
            new Error(
              "this canvas\u2019s file list is still partial, so whether it has an index cannot be told yet",
            ),
            {
              cause: bootError,
              narrowed: true,
            },
          );
        let textFiles: Map<string, PortReadText> = new Map();
        await Promise.all(
          listing
            .filter((file: PortListedFile): boolean => {
              let relativePath: string | null = validateListedDesignFile(file);
              return (
                relativePath !== null &&
                !BINARY_IMAGE_PATTERN.test(relativePath)
              );
            })
            .slice(0, MAX_LISTED_PROJECT_FILES - 1)
            .map(async (file: PortListedFile): Promise<void> => {
              try {
                textFiles.set(
                  file.path,
                  await readWithRetry(
                    (): Promise<PortReadText> => trackedPort.readText(file.path),
                  ),
                );
              } catch {}
            }),
        );
        for (let file of listing) {
          let relativePath: string | null = validateListedDesignFile(file);
          relativePath === null ||
            !isArtboardFile(relativePath) ||
            isDesignSystemFile(relativePath) ||
            textFiles.has(file.path) ||
            relativePath in indexState.get().boards ||
            ((indexState.get().boards[relativePath] = {
              x: 0,
              y: 0,
              w: 1280,
              h: 720,
            }),
            indexState.get().order.push(relativePath));
        }
        return {
          listing: listing,
          index: undefined,
          files: textFiles,
          narrowed: isPartialListing,
        };
      });
      hasPartialListing = bootFiles.narrowed === true;
      canWrite =
        (documentOptions.canWrite ?? true) &&
        documentOptions.port.canWrite &&
        !hasPartialListing;
      for (let file of bootFiles.listing)
        publishedHashes.set(file.path, file.sha256);
      bootFiles.index !== undefined &&
        (indexState.loadText !== undefined
          ? indexState.loadText(bootFiles.index.text, bootFiles.index.sha256)
          : await indexState.load(),
        liveHashes.set(DESIGN_INDEX_FILE_PATH, bootFiles.index.sha256));
      /** 运行时保证：前一行的 filter 已排除 null 的路径。 */
      let supportedFiles: [PortListedFile, string][] = bootFiles.listing
          .map(
            (file: PortListedFile): [PortListedFile, string | null] => [
              file,
              validateListedDesignFile(file),
            ],
          )
          .filter((entry: [PortListedFile, string | null]): boolean => entry[1] !== null)
          .slice(0, MAX_LISTED_PROJECT_FILES - 1) as [PortListedFile, string][],
        files: DesignFileTextMap = {};
      for (let [file, relativePath] of supportedFiles) {
        let entry: PortReadText | undefined = bootFiles.files.get(file.path);
        entry !== undefined &&
          ((files[relativePath] = entry.text),
          liveHashes.set(file.path, entry.sha256));
      }
      let binaryEntries: [PortListedFile, string][] = supportedFiles.filter(
          ([, relativePath]: [PortListedFile, string]): boolean =>
            BINARY_IMAGE_PATTERN.test(relativePath),
        ),
        binaryFiles: DesignFileTextMap = await readFiles(
          binaryEntries.map(([, relativePath]: [PortListedFile, string]): string => relativePath),
        );
      for (let [file, relativePath] of binaryEntries)
        binaryFiles[relativePath] !== undefined &&
          ((files[relativePath] = binaryFiles[relativePath]),
          liveHashes.set(file.path, file.sha256));
      if (disposed) return;
      let content: { files: DesignFileTextMap } = composeFromFiles(files);
      rememberManifestDeletions(
        parseCanvasMetadata(
          content.files[canvasMetadataFile],
          content.files,
        ),
      );
      let omittedFiles: unknown = indexState.get()[INDEX_LEFT_OUT_KEY],
        artboardReferencesFile: (filePath: string) => boolean = (filePath: string): boolean =>
          Object.entries(content.files).some(
            ([boardPath, boardHtml]: [string, string]): boolean =>
              isArtboardFile(boardPath) &&
              boardHtml.includes(filePath.slice(filePath.lastIndexOf("/") + 1)),
          );
      if (canWrite && Array.isArray(omittedFiles))
        for (let filePath of omittedFiles.slice(0, 3))
          typeof filePath == "string" &&
            !reportedUnsupportedPaths.has(filePath) &&
            artboardReferencesFile(filePath) &&
            (reportedUnsupportedPaths.add(filePath),
            documentOptions.onNotice?.(describeUnsavableDesignFile(filePath)));
      loadedFiles = {
        ...content.files,
      };
      savedFiles = {
        ...files,
      };
      let title: string =
        normalizeDocumentTitle(indexState.get().title.trim()) ??
        state.title;
      state = {
        ...state,
        title: title,
        content: content,
      };
      loadState = "live";
      loadRetryCount = 0;
      firstLoadFailureAt = undefined;
      lastLoadFailure = undefined;
      if (documentOptions.saveStash !== undefined && canWrite) {
        let listedPaths: Set<string> = new Set(
          bootFiles.listing.map((file: PortListedFile): string => file.path),
        );
        stashOffer.current = await applyCrashStashEdits(
          documentOptions.saveStash,
          (filePath: string): string | null | undefined =>
            filePath === DESIGN_INDEX_FILE_PATH
              ? indexState.serialize()
              : (bootFiles.files.get(filePath)?.text ??
                (listedPaths.has(filePath) ? undefined : null)),
        );
        let stashedIndex: CrashStashEdit | undefined = stashOffer.current?.edits.find(
            (edit): boolean =>
              edit.path === DESIGN_INDEX_FILE_PATH,
          ) as /* 运行时保证：stash 条目由崩溃暂存提供并包含 text */ CrashStashEdit | undefined,
          indexAlreadyMatches: boolean = false;
        try {
          indexAlreadyMatches =
            stashedIndex !== undefined &&
            stashedIndex.text ===
              serializeDocumentIndex(
                parseCurrentManifest(content.files, true),
                title,
              );
        } catch {}
        if (stashOffer.current !== undefined && stashedIndex !== undefined && indexAlreadyMatches) {
          let remainingEdits: CrashStashEdit[] = stashOffer.current.edits.filter(
            (edit): boolean => edit !== stashedIndex,
          ) as /* 运行时保证：stash 条目由崩溃暂存提供并包含 text */ CrashStashEdit[];
          remainingEdits.length === 0
            ? ((stashOffer.current = undefined), await documentOptions.saveStash.clearOffered())
            : (stashOffer.current = {
                ...stashOffer.current,
                edits: remainingEdits,
              });
        }
      }
    } catch (error: unknown) {
      classifyBootstrapFailure(error) === "access_revoked" &&
        documentOptions.saveStash?.clearArtifact();
      firstLoadFailureAt ??= timers.now();
      let delayMs: number | undefined = getBootstrapRetryDelay(
        error,
        loadRetryCount,
      );
      console.error(
        "design (files): this canvas\u2019s files could not be loaded" +
          (delayMs === undefined ? "" : " (it will be tried again)"),
        error,
      );
      loadState = "failed";
      lastLoadFailure = {
        error: error,
        at: loadStartedAt,
      };
      lastSaveError = {
        code: "timeout",
        message:
          error instanceof Error
            ? error.message
            : String((error as /* 运行时保证：非 Error 的抛出值按记录读取 message */ { message?: unknown })?.message ?? error),
      };
      delayMs !== undefined && (isManualRetry || loadRetryCount++, scheduleLoadRetry(delayMs));
    }
    for (let listener of [...loadListeners]) listener();
    notifyContent(true);
    notifySave();
    stashOffer.current !== undefined && loadState === "live" && stashOffer.offer();
  }
  let localSaveTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleLocalSave(): void {
    localSaveTimer !== undefined ||
      !canWrite ||
      loadState !== "live" ||
      ((localSaveTimer = timers.setTimeout((): void => {
        localSaveTimer = undefined;
        publishLocalChanges();
      }, 0)),
      notifySave());
  }
  let hasNewerPublishedHash: (filePath: string) => boolean = (filePath: string): boolean =>
    publishedHashes.has(filePath) &&
    (publishedHashes.get(filePath) ?? undefined) !== liveHashes.get(filePath) &&
    liveHashes.has(filePath);
  function parseCurrentManifest(
    files: DesignFileTextMap,
    forComparison: boolean = false,
  ): ParsedManifest {
    let metadataText: string = files[canvasMetadataFile],
      parsedManifest: CanvasMetadata = parseCanvasMetadata(metadataText, files),
      deletions: IndexDeletionSets = parseIndexDeletionSets(metadataText) as /* 运行时保证：该函数只 add 经 typeof 校验的字符串 */ IndexDeletionSets,
      currentIndex: DesignIndexData = indexState.get();
    if (metadataText !== lastComposedCanvasMetadata && !forComparison) {
      for (let noteId of deletions.notes)
        keptNoteIds.has(noteId) || removedNoteIds.add(noteId);
      for (let pageId of deletions.pages)
        keptPageIds.has(pageId) || removedPageIds.add(pageId);
    }
    let keepBoards: Set<string> = new Set(missingBoards),
      keepNotes: Set<string> = new Set(),
      keepPages: Set<string> = new Set(),
      foundUnrecordedDeletions: boolean = false;
    for (let boardPath of Object.keys(currentIndex.boards))
      !deletions.boards.has(boardPath) &&
        !locallyDeletedBoards.has(boardPath) &&
        (keepBoards.add(boardPath),
        !missingBoards.has(boardPath) &&
          !isDesignSystemFile(boardPath) &&
          (foundUnrecordedDeletions = true));
    for (let noteId of Object.keys(currentIndex.notes))
      !deletions.notes.has(noteId) &&
        !removedNoteIds.has(noteId) &&
        (keepNotes.add(noteId), (foundUnrecordedDeletions = true));
    for (let page of readIndexPages(currentIndex.pages))
      !deletions.pages.has(page.id) &&
        !removedPageIds.has(page.id) &&
        (keepPages.add(page.id), (foundUnrecordedDeletions = true));
    let deletionSignature: string = [...keepBoards]
      .filter(
        (boardPath: string): boolean =>
          !missingBoards.has(boardPath) &&
          !isDesignSystemFile(boardPath),
      )
      .concat([...keepNotes], [...keepPages])
      .sort().join(`
`);
    forComparison ||
      (foundUnrecordedDeletions && deletionSignature !== previousDeletionSignature && scheduleFileSave(), (previousDeletionSignature = deletionSignature));
    let excludedFromWriteback: string[] = [],
      artboards: Artboard[] = parsedManifest.artboards.filter(
        (artboard: Artboard): boolean =>
          fileDirtyVersions.has(artboard.file)
            ? (deletions.boards.has(artboard.file) &&
                !clashes.hasClash(artboard.file) &&
                !clashes.isHeld(artboard.file) &&
                !clashes.isResolving(artboard.file) &&
                !shouldHoldRemoteFile(artboard.file) &&
                excludedFromWriteback.push(artboard.file),
              false)
            : !(keepBoards.has(artboard.file) && !deletions.boards.has(artboard.file)),
      ),
      annotations: CanvasAnnotation[] | undefined = parsedManifest.annotations?.filter(
        (annotation: CanvasAnnotation): boolean =>
          keptNoteIds.has(annotation.id)
            ? (deletions.notes.has(annotation.id) &&
                excludedFromWriteback.push("note " + annotation.id),
              false)
            : true,
      ),
      pages: CanvasPage[] | undefined = parsedManifest.pages?.filter(
        (page: CanvasPage): boolean =>
          keptPageIds.has(page.id)
            ? (deletions.pages.has(page.id) &&
                excludedFromWriteback.push("page " + page.id),
              false)
            : true,
      );
    excludedFromWriteback.length > 0 &&
      !forComparison &&
      (documentOptions.debug?.event("delete-wins", {
        notWrittenBack: excludedFromWriteback,
      }),
      scheduleFileSave());
    let {
      annotations: _originalAnnotations,
      pages: _originalPages,
      ...restOfManifest
    }: CanvasMetadata = parsedManifest;
    return {
      manifest: {
        ...restOfManifest,
        artboards: artboards,
        ...(annotations !== undefined && annotations.length > 0
          ? {
              annotations: annotations,
            }
          : {}),
        ...(pages !== undefined && pages.length > 0
          ? {
              pages: pages,
            }
          : {}),
      },
      keepBoards: keepBoards,
      keepNotes: keepNotes,
      keepPages: keepPages,
    };
  }
  function serializeDocumentIndex(
    parsed: ParsedManifest,
    title: string,
  ): string {
    let indexCopy: unknown = cloneIndexValue(indexState.get());
    updateDesignIndexFromDocument(
      indexCopy,
      parsed.manifest,
      title,
      parsed.keepBoards,
      parsed.keepNotes,
      parsed.keepPages,
    );
    return stringifyCanonicalIndex(indexCopy);
  }
  let locallyDeletedBoards: Set<string> = new Set();
  function rememberManifestDeletions(manifest: CanvasMetadata): void {
    for (let annotation of manifest.annotations ?? [])
      keptNoteIds.has(annotation.id) || removedNoteIds.add(annotation.id);
    for (let page of manifest.pages ?? [])
      keptPageIds.has(page.id) || removedPageIds.add(page.id);
  }
  let previousDeletionSignature: string = "",
    reportedUnsupportedPaths: Set<string> = new Set(),
    reportedReservedPaths: Set<string> = new Set(),
    fileSaveTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleFileSave(): void {
    fileSaveTimer !== undefined ||
      disposed ||
      (fileSaveTimer = timers.setTimeout((): void => {
        fileSaveTimer = undefined;
        !(disposed || loadState !== "live") &&
          (localSaveTimer !== undefined &&
            (timers.clearTimeout(localSaveTimer),
            (localSaveTimer = undefined),
            publishLocalChanges()),
          adoptRemoteFiles({
            ...state.content.files,
          }));
      }, 0));
  }
  function publishLocalChanges(): void {
    if (disposed || !canWrite) return;
    let files: DesignFileTextMap = state.content.files,
      queuedEdits: boolean = false;
    for (let [relativePath, fileContent] of Object.entries(files)) {
      if (
        relativePath === canvasMetadataFile ||
        loadedFiles[relativePath] === fileContent
      )
        continue;
      if (isMissingRequiredDesignFile(relativePath)) {
        loadedFiles[relativePath] = fileContent;
        reportedReservedPaths.has(relativePath) ||
          (reportedReservedPaths.add(relativePath),
          documentOptions.onNotice?.(describeReservedDesignFilename(relativePath)));
        continue;
      }
      let absolutePath: string = toProjectContentPath(relativePath);
      if (!clashes.isResolving(relativePath)) {
        if (fileDirtyVersions.has(relativePath) && !clashes.hasClash(relativePath)) {
          if (shouldHoldRemoteFile(relativePath)) {
            clashes.hold(relativePath);
            continue;
          }
          clashes.handleBoardClash(absolutePath, null, "remote-while-editing");
          continue;
        }
        if (clashes.hasClash(relativePath)) {
          clashes.remindStalePrompt(relativePath);
          continue;
        }
        if (hasNewerPublishedHash(absolutePath)) {
          if (shouldHoldRemoteFile(relativePath)) {
            clashes.hold(relativePath);
            continue;
          }
          clashes.handleBoardClash(
            absolutePath,
            publishedHashes.get(absolutePath) ?? null,
            "remote-while-editing",
          );
          continue;
        }
        loadedFiles[relativePath] = fileContent;
        missingBoards.delete(relativePath);
        if (!canSaveDesignFile(relativePath)) {
          reportedUnsupportedPaths.has(relativePath) ||
            (reportedUnsupportedPaths.add(relativePath),
            documentOptions.onNotice?.(describeUnsupportedDesignFile(relativePath)));
          continue;
        }
        publisher.markDirty(
          absolutePath,
          (): PortFileEntry =>
            encodeDesignPortFile(
              relativePath,
              state.content.files[relativePath] ?? fileContent,
            ),
          liveHashes.get(absolutePath) ?? null,
        );
        queuedEdits = true;
      }
    }
    for (let relativePath of Object.keys(loadedFiles)) {
      if (relativePath === canvasMetadataFile || relativePath in files)
        continue;
      delete loadedFiles[relativePath];
      let absolutePath: string = toProjectContentPath(relativePath);
      !canSaveDesignFile(relativePath) ||
        isMissingRequiredDesignFile(relativePath) ||
        (publisher.markDirty(
          absolutePath,
          (): null => null,
          liveHashes.get(absolutePath) ?? null,
        ),
        isArtboardFile(relativePath) && locallyDeletedBoards.add(relativePath),
        (queuedEdits = true));
    }
    for (let boardPath of [...locallyDeletedBoards])
      boardPath in files && locallyDeletedBoards.delete(boardPath);
    let parsed: ParsedManifest = parseCurrentManifest(files),
      {
        manifest: manifest,
        keepBoards: keepBoards,
        keepNotes: keepNotes,
        keepPages: keepPages,
      }: ParsedManifest = parsed,
      currentIndexText: string = indexState.serialize(),
      wouldChangeIndex: (title: string) => boolean = (title: string): boolean =>
        serializeDocumentIndex(parsed, title) !== currentIndexText;
    !(
      indexState.baseSha() === null &&
      state.title === defaultTitle &&
      !wouldChangeIndex(indexState.get().title)
    ) &&
      wouldChangeIndex(state.title) &&
      (indexState.update(
        (index: DesignIndexData): void =>
          updateDesignIndexFromDocument(
            index,
            manifest,
            state.title,
            keepBoards,
            keepNotes,
            keepPages,
          ),
      ),
      (queuedEdits = true));
    let updatedIndex: DesignIndexData = indexState.get();
    for (let noteId of [...removedNoteIds])
      noteId in updatedIndex.notes || removedNoteIds.delete(noteId);
    for (let pageId of [...removedPageIds])
      readIndexPages(updatedIndex.pages).some(
        (page: IndexPage): boolean => page.id === pageId,
      ) || removedPageIds.delete(pageId);
    for (let boardPath of [...locallyDeletedBoards])
      boardPath in updatedIndex.boards || locallyDeletedBoards.delete(boardPath);
    loadedFiles[canvasMetadataFile] =
      files[canvasMetadataFile] ??
      loadedFiles[canvasMetadataFile] ??
      "";
    queuedEdits && publisher.commit();
    notifySave();
  }
  function replaceDocument(nextDocument: DesignDocumentState): void {
    state = nextDocument;
    rememberArtboards(nextDocument.content.files);
    notifyContent(false);
    scheduleLocalSave();
  }
  let shouldHoldRemoteFile: (relativePath: string) => boolean = (relativePath: string): boolean =>
      documentOptions.holdRemote?.(relativePath) === true,
    hasUnsavedFileEdits: (relativePath: string) => boolean = (relativePath: string): boolean =>
      state.content.files[relativePath] !== loadedFiles[relativePath];
  function adoptRemoteFiles(files: DesignFileTextMap): void {
    for (let absolutePath of [...publisher.unsendable().keys()]) {
      let relativePath: string | undefined = fromProjectContentPath(
        absolutePath,
        "design",
      );
      relativePath !== undefined &&
        (files[relativePath] === undefined ||
          files[relativePath] === savedFiles[relativePath]) &&
        publisher.withdraw(absolutePath);
    }
    let content: { files: DesignFileTextMap } = composeFromFiles(files);
    loadedFiles = {
      ...loadedFiles,
      [canvasMetadataFile]: content.files[canvasMetadataFile],
    };
    let title: string =
      normalizeDocumentTitle(indexState.get().title.trim()) ??
      state.title;
    state = {
      ...state,
      title: title,
      content: content,
    };
    notifyContent(true);
  }
  async function handleRemoteUpdate(update: RemoteChangeSet): Promise<void> {
    if (loadState === "failed") {
      let retryDelayMs: number | undefined =
        lastLoadFailure === undefined
          ? 0
          : getRestartDelay(
              lastLoadFailure.error,
              update,
              DESIGN_INDEX_FILE_PATH,
              timers.now() - lastLoadFailure.at,
            );
      retryDelayMs === 0
        ? retryFailedLoad()
        : retryDelayMs !== undefined && scheduleLoadRetry(retryDelayMs);
    }
    loadState === "loading" &&
      (await (retryLoadPromise ?? initialLoadPromise).catch((): void => {}));
    if (disposed || loadState !== "live") return;
    let applyStartedAt: number = timers.now(),
      flushLocalSave: () => void = (): void => {
        localSaveTimer !== undefined &&
          (timers.clearTimeout(localSaveTimer),
          (localSaveTimer = undefined),
          publishLocalChanges());
      };
    flushLocalSave();
    let retainedDeletedArtboards: Set<string> = new Set(),
      changes: RemoteFileChange[] = update.changed.filter(
        (change: RemoteFileChange): boolean =>
          change.sha256 === null
            ? liveHashes.has(change.path) ||
              (publishedHashes.get(change.path) ?? null) !== null
            : liveHashes.get(change.path) !== change.sha256,
      ),
      possibleStaleChanges: RemoteFileChange[] = changes.filter(
        (change: RemoteFileChange): boolean =>
          change.path !== DESIGN_INDEX_FILE_PATH &&
          ownChangedHashes.has(change.path) &&
          ownChangedHashes.get(change.path) ===
            (liveHashes.get(change.path) ?? null) &&
          change.sha256 !== ownChangedHashes.get(change.path),
      );
    if (possibleStaleChanges.length > 0) {
      let liveSha: DesignFilesPort["liveSha"] | undefined = documentOptions.port.liveSha,
        wroteSinceAdopt: DesignFilesPort["wroteSinceAdopt"] | undefined = documentOptions.port.wroteSinceAdopt,
        safeWriteCheck: { call(receiver: DesignFilesPort, filePath: string): boolean } | undefined =
          typeof wroteSinceAdopt != "function"
            ? undefined
            : {
                call: (_receiver: DesignFilesPort, filePath: string): boolean => {
                  try {
                    return (
                      wroteSinceAdopt.call(documentOptions.port, filePath) === true
                    );
                  } catch {
                    return false;
                  }
                },
              },
        readShaAfterOwnWrite: (filePath: string) => string | null | undefined = (filePath: string): string | null | undefined =>
          safeWriteCheck !== undefined && safeWriteCheck.call(documentOptions.port, filePath) === true
            ? liveSha?.call(documentOptions.port, filePath)
            : undefined,
        listedShas: Map<string, string | undefined> | undefined;
      safeWriteCheck !== undefined &&
        possibleStaleChanges.some(
          (change: RemoteFileChange): boolean =>
            safeWriteCheck.call(documentOptions.port, change.path) === true &&
            liveSha?.call(documentOptions.port, change.path) === undefined,
        ) &&
        (listedShas = await trackedPort.list().then<Map<string, string | undefined> | undefined, undefined>(
          (listing: DesignFilesListing): Map<string, string | undefined> =>
            new Map(
              listing.map(
                (file: PortListedFile): [string, string] => [file.path, file.sha256],
              ),
            ),
          (): undefined => {},
        ));
      if (disposed) return;
      let latestShas: { get(filePath: string): string | null | undefined } = {
        get: (filePath: string): string | null | undefined => {
          if (
            safeWriteCheck === undefined ||
            safeWriteCheck.call(documentOptions.port, filePath) !== true
          )
            return;
          let currentSha: string | null | undefined = readShaAfterOwnWrite(filePath);
          return currentSha !== undefined
            ? currentSha
            : listedShas === undefined
              ? undefined
              : (listedShas.get(filePath) ?? null);
        },
      };
      {
        let staleChanges: RemoteFileChange[] = possibleStaleChanges.filter(
          (change: RemoteFileChange): boolean =>
            latestShas.get(change.path) !== undefined &&
            (latestShas.get(change.path) ?? null) ===
              ownChangedHashes.get(change.path),
        );
        changes = changes.filter(
          (change: RemoteFileChange): boolean => !staleChanges.includes(change),
        );
        for (let change of staleChanges) {
          let relativePath: string | undefined = fromProjectContentPath(
            change.path,
            "design",
          );
          change.sha256 === null &&
            relativePath !== undefined &&
            isArtboardFile(relativePath) &&
            retainedDeletedArtboards.add(relativePath);
        }
      }
    }
    for (let change of changes)
      publishedHashes.set(change.path, change.sha256);
    let removedPaths: Set<string> = new Set(),
      pathsToRead: string[] = [],
      clashingPaths: string[] = [];
    for (let change of changes) {
      if (change.path === DESIGN_INDEX_FILE_PATH) continue;
      let relativePath: string | undefined = fromProjectContentPath(
        change.path,
        "design",
      );
      if (relativePath !== undefined) {
        if (change.sha256 === null) {
          isArtboardFile(relativePath) &&
            !fileDirtyVersions.has(relativePath) &&
            fileDirtyVersions.set(
              relativePath,
              cloneIndexValue(indexState.get().boards[relativePath]),
            );
          if (relativePath in state.content.files) {
            if (clashes.noteRemoteVersion(relativePath, null)) continue;
            if (shouldHoldRemoteFile(relativePath)) {
              clashes.hold(relativePath);
              continue;
            }
            if (isArtboardFile(relativePath) && clashes.hasLocalBoardChanges(relativePath)) {
              clashingPaths.push(relativePath);
              continue;
            }
          }
          removedPaths.add(relativePath);
          liveHashes.delete(change.path);
          clashes.dropHold(relativePath);
          continue;
        }
        fileDirtyVersions.delete(relativePath);
        if (
          validateListedDesignFile({
            path: change.path,
            size: 0,
          }) !== null &&
          liveHashes.get(change.path) !== change.sha256
        ) {
          if (clashes.noteRemoteVersion(relativePath, change.sha256)) continue;
          if (shouldHoldRemoteFile(relativePath)) {
            clashes.hold(relativePath);
            continue;
          }
          if (clashes.hasLocalBoardChanges(relativePath)) {
            clashingPaths.push(relativePath);
            continue;
          }
          pathsToRead.push(relativePath);
        }
      }
    }
    let readFilesByPath: DesignFileTextMap = await readFiles(pathsToRead),
      indexChange: RemoteFileChange | undefined = changes.find(
        (change: RemoteFileChange): boolean => change.path === DESIGN_INDEX_FILE_PATH,
      ),
      indexMerged: boolean = false;
    if (
      indexChange !== undefined &&
      indexChange.sha256 !== null &&
      liveHashes.get(DESIGN_INDEX_FILE_PATH) !== indexChange.sha256
    )
      try {
        flushLocalSave();
        notifyIndexMerge(await indexState.reloadAndMerge());
        liveHashes.set(DESIGN_INDEX_FILE_PATH, indexChange.sha256);
        indexMerged = true;
      } catch (error: unknown) {
        console.warn(
          "design (files): canvas.json changed but could not be read \u2014 " +
            (error instanceof Error ? error.message : String(error)),
        );
      }
    let newBoardPaths: string[] = indexMerged
        ? Object.keys(indexState.get().boards)
            .filter(
              (relativePath: string): boolean =>
                !(relativePath in state.content.files) &&
                !pathsToRead.includes(relativePath) &&
                !removedPaths.has(relativePath) &&
                (publishedHashes.get(
                  toProjectContentPath(relativePath),
                ) ?? null) !== null &&
                validateListedDesignFile({
                  path: toProjectContentPath(relativePath),
                  size: 0,
                }) !== null,
            )
            .slice(
              0,
              Math.max(
                0,
                MAX_LISTED_PROJECT_FILES -
                  1 -
                  Object.keys(state.content.files).length,
              ),
            )
        : [],
      newBoards: DesignFileTextMap = await readFiles(newBoardPaths);
    if (disposed) return;
    flushLocalSave();
    let nextFiles: DesignFileTextMap = {
        ...state.content.files,
      },
      shouldRecompose: boolean = indexMerged;
    for (let boardPath of newBoardPaths)
      newBoards[boardPath] === undefined ||
        boardPath in nextFiles ||
        ((nextFiles[boardPath] = newBoards[boardPath]),
        (loadedFiles[boardPath] = newBoards[boardPath]),
        (savedFiles[boardPath] = newBoards[boardPath]),
        liveHashes.set(
          toProjectContentPath(boardPath),
          publishedHashes.get(toProjectContentPath(boardPath)),
        ));
    let recoveredEdits: unknown[] = [];
    for (let relativePath of removedPaths)
      relativePath in nextFiles &&
        (delete nextFiles[relativePath],
        delete loadedFiles[relativePath],
        delete savedFiles[relativePath],
        clashes.forgetOverwrittenEdit(relativePath),
        (shouldRecompose = true));
    for (let relativePath of pathsToRead) {
      if (readFilesByPath[relativePath] === undefined) continue;
      if (
        hasUnsavedFileEdits(relativePath) ||
        (nextFiles[relativePath] !== undefined &&
          savedFiles[relativePath] !== undefined &&
          nextFiles[relativePath] !== savedFiles[relativePath] &&
          nextFiles[relativePath] !== readFilesByPath[relativePath])
      ) {
        clashingPaths.push(relativePath);
        continue;
      }
      let recoveredEdit: unknown = clashes.reapplyOverwrittenEdit(
        relativePath,
        readFilesByPath[relativePath],
      );
      recoveredEdit !== undefined && recoveredEdits.push(recoveredEdit);
      nextFiles[relativePath] = readFilesByPath[relativePath];
      loadedFiles[relativePath] = readFilesByPath[relativePath];
      savedFiles[relativePath] = readFilesByPath[relativePath];
      liveHashes.set(
        toProjectContentPath(relativePath),
        publishedHashes.get(toProjectContentPath(relativePath)) ??
          liveHashes.get(toProjectContentPath(relativePath)),
      );
      shouldRecompose = true;
    }
    shouldRecompose && adoptRemoteFiles(nextFiles);
    for (let boardPath of retainedDeletedArtboards) {
      fileDirtyVersions.delete(boardPath);
      delete loadedFiles[canvasMetadataFile];
    }
    for (let edit of recoveredEdits)
      clashes.offerOverwrittenEditNotice(edit);
    for (let relativePath of clashingPaths)
      await clashes.handleBoardClash(
        toProjectContentPath(relativePath),
        publishedHashes.get(toProjectContentPath(relativePath)) ??
          null,
        "remote-while-editing",
      );
    documentOptions.debug?.event("apply", {
      to: update.to.version,
      rows: update.changed.map((change: RemoteFileChange): string => change.path),
      alreadyTrue: update.changed.length - changes.length,
      boardsReread: pathsToRead.filter(
        (relativePath: string): boolean => readFilesByPath[relativePath] !== undefined,
      ),
      removed: [...removedPaths],
      held: clashes.heldPaths(),
      folded: clashingPaths,
      indexMerged: indexChange !== undefined,
      recomposed: shouldRecompose,
      ms: timers.now() - applyStartedAt,
    });
  }
  let latestFileSha: (absolutePath: string) => string | null = (absolutePath: string): string | null =>
      absolutePath === DESIGN_INDEX_FILE_PATH
        ? (liveHashes.get(DESIGN_INDEX_FILE_PATH) ?? null)
        : publishedHashes.has(absolutePath)
          ? (publishedHashes.get(absolutePath) ?? null)
          : (liveHashes.get(absolutePath) ?? null);
  function applyStashedContent(stash: CrashStashState): void {
    let restoredFiles: DesignFileTextMap = {
        ...state.content.files,
      },
      boardClashOffers: BoardClashOffer[] = [],
      skippedPaths: string[] = [],
      conflictingBoardEdits: BoardEdit[] = [],
      duplicateBoardEdits: BoardEdit[] = [];
    for (let edit of stash.edits) {
      let relativePath: string | undefined =
        edit.path === DESIGN_INDEX_FILE_PATH
          ? undefined
          : fromProjectContentPath(edit.path, "design");
      if (relativePath === undefined) continue;
      let remoteSha: string | null = latestFileSha(edit.path);
      if (edit.text === null) {
        edit.base !== null && edit.base === remoteSha && relativePath in restoredFiles
          ? delete restoredFiles[relativePath]
          : remoteSha !== null && skippedPaths.push(relativePath);
        continue;
      }
      if (edit.base === remoteSha) {
        restoredFiles[relativePath] = edit.text;
        continue;
      }
      if (
        isArtboardFile(relativePath) &&
        remoteSha !== null &&
        documentOptions.sameBoardRule === "first"
      ) {
        conflictingBoardEdits.push({
          p: relativePath,
          text: edit.text,
        });
        continue;
      }
      if (
        documentOptions.sameBoardRule === "last" &&
        isArtboardFile(relativePath) &&
        edit.base === null &&
        remoteSha !== null
      ) {
        duplicateBoardEdits.push({
          p: relativePath,
          text: edit.text,
        });
        continue;
      }
      if (documentOptions.sameBoardRule === "last") {
        restoredFiles[relativePath] = edit.text;
        remoteSha === null
          ? (liveHashes.delete(edit.path),
            fileDirtyVersions.delete(relativePath))
          : liveHashes.set(edit.path, remoteSha);
        delete loadedFiles[relativePath];
        continue;
      }
      if (isArtboardFile(relativePath) && remoteSha !== null) {
        boardClashOffers.push({
          p: relativePath,
          treePath: edit.path,
          theirsSha: remoteSha,
          theirs: state.content.files[relativePath],
        });
        restoredFiles[relativePath] = edit.text;
        continue;
      }
      skippedPaths.push(relativePath);
    }
    let stashedIndexEdit: CrashStashEdit | undefined = stash.edits.find(
      (edit: CrashStashEdit): boolean => edit.path === DESIGN_INDEX_FILE_PATH,
    );
    if (stashedIndexEdit !== undefined && stashedIndexEdit.text !== null) {
      let parsedIndex: DesignIndexData | undefined;
      try {
        parsedIndex = normalizeDesignIndex(JSON.parse(stashedIndexEdit.text));
      } catch {
        parsedIndex = undefined;
      }
      if (
        parsedIndex !== undefined &&
        stashedIndexEdit.base !== null &&
        stashedIndexEdit.base === (liveHashes.get(DESIGN_INDEX_FILE_PATH) ?? null)
      ) {
        let restoredIndex: DesignIndexData = parsedIndex;
        indexState.update(
          (index: DesignIndexData): void =>
            replaceIndexObjectProperties(
              index,
              cloneIndexValue(restoredIndex) as DataRecord,
            ),
        );
        publisher.commit();
      } else skippedPaths.push("the canvas layout");
    }
    adoptRemoteFiles(restoredFiles);
    for (let offer of boardClashOffers)
      clashes.offerBoardClashNotice(
        offer.p,
        offer.treePath,
        offer.theirsSha,
        offer.theirs,
        "this is your unsaved edit from before the page reloaded, and the board has changed since",
      );
    for (let edit of duplicateBoardEdits)
      notice(
        "Someone else made \u201C" +
          edit.p.replace(/\.dc\.html$/, "") +
          "\u201D meanwhile; yours is \u201C" +
          clashes.createMyCopy(edit.p, edit.text, true).replace(
            /\.dc\.html$/,
            "",
          ) +
          "\u201D.",
      );
    for (let edit of conflictingBoardEdits)
      notice(
        edit.p.replace(/\.dc\.html$/, "") +
          " changed remotely; your unsaved edit is in \u201C" +
          clashes.createMyCopy(edit.p, edit.text).replace(/\.dc\.html$/, "") +
          "\u201D",
      );
    skippedPaths.length > 0 &&
      notice(
        "Some of your unsaved edits from before the page reloaded were not put back, because they changed since: " +
          skippedPaths
            .map(
              (relativePath: string): string =>
                relativePath.replace(/\.dc\.html$/, ""),
            )
            .join(", ") +
          ".",
      );
    documentOptions.debug?.event("stash-restored", {
      files: stash.edits.length,
      asked: boardClashOffers.map((offer: BoardClashOffer): string => offer.p),
      notBack: skippedPaths,
    });
    scheduleLocalSave();
    publisher.stashRestored();
  }
  function releaseHeldFocusedFiles(focusedPath?: string): void {
    for (let relativePath of clashes.heldPaths())
      (artboardStorePath(relativePath) !== focusedPath &&
        relativePath !== focusedPath) ||
        shouldHoldRemoteFile(relativePath) ||
        clashes.releaseHeldFile(relativePath);
  }
  let retryLoadPromise: Promise<void> | undefined;
  function retryFailedLoad(isManualRetry: boolean = false): void {
    if (!(loadState !== "failed" || disposed)) {
      loadRetryTimer !== undefined &&
        (timers.clearTimeout(loadRetryTimer), (loadRetryTimer = undefined));
      loadState = "loading";
      for (let listener of [...loadListeners]) listener();
      notifySave();
      retryLoadPromise = loadFiles(isManualRetry);
    }
  }
  let hasLocalEditsToCollect: () => boolean = (): boolean =>
    localSaveTimer !== undefined || Object.keys(state.content.files).some(hasUnsavedFileEdits);
  function flushBeforeExit(): void {
    let hasLocalEdits: boolean = hasLocalEditsToCollect();
    localSaveTimer !== undefined &&
      (timers.clearTimeout(localSaveTimer), (localSaveTimer = undefined));
    hasLocalEdits && loadState === "live" && publishLocalChanges();
    publisher.flushNow();
  }
  let onVisibilityChange: () => void = (): void => {
      typeof document !== "undefined" &&
        document.visibilityState !== "visible" &&
        flushBeforeExit();
    },
    onPageHide: () => void = (): void => flushBeforeExit(),
    hasPendingSave: () => boolean = (): boolean =>
      syncState.dirty > 0 ||
      syncState.inFlight ||
      localSaveTimer !== undefined ||
      syncState.unsendable !== undefined,
    onBeforeUnload: (event: BeforeUnloadEvent) => void = (event: BeforeUnloadEvent): void => {
      hasPendingSave() &&
        (flushBeforeExit(), event.preventDefault(), (event.returnValue = ""));
    },
    canListenToVisibility: boolean =
      typeof document !== "undefined" &&
      typeof document.addEventListener == "function";
  typeof addEventListener == "function" &&
    (canListenToVisibility &&
      document.addEventListener("visibilitychange", onVisibilityChange),
    addEventListener("pagehide", onPageHide),
    canWrite && addEventListener("beforeunload", onBeforeUnload));
  let initialLoadPromise: Promise<void> = loadFiles();
  return {
    saveMode: (): string => "auto",
    state: (): DesignDocumentState => state,
    content: (): { files: DesignFileTextMap } => state.content,
    title: (): string => state.title,
    comments: (): unknown[] => state.comments,
    dirty: hasPendingSave,
    readOnly: (): boolean => !canWrite,
    saveState: getSaveState,
    commentSync: (): { status: "idle"; pending: number } => ({
      status: "idle",
      pending: 0,
    }),
    pendingCommentIds: (): Set<unknown> => new Set(),
    retryCommentPublish(): void {},
    setContent(content: { files: DesignFileTextMap }): void {
      content !== state.content &&
        (replaceDocument({
          ...state,
          content: content,
        }),
        recordEdit());
    },
    updateContent(update: (content: { files: DesignFileTextMap }) => { files: DesignFileTextMap }, updateOptions?: { auto?: boolean }): void {
      let content: { files: DesignFileTextMap } = update(state.content);
      content !== state.content &&
        (replaceDocument({
          ...state,
          content: content,
        }),
        updateOptions?.auto !== true && recordEdit());
    },
    setTitle(newTitle: string): void {
      let title: string = normalizeNewDocumentTitle(newTitle);
      title.length === 0 ||
        title === state.title ||
        (replaceDocument({
          ...state,
          title: title,
        }),
        recordEdit());
    },
    addComment: (): void => {},
    removeComment(): void {},
    documentBytes: (): number =>
      Object.values(state.content.files).reduce(
        (total: number, content: string): number => total + content.length,
        0,
      ),
    async save(): Promise<void> {
      if (loadState === "failed") return retryFailedLoad(true);
      flushBeforeExit();
    },
    stashOffer: (): { at: number } | undefined =>
      stashOffer.current === undefined
        ? undefined
        : {
            at: stashOffer.current.at,
          },
    restoreStash(): void {
      stashOffer.restore();
    },
    discardStash: stashOffer.discard,
    restoreCount: stashOffer.restoreCount,
    subscribe(listener: ContentListener): () => void {
      contentListeners.add(listener);
      return (): void => {
        contentListeners.delete(listener);
      };
    },
    subscribeSave(listener: (state: SaveState) => void): () => void {
      saveListeners.add(listener);
      return (): void => {
        saveListeners.delete(listener);
      };
    },
    debugState(): DebugState {
      let liveSha: DesignFilesPort["liveSha"] | undefined = documentOptions.port.liveSha,
        conflictedFiles: Map<string, unknown> = publisher.conflicted?.() ?? new Map(),
        fileDetails: DebugFileDetail[] = [...liveHashes.keys()]
          .sort()
          .map((absolutePath: string): DebugFileDetail => {
            let relativePath: string =
                absolutePath === DESIGN_INDEX_FILE_PATH
                  ? canvasMetadataFile
                  : absolutePath.startsWith(projectPathPrefix)
                    ? absolutePath.slice(projectPathPrefix.length)
                    : absolutePath,
              fileText: string | undefined = state.content.files[relativePath],
              remoteSha: string | null | undefined = liveSha?.call(documentOptions.port, absolutePath),
              statuses: string[] = [];
            relativePath !== canvasMetadataFile &&
              hasUnsavedFileEdits(relativePath) &&
              statuses.push("dirty");
            syncState.inFlight &&
              statuses.includes("dirty") &&
              statuses.push("in-flight");
            conflictedFiles.has(absolutePath) && statuses.push("conflicted");
            clashes.isHeld(relativePath) && statuses.push("held");
            clashes.hasClash(relativePath) &&
              !statuses.includes("conflicted") &&
              statuses.push("conflicted");
            remoteSha !== undefined &&
              remoteSha !== liveHashes.get(absolutePath) &&
              statuses.push("behind");
            return {
              path: absolutePath,
              sha: liveHashes.get(absolutePath) ?? null,
              ...(remoteSha !== undefined
                ? {
                    liveSha: remoteSha,
                  }
                : {}),
              ...(typeof fileText == "string"
                ? {
                    size: fileText.length,
                  }
                : {}),
              state: statuses.join(" "),
            };
          }),
        dirtyPaths: string[] = Object.keys(state.content.files)
          .filter(
            (relativePath: string): boolean =>
              relativePath !== canvasMetadataFile && hasUnsavedFileEdits(relativePath),
          )
          .map(
            (relativePath: string): string =>
              toProjectContentPath(relativePath),
          );
      return {
        files: fileDetails,
        queue: {
          dirty:
            localSaveTimer !== undefined && dirtyPaths.length === 0
              ? ["(a flush is scheduled)"]
              : dirtyPaths,
          inFlight: syncState.inFlight,
          ...(syncState.lastError !== undefined
            ? {
                lastError:
                  syncState.lastError +
                  (syncState.backoffUntil !== undefined
                    ? " \xB7 retrying in " +
                      String(
                        Math.max(
                          0,
                          Math.round(
                            (syncState.backoffUntil - timers.now()) / 1e3,
                          ),
                        ),
                      ) +
                      " s"
                    : ""),
              }
            : {}),
          conflicted: [...conflictedFiles.keys()],
          note: "a refused save is re-read and resent with backoff for about 10 s, then reported stuck (and stashed) and retried slowly",
        },
      };
    },
    reconciles: (): unknown[] => undoHistory,
    editorSaw: rememberManifestDeletions,
    retrySave: (): unknown => publisher.retryNow(),
    maxFileBytes: MAX_DESIGN_FILE_BYTES,
    loadState: (): LoadState => loadState,
    shown: (): boolean => loadState === "live",
    cachedSettled: (): boolean => false,
    subscribeLoad(listener: () => void): () => void {
      loadListeners.add(listener);
      return (): void => {
        loadListeners.delete(listener);
      };
    },
    healthSource(): DocumentHealthSource {
      let getHealthLoadState: () => LoadState = (): LoadState =>
          loadState === "failed" &&
          loadRetryTimer !== undefined &&
          loadRetryCount < FILE_READ_MAX_RETRIES &&
          lastLoadFailure !== undefined &&
          timers.now() - (firstLoadFailureAt ?? lastLoadFailure.at) < FILE_READ_TIMEOUT_MS
            ? "loading"
            : loadState,
        isRetryableSaveError: () => boolean = (): boolean =>
          loadState === "live" &&
          canWrite &&
          syncState.stuck === undefined &&
          syncState.unsendable === undefined &&
          syncState.lastError !== undefined,
        saveStateForHealth: (saveState: SaveState) => SaveState = (saveState: SaveState): SaveState =>
          saveState.status === "error" && isRetryableSaveError()
            ? {
                status: "saving",
              }
            : saveState;
      return {
        loadState: getHealthLoadState,
        cachedSettled: (): boolean => false,
        subscribeLoad: (listener: () => void): () => void => (
          loadListeners.add(listener),
          (): void => {
            loadListeners.delete(listener);
          }
        ),
        saveState: (): SaveState => saveStateForHealth(getSaveState()),
        subscribeSave: (listener: (state: SaveState) => void): () => void => {
          let notifyHealthListener: (saveState: SaveState) => void = (saveState: SaveState): void =>
            listener(saveStateForHealth(saveState));
          saveListeners.add(notifyHealthListener);
          return (): void => {
            saveListeners.delete(notifyHealthListener);
          };
        },
        syncDetail: (): HealthSyncDetail => {
          let errorCode: string | undefined = syncState.stuck?.code ?? syncState.lastError;
          return errorCode !== undefined
            ? {
                lastError: {
                  code:
                    FILES_ERROR_DATABASE_ALIASES[String(errorCode)] ??
                    String(errorCode),
                },
              }
            : {};
        },
        dirty: (): boolean => hasPendingSave(),
      };
    },
    flushNow: flushBeforeExit,
    retryLoad: retryFailedLoad,
    storeUntouched: (): boolean => false,
    releaseHold: releaseHeldFocusedFiles,
    theirsOnItsWay: (relativePath: string): boolean =>
      clashes.isHeld(relativePath) ||
      hasNewerPublishedHash(toProjectContentPath(relativePath)),
    syncDetail: (): SyncDetail => ({
      pending: syncState.dirty + (localSaveTimer !== undefined ? 1 : 0),
      inflight: syncState.inFlight ? DESIGN_INDEX_FILE_PATH : null,
      flights: syncState.inFlight ? 1 : 0,
      ...(lastSaveAt !== undefined
        ? {
            lastSyncedAt: lastSaveAt,
          }
        : {}),
      ...(lastSaveError !== undefined
        ? {
            lastError: lastSaveError,
          }
        : {}),
    }),
    dispose(): void {
      disposed = true;
      clashes.dispose();
      fileSaveTimer !== undefined &&
        (timers.clearTimeout(fileSaveTimer), (fileSaveTimer = undefined));
      loadRetryTimer !== undefined &&
        (timers.clearTimeout(loadRetryTimer), (loadRetryTimer = undefined));
      localSaveTimer !== undefined && timers.clearTimeout(localSaveTimer);
      typeof removeEventListener == "function" &&
        (canListenToVisibility &&
          document.removeEventListener(
            "visibilitychange",
            onVisibilityChange,
          ),
        removeEventListener("pagehide", onPageHide),
        removeEventListener("beforeunload", onBeforeUnload));
      publisher.dispose();
    },
    ready: initialLoadPromise,
    applyRemote: handleRemoteUpdate,
    heldShas: (): Map<string, string | null | undefined> => liveHashes,
    async settle(): Promise<void> {
      flushBeforeExit();
      await publisher.settle();
    },
    queue: publisher,
    index: (): DesignIndexData => indexState.get(),
    indexSaved: (): boolean => indexState.baseSha() !== null,
    listedBoards(): { listed: Set<string>; awaited: Artboard[] } {
      let normalizedIndex: DesignIndexData = normalizeDesignIndex(
          indexState.get(),
        ),
        files: DesignFileTextMap = state.content.files,
        designBoards: Record<string, unknown> = Object.fromEntries(
          Object.entries(normalizedIndex.boards).filter(
            ([relativePath]: [string, unknown]): boolean =>
              isArtboardFile(relativePath) &&
              !isDesignSystemFile(relativePath),
          ),
        ),
        listedPaths: Set<string> = new Set(Object.keys(designBoards));
      if (hasPartialListing)
        return {
          listed: listedPaths,
          awaited: [],
        };
      let remainingSlots: number =
          MAX_LISTED_PROJECT_FILES -
          1 -
          Object.keys(files).length,
        awaitedPaths: string[] = [];
      for (let relativePath of orderedDesignMapKeys(
        normalizedIndex.order,
        designBoards,
      ) as /* 运行时保证：该函数返回字符串键列表 */ string[]) {
        if (awaitedPaths.length >= remainingSlots) break;
        !(relativePath in files) &&
          (publishedHashes.get(toProjectContentPath(relativePath)) ??
            null) === null &&
          !knownArtboardFiles.has(relativePath) &&
          !fileDirtyVersions.has(relativePath) &&
          validateListedDesignFile({
            path: toProjectContentPath(relativePath),
            size: 0,
          }) !== null &&
          awaitedPaths.push(relativePath);
      }
      return {
        listed: listedPaths,
        awaited: buildSelectedBoardsDocument(normalizedIndex, awaitedPaths),
      };
    },
  };
}
export {
  base64ToBytes,
  bytesToBase64,
  canSaveDesignFile,
  countPortContentBytes,
  createFilesDesignDocument,
  describeMissingDesignFile,
  describeReservedDesignFilename,
  describeSamePropertyConflict,
  describeUnsavableDesignFile,
  describeUnsupportedDesignFile,
  DESIGN_BOOT_MAX_ATTEMPTS,
  DESIGN_BOOT_MAX_WAIT_MS,
  DESIGN_FILE_MIME_TYPES,
  DESIGN_INDEX_FILE_PATH,
  DESIGN_RESTART_DELAY_MS,
  DESIGN_RESTART_MAX_ATTEMPTS,
  encodeDesignPortFile,
  FILE_READ_MAX_RETRIES,
  FILE_READ_TIMEOUT_MS,
  FILES_ERROR_DATABASE_ALIASES,
  filesDocumentTimers,
  getDesignFileContentType,
  hasUnstashedUnsendableEdits,
  isMissingRequiredDesignFile,
  validateListedDesignFile,
};
export function installPlatformFilesDesignDocument(): () => void {
  return () => {
    DESIGN_FILE_MIME_TYPES = {
      jsx: "text/javascript",
      cjs: "text/javascript",
      tsx: "text/plain",
      ts: "text/plain",
    };
    DESIGN_INDEX_FILE_PATH = projectMetadataPaths.design;
    FILES_ERROR_DATABASE_ALIASES = {
      too_large: "refused",
      invalid_content: "invalid_argument",
      read_only_path: "invalid_argument",
      not_declared: "invalid_argument",
      upstream_error: "unavailable",
      rate_limited: "resource_exhausted",
      not_writer: "not_granted",
      capability_disabled: "capability_disabled",
    };
  };
}
