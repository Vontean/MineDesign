import { describe, expect, it } from "vitest";
import {
  applyHostSelectionResponse,
  createCanvasSelection,
  emptyCanvasSelection,
  filterSelectedArtboards,
  HostValue,
  mergeCanvasSelection,
  promoteToArtboardSelection,
  reconcileSelectedElementIds,
  selectionFromArtboards,
  selectionFromElements,
  setCanvasElementSelection,
  toggleCanvasElementIds,
  toggleCanvasSelection,
  updateCanvasElementSelection,
  type ElementSelectionEntry,
} from "./canvas-selection";

const entry = (name: string, tids: number[]): ElementSelectionEntry => ({ name, tids, rect: null, count: tids.length });
const boards = (...files: string[]) => new Set(files);

describe("画布选区", () => {
  it("全空时返回共用的空选区", () => {
    expect(createCanvasSelection(new Set(), new Set(), new Map(), null)).toBe(emptyCanvasSelection);
    expect(setCanvasElementSelection(selectionFromArtboards(boards("a.dc.html")), "a.dc.html", null, false)).toBe(
      emptyCanvasSelection,
    );
  });

  it("primary 不在元素选区里时取第一个有元素的画板", () => {
    const selection = createCanvasSelection(
      new Set(),
      new Set(),
      new Map([["a.dc.html", entry("a", [1])], ["b.dc.html", entry("b", [2])]]),
      "gone.dc.html",
    );
    expect(selection.primary).toBe("a.dc.html");
  });

  it("再选已选画板里没选过的元素时升级为选中整个画板", () => {
    const selection = selectionFromArtboards(boards("a.dc.html"));
    const next = setCanvasElementSelection(selection, "a.dc.html", entry("a", [5]), true);
    expect(next).toBe(selection);
    expect(next.elements.size).toBe(0);
  });

  it("升级为整个画板时丢掉该画板的元素选区，其他画板保留", () => {
    const selection = createCanvasSelection(
      boards("b.dc.html"),
      new Set(),
      new Map([["a.dc.html", entry("a", [1])], ["c.dc.html", entry("c", [3])]]),
      "a.dc.html",
    );
    const next = promoteToArtboardSelection(selection, "a.dc.html");
    expect([...next.artboards]).toEqual(["b.dc.html", "a.dc.html"]);
    expect([...next.elements.keys()]).toEqual(["c.dc.html"]);
  });

  it("切换元素：已选的取消、未选的加入，全部取消后清除该画板", () => {
    const selected = selectionFromElements("a.dc.html", entry("a", [1, 2]));
    const toggled = toggleCanvasElementIds(selected, "a.dc.html", [2, 3], { name: "a" });
    expect(toggled.elements.get("a.dc.html")?.tids).toEqual([1, 3]);
    const cleared = toggleCanvasElementIds(selected, "a.dc.html", [1, 2], { name: "a" });
    expect(cleared).toBe(emptyCanvasSelection);
  });

  it("更新元素选区时写入数量，空数组表示取消", () => {
    const next = updateCanvasElementSelection(emptyCanvasSelection, "a.dc.html", [4, 5], { name: "a" });
    expect(next.elements.get("a.dc.html")).toEqual({ name: "a", tids: [4, 5], rect: null, count: 2 });
    expect(next.primary).toBe("a.dc.html");
    expect(updateCanvasElementSelection(next, "a.dc.html", [], { name: "a" })).toBe(emptyCanvasSelection);
  });

  it("切换画板时，新选中的画板丢掉自己的元素选区", () => {
    const selection = createCanvasSelection(
      boards("a.dc.html"),
      new Set(),
      new Map([["a.dc.html", entry("a", [1])], ["b.dc.html", entry("b", [2])]]),
      "b.dc.html",
    );
    const next = toggleCanvasSelection(selection, { files: ["b.dc.html"], notes: ["n1"] });
    expect([...next.artboards]).toEqual(["a.dc.html", "b.dc.html"]);
    expect([...next.notes]).toEqual(["n1"]);
    expect([...next.elements.keys()]).toEqual(["a.dc.html"]);
    expect(toggleCanvasSelection(next, { files: ["b.dc.html"], notes: [] }).artboards.has("b.dc.html")).toBe(false);
  });

  it("框选合并：普通模式替换，切换模式逐项增减", () => {
    const current = createCanvasSelection(new Set(), new Set(), new Map([["a.dc.html", entry("a", [1, 2])]]));
    const incoming = { files: [], notes: ["n1"], elements: new Map([["a.dc.html", entry("a", [2, 3])]]) };
    const replaced = mergeCanvasSelection(current, incoming, false);
    expect(replaced.elements.get("a.dc.html")?.tids).toEqual([2, 3]);
    expect([...replaced.notes]).toEqual(["n1"]);
    const toggled = mergeCanvasSelection(current, incoming, true);
    expect(toggled.elements.get("a.dc.html")?.tids).toEqual([1, 3]);
  });

  it("过滤画板：没有变化时返回原对象，有变化时同步丢掉其元素", () => {
    const selection = createCanvasSelection(
      boards("a.dc.html", "gone.dc.html"),
      new Set(),
      new Map([["gone.dc.html", entry("gone", [1])]]),
    );
    expect(filterSelectedArtboards(selection, () => true)).toBe(selection);
    const kept = filterSelectedArtboards(selection, (file) => file === "a.dc.html");
    expect([...kept.artboards]).toEqual(["a.dc.html"]);
    expect(kept.elements.size).toBe(0);
  });
});

