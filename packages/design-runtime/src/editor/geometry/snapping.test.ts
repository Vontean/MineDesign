import { describe, expect, it } from "vitest";
import type { ResizeHandle } from "../../contracts/geometry";
import { snapCanvasDrag, preserveUnroundedDragPosition, canvasSnapReferenceLines, canvasSnapReferenceObjects, snapEqualObjectGaps } from "./canvas-snapping";
import {
  activeResizeGuides,
  createElementEditId,
  rectangleSnapGuides,
  snapResize,
  snapTranslation,
  type SnapGuide,
} from "./snapping";

const handle = (x: ResizeHandle["x"], y: ResizeHandle["y"]): ResizeHandle => ({ x, y });
const edgeX = (pos: number): SnapGuide => ({ axis: "x", pos, kind: "edge" });
const edgeY = (pos: number): SnapGuide => ({ axis: "y", pos, kind: "edge" });

describe("createElementEditId", () => {
  it("以序号结尾，同一序号的两次结果不同", () => {
    const first = createElementEditId(3);
    expect(first.startsWith("d")).toBe(true);
    expect(first.endsWith("-3")).toBe(true);
    expect(createElementEditId("a")).not.toBe(createElementEditId("a"));
  });
});

describe("rectangleSnapGuides", () => {
  it("每个矩形给出 x、y 各三条线：两条边缘与一条中线", () => {
    expect(rectangleSnapGuides([{ x: 10, y: 20, w: 40, h: 60 }])).toEqual([
      { axis: "x", pos: 10, kind: "edge" },
      { axis: "x", pos: 30, kind: "center" },
      { axis: "x", pos: 50, kind: "edge" },
      { axis: "y", pos: 20, kind: "edge" },
      { axis: "y", pos: 50, kind: "center" },
      { axis: "y", pos: 80, kind: "edge" },
    ]);
  });
});

describe("snapTranslation", () => {
  const rect = { x: 100, y: 100, w: 40, h: 20 };

  it("阈值内吸到最近的边缘线，修正量只出现在命中的轴", () => {
    const result = snapTranslation(rect, [edgeX(97), edgeX(150)], 5);
    expect(result).toEqual({ dx: -3, dy: 0, guides: [edgeX(97)] });
  });

  it("超出阈值不吸附", () => {
    expect(snapTranslation(rect, [edgeX(90)], 5)).toEqual({ dx: 0, dy: 0, guides: [] });
  });

  it("矩形的边缘只吸边缘线，中线只吸中线", () => {
    const centerGuide: SnapGuide = { axis: "x", pos: 122, kind: "center" };
    expect(snapTranslation(rect, [centerGuide], 5)).toEqual({ dx: 2, dy: 0, guides: [centerGuide] });
    const mismatched: SnapGuide = { axis: "x", pos: 101, kind: "center" };
    expect(snapTranslation(rect, [mismatched], 0).guides).toEqual([]);
  });

  it("距离相同时中线优先", () => {
    const edge = edgeX(98);
    const center: SnapGuide = { axis: "x", pos: 122, kind: "center" };
    expect(snapTranslation(rect, [edge, center], 5).guides).toEqual([center]);
  });

  it("enabledAxes 关掉的轴不吸附", () => {
    const result = snapTranslation(rect, [edgeX(98), edgeY(103)], 5, { x: false, y: true });
    expect(result).toEqual({ dx: 0, dy: 3, guides: [edgeY(103)] });
  });

  it("忽略位置不是有限数的参考线", () => {
    expect(snapTranslation(rect, [edgeX(Number.NaN), edgeX(Infinity)], 1000).guides).toEqual([]);
  });
});

describe("snapResize", () => {
  const rect = { x: 0, y: 0, w: 100, h: 50 };

  it("拖动右边时让右边缘吸到参考线，返回吸附后的位移", () => {
    const result = snapResize(rect, handle("right", null), 8, 3, [edgeX(110)], 5);
    expect(result).toEqual({ dx: 10, dy: 3, guides: [edgeX(110)] });
  });

  it("拖动左上角时两个方向分别吸附", () => {
    const result = snapResize(rect, handle("left", "top"), -9, -4, [edgeX(-10), edgeY(-5)], 3);
    expect(result.dx).toBe(-10);
    expect(result.dy).toBe(-5);
    expect(result.guides).toHaveLength(2);
  });

  it("手柄为 null 的方向与中线不参与", () => {
    const center: SnapGuide = { axis: "x", pos: 108, kind: "center" };
    expect(snapResize(rect, handle("right", null), 8, 0, [center], 5)).toEqual({ dx: 8, dy: 0, guides: [] });
    expect(snapResize(rect, handle(null, "bottom"), 8, 0, [edgeX(108)], 5).guides).toEqual([]);
  });
});

