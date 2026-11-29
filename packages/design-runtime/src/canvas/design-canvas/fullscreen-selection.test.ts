import { beforeAll, describe, expect, it } from "vitest";
import {
  emptyCanvasSelection,
  installEditorSelectionCanvasSelection,
  selectionFromParts,
} from "../../editor/selection/canvas-selection";
import { selectionStillInManifest } from "./fullscreen-selection";

beforeAll(() => installEditorSelectionCanvasSelection()());

const element = (tid: number) => ({ name: "Board", tids: [tid], rect: null, count: 1 });

describe("selectionStillInManifest", () => {
  it("对象都还在时原样恢复", () => {
    const saved = selectionFromParts(new Set(["a.dc.html"]), new Set(["n1"]), new Map(), null);
    const manifest = { artboards: [{ file: "a.dc.html" }], annotations: [{ id: "n1" }] };
    expect(selectionStillInManifest(saved, manifest)).toBe(saved);
  });

  it("去掉已删除的画板、便签以及已删除画板里的元素", () => {
    const saved = selectionFromParts(
      new Set(["a.dc.html", "gone.dc.html"]),
      new Set(["n1", "n2"]),
      new Map([["gone.dc.html", element(4)], ["b.dc.html", element(7)]]),
      "gone.dc.html",
    );
    const manifest = {
      artboards: [{ file: "a.dc.html" }, { file: "b.dc.html" }],
      annotations: [{ id: "n2" }],
    };
    const restored = selectionStillInManifest(saved, manifest);
    expect([...restored.artboards]).toEqual(["a.dc.html"]);
    expect([...restored.notes]).toEqual(["n2"]);
    expect([...restored.elements.keys()]).toEqual(["b.dc.html"]);
    expect(restored.primary).toBe("b.dc.html");
  });

  it("全部不在时得到空选中", () => {
    const saved = selectionFromParts(new Set(["gone.dc.html"]), new Set(), new Map(), null);
    expect(selectionStillInManifest(saved, { artboards: [] })).toBe(emptyCanvasSelection);
  });
});
