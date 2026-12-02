import { uiMessage } from '@minedesign/contracts/ui-messages';
import {
  applyMotionEdit,
  easingBezier,
  easingProgress,
  editFromValues,
  EASING_PRESETS,
  MAX_DELAY,
  MAX_DURATION,
  MAX_REPEAT,
  MOTION_EFFECTS,
  PREVIEW_CYCLES,
  previewLength,
  previewMotionLength,
  readMotion,
  SPRING_BOUNCE_MAX,
  type Bezier,
  type Motion,
  type MotionEasing,
  type MotionEdit,
  type MotionEffect,
  type MotionGroup,
  type MotionValues,
} from '@minedesign/contracts/motion';
import { useUiLocale } from '../../ui-locale.ts';
import type { Dynamic } from "../../runtime-types";
import { Button } from "../../cds/button/button";
import { Tooltip } from "../../cds/tooltip/tooltip";
import { load_react } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";
import { createPreviewHandle } from "../../preview/evaluation";
import { EditorIcon } from "../properties/primitives";
import { PropertyNumberRow, PropertySelectRow } from "../properties/rows";
import { PropertySection } from "../properties/section";
import { PropertySelect } from "../properties/select";
import { MotionCurveCard } from "./motion-curve";
import { publishMotionTimeline } from "./motion-timeline-store";

// 仓库不带 React 类型声明；与其余模块一样按 Dynamic 使用，元素用 createElement 创建
// 模块求值时依赖可能尚未初始化，首次渲染时再取 React
let reactNamespace: Dynamic;
const react = (): Dynamic => (reactNamespace ??= toModuleNamespace(load_react(), 1));
const h: Dynamic = (...args: Dynamic[]) => react().createElement(...args);

type SaveResult = "saved" | "missing" | "failed";
interface MotionPanelProps {
  /** data-props 的 `$motion` 原样。 */
  declaration: unknown;
  saveMotionEdit(motionId: string, edit: MotionEdit | null): Promise<SaveResult>;
  previewFrameRef: { current: HTMLIFrameElement | null };
  /** 画布上选中元素所带的 data-motion。 */
  selectedMotionIds: readonly string[];
  readOnly?: boolean;
}
interface Playback {
  group: string;
  motion?: string;
  start: number;
  length: number;
  speed: number;
  loop: boolean;
  /** 时间轴拖动刻度后停住的时刻（整组时间）。 */
  pausedAt?: number;
}
type Drafts = Record<string, MotionValues>;

const SPEEDS = [0.25, 0.5, 1, 2];
const TRIGGER_WIDTH_POPUP = { style: { width: "var(--anchor-width)", minWidth: 0 } };
/** 与运行时 runtime/motion.ts 循环预览的间隔一致。 */
const LOOP_GAP_MS = 400;
const SAVE_DELAY_MS = 300;
/** 添加效果时给的起始值：能看出变化、又不夸张。 */
const ADDED_EFFECT: Record<MotionEffect, number> = { opacity: 0, x: 16, y: 16, scale: 0.9, rotate: -6, blur: 4 };
/** 透明度与缩放在面板里以百分比显示。 */
const PERCENT_EFFECTS = new Set<MotionEffect>(["opacity", "scale"]);
const EFFECT_UNITS: Record<MotionEffect, string> = { opacity: "%", x: "px", y: "px", scale: "%", rotate: "°", blur: "px" };
const EFFECT_KEYS = Object.keys(MOTION_EFFECTS) as MotionEffect[];
const PRESET_KEYS = Object.keys(EASING_PRESETS) as (keyof typeof EASING_PRESETS)[];

const effectLabel = (key: MotionEffect): string =>
  uiMessage(({
    opacity: "inspector.motion.effectOpacity",
    x: "inspector.motion.effectX",
    y: "inspector.motion.effectY",
    scale: "inspector.motion.effectScale",
    rotate: "inspector.motion.effectRotate",
    blur: "inspector.motion.effectBlur",
  } as const)[key]);

type EasingKey = keyof typeof EASING_PRESETS | "spring" | "custom";
const easingLabel = (key: EasingKey): string =>
  uiMessage(({
    linear: "inspector.motion.easingLinear",
    ease: "inspector.motion.easingEase",
    "ease-in": "inspector.motion.easingEaseIn",
    "ease-out": "inspector.motion.easingEaseOut",
    "ease-in-out": "inspector.motion.easingEaseInOut",
    "back-out": "inspector.motion.easingBackOut",
    spring: "inspector.motion.easingSpring",
    custom: "inspector.motion.easingCustom",
  } as const)[key]);

