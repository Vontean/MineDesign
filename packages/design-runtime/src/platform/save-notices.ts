/** Restored application module; prepare first, initialize in original order. */
import { CRASH_STASH_RETENTION_LABEL } from "./crash-stash";

/** 保存停住时的状态：索引文件、编号与下次重试时间。 */
interface StuckSave {
  code: string;
  stashed?: boolean;
  file?: string;
  why?: string;
  nextRetryAt?: number;
  [key: string]: unknown;
}
/** 一条没能发出去的文件修改。 */
interface UnsendableNoticeFile {
  path: string;
  why?: string;
}
interface CrashStashStoredEdit {
  path: string;
  base: string | null;
  text?: string | null;
}
interface CrashStashStoredEntry {
  at: number;
  edits: CrashStashStoredEdit[];
  [key: string]: unknown;
}
interface CrashStashReadPort {
  read?(): Promise<CrashStashStoredEntry | undefined>;
  clearOffered(): Promise<unknown>;
}

const STUCK_SAVE_REASON_MESSAGES: Record<string, string> = {
  not_writer:
    "you no longer have edit access here. Ask an owner for access, then reload; your edit can be saved once you have it",
  not_declared: "saving is not available on this page",
  capability_disabled:
    "saving is not available on this page right now. Reload to try again",
  too_large:
    "this change is too large to save. Make it smaller and try again",
  read_only_path:
    "this file belongs to the editor itself and cannot be changed",
};
const HOT_EDIT_RESTART_CATEGORIES: Record<string, string | null> = {
  "fetch-exhausted": "network",
  "apply-failed": "internal",
  required: null,
  code: null,
  "code-after-adopt": null,
  "deferred-update": null,
};
async function applyCrashStashEdits(
  stash: CrashStashReadPort,
  readCurrentText: (path: string) => string | null | undefined,
): Promise<CrashStashStoredEntry | undefined> {
  // 调用方实际提供的崩溃暂存端口带 read（files-design-document 的类型漏写了它）。
  let entry = await (stash as Required<Pick<CrashStashReadPort, "read">>).read();
  if (entry === undefined) return;
  let edits = entry.edits.filter((edit: CrashStashStoredEdit) => {
    let value = readCurrentText(edit.path);
    return value === undefined || value !== edit.text;
  });
  if (edits.length === 0) {
    await stash.clearOffered();
    return;
  }
  return {
    ...entry,
    edits: edits,
  };
}
function describeStuckSave(
  saveState?: StuckSave,
  now: number = Date.now(),
): string {
  // 调用方只在确实停住时传入状态；这里沿用原实现直接读取字段。
  let stashExplanation = saveState!.stashed
      ? "Your edit is kept in this browser for up to " +
        CRASH_STASH_RETENTION_LABEL +
        ". If this tab closes, open this page again in this browser to get it back."
      : "Your edit is kept only while this tab stays open.",
    value =
      "the file that lists what is on this page (" +
      (saveState!.file ?? "its index") +
      ")";
  if (saveState!.code === "index_newer_build")
    return (
      "Not saved: a newer version of this editor has saved " +
      value +
      ", and this tab cannot read it. " +
      (saveState!.stashed
        ? "Your edit is kept in this browser for up to " +
          CRASH_STASH_RETENTION_LABEL +
          ": reload the page to get the newer editor, and it is offered back to you."
        : "Your edit is kept only while this tab stays open: copy what you need, then reload the page to get the newer editor.")
    );
  if (saveState!.code === "index_damaged")
    return (
      "Not saved: " +
      value +
      // MineDesign: user-facing copy calls the agent "the agent", not Claude.
      " cannot be read because it is not in the form this editor writes, so nothing can be saved from here. It is looked at again whenever you make a change. If it still cannot be read, ask whoever manages this project, or the agent in the chat, to restore that file. " +
      stashExplanation
    );
  if (saveState!.code === "conflict")
    return (
      "Not saved yet: a newer version of this page was saved first. " +
      stashExplanation +
      (saveState!.nextRetryAt !== undefined
        ? " Still trying; you can retry now."
        : " You can retry now.")
    );
  if (saveState!.code === "upstream_error")
    return (
      "Not saved yet: the server could not be reached. " +
      stashExplanation +
      " Still trying; you can retry now."
    );
  if (saveState!.code === "rate_limited") {
    let secondsUntilRetry =
      saveState!.nextRetryAt === undefined
        ? 0
        : Math.ceil((saveState!.nextRetryAt - now) / 1e3);
    return (
      "Not saved yet: too many saves in a short time. " +
      stashExplanation +
      (secondsUntilRetry > 0
        ? " Trying again in about " +
          String(secondsUntilRetry) +
          (secondsUntilRetry === 1 ? " second." : " seconds.")
        : " Still trying.")
    );
  }
  return (
    "Not saved: " +
    (STUCK_SAVE_REASON_MESSAGES[saveState!.code] ??
      "this change could not be saved as it is. Undo your last change, then try again") +
    ". " +
    stashExplanation
  );
}
function describeUnsendableEdits(
  paths: readonly UnsendableNoticeFile[],
  saveNoticeOptions: { stashed?: boolean; restSaved?: boolean } = {},
): string {
  let shortFileName = (path: string): string =>
      path.slice(path.lastIndexOf("/") + 1),
    first = paths[0],
    single: boolean = paths.length === 1,
    stashExplanation: string =
      saveNoticeOptions.stashed === true
        ? "kept in this browser for up to " +
          CRASH_STASH_RETENTION_LABEL
        : "kept only while this tab stays open",
    value: string =
      " Until then " +
      (single ? "it is" : "they are") +
      " not saved, and " +
      stashExplanation +
      ".";
  return saveNoticeOptions.restSaved === false
    ? (single
        ? 'Also, "' + shortFileName(first.path) + '" cannot be saved as it is: '
        : "Also, " +
          String(paths.length) +
          ' files cannot be saved as they are. The first, "' +
          shortFileName(first.path) +
          '": ') +
        first.why +
        "." +
        value
    : (single
        ? 'Everything else is saved, but "' +
          shortFileName(first.path) +
          '" is not: '
        : "Everything else is saved, but " +
          String(paths.length) +
          ' files are not. The first, "' +
          shortFileName(first.path) +
          '": ') +
        first.why +
        "." +
        value;
}
export {
  applyCrashStashEdits,
  describeStuckSave,
  describeUnsendableEdits,
  HOT_EDIT_RESTART_CATEGORIES,
  STUCK_SAVE_REASON_MESSAGES,
};
