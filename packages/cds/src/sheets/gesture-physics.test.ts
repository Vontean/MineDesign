import { describe, expect, it } from "vitest";
import {
  calculateSheetDetents,
  calculateSheetPosition,
  settleSheetGesture,
} from "./gesture-physics";

const detents = calculateSheetDetents(400, 800, 0.9, true);

describe("表单手势物理", () => {
  it("按默认与加高停靠点计算位置，并给超出部分加阻尼", () => {
    expect(calculateSheetPosition(detents, 300)).toEqual({
      height: 400,
      slide: 100,
      shown: 0.75,
    });
    expect(calculateSheetPosition(detents, 500)).toEqual({
      height: 500,
      slide: 0,
      shown: 1,
    });
    const overshoot = calculateSheetPosition(detents, detents.tall + 100);
    expect(overshoot.height).toBeGreaterThan(detents.tall);
    expect(overshoot.height).toBeLessThan(detents.tall + 100);
  });

  it("快速下滑默认停靠点时收起，否则回到最近停靠点", () => {
    expect(
      settleSheetGesture(detents, {
        detent: "default",
        rawAtGrab: 500,
        rawAtRelease: 100,
        caughtSlide: 0,
        velocity: 1,
        commit: true,
      }),
    ).toEqual({ dismiss: true, detent: "default" });

    expect(
      settleSheetGesture(detents, {
        detent: "default",
        rawAtGrab: 500,
        rawAtRelease: 500 + 60,
        caughtSlide: 0,
        velocity: 0,
        commit: true,
      }),
    ).toEqual({ dismiss: false, detent: "tall" });
  });
});
