// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { ResizeHandle } from "../../contracts/geometry";
import {
  canStartCanvasDrag,
  resizeRect,
  resizeRectKeepingAspect,
  selectionResizeLimits,
  transformPointBetweenRects,
  transformRectBetweenRects,
  unionRects,
} from "./resize";
import { angleBetweenPoints, resizeRotatedRect, rotatePoint, rotatedRectCorner, snapRotation } from "./rotation";

const handle = (x: ResizeHandle["x"], y: ResizeHandle["y"]): ResizeHandle => ({ x, y });
const none = { w: 0, h: 0 };
const unlimited = { w: Infinity, h: Infinity };

describe("resizeRect", () => {
  const rect = { x: 100, y: 100, w: 200, h: 100 };

  it("拖右下角只改尺寸", () => {
    expect(resizeRect(rect, handle("right", "bottom"), 30, 20, none, unlimited)).toEqual({ x: 100, y: 100, w: 230, h: 120 });
  });

  it("拖左上角时对边保持不动", () => {
    expect(resizeRect(rect, handle("left", "top"), -30, -20, none, unlimited)).toEqual({ x: 70, y: 80, w: 230, h: 120 });
  });

  it("尺寸受 min、max 限制，左边缘按实际尺寸补偿", () => {
    expect(resizeRect(rect, handle("left", null), 500, 0, { w: 50, h: 0 }, unlimited)).toEqual({ x: 250, y: 100, w: 50, h: 100 });
    expect(resizeRect(rect, handle("right", null), 500, 0, none, { w: 300, h: 1000 }).w).toBe(300);
  });

  it("手柄为 null 的方向不变", () => {
    expect(resizeRect(rect, handle(null, "bottom"), 99, 10, none, unlimited)).toEqual({ x: 100, y: 100, w: 200, h: 110 });
  });
});

describe("resizeRectKeepingAspect", () => {
  const rect = { x: 0, y: 0, w: 200, h: 100 };

  it("取变化比例较大的方向决定倍数，宽高比不变", () => {
    expect(resizeRectKeepingAspect(rect, handle("right", "bottom"), 100, 10, none, unlimited)).toEqual({ x: 0, y: 0, w: 300, h: 150 });
  });

  it("左上角缩放时右下角保持不动", () => {
    expect(resizeRectKeepingAspect(rect, handle("left", "top"), -100, 0, none, unlimited)).toEqual({ x: -100, y: -50, w: 300, h: 150 });
  });

  it("倍数被 min、max 限制", () => {
    expect(resizeRectKeepingAspect(rect, handle("right", "bottom"), 1000, 0, none, { w: 400, h: 400 })).toEqual({ x: 0, y: 0, w: 400, h: 200 });
    expect(resizeRectKeepingAspect(rect, handle("right", "bottom"), -190, 0, { w: 100, h: 20 }, unlimited)).toEqual({ x: 0, y: 0, w: 100, h: 50 });
  });
});

describe("unionRects", () => {
  it("没有矩形时返回 null，否则返回并集外框", () => {
    expect(unionRects([])).toBeNull();
    expect(
      unionRects([
        { x: 10, y: 10, w: 10, h: 10 },
        { x: -5, y: 30, w: 10, h: 20 },
      ]),
    ).toEqual({ x: -5, y: 10, w: 25, h: 40 });
  });
});

describe("transformPointBetweenRects / transformRectBetweenRects", () => {
  const from = { x: 0, y: 0, w: 100, h: 50 };
  const to = { x: 200, y: 100, w: 200, h: 100 };

  it("按比例把点与矩形映射到目标坐标系", () => {
    expect(transformPointBetweenRects({ x: 50, y: 25 }, from, to)).toEqual({ x: 300, y: 150 });
    expect(transformRectBetweenRects({ x: 10, y: 5, w: 20, h: 10 }, from, to)).toEqual({ x: 220, y: 110, w: 40, h: 20 });
  });

  it("来源宽或高为 0 时该方向不缩放", () => {
    const line = { x: 0, y: 0, w: 0, h: 50 };
    expect(transformPointBetweenRects({ x: 0, y: 25 }, line, to)).toEqual({ x: 200, y: 150 });
  });
});

describe("selectionResizeLimits", () => {
  it("由成员各自的 min、max 反推整体的尺寸范围", () => {
    const limits = selectionResizeLimits({ w: 200, h: 100 }, [
      { w: 100, h: 50, min: { w: 50, h: 40 }, max: { w: 400, h: 100 } },
      { w: 50, h: 50, min: { w: 40, h: 10 }, max: { w: 100, h: 500 } },
    ]);
    expect(limits).toEqual({ min: { w: 160, h: 80 }, max: { w: 400, h: 200 } });
  });

  it("没有限制时最大值为无穷，已经越界的成员不参与", () => {
    expect(selectionResizeLimits({ w: 10, h: 10 }, [{ w: 5, h: 5 }])).toEqual({ min: { w: 0, h: 0 }, max: { w: Infinity, h: Infinity } });
    const outOfRange = { w: 10, h: 10, min: { w: 20, h: 20 } };
    expect(selectionResizeLimits({ w: 10, h: 10 }, [outOfRange]).min).toEqual({ w: 0, h: 0 });
  });
});

