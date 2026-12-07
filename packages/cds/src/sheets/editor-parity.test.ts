import { describe, expect, it } from "vitest";
import {
  calculateSheetDetents,
  calculateSheetPosition,
  inverseRubberBandDistance,
  rubberBandDistance,
  settleSheetGesture,
  sheetGestureConstants,
  sheetPositionToRawHeight,
} from "./gesture-physics";
import {
  halfHeightFraction,
  SheetsLayoutConstant,
  SheetsLayoutCss,
  halfHeightViewportCss,
} from "./layout";
import { SheetsPopupStackDelayMs, SheetsPopupStackLimit } from "./popup-stack";
import { DurationSheetValue } from "../platform/reduced-motion";

// 设计系统 foundation.tsx 合并前的旧实现，用于核对共享包与它逐函数等价。
const legacyDragSettings = {
  detentThreshold: 40,
  dismissFraction: 0.25,
  flingVelocity: 0.8,
  rubberBand: 0.55,
  overshootRoom: 0.5,
};
function legacyRubberBandDistance(distance: number, room: number): number {
  return distance <= 0 || room <= 0
    ? 0
    : (1 - 1 / ((distance * legacyDragSettings.rubberBand) / room + 1)) * room;
}
function legacyInverseRubberBandDistance(distance: number, room: number): number {
  return distance <= 0 || room <= 0
    ? 0
    : ((1 / (1 - Math.min(distance, room * 0.9) / room) - 1) * room) /
        legacyDragSettings.rubberBand;
}
function legacySheetBounds(
  restHeight: number,
  availableHeight: number,
  maximumHeightFraction: number,
  canGrow: boolean,
): { rest: number; tall: number; room: number } {
  let maximumHeight = Math.max(availableHeight * maximumHeightFraction, restHeight),
    tallHeight =
      !canGrow || maximumHeight - restHeight < legacyDragSettings.detentThreshold
        ? restHeight
        : maximumHeight;
  return {
    rest: restHeight,
    tall: tallHeight,
    room: Math.max(
      0,
      (availableHeight - tallHeight) * legacyDragSettings.overshootRoom,
    ),
  };
}
function legacyDragGeometry(
  bounds: { rest: number; tall: number; room: number },
  rawHeight: number,
): { height: number; slide: number; shown: number } {
  if (rawHeight > bounds.tall)
    return {
      height: bounds.tall + legacyRubberBandDistance(rawHeight - bounds.tall, bounds.room),
      slide: 0,
      shown: 1,
    };
  if (rawHeight >= bounds.rest) return { height: rawHeight, slide: 0, shown: 1 };
  let slide = bounds.rest - rawHeight;
  return {
    height: bounds.rest,
    slide,
    shown: 1 - Math.min(1, slide / Math.max(1, bounds.rest)),
  };
}
function legacyRecoverRawSheetHeight(
  bounds: { rest: number; tall: number; room: number },
  height: number,
  slide: number,
): number {
  if (height > bounds.tall)
    return bounds.tall + legacyInverseRubberBandDistance(height - bounds.tall, bounds.room);
  return Math.min(height, bounds.tall) - Math.max(0, slide);
}
function legacySheetRelease(
  bounds: { rest: number; tall: number; room: number },
  release: {
    detent: "default" | "tall";
    rawAtGrab: number;
    rawAtRelease: number;
    caughtSlide: number;
    velocity: number;
    commit: boolean;
  },
): { dismiss: boolean; detent: "default" | "tall" } {
  let { slide } = legacyDragGeometry(bounds, release.rawAtRelease),
    dismiss =
      release.commit &&
      slide > 0 &&
      (slide - release.caughtSlide > bounds.rest * legacyDragSettings.dismissFraction ||
        (release.detent === "default" && release.velocity > legacyDragSettings.flingVelocity));
  if (!release.commit || dismiss) return { dismiss, detent: release.detent };
  if (release.rawAtGrab > bounds.rest && release.rawAtGrab < bounds.tall) {
    let delta = release.rawAtRelease - release.rawAtGrab;
    if (delta > legacyDragSettings.detentThreshold && bounds.tall > bounds.rest)
      return { dismiss: false, detent: "tall" };
    if (delta < -legacyDragSettings.detentThreshold)
      return { dismiss: false, detent: "default" };
    return { dismiss: false, detent: release.detent };
  }
  if (
    release.detent === "default" &&
    bounds.tall > bounds.rest &&
    release.rawAtRelease > bounds.rest + legacyDragSettings.detentThreshold
  )
    return { dismiss: false, detent: "tall" };
  if (
    release.detent === "tall" &&
    release.rawAtRelease < bounds.tall - legacyDragSettings.detentThreshold
  )
    return { dismiss: false, detent: "default" };
  return { dismiss: false, detent: release.detent };
}

