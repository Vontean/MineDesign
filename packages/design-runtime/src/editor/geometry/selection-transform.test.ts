import { beforeAll, describe, expect, it } from "vitest";
import type { Artboard, CanvasAnnotation } from "../../contracts/canvas";
import { installPlatformFileContent } from "../../platform/file-content";
import {
  annotationTransformSnapshot,
  artboardTransformSnapshot,
  rotateAnnotationAboutPoint,
  selectionScaleLimits,
  selectionTransformMembers,
  selectionUniformScaleTransform,
  transformAnnotationBounds,
  transformArtboardBounds,
  transformTouchedProperties,
  translatedSelectionTransform,
} from "./selection-transform";

beforeAll(() => {
  installPlatformFileContent()();
});

const both = { x: true, y: true };
const board = (extra: Partial<Artboard> = {}): Artboard => ({ file: "a.html", x: 100, y: 100, w: 400, h: 300, ...extra });
const rect = (extra: Partial<CanvasAnnotation> = {}): CanvasAnnotation =>
  ({ id: "r1", kind: "rect", x: 100, y: 100, w: 200, h: 100, ...extra }) as CanvasAnnotation;
const line = (): CanvasAnnotation => ({ id: "l1", kind: "line", x: 0, y: 0, x2: 100, y2: 50 });
const note = (): CanvasAnnotation => ({ id: "n1", kind: "note", x: 10, y: 20, w: 120, text: "hi" });

describe("transformTouchedProperties", () => {
  it("rotate 涉及位置与旋转，轴向变换按启用的轴给出坐标与尺寸字段", () => {
    expect([...transformTouchedProperties("rotate")].sort()).toEqual(["rotate", "x", "x2", "y", "y2"]);
    expect([...transformTouchedProperties({ x: true })].sort()).toEqual(["w", "x", "x2"]);
    expect([...transformTouchedProperties({ y: true })].sort()).toEqual(["h", "y", "y2"]);
    expect(transformTouchedProperties({}).size).toBe(0);
  });
});

describe("transform snapshots", () => {
  it("便签只有位置与旋转，无外框画板只有位置", () => {
    expect(annotationTransformSnapshot(note())).toEqual({ x: 10, y: 20, rotate: 0 });
    expect(artboardTransformSnapshot(board({ frameless: true }))).toEqual({ x: 100, y: 100 });
    expect(artboardTransformSnapshot(board())).toEqual({ x: 100, y: 100, w: 400, h: 300 });
  });
});

describe("transformArtboardBounds", () => {
  const from = { x: 0, y: 0, w: 1000, h: 1000 };

  it("整体平移只改位置，尺寸字段因取整后不变而被沿用", () => {
    const moved = transformArtboardBounds(board(), from, { x: 50, y: 20, w: 1000, h: 1000 }, both);
    expect(moved).toEqual({ x: 150, y: 120, w: 400, h: 300 });
  });

  it("按比例缩放，并把尺寸限制在 120 以上", () => {
    const scaled = transformArtboardBounds(board(), from, { x: 0, y: 0, w: 100, h: 100 }, both);
    expect(scaled).toEqual({ x: 10, y: 10, w: 120, h: 120 });
  });

  it("只返回启用的轴；无外框画板没有尺寸字段", () => {
    expect(transformArtboardBounds(board(), from, { x: 50, y: 20, w: 1000, h: 1000 }, { x: true })).toEqual({ x: 150, w: 400 });
    expect(transformArtboardBounds(board({ frameless: true }), from, { x: 50, y: 20, w: 2000, h: 2000 }, both)).toEqual({ x: 250, y: 220 });
  });
});

describe("transformAnnotationBounds", () => {
  const from = { x: 0, y: 0, w: 100, h: 100 };

  it("便签只移动位置", () => {
    expect(transformAnnotationBounds(note(), from, { x: 100, y: 0, w: 200, h: 200 }, both)).toEqual({ x: 120, y: 40 });
  });

  it("线条映射两个端点", () => {
    expect(transformAnnotationBounds(line(), from, { x: 10, y: 10, w: 200, h: 200 }, both)).toEqual({ x: 10, y: 10, x2: 210, y2: 110 });
  });

  it("图形的尺寸限制在最小值以上", () => {
    const shrunk = transformAnnotationBounds(rect({ x: 0, y: 0, w: 100, h: 100 }), from, { x: 0, y: 0, w: 0.001, h: 0.001 }, both);
    expect(shrunk.w).toBe(2);
    expect(shrunk.h).toBe(2);
    const image = { id: "i", kind: "image", x: 0, y: 0, w: 100, h: 100, src: "a.png" } as CanvasAnnotation;
    expect(transformAnnotationBounds(image, from, { x: 0, y: 0, w: 0.001, h: 0.001 }, both).w).toBe(16);
  });

  it("放大不超过画布上限 8000", () => {
    expect(transformAnnotationBounds(rect({ x: 0, y: 0 }), from, { x: 0, y: 0, w: 1e6, h: 1e6 }, both).w).toBe(8000);
  });
});