/** 缓动对应的下拉项：贝塞尔与某个预设相同时算作那个预设。 */
export function easingKey(easing: MotionEasing): EasingKey {
  if (typeof easing === "string") return easing;
  if ("spring" in easing) return "spring";
  return PRESET_KEYS.find((name) => EASING_PRESETS[name].every((n, i) => n === easing.bezier[i])) ?? "custom";
}

/** 下拉里每个缓动前的曲线缩略图。 */
function easingThumb(easing: MotionEasing): Dynamic {
  const points: string[] = [];
  for (let i = 0; i <= 24; i++) {
    const x = i / 24;
    points.push(`${(1 + x * 14).toFixed(1)},${(13 - easingProgress(easing, x) * 10).toFixed(1)}`);
  }
  return h("svg", { viewBox: "0 0 16 16", width: 16, height: 16, "aria-hidden": "true", className: "mdn-motion-thumb" },
    h("polyline", { points: points.join(" ") }));
}

/** 说明文字一律用 ⓘ 加悬停 Tooltip，不在面板里放段落。 */
function infoTip(text: string): Dynamic {
  return h(Tooltip, { content: text, multiline: true },
    h("span", { tabIndex: 0, role: "img", "aria-label": text, className: "mdn-motion-info" }, h(EditorIcon, { name: "Info", size: 14 })));
}
const titleWithInfo = (title: string, info: string) => h("span", { className: "mdn-motion-title" }, title, infoTip(info));

const sameValues = (a: MotionValues, b: MotionValues) => JSON.stringify(a) === JSON.stringify(b);

