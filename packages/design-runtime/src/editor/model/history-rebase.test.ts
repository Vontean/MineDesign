import { beforeEach, expect, it, vi } from "vitest";
import {
  captureHistoryRebaseNow,
  configureHistoryRebase,
  consumeRecentFileEdit,
  getCapturedHistoryRebaseNow,
  isRecentlyEditedFile,
  markRecentFileEdit,
  rebaseModelHistory,
  rebaseUndoEntries,
  reportHistoryRebase,
} from "./history-rebase";
import type { UndoHistoryState } from "../undo/history";

// 三方合并属于别的领域；这里用一个可预期的替身：含 BAD 的条目合并失败
vi.mock("./three-way-merge", () => ({
  mergeDcTemplates: (_base: string, mine: string, theirs: string) =>
    mine.includes("BAD")
      ? { ok: false, why: "conflict", guard: { baseTheirs: true } }
      : mine.includes("TREE")
        ? { ok: false, guard: { baseTheirs: false } }
        : { ok: true, merged: mine + "+" + theirs, guard: { baseTheirs: false } },
}));

const history = (extra: Partial<UndoHistoryState> = {}): UndoHistoryState => ({ src: "", undo: [], redo: [], ...extra });

beforeEach(() => configureHistoryRebase(true));

it("记录在窗口内有效，取走后消失，过期后不再算数", () => {
  markRecentFileEdit("a.dc.html", 1000);
  expect(isRecentlyEditedFile("a.dc.html", 1000 + 9000)).toBe(true);
  expect(consumeRecentFileEdit("a.dc.html", 1000 + 9000)).toBe(true);
  expect(isRecentlyEditedFile("a.dc.html", 1000 + 9000)).toBe(false);
  markRecentFileEdit("b.dc.html", 1000);
  expect(consumeRecentFileEdit("b.dc.html", 1000 + 10001)).toBe(false);
  expect(isRecentlyEditedFile("b.dc.html", 1000)).toBe(false);
});

it("记录最近一次本地编辑的时间", () => {
  captureHistoryRebaseNow();
  expect(getCapturedHistoryRebaseNow()).toBeGreaterThan(-Infinity);
});

it("底稿没变或栈为空时原样保留", () => {
  expect(rebaseUndoEntries(["x"], "same", "same")).toEqual({ kept: ["x"], dropped: 0 });
  expect(rebaseUndoEntries([], "old", "new")).toEqual({ kept: [], dropped: 0 });
});

it("从栈顶往下重定基，遇到合并失败就丢弃更早的条目并给出原因", () => {
  const result = rebaseUndoEntries(["BAD", "one", "two"], "old", "new");
  expect(result).toEqual({ kept: ["one+new", "two+new"], dropped: 1, why: "conflict" });
  expect(rebaseUndoEntries(["TREE", "one"], "old", "new").why).toBe("the change altered the element tree");
});

it("内联条目不会跨过底稿重置", () => {
  const prop = { kind: "prop" as const, prop: "t", after: "a", base: "{}", display: "a" };
  const result = rebaseUndoEntries(["one", prop], "old", "new");
  expect(result.kept).toEqual([]);
  expect(result.dropped).toBe(2);
  expect(result.why).toContain("inline prop");
});

it("重定基就地改写撤销与重做栈，并累计 undoFloor", () => {
  const h = history({ undo: ["BAD", "u"], redo: ["r"], undoFloor: 3 });
  expect(rebaseModelHistory(h, "old", "new")).toEqual({ undo: 1, redo: 1, dropped: 1, why: "conflict" });
  expect(h).toMatchObject({ undo: ["u+new"], redo: ["r+new"], undoFloor: 4 });
});

it("未启用重定基时清空历史并把条目全部计为丢弃", () => {
  configureHistoryRebase(false);
  const h = history({ undo: ["u1", "u2"], redo: ["r"] });
  expect(rebaseModelHistory(h, "old", "new")).toEqual({ undo: 0, redo: 0, dropped: 3 });
  expect(h).toMatchObject({ undo: [], redo: [], undoFloor: 2 });
});

it("摘要有变化才通知监听，监听抛错不外泄", () => {
  const listener = vi.fn(() => {
    throw new Error("boom");
  });
  configureHistoryRebase(true, listener);
  reportHistoryRebase("home", { undo: 0, redo: 0, dropped: 0 });
  expect(listener).not.toHaveBeenCalled();
  expect(() => reportHistoryRebase("home", { undo: 1, redo: 0, dropped: 0 })).not.toThrow();
  expect(listener).toHaveBeenCalledWith("home", { undo: 1, redo: 0, dropped: 0 });
});