describe("设计系统 Sheet 常量与共享包对齐", () => {
  it("保持合并前的等待、宽限、高度比例与时长类", () => {
    expect(SheetsPopupStackDelayMs).toBe(600);
    expect(SheetsPopupStackLimit).toBe(120);
    expect(SheetsLayoutConstant).toBe(0.9);
    expect(halfHeightFraction).toBe(0.5);
    expect(SheetsLayoutCss).toBe("90dvh");
    expect(halfHeightViewportCss).toBe("50dvh");
    expect(DurationSheetValue).toBe("duration-sheet");
    expect(sheetGestureConstants).toEqual(legacyDragSettings);
  });
});

describe("设计系统 Sheet 纯计算与共享包一致", () => {
  it("停靠点、拖拽几何与回弹逐输入相同", () => {
    for (let viewport of [320, 480, 640, 800, 1024]) {
      for (let rest of [0, 120, 240, 400, viewport * 0.5, viewport]) {
        for (let canGrow of [false, true]) {
          let next = calculateSheetDetents(rest, viewport, SheetsLayoutConstant, canGrow),
            legacy = legacySheetBounds(rest, viewport, SheetsLayoutConstant, canGrow);
          expect(next).toEqual(legacy);
          for (let raw of [-100, 0, rest - 40, rest, rest + 1, next.tall + 1, viewport * 2]) {
            expect(calculateSheetPosition(next, raw)).toEqual(
              legacyDragGeometry(legacy, raw),
            );
            let geometry = legacyDragGeometry(legacy, raw);
            expect(sheetPositionToRawHeight(next, geometry.height, geometry.slide)).toBe(
              legacyRecoverRawSheetHeight(legacy, geometry.height, geometry.slide),
            );
          }
        }
      }
    }
  });

  it("松手判定覆盖默认/加高、位移、速度与拖拽起点", () => {
    for (let viewport of [480, 800]) {
      for (let rest of [200, 400]) {
        let next = calculateSheetDetents(rest, viewport, SheetsLayoutConstant, true),
          legacy = legacySheetBounds(rest, viewport, SheetsLayoutConstant, true);
        for (let detent of ["default", "tall"] as const) {
          for (let rawAtRelease of [0, rest - 30, rest, rest + 30, next.tall + 30]) {
            for (let caughtSlide of [0, 20, 80]) {
              for (let velocity of [-2, 0, 0.5, 1, 2]) {
                for (let commit of [false, true]) {
                  for (let rawAtGrab of [rest - 10, rest + 10, next.tall - 10]) {
                    let release = {
                      detent,
                      rawAtGrab,
                      rawAtRelease,
                      caughtSlide,
                      velocity,
                      commit,
                    };
                    expect(settleSheetGesture(next, release)).toEqual(
                      legacySheetRelease(legacy, release),
                    );
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  it("回弹与其反函数互逆", () => {
    for (let room of [0, 1, 50, 200]) {
      for (let distance of [0, 1, 10, 50, room * 0.5]) {
        expect(rubberBandDistance(distance, room)).toBe(
          legacyRubberBandDistance(distance, room),
        );
        expect(inverseRubberBandDistance(distance, room)).toBe(
          legacyInverseRubberBandDistance(distance, room),
        );
      }
    }
  });
});
