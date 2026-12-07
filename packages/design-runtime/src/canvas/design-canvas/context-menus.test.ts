import { afterEach, describe, expect, it, vi } from "vitest";
import { setUiLocale } from "@minedesign/contracts/ui-locale";
import { buildAnnotationContextMenu } from "./context-menus";
import type { CanvasSelection } from "../../editor/selection/canvas-selection";
import type { CanvasAnnotation } from "../../contracts/canvas";

afterEach(() => setUiLocale("en"));

function makeDeps(selection: CanvasSelection, annotations: CanvasAnnotation[]) {
  const selectBoardsAndNotes = vi.fn();
  return {
    deps: {
      selection: { current: selection },
      flipRefusal: () => undefined,
      flipSelection: { current: vi.fn() },
      editing: { current: true },
      selectBoardsAndNotes,
      duplicateObjects: { current: vi.fn() },
      deleteBoardsAndNotes: { current: vi.fn() },
      flipNotes: { current: vi.fn() },
      copyBoardsAndNotes: vi.fn(),
      pasteMenuItem: () => ({ label: "Paste", hotkey: "cmd+v", onClick: vi.fn() }),
      manifest: { current: { annotations } },
    },
    selectBoardsAndNotes,
  };
}

function makeSelection(notes: string[] = [], artboards: string[] = []): CanvasSelection {
  return {
    artboards: new Set(artboards),
    notes: new Set(notes),
    elements: new Map(),
    primary: notes[0] ?? artboards[0] ?? null,
  };
}

describe("buildAnnotationContextMenu", () => {
  const annotations: CanvasAnnotation[] = [
    { id: "note-1", kind: "note", x: 0, y: 0, w: 120, text: "A" },
    { id: "note-2", kind: "note", x: 140, y: 0, w: 120, text: "B" },
  ];

  it("单选便签时重复菜单显示本地化操作文案", () => {
    const { deps } = makeDeps(makeSelection(["note-1"]), annotations);
    const items = buildAnnotationContextMenu(deps, "note-1");
    const duplicate = items.find((item) => item.hotkey === "cmd+d");

    setUiLocale("en");
    expect(duplicate?.label).toBe("Duplicate");
    setUiLocale("zh-Hans");
    expect(duplicate?.label).toBe("创建副本");
  });

  it("多选对象时重复菜单包含对象数量后缀", () => {
    const { deps } = makeDeps(makeSelection(["note-1", "note-2"]), annotations);
    const items = buildAnnotationContextMenu(deps, "note-1");
    const duplicate = items.find((item) => item.hotkey === "cmd+d");

    setUiLocale("en");
    expect(duplicate?.label).toBe("Duplicate 2 objects");
    setUiLocale("zh-Hans");
    expect(duplicate?.label).toBe("创建副本 2 objects");
  });

  it("多选同时包含便签与画板时统计全部已选对象数", () => {
    const { deps } = makeDeps(makeSelection(["note-1"], ["board-a.html"]), annotations);
    const items = buildAnnotationContextMenu(deps, "note-1");
    const duplicate = items.find((item) => item.hotkey === "cmd+d");

    expect(duplicate?.label).toBe("Duplicate 2 objects");
  });

  it("空选区下右键未选中便签时先选中该便签并显示单选文案", () => {
    const { deps, selectBoardsAndNotes } = makeDeps(makeSelection(), annotations);
    const items = buildAnnotationContextMenu(deps, "note-1");
    const duplicate = items.find((item) => item.hotkey === "cmd+d");

    expect(selectBoardsAndNotes).toHaveBeenCalledTimes(1);
    expect(duplicate?.label).toBe("Duplicate");
  });
});
