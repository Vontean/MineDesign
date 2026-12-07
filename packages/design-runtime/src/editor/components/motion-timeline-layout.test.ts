import { describe, expect, it } from "vitest";
import {
  dragSegment,
  formatSeconds,
  segmentBox,
  segmentLength,
  snapTime,
  timelineTicks,
  timelineTotal,
} from "./motion-timeline-layout";

describe("时间轴总长与刻度", () => {
  it("总长是最晚结束的片段加尾部空白", () => {
    expect(timelineTotal([{ delay: 0, length: 400 }, { delay: 520, length: 320 }])).toBe(1040);
  });

  it("循环类按周期数计长度，无限循环按两个周期", () => {
    expect(segmentLength({ kind: "transition", values: { duration: 400, repeat: 1 } })).toBe(400);
    expect(segmentLength({ kind: "loop", values: { duration: 800, repeat: 3 } })).toBe(2400);
    expect(segmentLength({ kind: "loop", values: { duration: 800, repeat: "infinite" } })).toBe(1600);
  });

  it("刻度步长随总长变化，最多 8 格", () => {
    expect(timelineTicks(1040).map((t) => t.label)).toEqual(["0s", "0.25s", "0.5s", "0.75s", "1s"]);
    expect(timelineTicks(4000).length).toBeLessThanOrEqual(9);
    expect(timelineTicks(4000)[1]!.time).toBe(500);
    expect(formatSeconds(1500)).toBe("1.5s");
  });

  it("片段位置按总长换算成百分比，并限制在轨道内", () => {
    expect(segmentBox(250, 500, 1000)).toEqual({ left: 25, width: 50 });
    expect(segmentBox(900, 500, 1000)).toEqual({ left: 90, width: 50 });
  });
});

describe("吸附", () => {
  it("在阈值以内取最近的目标，否则按 10ms 取整", () => {
    expect(snapTime(118, [120, 400], 10)).toBe(120);
    expect(snapTime(133, [120, 400], 10)).toBe(130);
    expect(snapTime(397, [390, 400], 10)).toBe(400);
  });
});

describe("拖动片段", () => {
  const start = { delay: 120, duration: 600 };

  it("平移只改延迟，不小于 0", () => {
    expect(dragSegment(start, "move", 87)).toEqual({ delay: 210, duration: 600 });
    expect(dragSegment(start, "move", -500)).toEqual({ delay: 0, duration: 600 });
  });

  it("平移时起点或终点靠近其他片段的边会吸附", () => {
    expect(dragSegment(start, "move", 95, { snapTargets: [220], snapThreshold: 12 })).toEqual({ delay: 220, duration: 600 });
    // 终点 120+600+75=795 靠近 800
    expect(dragSegment(start, "move", 75, { snapTargets: [800], snapThreshold: 12 })).toEqual({ delay: 200, duration: 600 });
  });

  it("拖左端时结束点不动，时长随之变化，且不短于最短时长", () => {
    expect(dragSegment(start, "start", 100)).toEqual({ delay: 220, duration: 500 });
    expect(dragSegment(start, "start", 2000)).toEqual({ delay: 670, duration: 50 });
  });

  it("拖右端只改时长", () => {
    expect(dragSegment(start, "end", -204)).toEqual({ delay: 120, duration: 400 });
    expect(dragSegment(start, "end", -2000)).toEqual({ delay: 120, duration: 50 });
  });

  it("循环类的轨道长度按周期换回单个周期的时长", () => {
    expect(dragSegment({ delay: 0, duration: 800 }, "end", 400, { cycles: 2 })).toEqual({ delay: 0, duration: 1000 });
  });
});
