import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import type { Dynamic } from "../../runtime-types";
import { Button } from "../../cds/button/button";
import { Tooltip } from "../../cds/tooltip/tooltip";
import { load_react } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";
import { EditorIcon } from "../properties/primitives";
import {
  dragSegment,
  segmentBox,
  segmentLength,
  timelineTicks,
  timelineTotal,
  type SegmentDragMode,
  type TimelineSegmentValues,
} from "./motion-timeline-layout";
import type { MotionTimelineModel, MotionTimelineTrack } from "./motion-timeline-store";

// 仓库不带 React 类型声明；与其余模块一样按 Dynamic 使用，元素用 createElement 创建
let reactNamespace: Dynamic;
const react = (): Dynamic => (reactNamespace ??= toModuleNamespace(load_react(), 1));
const h: Dynamic = (...args: Dynamic[]) => react().createElement(...args);

/** 拖动时离其他片段的边这么近（屏幕像素）就吸附过去。 */
const SNAP_PX = 6;
/** 键盘方向键一次移动的毫秒数（按住 Shift 为 10 倍）。 */
const KEY_STEP_MS = 10;

const cyclesOf = (track: MotionTimelineTrack) =>
  track.kind === "transition" ? 1 : typeof track.repeat === "number" ? track.repeat : 2;
const lengthOf = (track: MotionTimelineTrack) => segmentLength({ kind: track.kind, values: track });

/**
 * 编辑动效时的时间轴：当前组每段一行，色条位置即延迟、长度即时长；
 * 拖动色条改延迟、拖两端改时长，拖动顶部刻度停在任意时刻，播放时红色播放头随时间移动。
 */
