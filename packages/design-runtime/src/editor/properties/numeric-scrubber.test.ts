import { describe, expect, it } from "vitest";
import {
  createNumericScrubber,
  decimalPlaces,
  numericStepPrecision,
  snapNumericStep,
  stepNumericValue,
} from "./numeric-scrubber";

describe("数值拖动", () => {
  it("按步长与原点吸附", () => {
    expect(snapNumericStep(7, 2)).toBe(7);
    expect(snapNumericStep(7, 2, 1)).toBe(7);
    expect(snapNumericStep(8, 2, 1)).toBe(9);
    expect(snapNumericStep(7.4, 0.5)).toBe(7.5);
    expect(snapNumericStep(3.14159, 0)).toBe(3.14159);
  });

  it("键盘步进按修饰键改变倍率并夹在上下限内", () => {
    expect(stepNumericValue(10, 1, { altKey: false, shiftKey: false })).toBe(11);
    expect(stepNumericValue(10, 1, { altKey: false, shiftKey: true })).toBe(20);
    expect(stepNumericValue(10, 1, { altKey: true, shiftKey: false }, { step: 1 })).toBe(10.1);
    expect(stepNumericValue(10, 10, { altKey: false, shiftKey: false }, { max: 12 })).toBe(12);
    expect(stepNumericValue(0, -10, { altKey: false, shiftKey: false }, { min: -4 })).toBe(-4);
  });

  it("拖动从起始值累计位移，释放时通知结束", () => {
    let options = {
        value: 0,
        step: 2,
        min: 0,
        max: 30,
        onScrub: (value: number) => values.push(value),
        onScrubbing: (scrubbing: boolean) => states.push(scrubbing),
        onScrubEnd: () => ended++,
      },
      values: number[] = [],
      states: boolean[] = [],
      ended = 0,
      scrubber = createNumericScrubber(() => options, 100);
    scrubber.move(100, false);
    expect(values).toEqual([]);
    expect(scrubber.live).toBe(false);
    scrubber.move(105, false);
    expect(scrubber.live).toBe(true);
    scrubber.move(110, true);
    scrubber.up();
    expect(values).toEqual([10, 30]);
    expect(states).toEqual([true, false]);
    expect(ended).toBe(1);
  });

  it("小数位与精度取实际显示需要", () => {
    expect(decimalPlaces(1.25)).toBe(2);
    expect(decimalPlaces(3)).toBe(0);
    expect(decimalPlaces(1e-7)).toBe(0);
    expect(numericStepPrecision(0.25)).toBe(2);
  });
});
