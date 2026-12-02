/**
 * Tweaks 动效区与底部时间轴之间的共享状态。
 * 动效区（motion-panel）是唯一的数据持有者：它在选中一段动效时发布当前组的轨道与操作，
 * 时间轴只读取并调用这些操作，修改走同一套草稿与写回，两边因此同步。
 */
import type { MotionKind, MotionRepeat } from "@minedesign/contracts/motion";
import type { Dynamic } from "../../runtime-types";
import { load_react } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

export interface MotionTimelineTrack {
  id: string;
  name: string;
  kind: MotionKind;
  delay: number;
  duration: number;
  repeat: MotionRepeat;
  selected: boolean;
}

export interface MotionTimelineModel {
  groupId: string;
  groupName: string;
  tracks: MotionTimelineTrack[];
  readOnly: boolean;
  /** 当前播放头位置（毫秒，整组时间）；没有播放或暂停时返回 null。 */
  playhead(now: number): number | null;
  /** 拖动刻度停住的时刻；没有停住时为 null。 */
  pausedAt: number | null;
  /** 选中一段，不播放（开始拖动它时用）。 */
  focus(motionId: string): void;
  /** 拖动中只更新草稿（commit=false）；松手时 commit 写回并重播这一段。 */
  change(motionId: string, patch: { delay?: number; duration?: number }, commit: boolean): void;
  /** 停在某一时刻查看画面。 */
  seek(time: number): void;
  /** 完成编辑：取消选中，时间轴变回工具栏。 */
  done(): void;
}

let current: MotionTimelineModel | null = null;
const listeners = new Set<() => void>();

export function publishMotionTimeline(model: MotionTimelineModel | null): void {
  current = model;
  for (const listener of listeners) listener();
}

export function readMotionTimeline(): MotionTimelineModel | null {
  return current;
}

export function subscribeMotionTimeline(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let reactNamespace: Dynamic;
const react = (): Dynamic => (reactNamespace ??= toModuleNamespace(load_react(), 1));

/** 组件里读取当前时间轴；没有选中的动效时为 null。 */
export function useMotionTimeline(): MotionTimelineModel | null {
  return react().useSyncExternalStore(subscribeMotionTimeline, readMotionTimeline, readMotionTimeline);
}