describe("rotateAnnotationAboutPoint", () => {
  it("线条绕 pivot 旋转两个端点", () => {
    const rotated = rotateAnnotationAboutPoint(line(), { x: 0, y: 0, w: 100, h: 50 }, { x: 0, y: 0 }, 90);
    expect(rotated).toEqual({ x: 0, y: 0, x2: -50, y2: 100 });
  });

  it("其他标注移动中心点并累加旋转角", () => {
    const shape = rect({ x: 0, y: 0, w: 100, h: 100, rotate: 10 });
    const rotated = rotateAnnotationAboutPoint(shape, { x: 0, y: 0, w: 100, h: 100 }, { x: 50, y: 50 }, 90);
    expect(rotated).toEqual({ x: 0, y: 0, rotate: 100 });
  });

  it("旋转角归一到 (-180, 180]", () => {
    const rotated = rotateAnnotationAboutPoint(rect({ rotate: 170 }), { x: 100, y: 100, w: 200, h: 100 }, { x: 200, y: 150 }, 20);
    expect(rotated.rotate).toBe(-170);
  });
});

describe("selectionScaleLimits", () => {
  it("由画板与图形的最小、最大尺寸反推倍数", () => {
    const limits = selectionScaleLimits({ w: 1000, h: 1000 }, [board({ w: 400, h: 400 })], [{ spec: rect(), box: { w: 100, h: 100 } }]);
    expect(limits.min).toEqual({ w: 300, h: 300 });
    expect(limits.max).toEqual({ w: 20000, h: 20000 });
  });

  it("线条与便签不参与，最小值不低于手柄命中区", () => {
    const limits = selectionScaleLimits({ w: 4, h: 100 }, [], [{ spec: line(), box: { w: 4, h: 100 } }]);
    expect(limits.min).toEqual({ w: 4, h: 8 });
    expect(limits.max).toEqual({ w: Infinity, h: Infinity });
  });
});

describe("selectionTransformMembers / translatedSelectionTransform", () => {
  const boards = [board()];
  const annotations: CanvasAnnotation[] = [line(), note(), rect()];

  it("记录每个成员的位置与不应变化的量", () => {
    const members = selectionTransformMembers(boards, annotations);
    expect(members.map((member) => member.id)).toEqual(["board:a.html", "l1", "n1", "r1"]);
    expect(members[0]).toEqual({ id: "board:a.html", at: [100, 100], fixed: [400, 300] });
    expect(members[1]).toEqual({ id: "l1", at: [0, 0, 100, 50], fixed: [] });
    expect(members[2]).toEqual({ id: "n1", at: [10, 20], fixed: [120, 0] });
  });

  it("整体平移后返回外框同步平移的快照，没有位移时返回快照本身", () => {
    const snapshot = { box: { x: 0, y: 0, w: 500, h: 400 }, members: selectionTransformMembers(boards, annotations) };
    expect(translatedSelectionTransform(snapshot, snapshot.members)).toBe(snapshot);
    const shifted = selectionTransformMembers([board({ x: 110, y: 90 })], [
      { ...line(), x: 10, y: -10, x2: 110, y2: 40 } as CanvasAnnotation,
      { ...note(), x: 20, y: 10 } as CanvasAnnotation,
      rect({ x: 110, y: 90 }),
    ]);
    expect(translatedSelectionTransform(snapshot, shifted)?.box).toEqual({ x: 10, y: -10, w: 500, h: 400 });
  });

  it("成员数量不同、位移不一致或尺寸变了都返回 null", () => {
    const snapshot = { box: { x: 0, y: 0, w: 500, h: 400 }, members: selectionTransformMembers(boards, annotations) };
    expect(translatedSelectionTransform(snapshot, [])).toBeNull();
    expect(translatedSelectionTransform(snapshot, snapshot.members.slice(1))).toBeNull();
    const resized = selectionTransformMembers([board({ w: 500 })], annotations);
    expect(translatedSelectionTransform(snapshot, resized)).toBeNull();
    const uneven = selectionTransformMembers([board({ x: 110 })], annotations);
    expect(translatedSelectionTransform(snapshot, uneven)).toBeNull();
  });
});

describe("selectionUniformScaleTransform", () => {
  it("起止矩形：以 origin 为中心的 1×1 对应以 point 为中心、边长 scale", () => {
    expect(selectionUniformScaleTransform({ x: 1, y: 2 }, { x: 10, y: 20 }, 3)).toEqual({
      from: { x: 1, y: 2, w: 1, h: 1 },
      to: { x: 10, y: 20, w: 3, h: 3 },
    });
  });
});