describe("activeResizeGuides", () => {
  it("保留与正在拖动的边对齐（0.5 以内）的参考线", () => {
    const rect = { x: 0, y: 0, w: 100, h: 50 };
    const guides = [edgeX(100.4), edgeX(101), edgeY(50), edgeY(0)];
    expect(activeResizeGuides(rect, handle("right", "bottom"), guides)).toEqual([edgeX(100.4), edgeY(50)]);
    expect(activeResizeGuides(rect, handle(null, null), guides)).toEqual([]);
  });
});

describe("snapCanvasDrag", () => {
  const box = { x: 0, y: 0, w: 100, h: 100 };

  it("没有吸附环境或被禁用时原样返回", () => {
    expect(snapCanvasDrag(7, 9, null, 5)).toEqual({ dx: 7, dy: 9, guides: [], gaps: [] });
    expect(snapCanvasDrag(7, 9, { box, lines: [edgeX(8)] }, 5, true)).toEqual({ dx: 7, dy: 9, guides: [], gaps: [] });
  });

  it("吸到参考线时位移被修正", () => {
    const result = snapCanvasDrag(197, 0, { box, lines: [edgeX(300)] }, 5);
    expect(result).toEqual({ dx: 200, dy: 0, guides: [edgeX(300)], gaps: [] });
  });

  it("放在两个邻居正中间时给出等间距标注", () => {
    const boxes = [
      { x: 0, y: 0, w: 100, h: 100 },
      { x: 300, y: 0, w: 100, h: 100 },
    ];
    const result = snapCanvasDrag(
      0,
      0,
      { box: { x: 148, y: 0, w: 100, h: 100 }, lines: [], boxes },
      5,
    );
    expect(result.dx).toBe(2);
    expect(result.gaps.map((gap) => [gap.axis, gap.from, gap.to, gap.label])).toEqual([
      ["x", 100, 150, "50"],
      ["x", 250, 300, "50"],
    ]);
  });
});

describe("snapEqualObjectGaps", () => {
  it("延续一排：与已有一对邻居的间隔相同", () => {
    const neighbors = [
      { x: 0, y: 0, w: 100, h: 100 },
      { x: 150, y: 0, w: 100, h: 100 },
    ];
    const result = snapEqualObjectGaps({ x: 302, y: 0, w: 100, h: 100 }, neighbors, 5);
    expect(result.dx).toBe(-2);
    expect(result.dy).toBe(0);
    expect(result.gaps.length).toBeGreaterThan(0);
    expect(result.gaps.every((gap) => gap.axis === "x" && gap.label === "50")).toBe(true);
  });

  it("交叉轴不重叠的对象不算邻居", () => {
    const neighbors = [
      { x: 0, y: 500, w: 100, h: 100 },
      { x: 300, y: 500, w: 100, h: 100 },
    ];
    expect(snapEqualObjectGaps({ x: 148, y: 0, w: 100, h: 100 }, neighbors, 5)).toEqual({ dx: 0, dy: 0, gaps: [] });
  });

  it("偏差超过容差不吸附", () => {
    const neighbors = [
      { x: 0, y: 0, w: 100, h: 100 },
      { x: 300, y: 0, w: 100, h: 100 },
    ];
    expect(snapEqualObjectGaps({ x: 160, y: 0, w: 100, h: 100 }, neighbors, 5).gaps).toEqual([]);
  });
});

describe("canvasSnapReference*", () => {
  const boards = [
    { file: "a.html", x: 0, y: 0, w: 10, h: 10 },
    { file: "b.html", x: 100, y: 0, w: 10, h: 10 },
  ];
  const notes = [{ id: "n1", x: 0, y: 50, w: 10, h: 10 }];
  const selection = { files: new Set(["a.html"]), notes: new Set(["n1"]) };

  it("默认排除正在拖动的画板与便签，includeSelected 时全部保留", () => {
    expect(canvasSnapReferenceObjects(boards, notes, selection, false)).toEqual([boards[1]]);
    expect(canvasSnapReferenceObjects(boards, notes, selection, true)).toHaveLength(3);
  });

  it("参考线数量是对象数乘 6", () => {
    expect(canvasSnapReferenceLines(boards, notes, selection, false)).toHaveLength(6);
    expect(canvasSnapReferenceLines(boards, notes, selection, true)).toHaveLength(18);
  });
});

describe("preserveUnroundedDragPosition", () => {
  it("吸附结果只是原坐标四舍五入时保留原来的小数", () => {
    expect(preserveUnroundedDragPosition({ x: 10.3, y: 20.7 }, { x: 10, y: 21 })).toEqual({ x: 10.3, y: 20.7 });
  });

  it("吸附到别的位置时采用吸附结果", () => {
    expect(preserveUnroundedDragPosition({ x: 10.3, y: 20.7 }, { x: 40, y: 21 })).toEqual({ x: 40, y: 20.7 });
  });
});
