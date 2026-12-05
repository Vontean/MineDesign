import { describe, expect, it } from "vitest";
import { fitPenCurve, flattenCubicPath, parsePenPath, penPathBounds, serializePenPath } from "./pen";

describe("fitPenCurve", () => {
  it("去重后少于两个点返回 null，两个点是直线", () => {
    expect(fitPenCurve([], 1)).toBeNull();
    expect(fitPenCurve([[3, 3], [3, 3]], 1)).toBeNull();
    expect(fitPenCurve([[0, 0], [0, 0], [10, 5]], 1)).toEqual([0, 0, 10, 5]);
  });

  it("多点拟合成三次曲线：起点与终点保持，之后每段 6 个数", () => {
    const arc: Array<[number, number]> = [];
    for (let step = 0; step <= 20; step++) arc.push([step * 5, Math.sin((step / 20) * Math.PI) * 40]);
    const fitted = fitPenCurve(arc, 1);
    expect(fitted).not.toBeNull();
    const coords = fitted as number[];
    expect(coords.slice(0, 2)).toEqual([0, 0]);
    expect(coords.slice(-2)[0]).toBeCloseTo(100);
    expect(coords.slice(-1)[0]).toBeCloseTo(0);
    expect((coords.length - 2) % 6).toBe(0);
  });

  it("共线点也能拟合，结果各点落在原直线上", () => {
    const coords = fitPenCurve([[0, 0], [10, 10], [20, 20], [30, 30]], 0.5) as number[];
    for (let index = 0; index < coords.length; index += 2) expect(coords[index]).toBeCloseTo(coords[index + 1]);
  });
});

describe("serializePenPath", () => {
  it("4 个数写成直线，其余写成三次曲线", () => {
    expect(serializePenPath([0, 0, 10, 5], 2)).toBe("M0 0 L10 5");
    expect(serializePenPath([0, 0, 1, 2, 3, 4, 5, 6], 2)).toBe("M0 0 C1 2 3 4 5 6");
  });

  it("按小数位四舍五入并去掉多余的 0，负零写成 0", () => {
    expect(serializePenPath([0.123456, 1.5, 2, 3.10004], 2)).toBe("M0.12 1.5 L2 3.1");
    expect(serializePenPath([-0.0001, 0, 1, 1], 2)).toBe("M0 0 L1 1");
  });
});

describe("penPathBounds", () => {
  it("返回外框与以左上角为原点的路径", () => {
    expect(penPathBounds([10, 20, 40, 60], 2)).toEqual({ x: 10, y: 20, w: 30, h: 40, d: "M0 0 L30 40" });
  });

  it("外框包含曲线的控制点", () => {
    const bounds = penPathBounds([0, 0, 50, -10, 60, 30, 100, 20], 1);
    expect(bounds.x).toBe(0);
    expect(bounds.y).toBe(-10);
    expect(bounds.w).toBe(100);
    expect(bounds.h).toBe(40);
  });
});

describe("flattenCubicPath", () => {
  it("直线原样复制", () => {
    const line = [0, 0, 5, 5];
    const copy = flattenCubicPath(line);
    expect(copy).toEqual(line);
    expect(copy).not.toBe(line);
  });

  it("在轴向极值处拆开：拱形曲线拆成两段", () => {
    const arch = [0, 0, 0, 100, 100, 100, 100, 0];
    const flattened = flattenCubicPath(arch);
    expect(flattened.length).toBeGreaterThan(arch.length);
    expect(flattened.slice(0, 2)).toEqual([0, 0]);
    expect(flattened.slice(-2)).toEqual([100, 0]);
    expect((flattened.length - 2) % 6).toBe(0);
  });

  it("本来就单调的曲线不拆分", () => {
    const smooth = [0, 0, 10, 10, 20, 20, 30, 30];
    expect(flattenCubicPath(smooth)).toEqual(smooth);
  });
});

describe("parsePenPath", () => {
  it("直线路径展开成点，起点 move 为 true", () => {
    expect(parsePenPath("M0 0 L10 5 L20 -5.5")).toEqual([
      { move: true, x: 0, y: 0 },
      { move: false, x: 10, y: 5 },
      { move: false, x: 20, y: -5.5 },
    ]);
  });

  it("每个 M 命令开始新笔画", () => {
    const points = parsePenPath("M0 0 L1 1 M5 5 L6 6");
    expect(points.map((point) => point.move)).toEqual([true, false, true, false]);
  });

  it("曲线按 curveSteps 采样，终点与路径终点重合", () => {
    const points = parsePenPath("M0 0 C0 10 10 10 10 0", 4);
    expect(points).toHaveLength(5);
    expect(points[4].x).toBeCloseTo(10);
    expect(points[4].y).toBeCloseTo(0);
  });

  it("无法识别的内容被忽略", () => {
    expect(parsePenPath("")).toEqual([]);
    expect(parsePenPath("garbage")).toEqual([]);
  });

  it("与 serializePenPath 互为往返（直线）", () => {
    const coords = [3, 4, 30, 40];
    expect(parsePenPath(serializePenPath(coords, 2)).map((point) => [point.x, point.y])).toEqual([[3, 4], [30, 40]]);
  });
});