export function MotionPanel({ declaration, saveMotionEdit, previewFrameRef, selectedMotionIds, readOnly = false }: MotionPanelProps): Dynamic {
  useUiLocale();
  const groups: MotionGroup[] = react().useMemo(() => readMotion(declaration), [declaration]);
  const [selectedId, setSelectedId] = react().useState(null) as [string | null, (v: string | null) => void];
  const [, setDraftState] = react().useState({}) as [Drafts, (v: Drafts) => void];
  // 拖动结束等回调可能来自较早的渲染，读写草稿都经过 ref
  const draftsRef = react().useRef({}) as { current: Drafts };
  const setDrafts = (update: (current: Drafts) => Drafts) => {
    draftsRef.current = update(draftsRef.current);
    setDraftState(draftsRef.current);
  };
  const [speed, setSpeed] = react().useState(1) as [number, (v: number) => void];
  const [loop, setLoop] = react().useState(false) as [boolean, (v: boolean) => void];
  const [playback, setPlayback] = react().useState(null) as [Playback | null, (v: Playback | null | ((p: Playback | null) => Playback | null)) => void];
  const [saveError, setSaveError] = react().useState(null) as [{ motionId: string; result: SaveResult } | null, (v: { motionId: string; result: SaveResult } | null) => void];
  const saveTimers = react().useRef({}) as { current: Record<string, ReturnType<typeof setTimeout>> };

  const allMotions: Motion[] = react().useMemo(() => groups.flatMap((group) => group.motions), [groups]);
  const groupOf = (motionId: string) => groups.find((group) => group.motions.some((m) => m.id === motionId));
  const valuesOf = (motion: Motion) => draftsRef.current[motion.id] ?? motion.values;
  const selected = allMotions.find((m) => m.id === selectedId) ?? null;

  // 文件更新后，已经写进去的草稿不再需要
  react().useEffect(() => {
    setDrafts((current) => {
      let changed = false;
      const next = { ...current };
      for (const [id, values] of Object.entries(current)) {
        const motion = allMotions.find((m) => m.id === id);
        if (!motion || sameValues(motion.values, values)) {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [allMotions]);

  /** 叠加未保存草稿后的声明，预览立即使用新值。 */
  const draftDeclaration = (drafts: Drafts) => {
    let raw: unknown = declaration;
    for (const [id, values] of Object.entries(drafts)) {
      const motion = allMotions.find((m) => m.id === id);
      if (motion) raw = applyMotionEdit(raw, id, editFromValues(motion, values)) ?? raw;
    }
    return raw;
  };

  const runInPreview = (script: string) => {
    createPreviewHandle(previewFrameRef.current)?.executeJavaScriptUnchecked(`window.__dcMotion&&${script}`);
  };
  /** 编辑器预览：只播一组或一段，其余元素保持最终状态。 */
  const play = (group: MotionGroup, motionId?: string, options: { loop?: boolean } = {}) => {
    const playLoop = options.loop ?? loop;
    const draft = draftDeclaration(draftsRef.current);
    runInPreview(`window.__dcMotion.preview(${JSON.stringify({ declaration: draft, group: group.id, motion: motionId, speed, loop: playLoop })})`);
    const current = readMotion(draft).find((g) => g.id === group.id) ?? group;
    setPlayback({ group: group.id, motion: motionId, start: performance.now(), length: previewLength(current, motionId), speed, loop: playLoop });
  };

  const select = (motionId: string) => {
    const group = groupOf(motionId);
    if (!group) return;
    setSelectedId(motionId);
    play(group, motionId);
  };

  // 点击画板上带动效的元素：选中并只播放这一段
  const selectedKey = selectedMotionIds.join(" ");
  react().useEffect(() => {
    const id = selectedMotionIds.find((motionId) => allMotions.some((m) => m.id === motionId));
    if (id && id !== selectedId) select(id);
  }, [selectedKey]);

  const save = (motion: Motion, values: MotionValues) => {
    clearTimeout(saveTimers.current[motion.id]);
    saveTimers.current[motion.id] = setTimeout(async () => {
      const result = await saveMotionEdit(motion.id, editFromValues(motion, values));
      setSaveError(result === "saved" ? null : { motionId: motion.id, result });
    }, SAVE_DELAY_MS);
  };
  react().useEffect(() => () => Object.values(saveTimers.current).forEach(clearTimeout), []);

  /** 拖动中只更新草稿；松手或输入完成时保存并只重播这一段。 */
  const change = (motion: Motion, patch: Partial<MotionValues>, commit = true) => {
    const values = { ...valuesOf(motion), ...patch };
    setDrafts((current) => ({ ...current, [motion.id]: values }));
    if (commit) commitDraft(motion);
  };
  const commitDraft = (motion: Motion) => {
    save(motion, valuesOf(motion));
    const group = groupOf(motion.id);
    if (group) play(group, motion.id);
  };

  // 播放结束（非循环）后清掉进度
  react().useEffect(() => {
    if (!playback || playback.loop || playback.pausedAt !== undefined) return;
    const timer = setTimeout(() => setPlayback(null), playback.length / playback.speed + 100);
    return () => clearTimeout(timer);
  }, [playback]);

  /** 时间轴拖动刻度：整组停在这一时刻。 */
  const seek = (group: MotionGroup, time: number) => {
    const draft = draftDeclaration(draftsRef.current);
    runInPreview(`window.__dcMotion.preview(${JSON.stringify({ declaration: draft, group: group.id, at: time, speed })})`);
    const current = readMotion(draft).find((g) => g.id === group.id) ?? group;
    setPlayback({ group: group.id, start: 0, length: previewLength(current), speed, loop: false, pausedAt: time });
  };
  /** 完成编辑：取消选中，画板回到最终状态，时间轴变回工具栏。 */
  const done = () => {
    setSelectedId(null);
    runInPreview("window.__dcMotion.stop()");
    setPlayback(null);
  };

  // 选中一段时，把它所在的组发布给底部时间轴；时间轴的修改走同一套草稿与写回
  react().useEffect(() => {
    const group = selected ? groupOf(selected.id) : undefined;
    if (!selected || !group) {
      publishMotionTimeline(null);
      return;
    }
    publishMotionTimeline({
      groupId: group.id,
      groupName: group.name,
      readOnly,
      tracks: group.motions.map((motion) => {
        const values = valuesOf(motion);
        return { id: motion.id, name: motion.name, kind: motion.kind, delay: values.delay, duration: values.duration, repeat: values.repeat, selected: motion.id === selected.id };
      }),
      pausedAt: playback?.group === group.id && playback.pausedAt !== undefined ? playback.pausedAt : null,
      playhead: (now: number) => groupPlayhead(group, valuesOf, playback, now),
      focus: (motionId: string) => setSelectedId(motionId),
      change: (motionId: string, patch: { delay?: number; duration?: number }, commit: boolean) => {
        const motion = group.motions.find((m) => m.id === motionId);
        if (motion) change(motion, patch, commit);
      },
      seek: (time: number) => seek(group, time),
      done,
    });
  });
  react().useEffect(() => () => publishMotionTimeline(null), []);

  const toggleLoop = () => {
    const next = !loop;
    setLoop(next);
    if (!next) {
      runInPreview("window.__dcMotion.stop()");
      setPlayback(null);
      return;
    }
    const group = (selected && groupOf(selected.id)) ?? groups[0];
    if (group) play(group, playback?.group === group.id ? playback.motion : undefined, { loop: true });
  };
  const changeSpeed = (value: string) => {
    const next = Number(value);
    setSpeed(next);
    runInPreview(`window.__dcMotion.setSpeed(${next})`);
    setPlayback((current) => (current ? { ...current, speed: next } : current));
  };

  if (groups.length === 0) return null;
  const isEdited = (motion: Motion) => editFromValues(motion, valuesOf(motion)) !== null;

  const globalControls = h("span", { className: "mdn-motion-global" },
    h(Button, {
      variant: "ghost", size: "sm", iconOnly: true, icon: "Repeat", pressed: loop,
      "aria-label": uiMessage("inspector.motion.loopPreview"), tooltip: uiMessage("inspector.motion.loopPreview"),
      "data-testid": "dc-motion-loop", onClick: toggleLoop,
    }),
    h("span", { className: "mdn-motion-speed" },
      h(PropertySelect, {
        compact: true,
        "aria-label": uiMessage("inspector.motion.speed"),
        items: SPEEDS.map((s) => ({ value: String(s), label: `${s}×` })),
        value: String(speed),
        onChange: changeSpeed,
        align: "end",
        popupAttrs: TRIGGER_WIDTH_POPUP,
      })),
  );

  const groupList = h("div", { className: "mdn-motion-groups" }, ...groups.map((group) =>
    h("div", { key: group.id, className: "mdn-motion-group", "data-testid": `dc-motion-group-${group.id}` },
      h("div", { className: "mdn-motion-group-head" },
        h("span", { className: "mdn-motion-group-name" }, group.name),
        h(Button, {
          variant: "ghost", size: "sm", iconOnly: true, icon: "Play",
          "aria-label": uiMessage("inspector.motion.playGroup"), tooltip: uiMessage("inspector.motion.playGroup"),
          onClick: () => play(group),
        })),
      h("div", { className: "mdn-motion-list" }, ...group.motions.map((motion) =>
        h("button", {
          key: motion.id, type: "button", "data-testid": `dc-motion-item-${motion.id}`,
          "aria-pressed": motion.id === selectedId, className: "mdn-motion-item", onClick: () => select(motion.id),
        },
          h("span", {
            className: "mdn-motion-dot",
            "data-on": isEdited(motion) ? "" : undefined,
            role: isEdited(motion) ? "img" : undefined,
            "aria-label": isEdited(motion) ? uiMessage("inspector.motion.edited") : undefined,
          }),
          h("span", { className: "mdn-motion-name" }, motion.name),
          motion.kind === "loop" ? h("span", { className: "mdn-motion-tag" }, uiMessage("inspector.motion.loopTag")) : null,
          h("span", { className: "mdn-motion-meta" }, `${valuesOf(motion).duration}ms`),
        ))),
    )));

  const selectedGroup = selected ? groupOf(selected.id) : undefined;
  return h("div", { "data-testid": "dc-motion-panel", className: "mdn-motion border-alpha-2 [&:not(:first-child)]:border-t" },
    h(PropertySection, {
      title: titleWithInfo(uiMessage("inspector.motion.title"), uiMessage("inspector.motion.info")),
      actions: globalControls,
    }, groupList),
    selected
      ? h(MotionDetail, {
          key: selected.id,
          motion: selected,
          values: valuesOf(selected),
          edited: isEdited(selected),
          readOnly,
          playback: playback && (playback.motion === selected.id || (!playback.motion && playback.group === selectedGroup?.id)) ? playback : null,
          saveError: saveError?.motionId === selected.id ? saveError.result : null,
          onRetry: () => commitDraft(selected),
          onChange: (patch: Partial<MotionValues>, commit?: boolean) => change(selected, patch, commit),
          onCommit: () => commitDraft(selected),
          onReset: () => change(selected, selected.base),
        })
      : null,
  );
}

interface MotionDetailProps {
  motion: Motion;
  values: MotionValues;
  edited: boolean;
  readOnly: boolean;
  playback: Playback | null;
  saveError: SaveResult | null;
  onRetry(): void;
  onChange(patch: Partial<MotionValues>, commit?: boolean): void;
  onCommit(): void;
  onReset(): void;
}

/** 数值行：标签可左右拖动改值（拖动中只预览），也可直接输入。 */
function numberRow(props: Dynamic, onChange: (n: number, commit: boolean) => void, onCommit: () => void): Dynamic {
  return h(PropertyNumberRow, {
    ...props,
    onValue: (n: number | undefined) => n !== undefined && onChange(n, true),
    onScrub: (n: number) => onChange(n, false),
    onScrubEnd: onCommit,
  });
}

function MotionDetail({ motion, values, edited, readOnly, playback, saveError, onRetry, onChange, onCommit, onReset }: MotionDetailProps): Dynamic {
  useUiLocale();
  const isLoop = motion.kind === "loop";
  const key = easingKey(values.easing);
  const springBounce = typeof values.easing === "object" && "spring" in values.easing ? values.easing.spring : 0.3;
  const easingItems = [
    ...PRESET_KEYS.map((name) => ({ value: name, label: easingLabel(name), icon: easingThumb(name) })),
    { value: "spring", label: easingLabel("spring"), separatorBefore: true, icon: easingThumb({ spring: springBounce }) },
    ...(key === "custom" ? [{ value: "custom", label: easingLabel("custom"), icon: easingThumb(values.easing) }] : []),
  ];
  const pickEasing = (value: string) => {
    if (value === "custom") return;
    onChange({ easing: value === "spring" ? { spring: springBounce } : (value as keyof typeof EASING_PRESETS) });
  };

  const effectKeys = EFFECT_KEYS.filter((k) => values.effects[k] !== undefined);
  const hiddenEffects = EFFECT_KEYS.filter((k) => values.effects[k] === undefined);
  const setEffect = (effect: MotionEffect, amount: number | undefined, commit = true) => {
    const effects = { ...values.effects };
    if (amount === undefined) delete effects[effect];
    else effects[effect] = amount;
    onChange({ effects }, commit);
  };

  const transitionRows = [
    numberRow({
      key: "duration",
      label: uiMessage(isLoop ? "inspector.motion.period" : "inspector.motion.duration"),
      value: values.duration, min: 1, max: MAX_DURATION, step: 10, unit: "ms", disabled: readOnly,
    }, (n, commit) => onChange({ duration: Math.round(n) }, commit), onCommit),
    numberRow({
      key: "delay",
      label: uiMessage("inspector.motion.delay"),
      value: values.delay, min: 0, max: MAX_DELAY, step: 10, unit: "ms", disabled: readOnly,
    }, (n, commit) => onChange({ delay: Math.round(n) }, commit), onCommit),
    isLoop
      ? h(PropertySelectRow, {
          key: "repeat",
          label: uiMessage("inspector.motion.repeat"),
          options: [
            { value: "infinite", label: uiMessage("inspector.motion.repeatInfinite") },
            { value: "alternate", label: uiMessage("inspector.motion.repeatAlternate") },
            { value: "times", label: uiMessage("inspector.motion.repeatTimes") },
          ],
          value: typeof values.repeat === "number" ? "times" : values.repeat,
          disabled: readOnly,
          onChange: (value: string) => onChange({ repeat: value === "times" ? 3 : (value as "infinite" | "alternate") }),
        })
      : null,
    isLoop && typeof values.repeat === "number"
      ? numberRow({
          key: "times",
          label: uiMessage("inspector.motion.repeatCount"),
          value: values.repeat, min: 1, max: MAX_REPEAT, step: 1, smallStep: 1, disabled: readOnly,
        }, (n, commit) => onChange({ repeat: Math.max(1, Math.round(n)) }, commit), onCommit)
      : null,
    h(PropertySelectRow, {
      key: "easing",
      label: uiMessage("inspector.motion.easing"),
      options: easingItems,
      value: key,
      disabled: readOnly,
      onChange: pickEasing,
      popupAttrs: TRIGGER_WIDTH_POPUP,
    }),
    h(MotionCurveCard, {
      key: "curve",
      easing: values.easing,
      bezier: easingBezier(values.easing),
      readOnly,
      progress: playbackProgress(motion, values, playback),
      bounceMax: SPRING_BOUNCE_MAX,
      onBezier: (next: Bezier, commit: boolean) => onChange({ easing: { bezier: next } }, commit),
      onBounce: (bounce: number, commit: boolean) => onChange({ easing: { spring: bounce } }, commit),
      onCommit,
    }),
  ];

  const effectRows = effectKeys.map((effect) => {
    const range = MOTION_EFFECTS[effect];
    const scale = PERCENT_EFFECTS.has(effect) ? 100 : 1;
    const removeLabel = uiMessage("inspector.motion.removeEffect", { name: effectLabel(effect) });
    return numberRow({
      key: effect,
      label: effectLabel(effect),
      value: Math.round((values.effects[effect] ?? 0) * scale * 100) / 100,
      min: range.min * scale, max: range.max * scale, step: 1, unit: EFFECT_UNITS[effect], disabled: readOnly,
      // 只剩一个效果时不能移除（过渡类至少要有一个起始值）
      trailing: effectKeys.length > 1 && !readOnly
        ? h(Button, {
            variant: "ghost", size: "sm", iconOnly: true, icon: "X", className: "mdn-motion-remove",
            "aria-label": removeLabel, tooltip: removeLabel, onClick: () => setEffect(effect, undefined),
          })
        : undefined,
    }, (n, commit) => setEffect(effect, n / scale, commit), onCommit);
  });

  return h(PropertySection, {
    title: motion.name,
    "data-testid": "dc-motion-detail",
    actions: h(Button, {
      variant: "ghost", size: "sm", iconOnly: true, icon: "ArrowCounterClockwise",
      "aria-label": uiMessage("inspector.motion.reset"), tooltip: uiMessage("inspector.motion.reset"),
      "data-testid": "dc-motion-reset", disabled: !edited || readOnly, onClick: onReset,
    }),
  },
    h(PropertySection, { subsection: true, title: uiMessage("inspector.motion.transition") }, ...transitionRows),
    h(PropertySection, {
      subsection: true,
      title: isLoop
        ? titleWithInfo(uiMessage("inspector.motion.loopContent"), uiMessage("inspector.motion.loopContentInfo"))
        : titleWithInfo(uiMessage("inspector.motion.effects"), uiMessage("inspector.motion.effectsInfo")),
      addLabel: uiMessage("inspector.motion.addEffect"),
      addItems: readOnly ? [] : hiddenEffects.map((effect) => ({
        label: effectLabel(effect),
        onSelect: () => setEffect(effect, isLoop && effect === "rotate" ? 360 : ADDED_EFFECT[effect]),
      })),
    }, ...effectRows),
    saveError
      ? h("div", { role: "alert", className: "mdn-motion-error" },
          h("span", null, uiMessage(saveError === "missing" ? "inspector.motion.saveMissing" : "inspector.motion.saveFailed")),
          saveError === "failed" ? h(Button, { variant: "ghost", size: "sm", onClick: onRetry }, uiMessage("inspector.motion.retry")) : null)
      : null,
  );
}

/** 播放中这段动效的时间进度（0–1）；不在播放范围时 null。 */
export function playbackProgress(motion: Motion, values: MotionValues, playback: Playback | null): ((now: number) => number | null) | null {
  if (!playback) return null;
  const length = previewMotionLength({ ...motion, values });
  return (now: number) => {
    const periodReal = playback.length / playback.speed + (playback.loop ? LOOP_GAP_MS : 0);
    let elapsed = now - playback.start;
    if (playback.loop) elapsed %= periodReal;
    else if (elapsed > periodReal) return null;
    const t = elapsed * playback.speed - (playback.motion ? 0 : values.delay);
    if (t < 0 || t > length) return null;
    if (motion.kind === "transition") return Math.min(1, t / values.duration);
    const cycles = typeof values.repeat === "number" ? values.repeat : PREVIEW_CYCLES;
    const raw = Math.min(cycles, t / values.duration);
    const k = Math.min(cycles - 1, Math.floor(raw));
    const f = raw - k;
    return values.repeat === "alternate" && k % 2 === 1 ? 1 - f : f;
  };
}

/** 播放头在整组时间里的位置；单独播放一段时从这段的延迟处开始算。不在播放或已停住时 null。 */
function groupPlayhead(group: MotionGroup, valuesOf: (motion: Motion) => MotionValues, playback: Playback | null, now: number): number | null {
  if (!playback || playback.group !== group.id || playback.pausedAt !== undefined) return null;
  const periodReal = playback.length / playback.speed + (playback.loop ? LOOP_GAP_MS : 0);
  let elapsed = now - playback.start;
  if (playback.loop) elapsed %= periodReal;
  else if (elapsed > periodReal) return null;
  const t = elapsed * playback.speed;
  if (t > playback.length) return null;
  if (!playback.motion) return t;
  const motion = group.motions.find((m) => m.id === playback.motion);
  return motion ? valuesOf(motion).delay + t : null;
}
