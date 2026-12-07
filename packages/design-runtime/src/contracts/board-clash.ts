import type { BoardMerge } from "./canvas";
import type { PortVersion, RemoteChangeSet } from "../platform/design-files-port";

/** 一条画板级三方合并改动（applied / overlaps 的成员）。 */
export interface BoardMergeChange {
  tid: unknown;
  kind: unknown;
  name: unknown;
}
/** BoardMerge.merge 的返回结构；编辑器层实现，属性由合并算法保证。 */
export interface BoardMergeResult {
  ok: boolean;
  merged?: string;
  why?: string;
  regions: { template: string; script: string; outer: string };
  applied: BoardMergeChange[];
  overlaps: BoardMergeChange[];
  guard?: unknown;
}
/** 冲突流程写入撤销历史的合并事件。 */
export interface BoardClashUndoEvent {
  file: string;
  trigger: string;
  ok: boolean;
  why?: string;
  regions?: { template: string; script: string; outer: string };
  guard?: unknown;
  applied: number;
  overlaps: number;
  ms: number;
}
export interface BoardClashTimers {
  setTimeout(run: () => void, delayMs?: number): ReturnType<typeof setTimeout>;
  clearTimeout(timer: ReturnType<typeof setTimeout>): void;
  now(): number;
}
export interface BoardClashDocument {
  content: {
    files: Record<string, string | undefined>;
  };
}
export interface BoardClashPublisherBase {
  withdraw(absolutePath: string): void;
}
export interface BoardClashPublisher extends BoardClashPublisherBase {
  resolveConflict(absolutePath: string, choice: "mine" | "theirs"): void;
}
export interface BoardClashIndex {
  boards: Record<string, unknown>;
  order: string[];
  [key: string]: unknown;
}
export interface BoardClashIndexState {
  get(): BoardClashIndex;
  update(change: (index: BoardClashIndex) => void): void;
}
export interface BoardClashDocumentOptions {
  sameBoardRule?: string;
  heldCheckMs?: number;
  boardMerge: BoardMerge;
  debug?: {
    event(name: string, payload?: unknown): void;
  };
  onBoardClash?: unknown;
  onSaveDropped?: unknown;
}
export interface OverwrittenEdit {
  file: string;
  base: string;
  mine: string;
  at: number;
}
export interface BoardClashEntry {
  theirsSha: string | null;
  askedAt?: number;
  ask?: () => void;
}
export interface PendingReadVersion {
  tries: number;
  timer?: ReturnType<typeof setTimeout>;
}
export interface ClashConflict {
  path: string;
  base: string | null;
  mine: string | null;
  theirsSha: string | null;
}
export interface BoardClashOffer {
  file: string;
  why?: string;
  readonly deleted: boolean;
  takeTheirs(): void;
  keepMine(): void;
  keepMineAsCopy(): void;
}
export interface BoardClashContext {
  readonly documentOptions: BoardClashDocumentOptions;
  readonly timers: BoardClashTimers;
  readonly liveHashes: Map<string, string | null>;
  readonly publishedHashes: Map<string, string | null>;
  readonly fileDirtyVersions: Map<string, unknown>;
  readonly knownArtboardFiles: Set<string>;
  readonly undoHistory: unknown[];
  readonly disposed: boolean;
  readonly state: BoardClashDocument;
  readonly loadedFiles: Record<string, string | undefined>;
  readonly savedFiles: Record<string, string | undefined>;
  readonly publisher: BoardClashPublisherBase;
  readonly indexState: BoardClashIndexState;
  readonly bootMaxAttempts: number;
  readonly bootMaxWaitMs: number;
  readonly restartDelayMs: number;
  notice(message?: string): void;
  portVersion(): PortVersion;
  readFiles(paths: string[]): Promise<Record<string, string>>;
  adoptRemoteFiles(files: Record<string, string | undefined>): void;
  replaceDocument(nextDocument: BoardClashDocument): void;
  scheduleLocalSave(): void;
  handleRemoteUpdate(update: RemoteChangeSet): Promise<unknown> | void;
  shouldHoldRemoteFile(relativePath: string): boolean;
  hasUnsavedFileEdits(relativePath: string): boolean;
  describeSamePropertyConflict(relativePath: string, overlaps: BoardMergeChange[]): string;
}
export interface BoardClashes {
  hasClash(relativePath: string): boolean;
  isResolving(relativePath: string): boolean;
  isHeld(relativePath: string): boolean;
  heldPaths(): string[];
  noteRemoteVersion(relativePath: string, remoteSha: string | null): boolean;
  remindStalePrompt(relativePath: string): void;
  hold(relativePath: string): void;
  dropHold(relativePath: string): void;
  releaseHeldFile(relativePath: string): void;
  rememberOverwrittenEdit(edit: OverwrittenEdit): void;
  forgetOverwrittenEdit(relativePath: string): void;
  reapplyOverwrittenEdit(boardPath: string, remoteContent: string): OverwrittenEdit | undefined;
  offerOverwrittenEditNotice(edit: unknown): void;
  hasLocalBoardChanges(relativePath: string): boolean;
  offerBoardClashNotice(relativePath: string, absolutePath: string, remoteSha: string | null, remoteContent: string | undefined, reason: string, merged?: { mine: string; theirs: string }): void;
  createMyCopy(boardPath: string, boardContent: string | undefined, useNumberedCopy?: boolean): string;
  handleBoardClash(absolutePath: string, remoteSha: string | null, trigger: string): Promise<void>;
  dispose(): void;
}
