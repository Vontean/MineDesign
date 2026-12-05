import { expect, it, vi } from "vitest";
import { useCanvasHistoryTransactions } from "./session-history";

// 只测画板上报的事务：React、播报与会话历史的实现用替身
vi.mock("../../editor/chrome/theme", () => ({
  reactChromeTheme: { useCallback: <T>(callback: T) => callback, useEffect: () => {}, useRef: (value: unknown) => ({ current: value }) },
}));
const announce = vi.fn();
vi.mock("../../editor/accessibility/announcer", () => ({ announce: (message: string) => announce(message) }));
vi.mock("../../editor/accessibility/announcements", () => ({
  pendingUndoAnnouncement: () => "",
  summarizeChangedArtboards: () => ({}),
  undoRedoPastTense: { undo: "Undone", redo: "Redone" },
  undoTargetAnnouncement: () => "",
}));
const updateCounts = vi.fn();
vi.mock("../working-state", () => ({
  CanvasWorkingStateHas: () => false,
  createEditSessionManager: () => ({}),
  createInlineHistoryBridge: () => ({}),
  createSessionHistory: () => ({}),
  readHeldSessionState: () => null,
  recordSessionLoadStart: () => {},
  textEditHistoryEpoch: () => ({}),
  updateTextEditHistoryCounts: (counts: unknown, mode: string) => updateCounts(counts, mode),
}));

function setup(textEdit: unknown = null) {
  const manifestHistory = {
    rememberLocalPush: vi.fn(),
    notify: vi.fn(),
    adjustLocalDepth: vi.fn(),
    revokeLocalPush: vi.fn(),
    adjustForLocalEviction: vi.fn(),
  };
  const inline = { reportPush: vi.fn() };
  const recordArtboardActivity = vi.fn();
  const markSelectionFile = vi.fn();
  const ticks: number[] = [];
  const handlers = useCanvasHistoryTransactions({
    manifestHistory,
    inlineHistory: { current: inline },
    textEdit: { current: textEdit },
    focusedFile: { current: "a.dc.html" },
    flushPending: { current: false },
    recordArtboardActivity,
    markSelectionFile,
    setSelectionChangeTick: (update) => void ticks.push(update(0)),
  });
  return { handlers, manifestHistory, inline, recordArtboardActivity, markSelectionFile, ticks };
}

it("画板推入一步：本地深度加一，通知联动历史，刷新活动与选区", () => {
  const { handlers, manifestHistory, inline, recordArtboardActivity, markSelectionFile, ticks } = setup();
  handlers.handleHistoryPush("a.dc.html");
  expect(manifestHistory.rememberLocalPush).toHaveBeenCalledWith("a.dc.html");
  expect(inline.reportPush).toHaveBeenCalledWith("a.dc.html");
  expect(manifestHistory.notify).toHaveBeenCalled();
  expect(recordArtboardActivity).toHaveBeenCalledWith("a.dc.html");
  expect(markSelectionFile).toHaveBeenCalledWith("a.dc.html");
  expect(ticks).toEqual([1]);
});

it("画板应用撤销或重做：本地深度对应减一或加一，并播报", () => {
  const { handlers, manifestHistory } = setup();
  handlers.handleHistoryApply("a.dc.html", "undo");
  expect(manifestHistory.adjustLocalDepth).toHaveBeenLastCalledWith("a.dc.html", -1);
  handlers.handleHistoryApply("a.dc.html", "redo");
  expect(manifestHistory.adjustLocalDepth).toHaveBeenLastCalledWith("a.dc.html", 1);
  expect(announce.mock.calls.map(([message]) => message)).toEqual(["Undone", "Redone"]);
});

it("撤回刚推入的一步：深度回退并撤销本地推入", () => {
  const { handlers, manifestHistory } = setup();
  handlers.handleHistoryRevoke("a.dc.html");
  expect(manifestHistory.adjustLocalDepth).toHaveBeenCalledWith("a.dc.html", -1);
  expect(manifestHistory.revokeLocalPush).toHaveBeenCalledWith("a.dc.html");
});

it("撤销栈一端被挤出：重做方向不刷新选区，撤销方向刷新", () => {
  const { handlers, manifestHistory, ticks } = setup();
  handlers.handleHistoryDrop("a.dc.html", "redo");
  expect(manifestHistory.adjustForLocalEviction).toHaveBeenCalledWith("a.dc.html", "redo");
  expect(ticks).toEqual([]);
  handlers.handleHistoryDrop("a.dc.html", "undo");
  expect(ticks).toEqual([1]);
});

it("正在编辑文字的画板：历史计数随推入同步更新", () => {
  const counts = { counts: true };
  const { handlers } = setup(counts);
  updateCounts.mockClear();
  handlers.handleHistoryPush("a.dc.html");
  expect(updateCounts).toHaveBeenCalledWith(counts, "push");
  updateCounts.mockClear();
  handlers.handleHistoryPush("b.dc.html");
  expect(updateCounts).not.toHaveBeenCalled();
});