export function MotionTimeline({ model }: { model: MotionTimelineModel }): Dynamic {
  useUiLocale();
  const modelRef = react().useRef(model);
  modelRef.current = model;
  // 拖动期间冻结总长，色条不会因为总长变化而在指针下跳动
  const [frozenTotal, setFrozenTotal] = react().useState(null) as [number | null, (v: number | null) => void];
  const [now, setNow] = react().useState(0) as [number, (v: number) => void];
  const total = frozenTotal ?? timelineTotal(model.tracks.map((t) => ({ delay: t.delay, length: lengthOf(t) })));
  const totalRef = react().useRef(total);
  totalRef.current = total;

  // 播放中让播放头随时间移动；播放结束后停止刷新
  react().useEffect(() => {
    if (model.playhead(performance.now()) === null) return;
    let frame = requestAnimationFrame(function tick(time: number) {
      setNow(time);
      if (modelRef.current.playhead(performance.now()) !== null) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [model]);
  const playhead = model.pausedAt ?? model.playhead(now || performance.now());

  const startDrag = (track: MotionTimelineTrack, mode: SegmentDragMode) => (event: PointerEvent) => {
    if (model.readOnly || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const lane = (event.currentTarget as HTMLElement).closest(".mdn-timeline-lane") as HTMLElement | null;
    if (!lane) return;
    const width = lane.getBoundingClientRect().width || 1;
    const frozen = totalRef.current;
    setFrozenTotal(frozen);
    model.focus(track.id);
    const start: TimelineSegmentValues = { delay: track.delay, duration: track.duration };
    const others = modelRef.current.tracks.filter((t: MotionTimelineTrack) => t.id !== track.id).flatMap((t: MotionTimelineTrack) => [t.delay, t.delay + lengthOf(t)]);
    const options = { snapTargets: others, snapThreshold: (SNAP_PX / width) * frozen, cycles: cyclesOf(track) };
    const startX = event.clientX;
    let latest = start;
    const move = (e: PointerEvent) => {
      latest = dragSegment(start, mode, ((e.clientX - startX) / width) * frozen, options);
      modelRef.current.change(track.id, latest, false);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setFrozenTotal(null);
      if (latest !== start) modelRef.current.change(track.id, latest, true);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const nudge = (track: MotionTimelineTrack) => (event: KeyboardEvent) => {
    if (model.readOnly || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    event.stopPropagation();
    const step = (event.key === "ArrowLeft" ? -1 : 1) * KEY_STEP_MS * (event.shiftKey ? 10 : 1);
    model.focus(track.id);
    model.change(track.id, dragSegment({ delay: track.delay, duration: track.duration }, "move", step, { cycles: cyclesOf(track) }), true);
  };

  const startScrub = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const ruler = event.currentTarget as HTMLElement;
    const at = (e: PointerEvent) => {
      const box = ruler.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (e.clientX - box.left) / (box.width || 1)));
      modelRef.current.seek(Math.round(ratio * totalRef.current));
    };
    at(event);
    const up = () => {
      window.removeEventListener("pointermove", at);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", at);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const ruler = h("div", {
    className: "mdn-timeline-ruler",
    role: "slider",
    "aria-label": uiMessage("inspector.motion.timelineRuler"),
    "aria-valuemin": 0,
    "aria-valuemax": total,
    "aria-valuenow": Math.round(playhead ?? 0),
    tabIndex: -1,
    "data-testid": "dc-motion-timeline-ruler",
    onPointerDown: startScrub,
  }, ...timelineTicks(total).map((tick) =>
    h("span", { key: tick.time, className: "mdn-timeline-tick", style: { left: `${(tick.time / total) * 100}%` } }, tick.label)));

  const tracks = model.tracks.map((track) => {
    const box = segmentBox(track.delay, lengthOf(track), total);
    const label = uiMessage("inspector.motion.timelineBar", { name: track.name, delay: String(track.delay), duration: String(track.duration) });
    return h("div", { key: track.id, className: "mdn-timeline-track" },
      h("span", { className: "mdn-timeline-name", title: track.name }, track.name),
      h("div", { className: "mdn-timeline-lane" },
        h("div", {
          className: "mdn-timeline-bar",
          role: "button",
          tabIndex: 0,
          "aria-label": label,
          "aria-pressed": track.selected,
          "data-testid": `dc-motion-timeline-bar-${track.id}`,
          "data-selected": track.selected ? "" : undefined,
          "data-loop": track.kind === "loop" ? "" : undefined,
          style: { left: `${box.left}%`, width: `${box.width}%` },
          onPointerDown: startDrag(track, "move"),
          onKeyDown: nudge(track),
        },
          h("span", { className: "mdn-timeline-edge", "data-edge": "start", "aria-hidden": "true", onPointerDown: startDrag(track, "start") }),
          h("span", { className: "mdn-timeline-edge", "data-edge": "end", "aria-hidden": "true", onPointerDown: startDrag(track, "end") }),
        )));
  });

  const info = uiMessage("inspector.motion.timelineInfo");
  const doneLabel = uiMessage("inspector.motion.timelineDone");
  return h("div", { className: "mdn-timeline", "data-testid": "dc-motion-timeline" },
    h("div", { className: "mdn-timeline-head" },
      h("span", { className: "mdn-timeline-title" }, model.groupName),
      h(Tooltip, { content: info, multiline: true },
        h("span", { tabIndex: 0, role: "img", "aria-label": info, className: "mdn-motion-info" }, h(EditorIcon, { name: "Info", size: 14 }))),
      h("span", { className: "mdn-timeline-spacer" }),
      h(Button, {
        variant: "ghost", size: "sm", iconOnly: true, icon: "Check",
        "aria-label": doneLabel, tooltip: doneLabel, shortcut: "esc",
        "data-testid": "dc-motion-timeline-done",
        onClick: () => modelRef.current.done(),
      })),
    h("div", { className: "mdn-timeline-body" },
      h("div", { className: "mdn-timeline-track mdn-timeline-ruler-row" }, h("span", { className: "mdn-timeline-name" }), ruler),
      ...tracks,
      playhead !== null
        ? h("div", { className: "mdn-timeline-playhead-layer", "aria-hidden": "true" },
            h("div", { className: "mdn-timeline-playhead", style: { left: `${Math.min(100, (playhead / total) * 100)}%` } }))
        : null,
    ),
  );
}
