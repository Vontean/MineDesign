import { expect, it, vi } from "vitest";
import { useArtboardHistory } from "./artboard-history";
import type { UndoElementModel } from "../editor/undo/elements";

// 这个 hook 只用 useCallback，直接当普通函数调用即可
vi.mock("./shape", () => ({ reactCanvasShape: { useCallback: <T>(callback: T) => callback } }));
vi.mock("../editor/events/runtime", () => ({ emitEditorEvent: vi.fn() }));

const model = (name: string): UndoElementModel => ({
  serialize: () => name,
  rebuild: (snapshot: string) => model(snapshot),
  sameSkeleton: () => true,
});

function setup(initial: { undo?: string[]; redo?: string[]; undoFloor?: number } = {}) {
  const state = {
    src: "",
    undo: initial.undo ?? [],
    redo: initial.redo ?? [],
    undoFloor: initial.undoFloor,
    model: model("current"),
    liveStampsStale: true,
    dirty: false,
    path: "a.dc.html",
  };
  const session = {
    writeNow: vi.fn(async (_name: string): Promise<unknown> => "ok"),
    pushLive: vi.fn(),
  };
  const onHistoryApply = vi.fn();
  const onHistoryDrop = vi.fn();
  const history = useArtboardHistory({
    artboardComponentId: "a",
    previewFile: "a.dc.html",
    componentSessionRef: { current: session },
    resolveComponentState: (name) => (name === "a" ? state : null),
    tweakPropertiesRef: { current: { values: {}, setProp: vi.fn() } },
    panelMountedRef: { current: false },
    frameHoldRef: { current: {} },
    onHistoryApply,
    onHistoryDrop,
  });
  return { state, session, history, onHistoryApply, onHistoryDrop };
}

it("报告画板自己的撤销、重做深度；会话不存在时为 null", () => {
  const { history } = setup({ undo: ["x", "y"], redo: ["z"], undoFloor: 3 });
  expect([history.getUndoDepth(), history.getRedoDepth(), history.getUndoFloor()]).toEqual([2, 1, 3]);
  const missing = useArtboardHistory({
    artboardComponentId: "gone",
    previewFile: "a.dc.html",
    componentSessionRef: { current: { writeNow: async () => "ok", pushLive: () => {} } },
    resolveComponentState: () => null,
    tweakPropertiesRef: { current: { values: {}, setProp: () => {} } },
    panelMountedRef: { current: false },
    frameHoldRef: { current: {} },
  });
  expect([missing.getUndoDepth(), missing.getRedoDepth(), missing.getUndoFloor()]).toEqual([null, null, null]);
});

it("裁掉最旧的撤销条目并累计 undoFloor", () => {
  const { history, state } = setup({ undo: ["a", "b", "c"], undoFloor: 1 });
  history.trimUndoHistoryForComponent(2);
  expect(state.undo).toEqual(["c"]);
  expect(state.undoFloor).toBe(3);
});

it("丢弃重做栈：不给位置时全丢，撤回只在重做栈仍为空时恢复", () => {
  const { history, state } = setup({ undo: ["u"], redo: ["r1", "r2", "r3"] });
  const restore = history.dropRedoHistory();
  expect(state.redo).toEqual([]);
  restore();
  expect(state.redo).toEqual(["r1", "r2", "r3"]);
  const second = history.dropRedoHistory();
  state.redo = ["new"];
  second();
  expect(state.redo).toEqual(["new"]);
});

it("应用一步撤销：模板回到上一份快照，写回成功并通知画板", async () => {
  const { history, state, session, onHistoryApply } = setup({ undo: ["old"] });
  expect(await history.applyHistoryEntry("a", "undo")).toBe(true);
  expect(state.model.serialize()).toBe("old");
  expect(state.redo).toEqual(["current"]);
  expect(state.dirty).toBe(true);
  expect(session.pushLive).toHaveBeenCalledWith("a");
  expect(onHistoryApply).toHaveBeenCalledWith("a.dc.html", "undo");
});

it("写回失败时返回 false", async () => {
  const { history, session } = setup({ undo: ["old"] });
  session.writeNow.mockResolvedValue("failed");
  expect(await history.applyHistoryEntry("a", "undo")).toBe(false);
});

it("栈空或会话不存在时返回 false，不通知", async () => {
  const { history, onHistoryApply, onHistoryDrop } = setup();
  expect(await history.applyHistoryEntry("a", "undo")).toBe(false);
  expect(await history.applyHistoryEntry("other", "redo")).toBe(false);
  expect(onHistoryApply).not.toHaveBeenCalled();
  expect(onHistoryDrop).not.toHaveBeenCalled();
});
