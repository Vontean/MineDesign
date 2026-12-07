import { mergeDcTemplates } from "./three-way-merge";
import { resetUndoHistory, type UndoEntry, type UndoHistoryState } from "../undo/history";

/** 一次重定基后撤销、重做两侧保留与丢弃的条目数；why 是第一次停下的原因。 */
export interface HistoryRebaseSummary {
  undo: number;
  redo: number;
  dropped: number;
  why?: string;
}

/** 一侧栈重定基的结果。 */
export interface UndoEntriesRebase {
  kept: UndoEntry[];
  dropped: number;
  why?: string;
}

/** 文件被记作"刚编辑过"后多久内仍然有效（毫秒）。 */
const recentEditWindow = 1e4;
const recentEdits = new Map<string, number>();
let rebaseEnabled = false;
let onRebase: ((docKey: string, summary: HistoryRebaseSummary) => void) | undefined;
let capturedEditTime = -Infinity;

const clock = (): number => (typeof performance === "undefined" ? Date.now() : performance.now());

/**
 * 配置历史重定基：enabled 为 false 时，外部改动一律清空历史；
 * onRebase 在重定基后有变化时收到摘要，抛出的错误会被忽略。
 */
export function configureHistoryRebase(enabled: boolean, onRebaseSummary?: (docKey: string, summary: HistoryRebaseSummary) => void): void {
  rebaseEnabled = enabled;
  onRebase = onRebaseSummary;
}

/** 历史重定基当前是否启用。 */
export function isHistoryRebaseEnabled(): boolean {
  return rebaseEnabled;
}

/** 把重定基摘要交给 configureHistoryRebase 设置的监听；没有任何变化时不通知。 */
export function reportHistoryRebase(docKey: string, summary: HistoryRebaseSummary): void {
  if (summary.undo + summary.redo + summary.dropped === 0) return;
  try {
    onRebase?.(docKey, summary);
  } catch {}
}

/** 文件是否在窗口内被记作刚编辑过；过期的记录在查询时清除。 */
export function isRecentlyEditedFile(filePath: string, now: number = clock()): boolean {
  const markedAt = recentEdits.get(filePath);
  if (markedAt !== undefined && now - markedAt > recentEditWindow) recentEdits.delete(filePath);
  return recentEdits.has(filePath);
}

/** 记下文件刚被编辑（时间默认为当前）。 */
export function markRecentFileEdit(filePath: string, timestamp: number = clock()): void {
  recentEdits.set(filePath, timestamp);
}

/** 取走文件的"刚编辑过"记录；窗口内确有记录时返回 true。 */
export function consumeRecentFileEdit(filePath: string, now: number = clock()): boolean {
  return isRecentlyEditedFile(filePath, now) && recentEdits.delete(filePath);
}

/** 记下最近一次本地编辑的时间，供判断是否仍在交互中。 */
export function captureHistoryRebaseNow(): void {
  capturedEditTime = clock();
}

/** 最近一次 captureHistoryRebaseNow 的时间；从未记录时为负无穷。 */
export function getCapturedHistoryRebaseNow(): number {
  return capturedEditTime;
}

/**
 * 把一侧撤销栈从旧底稿重定基到新底稿，从栈顶往下逐条三方合并，
 * 遇到不能合并或内联条目就停下；dropped 是停下位置以下被丢弃的条目数。
 */
export function rebaseUndoEntries(entries: UndoEntry[], oldBase: string, newBase: string): UndoEntriesRebase {
  if (entries.length === 0 || oldBase === newBase) return { kept: [...entries], dropped: 0 };
  const rebased: string[] = [];
  let stopReason: string | undefined;
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index];
    if (typeof entry !== "string") {
      stopReason = "an inline " + entry.kind + " entry does not outlive a reset of the base";
      break;
    }
    const result = mergeDcTemplates(oldBase, entry, newBase);
    if (!result.ok || result.merged === undefined) {
      stopReason = result.guard.baseTheirs ? (result.why ?? "not mergeable") : "the change altered the element tree";
      break;
    }
    rebased.unshift(result.merged);
  }
  return { kept: rebased, dropped: entries.length - rebased.length, ...(stopReason !== undefined ? { why: stopReason } : {}) };
}

/**
 * 重定基一份会话的撤销与重做栈（就地修改 history）。
 * 未启用重定基时直接清空并把全部条目计为丢弃；返回两侧保留与丢弃的数量。
 */
export function rebaseModelHistory(history: UndoHistoryState, oldBase: string, newBase: string): HistoryRebaseSummary {
  if (!rebaseEnabled) {
    const dropped = history.undo.length + history.redo.length;
    resetUndoHistory(history);
    return { undo: 0, redo: 0, dropped };
  }
  const undoResult = rebaseUndoEntries(history.undo, oldBase, newBase);
  const redoResult = rebaseUndoEntries(history.redo, oldBase, newBase);
  history.undoFloor = (history.undoFloor ?? 0) + undoResult.dropped;
  history.undo = undoResult.kept;
  history.redo = redoResult.kept;
  const why = undoResult.why ?? redoResult.why;
  return {
    undo: undoResult.kept.length,
    redo: redoResult.kept.length,
    dropped: undoResult.dropped + redoResult.dropped,
    ...(why !== undefined ? { why } : {}),
  };
}