describe("canStartCanvasDrag", () => {
  const makeEvent = (button: number, target: EventTarget | null) => ({ button, target, preventDefault: vi.fn() });

  it("非主键不开始拖动", () => {
    const event = makeEvent(2, document.body);
    expect(canStartCanvasDrag(event)).toBe(false);
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("点在按钮上不拖动，带 data-drag-surface 的除外", () => {
    const button = document.createElement("button");
    expect(canStartCanvasDrag(makeEvent(0, button))).toBe(false);
    button.setAttribute("data-drag-surface", "");
    const event = makeEvent(0, button);
    expect(canStartCanvasDrag(event)).toBe(true);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });

  it("可以拖动时让当前焦点元素失焦", () => {
    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    expect(document.activeElement).toBe(input);
    expect(canStartCanvasDrag(makeEvent(0, document.body))).toBe(true);
    expect(document.activeElement).not.toBe(input);
    input.remove();
  });
});

describe("snapRotation", () => {
  it("取整，接近直角（3 度内）吸到直角", () => {
    expect(snapRotation(37.6)).toBe(38);
    expect(snapRotation(88.2)).toBe(90);
    expect(snapRotation(93.5)).toBe(94);
  });

  it("结果归一到 (-180, 180]", () => {
    expect(snapRotation(270)).toBe(-90);
    expect(snapRotation(180)).toBe(180);
    expect(snapRotation(-190)).toBe(170);
  });

  it("按 15 度吸附", () => {
    expect(snapRotation(40, true)).toBe(45);
    expect(snapRotation(91, true)).toBe(90);
  });
});

describe("angleBetweenPoints / rotatePoint", () => {
  it("角度以屏幕坐标计，向右为 0、向下为 90", () => {
    expect(angleBetweenPoints(0, 0, 10, 0)).toBe(0);
    expect(angleBetweenPoints(0, 0, 0, 10)).toBe(90);
    expect(angleBetweenPoints(0, 0, -10, 0)).toBe(180);
  });

  it("顺时针旋转", () => {
    const rotated = rotatePoint({ x: 10, y: 0 }, { x: 0, y: 0 }, 90);
    expect(rotated.x).toBeCloseTo(0);
    expect(rotated.y).toBeCloseTo(10);
  });
});

describe("rotatedRectCorner（旋转矩形与区域是否相交）", () => {
  const rect = { x: 0, y: 0, w: 100, h: 20 };

  it("未旋转时等同矩形相交，含边缘接触", () => {
    expect(rotatedRectCorner(rect, 0, { x: 100, y: 0, w: 10, h: 10 })).toBe(true);
    expect(rotatedRectCorner(rect, 0, { x: 101, y: 0, w: 10, h: 10 })).toBe(false);
  });

  it("旋转 90 度后细长矩形变成竖向，原先相交的区域可能分离", () => {
    const area = { x: 45, y: -45, w: 10, h: 10 };
    expect(rotatedRectCorner(rect, 0, area)).toBe(false);
    expect(rotatedRectCorner(rect, 90, area)).toBe(true);
  });
});

describe("resizeRotatedRect", () => {
  const rect = { x: 100, y: 100, w: 200, h: 100 };

  it("角度为 0 时等同 resizeRect", () => {
    expect(resizeRotatedRect(rect, 0, handle("right", "bottom"), 30, 20, none, unlimited)).toEqual(
      resizeRect(rect, handle("right", "bottom"), 30, 20, none, unlimited),
    );
  });

  it("旋转 90 度后拖右边，屏幕上的位移沿竖直方向，左边缘在屏幕上不动", () => {
    const resized = resizeRotatedRect(rect, 90, handle("right", null), 0, 40, none, unlimited);
    expect(resized.w).toBeCloseTo(240);
    expect(resized.h).toBeCloseTo(100);
    const center = { x: resized.x + resized.w / 2, y: resized.y + resized.h / 2 };
    const before = rotatePoint({ x: rect.x, y: rect.y + rect.h / 2 }, { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }, 90);
    const after = rotatePoint({ x: resized.x, y: resized.y + resized.h / 2 }, center, 90);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("keepAspect 时宽高比不变", () => {
    const resized = resizeRotatedRect(rect, 30, handle("right", "bottom"), 50, 0, none, unlimited, true);
    expect(resized.w / resized.h).toBeCloseTo(2);
  });
});