describe("画板重新解析后的选区同步", () => {
  const selection = selectionFromElements("a.dc.html", entry("a", [1, 2]));

  it("元素序号不变时原样返回，且已是聚焦画板时不再通知", () => {
    const result = reconcileSelectedElementIds(selection, "a.dc.html", (tids) => tids, "a.dc.html");
    expect(result.next).toBe(selection);
    expect(result.tell).toBeNull();
  });

  it("元素序号变化时更新并通知新的序号", () => {
    const result = reconcileSelectedElementIds(selection, "a.dc.html", (tids) => tids.map((tid) => tid + 10), "a.dc.html");
    expect(result.next.elements.get("a.dc.html")?.tids).toEqual([11, 12]);
    expect(result.tell).toEqual([11, 12]);
  });

  it("部分元素消失时只保留还在的元素，数量随之更新", () => {
    const result = reconcileSelectedElementIds(selection, "a.dc.html", (tids) => [tids[0], null], null);
    expect(result.next.elements.get("a.dc.html")).toMatchObject({ tids: [1], count: 1 });
  });

  it("全部消失时取消该画板的元素选区", () => {
    const result = reconcileSelectedElementIds(selection, "a.dc.html", () => [null, null], "a.dc.html");
    expect(result.next).toBe(emptyCanvasSelection);
    expect(result.tell).toBeNull();
  });

  it("画板组件已换名时不动选区也不通知", () => {
    const stale = selectionFromElements("a.dc.html", entry("old-name", [1]));
    const result = reconcileSelectedElementIds(stale, "a.dc.html", (tids) => tids, "b.dc.html");
    expect(result.next).toBe(stale);
    expect(result.tell).toBeNull();
  });
});

describe("画板脚本回报选区", () => {
  const selected = selectionFromElements("a.dc.html", entry("a", [1]));

  it("直接点选：替换整个选区", () => {
    const outcome = applyHostSelectionResponse(selected, "b.dc.html", { entry: entry("b", [7]), additive: false });
    expect(outcome.kind).toBe("apply");
    if (outcome.kind === "apply") expect([...outcome.next.elements.keys()]).toEqual(["b.dc.html"]);
  });

  it("叠加点选落在已选画板里时升级为整个画板，并要求画板清除自己的选框", () => {
    const withBoard = createCanvasSelection(boards("a.dc.html"), new Set(), new Map());
    const outcome = applyHostSelectionResponse(withBoard, "a.dc.html", { entry: entry("a", [9]), additive: true });
    expect(outcome).toMatchObject({ kind: "apply", pushback: "clear" });
  });

  it("回执：画布已有该画板的元素选区时直接采用", () => {
    const outcome = applyHostSelectionResponse(selected, "a.dc.html", { entry: entry("a", [1, 2]), re: HostValue + "1" });
    expect(outcome.kind).toBe("apply");
    if (outcome.kind === "apply") expect(outcome.next.elements.get("a.dc.html")?.tids).toEqual([1, 2]);
  });

  it("回执：画布没有对应选区时要求重新确认", () => {
    expect(applyHostSelectionResponse(selected, "b.dc.html", { entry: entry("b", [1]), re: HostValue + "2" })).toEqual({
      kind: "confirm",
    });
    expect(applyHostSelectionResponse(selected, "a.dc.html", { entry: null, re: HostValue + "3" })).toEqual({
      kind: "confirm",
    });
  });
});
