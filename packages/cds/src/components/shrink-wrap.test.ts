import { describe, expect, it } from "vitest";
import { isShrinkWrapLayoutImproved } from "./shrink-wrap";

const natural = {
  height: 48,
  overflow: 200,
  client: 200,
  spill: 0,
  clipped: 0,
  widths: [120, 120],
};

describe("收缩测量：布局变好的判定", () => {
  it("行矩形一致且高度变矮时视为布局变好", () => {
    expect(
      isShrinkWrapLayoutImproved(natural, {
        ...natural,
        height: 24,
      }),
    ).toBe(true);
  });

  it("行矩形一致且裁剪变少时视为布局变好", () => {
    expect(
      isShrinkWrapLayoutImproved(
        { ...natural, clipped: 12 },
        { ...natural, clipped: 4 },
      ),
    ).toBe(true);
  });

  it("行矩形数量或宽度变化时不算布局变好", () => {
    expect(
      isShrinkWrapLayoutImproved(natural, {
        ...natural,
        height: 24,
        widths: [120],
      }),
    ).toBe(false);
    expect(
      isShrinkWrapLayoutImproved(natural, {
        ...natural,
        height: 24,
        widths: [120, 90],
      }),
    ).toBe(false);
  });
});
