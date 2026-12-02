/**
 * 动效时间轴的计算：总时长、刻度、片段位置，以及拖动片段时的延迟 / 时长与吸附。
 * 只处理数值，不碰 DOM；时间单位都是毫秒。
 */
import { MAX_DELAY, MAX_DURATION, type Motion } from "@minedesign/contracts/motion";

/** 片段末尾留出的空白，让最后一段不贴着右边缘。 */
export const TIMELINE_TAIL_MS = 200;
/** 拖动按这个步长取整。 */
export const TIMELINE_STEP_MS = 10;
/** 片段的最短时长。 */
export const MIN_SEGMENT_MS = 50;

export interface TimelineSegmentValues {
  delay: number;
  duration: number;
}

/** 时间轴上一段占用的时长：过渡类为时长；循环类按预览的周期数（有限次）或两个周期（无限）。 */
export function segmentLength(motion: Pick<Motion, "kind"> & { values: { duration: number; repeat: Motion["values"]["repeat"] } }): number {
  const { duration, repeat } = motion.values;
  if (motion.kind === "transition") return duration;
  return duration * (typeof repeat === "number" ? repeat : 2);
}

/** 时间轴总长：最晚结束的片段加尾部空白。 */
export function timelineTotal(segments: { delay: number; length: number }[]): number {
  return Math.max(TIMELINE_STEP_MS, ...segments.map((s) => s.delay + s.length)) + TIMELINE_TAIL_MS;
}

/** 刻度：按总长取 100ms / 250ms / 500ms / 1s… 的步长，最多 8 格。 */
export function timelineTicks(total: number): { time: number; label: string }[] {
  const steps = [100, 250, 500, 1000, 2000, 5000];
  const step = steps.find((s) => total / s <= 8) ?? 5000;
  const ticks: { time: number; label: string }[] = [];
  for (let time = 0; time <= total; time += step) ticks.push({ time, label: formatSeconds(time) });
  return ticks;
}

export function formatSeconds(ms: number): string {
  return `${parseFloat((ms / 1000).toFixed(2))}s`;
}

/** 片段在轨道上的位置，取值为总长的百分比。 */
export function segmentBox(delay: number, length: number, total: number): { left: number; width: number } {
  const clamp = (n: number) => Math.min(100, Math.max(0, n));
  return { left: clamp((delay / total) * 100), width: clamp((length / total) * 100) };
}

/**
 * 吸附：值靠近任一目标（同组其他片段的起止点、0）在阈值以内时取目标，否则按步长取整。
 */
export function snapTime(value: number, targets: readonly number[], threshold: number): number {
  let best: number | null = null;
  for (const target of targets) {
    const distance = Math.abs(target - value);
    if (distance <= threshold && (best === null || distance < Math.abs(best - value))) best = target;
  }
  return best ?? Math.round(value / TIMELINE_STEP_MS) * TIMELINE_STEP_MS;
}

export type SegmentDragMode = "move" | "start" | "end";

/**
 * 拖动一段后的延迟与时长：
 * - move：整段平移，只改延迟；
 * - start：拖左端，结束点不动，同时改延迟与时长；
 * - end：拖右端，只改时长。
 * deltaMs 是指针移动换算出的毫秒，snapTargets 与阈值用于吸附（毫秒）。
 * 循环类的 cycles 用于把轨道上的长度换回单个周期的时长。
 */
export function dragSegment(
  start: TimelineSegmentValues,
  mode: SegmentDragMode,
  deltaMs: number,
  options: { snapTargets?: readonly number[]; snapThreshold?: number; cycles?: number } = {},
): TimelineSegmentValues {
  const targets = [0, ...(options.snapTargets ?? [])];
  const threshold = options.snapThreshold ?? 0;
  const cycles = options.cycles ?? 1;
  const length = start.duration * cycles;
  const end = start.delay + length;
  const clampDelay = (n: number) => Math.min(MAX_DELAY, Math.max(0, n));
  const clampDuration = (n: number) => Math.min(MAX_DURATION, Math.max(MIN_SEGMENT_MS, Math.round(n / TIMELINE_STEP_MS) * TIMELINE_STEP_MS));
  if (mode === "move") {
    // 起点或终点任一靠近目标都吸附
    const rawStart = start.delay + deltaMs;
    const snappedStart = snapTime(rawStart, targets, threshold);
    const snappedByEnd = snapTime(rawStart + length, targets, threshold) - length;
    const useEnd = Math.abs(snappedByEnd - rawStart) < Math.abs(snappedStart - rawStart) && targets.some((t) => Math.abs(t - (rawStart + length)) <= threshold);
    return { delay: clampDelay(useEnd ? snappedByEnd : snappedStart), duration: start.duration };
  }
  if (mode === "start") {
    const latest = end - MIN_SEGMENT_MS * cycles;
    const delay = clampDelay(Math.min(latest, snapTime(start.delay + deltaMs, targets, threshold)));
    return { delay, duration: clampDuration((end - delay) / cycles) };
  }
  const newEnd = snapTime(end + deltaMs, targets, threshold);
  return { delay: start.delay, duration: clampDuration((newEnd - start.delay) / cycles) };
}
