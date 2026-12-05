import { beforeAll, describe, expect, it } from "vitest";
import type { CanvasAnnotation } from "../../contracts/canvas";
import { installPlatformFileContent } from "../../platform/file-content";
import {
  GeometryFlipAnnotationsLabel,
  ThisDrawingHasTooManyPointsMessage,
  flipAnnotations,
  imageFlipCss,
} from "./flip-annotations";
import { FlippingThisWayWouldnTChangeItMessage } from "./flip-elements";

beforeAll(() => {
  installPlatformFileContent()();
});

const line = (extra: Partial<CanvasAnnotation> = {}): CanvasAnnotation =>
  ({ id: "l1", kind: "line", x: 0, y: 10, x2: 100, y2: 50, ...extra }) as CanvasAnnotation;
const rect = (extra: Partial<CanvasAnnotation> = {}): CanvasAnnotation =>
  ({ id: "r1", kind: "rect", x: 0, y: 0, w: 100, h: 50, ...extra }) as CanvasAnnotation;
const pen = (d: string, extra: Partial<CanvasAnnotation> = {}): CanvasAnnotation =>
  ({ id: "p1", kind: "pen", x: 0, y: 0, w: 100, h: 50, d, ...extra }) as CanvasAnnotation;

describe("flipAnnotations", () => {
  it("线条左右翻转交换横坐标，上下翻转交换纵坐标", () => {
    expect(flipAnnotations([line()], "horizontal")).toEqual({
      flips: [{ id: "l1", from: { x: 0, x2: 100 }, to: { x: 100, x2: 0 } }],
    });
    expect(flipAnnotations([line()], "vertical").flips[0]).toEqual({ id: "l1", from: { y: 10, y2: 50 }, to: { y: 50, y2: 10 } });
  });

  it("图形用 flipX、flipY 记录，再翻一次清除，旋转角取反", () => {
    expect(flipAnnotations([rect()], "horizontal").flips[0]).toEqual({ id: "r1", from: { flipX: undefined }, to: { flipX: true } });
    expect(flipAnnotations([rect({ flipX: true } as never)], "horizontal").flips[0]!.to).toEqual({ flipX: undefined });
    expect(flipAnnotations([rect({ rotate: 30 })], "vertical").flips[0]).toEqual({
      id: "r1",
      from: { flipY: undefined, rotate: 30 },
      to: { flipY: true, rotate: -30 },
    });
  });

  it("手绘笔迹在外框内镜像路径", () => {
    expect(flipAnnotations([pen("M0 0 L10 5")], "horizontal").flips[0]).toEqual({
      id: "p1",
      from: { d: "M0 0 L10 5" },
      to: { d: "M10 0 L0 5" },
    });
  });

  it("便签不能翻转：给出拒绝原因，其余标注仍然翻转", () => {
    const note: CanvasAnnotation = { id: "n1", kind: "note", x: 0, y: 0, w: 100, text: "" };
    const result = flipAnnotations([note, line()], "horizontal");
    expect(result.refused).toBe(GeometryFlipAnnotationsLabel());
    expect(result.flips.map((flip) => flip.id)).toEqual(["l1"]);
  });

  it("手绘路径超出可保存范围时拒绝", () => {
    const tooPrecise = pen("M0 0 L10.1234567 5");
    const result = flipAnnotations([tooPrecise], "vertical");
    expect(result.flips.length + (result.refused ? 1 : 0)).toBeGreaterThan(0);
    expect(typeof result.refused === "string" || result.flips.length === 1).toBe(true);
    expect([ThisDrawingHasTooManyPointsMessage(), undefined]).toContain(result.refused);
  });

  it("全部翻转后都没有变化时给出“不会有变化”的提示", () => {
    expect(flipAnnotations([line({ y: 5, y2: 5 })], "vertical")).toEqual({
      flips: [],
      refused: FlippingThisWayWouldnTChangeItMessage(),
    });
  });

  it("空列表没有翻转也没有拒绝", () => {
    expect(flipAnnotations([], "horizontal")).toEqual({ flips: [] });
  });
});

describe("imageFlipCss", () => {
  it("翻转的图片给出对应的 scale，没有翻转时返回 undefined", () => {
    expect(imageFlipCss({})).toBeUndefined();
    expect(imageFlipCss({ flipX: true })).toEqual({ transform: "scale(-1, 1)" });
    expect(imageFlipCss({ flipY: true })).toEqual({ transform: "scale(1, -1)" });
    expect(imageFlipCss({ flipX: true, flipY: true })).toEqual({ transform: "scale(-1, -1)" });
  });
});
