/**
 * 画板动效声明（data-props 的 `$motion`）：格式、校验、生效值、缓动计算与修改写回。
 * design_check、画板运行时与 Tweaks 面板共用这一份规则。
 */

export const MOTION_TRIGGERS = ['load', 'view', 'click', 'hover', 'press', 'manual'] as const;
export type MotionTrigger = (typeof MOTION_TRIGGERS)[number];
/** 需要在 markup 里用 data-motion-trigger 指明触发元素的触发方式。 */
export const ELEMENT_TRIGGERS: readonly MotionTrigger[] = ['click', 'hover', 'press'];

export const MOTION_KINDS = ['transition', 'loop'] as const;
export type MotionKind = (typeof MOTION_KINDS)[number];

export type Bezier = [number, number, number, number];
export const EASING_PRESETS = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
  'back-out': [0.34, 1.56, 0.64, 1],
} as const satisfies Record<string, Bezier>;
export type EasingPreset = keyof typeof EASING_PRESETS;
export type MotionEasing = EasingPreset | { bezier: Bezier } | { spring: number };
export const SPRING_BOUNCE_MAX = 0.9;

/** 效果属性：取值按 CSS 习惯，neutral 是“不变化”的值。 */
export const MOTION_EFFECTS = {
  opacity: { min: 0, max: 1, neutral: 1 },
  x: { min: -2000, max: 2000, neutral: 0 },
  y: { min: -2000, max: 2000, neutral: 0 },
  scale: { min: 0, max: 5, neutral: 1 },
  rotate: { min: -3600, max: 3600, neutral: 0 },
  blur: { min: 0, max: 100, neutral: 0 },
} as const;
export type MotionEffect = keyof typeof MOTION_EFFECTS;
export type MotionEffects = Partial<Record<MotionEffect, number>>;

export type MotionRepeat = 'infinite' | 'alternate' | number;
export const MAX_REPEAT = 100;
export const MAX_DURATION = 10000;
export const MAX_DELAY = 10000;

/** 设计师可以修改、会写进 edited 的字段。 */
export const EDITABLE_FIELDS = ['duration', 'delay', 'easing', 'repeat', 'from', 'to'] as const;
export type EditableField = (typeof EDITABLE_FIELDS)[number];

export interface MotionValues {
  duration: number;
  delay: number;
  easing: MotionEasing;
  /** 过渡类：起始值；循环类：每个周期变到的值。 */
  effects: MotionEffects;
  repeat: MotionRepeat;
}
export type MotionEdit = Partial<Record<EditableField, unknown>>;

/** 解析后的一段动效：base 是 Agent 生成的值，values 是叠加 edited 后的生效值。 */
export interface Motion {
  id: string;
  name: string;
  kind: MotionKind;
  base: MotionValues;
  values: MotionValues;
  edited: MotionEdit | null;
}
export interface MotionGroup {
  id: string;
  name: string;
  trigger: MotionTrigger;
  motions: Motion[];
}

const ID = /^[A-Za-z][\w-]{0,63}$/;
const MAX_GROUPS = 32;
const MAX_MOTIONS = 64;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const isNumberIn = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

/** 一个缓动值的问题；合法时 null。 */
function easingProblem(value: unknown): string | null {
  if (typeof value === 'string') {
    return Object.hasOwn(EASING_PRESETS, value) ? null : `easing "${value}" is not one of ${Object.keys(EASING_PRESETS).join(', ')}`;
  }
  if (isRecord(value) && 'bezier' in value) {
    const b = value.bezier;
    if (!Array.isArray(b) || b.length !== 4 || !b.every(n => typeof n === 'number' && Number.isFinite(n))) return 'easing {"bezier": [x1, y1, x2, y2]} needs four numbers';
    if (!isNumberIn(b[0], 0, 1) || !isNumberIn(b[2], 0, 1)) return 'easing bezier x1 and x2 must be between 0 and 1';
    if (!isNumberIn(b[1], -2, 3) || !isNumberIn(b[3], -2, 3)) return 'easing bezier y1 and y2 must be between -2 and 3';
    return null;
  }
  if (isRecord(value) && 'spring' in value) {
    return isNumberIn(value.spring, 0, SPRING_BOUNCE_MAX) ? null : `easing {"spring": bounce} needs a bounce between 0 and ${SPRING_BOUNCE_MAX}`;
  }
  return 'easing must be a preset name, {"bezier": [x1, y1, x2, y2]} or {"spring": bounce}';
}

function effectsProblem(value: unknown, field: 'from' | 'to'): string | null {
  if (!isRecord(value) || Object.keys(value).length === 0) return `"${field}" needs at least one effect (${Object.keys(MOTION_EFFECTS).join(', ')})`;
  for (const [key, amount] of Object.entries(value)) {
    if (!Object.hasOwn(MOTION_EFFECTS, key)) return `"${field}" has an unknown effect "${key}"; use ${Object.keys(MOTION_EFFECTS).join(', ')}`;
    const range = MOTION_EFFECTS[key as MotionEffect];
    if (!isNumberIn(amount, range.min, range.max)) return `"${field}.${key}" must be a number between ${range.min} and ${range.max}`;
  }
  return null;
}

function repeatProblem(value: unknown): string | null {
  if (value === 'infinite' || value === 'alternate') return null;
  if (Number.isInteger(value) && isNumberIn(value, 1, MAX_REPEAT)) return null;
  return `repeat must be "infinite", "alternate" or a whole number from 1 to ${MAX_REPEAT}`;
}

/** 一组字段（Agent 的值或叠加 edited 后的值）在给定类型下的问题。 */
function fieldProblems(fields: Record<string, unknown>, kind: MotionKind): string[] {
  const problems: string[] = [];
  if (!isNumberIn(fields.duration, 1, MAX_DURATION)) problems.push(`duration must be milliseconds from 1 to ${MAX_DURATION}`);
  if (fields.delay !== undefined && !isNumberIn(fields.delay, 0, MAX_DELAY)) problems.push(`delay must be milliseconds from 0 to ${MAX_DELAY}`);
  if (fields.easing !== undefined) {
    const problem = easingProblem(fields.easing);
    if (problem) problems.push(problem);
  }
  if (kind === 'transition') {
    const problem = effectsProblem(fields.from, 'from');
    if (problem) problems.push(problem);
    if (fields.to !== undefined) problems.push('a transition has "from" only; "to" belongs to a loop');
    if (fields.repeat !== undefined) problems.push('a transition plays once; "repeat" belongs to a loop');
  } else {
    const problem = effectsProblem(fields.to, 'to');
    if (problem) problems.push(problem);
    if (fields.from !== undefined) problems.push('a loop has "to" only; "from" belongs to a transition');
    if (fields.repeat !== undefined) {
      const repeat = repeatProblem(fields.repeat);
      if (repeat) problems.push(repeat);
    }
  }
  return problems;
}

/** markup 里收集到的引用：data-motion 与 data-motion-trigger 的取值。 */
export interface MotionRefs {
  targets: ReadonlySet<string>;
  triggers: ReadonlySet<string>;
  /** 有 data-motion 用了 {{ }}：动态绑定的 id 查不到，不报“没有元素”。 */
  dynamic?: boolean;
}

/** 校验 `$motion`；返回给 Agent 看的问题（英文，与 design_check 其余提示一致）。 */
export function checkMotion(raw: unknown, refs?: MotionRefs): string[] {
  const issues: string[] = [];
  if (raw === undefined) {
    if (refs) {
      for (const id of refs.targets) issues.push(`data-motion="${id}" has no motion in data-props "$motion"`);
      for (const id of refs.triggers) issues.push(`data-motion-trigger="${id}" has no group in data-props "$motion"`);
    }
    return issues;
  }
  if (!Array.isArray(raw) || raw.length === 0) return ['"$motion" must be a non-empty list of groups: [{"id", "name", "trigger", "motions": […]}]'];
  if (raw.length > MAX_GROUPS) issues.push(`"$motion" has ${raw.length} groups; keep it to ${MAX_GROUPS}`);
  const groupIds = new Set<string>();
  const motionIds = new Set<string>();
  const elementGroups: string[] = [];
  raw.forEach((group, index) => {
    const at = `"$motion" group ${index + 1}`;
    if (!isRecord(group)) {
      issues.push(`${at} must be an object`);
      return;
    }
    const gid = typeof group.id === 'string' ? group.id : '';
    const where = gid ? `"$motion" group "${gid}"` : at;
    if (!ID.test(gid)) issues.push(`${where}: id must start with a letter and use letters, digits, - or _`);
    else if (groupIds.has(gid)) issues.push(`${where}: the group id is used twice`);
    else groupIds.add(gid);
    if (typeof group.name !== 'string' || group.name.trim() === '') issues.push(`${where}: name must be a scene name the designer understands, such as "Enter"`);
    if (!MOTION_TRIGGERS.includes(group.trigger as MotionTrigger)) issues.push(`${where}: trigger must be one of ${MOTION_TRIGGERS.join(', ')}`);
    else if (ELEMENT_TRIGGERS.includes(group.trigger as MotionTrigger) && gid) elementGroups.push(gid);
    if (!Array.isArray(group.motions) || group.motions.length === 0) {
      issues.push(`${where}: motions must be a non-empty list`);
      return;
    }
    if (group.motions.length > MAX_MOTIONS) issues.push(`${where}: ${group.motions.length} motions; keep it to ${MAX_MOTIONS}`);
    group.motions.forEach((motion: unknown, motionIndex: number) => {
      if (!isRecord(motion)) {
        issues.push(`${where} motion ${motionIndex + 1} must be an object`);
        return;
      }
      const mid = typeof motion.id === 'string' ? motion.id : '';
      const label = mid ? `motion "${mid}"` : `${where} motion ${motionIndex + 1}`;
      if (!ID.test(mid)) issues.push(`${label}: id must start with a letter and use letters, digits, - or _`);
      else if (motionIds.has(mid)) issues.push(`${label}: the motion id is used twice in this artboard`);
      else motionIds.add(mid);
      if (typeof motion.name !== 'string' || motion.name.trim() === '') issues.push(`${label}: name must describe the motion, such as "Card enters"`);
      if (!MOTION_KINDS.includes(motion.kind as MotionKind)) {
        issues.push(`${label}: kind must be "transition" or "loop"`);
        return;
      }
      const kind = motion.kind as MotionKind;
      for (const problem of fieldProblems(motion, kind)) issues.push(`${label}: ${problem}`);
      if (motion.edited !== undefined) {
        if (!isRecord(motion.edited)) issues.push(`${label}: edited must be an object (the editor writes it; keep it as is)`);
        else {
          const unknown = Object.keys(motion.edited).filter(key => !EDITABLE_FIELDS.includes(key as EditableField));
          if (unknown.length) issues.push(`${label}: edited may only hold ${EDITABLE_FIELDS.join(', ')}; remove ${unknown.join(', ')}`);
          else for (const problem of fieldProblems({ ...motion, ...motion.edited }, kind)) issues.push(`${label} with its edited values: ${problem}`);
        }
      }
    });
  });
  if (refs) {
    if (!refs.dynamic) for (const id of motionIds) if (!refs.targets.has(id)) issues.push(`motion "${id}" has no element; add data-motion="${id}" to the element it moves`);
    for (const id of refs.targets) if (!motionIds.has(id)) issues.push(`data-motion="${id}" has no motion in data-props "$motion"`);
    for (const id of elementGroups) if (!refs.triggers.has(id)) issues.push(`group "${id}" plays on an element; add data-motion-trigger="${id}" to the element that starts it`);
    for (const id of refs.triggers) {
      if (!groupIds.has(id)) issues.push(`data-motion-trigger="${id}" has no group in data-props "$motion"`);
      else if (!elementGroups.includes(id)) issues.push(`data-motion-trigger="${id}": the group's trigger is not click, hover or press, so the element never starts it`);
    }
  }
  return issues;
}

/** 空格分隔的 data-motion / data-motion-trigger 取值；{{ }} 绑定的部分不计。 */
export function motionRefTokens(value: string): string[] {
  return value.replace(/\{\{[\s\S]*?\}\}/g, ' ').split(/\s+/).filter(Boolean);
}

function readValues(fields: Record<string, unknown>, kind: MotionKind): MotionValues {
  const effects = kind === 'transition' ? fields.from : fields.to;
  return {
    duration: fields.duration as number,
    delay: (fields.delay as number | undefined) ?? 0,
    easing: (fields.easing as MotionEasing | undefined) ?? (kind === 'loop' ? 'linear' : 'ease-out'),
    effects: { ...(effects as MotionEffects) },
    repeat: kind === 'loop' ? ((fields.repeat as MotionRepeat | undefined) ?? 'infinite') : 1,
  };
}

/** 宽松读取：只留下合法的组与动效（运行时与面板用；问题由 design_check 报告）。 */
export function readMotion(raw: unknown): MotionGroup[] {
  if (!Array.isArray(raw)) return [];
  const groups: MotionGroup[] = [];
  const seen = new Set<string>();
  for (const group of raw.slice(0, MAX_GROUPS)) {
    if (!isRecord(group) || typeof group.id !== 'string' || !ID.test(group.id) || !Array.isArray(group.motions)) continue;
    if (!MOTION_TRIGGERS.includes(group.trigger as MotionTrigger)) continue;
    const motions: Motion[] = [];
    for (const motion of group.motions.slice(0, MAX_MOTIONS)) {
      if (!isRecord(motion) || typeof motion.id !== 'string' || !ID.test(motion.id) || seen.has(motion.id)) continue;
      const kind = motion.kind as MotionKind;
      if (!MOTION_KINDS.includes(kind) || fieldProblems(motion, kind).length) continue;
      const edited = isRecord(motion.edited) ? pickEditable(motion.edited) : null;
      const merged = edited && fieldProblems({ ...motion, ...edited }, kind).length === 0 ? { ...motion, ...edited } : motion;
      seen.add(motion.id);
      motions.push({
        id: motion.id,
        name: typeof motion.name === 'string' && motion.name.trim() ? motion.name : motion.id,
        kind,
        base: readValues(motion, kind),
        values: readValues(merged, kind),
        edited: merged === motion ? null : edited,
      });
    }
    if (motions.length) groups.push({ id: group.id, name: typeof group.name === 'string' && group.name.trim() ? group.name : group.id, trigger: group.trigger as MotionTrigger, motions });
  }
  return groups;
}

function pickEditable(edited: Record<string, unknown>): MotionEdit | null {
  const out: MotionEdit = {};
  for (const key of EDITABLE_FIELDS) if (edited[key] !== undefined) out[key] = edited[key];
  return Object.keys(out).length ? out : null;
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** 生效值 → edited：只保留与 Agent 的值不同的字段；与默认一致时 null。 */
export function editFromValues(motion: Pick<Motion, 'kind' | 'base'>, values: MotionValues): MotionEdit | null {
  const edit: MotionEdit = {};
  const { base } = motion;
  if (values.duration !== base.duration) edit.duration = values.duration;
  if (values.delay !== base.delay) edit.delay = values.delay;
  if (!sameJson(values.easing, base.easing)) edit.easing = values.easing;
  if (!sameJson(sortEffects(values.effects), sortEffects(base.effects))) edit[motion.kind === 'transition' ? 'from' : 'to'] = sortEffects(values.effects);
  if (motion.kind === 'loop' && values.repeat !== base.repeat) edit.repeat = values.repeat;
  return Object.keys(edit).length ? edit : null;
}

function sortEffects(effects: MotionEffects): MotionEffects {
  const out: MotionEffects = {};
  for (const key of Object.keys(MOTION_EFFECTS) as MotionEffect[]) if (effects[key] !== undefined) out[key] = effects[key];
  return out;
}

/**
 * 把一段动效的 edited 写进 `$motion` 原始声明（null 表示恢复默认）。
 * 返回新数组；找不到这段动效时返回 null（文件已被 Agent 改过）。
 */
export function applyMotionEdit(raw: unknown, motionId: string, edit: MotionEdit | null): unknown[] | null {
  if (!Array.isArray(raw)) return null;
  let found = false;
  const next = raw.map(group => {
    if (!isRecord(group) || !Array.isArray(group.motions)) return group;
    return {
      ...group,
      motions: group.motions.map((motion: unknown) => {
        if (!isRecord(motion) || motion.id !== motionId) return motion;
        found = true;
        const { edited: _previous, ...rest } = motion;
        return edit ? { ...rest, edited: edit } : rest;
      }),
    };
  });
  return found ? next : null;
}

/* ---------- 缓动 ---------- */

export function easingBezier(easing: MotionEasing): Bezier | null {
  if (typeof easing === 'string') return [...EASING_PRESETS[easing]] as Bezier;
  if ('bezier' in easing) return [...easing.bezier] as Bezier;
  return null;
}

/** 三次贝塞尔：给定时间进度 x 求输出进度 y（牛顿迭代，失败时二分）。 */
export function bezierProgress([x1, y1, x2, y2]: Bezier, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  let t = x;
  for (let i = 0; i < 8; i++) {
    const error = sampleX(t) - x;
    if (Math.abs(error) < 1e-6) return sampleY(t);
    const slope = (3 * ax * t + 2 * bx) * t + cx;
    if (Math.abs(slope) < 1e-6) break;
    t -= error / slope;
  }
  let lo = 0, hi = 1;
  t = x;
  while (hi - lo > 1e-6) {
    if (sampleX(t) < x) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return sampleY(t);
}

/**
 * 弹簧：阻尼振动在时长内收敛（时长沿用动效的 duration）。
 * bounce 0 为临界阻尼（不回弹），越大回弹越多。
 */
export function springProgress(bounce: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const zeta = Math.max(0.1, 1 - Math.min(Math.max(bounce, 0), SPRING_BOUNCE_MAX));
  // 衰减包络在 x = 1 时降到约 0.1%
  const omega = Math.log(1000) / zeta;
  if (zeta >= 1) return 1 - (1 + omega * x) * Math.exp(-omega * x);
  const damped = omega * Math.sqrt(1 - zeta * zeta);
  return 1 - Math.exp(-zeta * omega * x) * (Math.cos(damped * x) + ((zeta * omega) / damped) * Math.sin(damped * x));
}

export function easingProgress(easing: MotionEasing, x: number): number {
  if (typeof easing !== 'string' && 'spring' in easing) return springProgress(easing.spring, x);
  return bezierProgress(easingBezier(easing)!, x);
}

/** 写给 Web Animations / CSS 的缓动：贝塞尔用 cubic-bezier()，弹簧采样成 linear()。 */
export function cssEasing(easing: MotionEasing, samples = 40): string {
  const bezier = easingBezier(easing);
  if (bezier) return `cubic-bezier(${bezier.map(round).join(', ')})`;
  const points: string[] = [];
  for (let i = 0; i <= samples; i++) points.push(String(round(easingProgress(easing, i / samples))));
  return `linear(${points.join(', ')})`;
}

const round = (n: number) => Math.round(n * 10000) / 10000;

/** 一段动效从开始到结束的时长（不含延迟）；无限循环按一个周期计。 */
export function motionLength(motion: Motion): number {
  const { duration, repeat } = motion.values;
  if (motion.kind === 'transition' || repeat === 'infinite' || repeat === 'alternate') return duration;
  return duration * repeat;
}

/** 一组动效按延迟依次播放完的总时长。 */
export function groupLength(group: MotionGroup): number {
  return Math.max(0, ...group.motions.map(motion => motion.values.delay + motionLength(motion)));
}

/** 编辑器预览时无限循环只播几个周期，好让“循环预览”接着重播。 */
export const PREVIEW_CYCLES = 2;

/** 预览一段动效的时长（不含延迟）。 */
export function previewMotionLength(motion: Motion): number {
  const { duration, repeat } = motion.values;
  if (motion.kind === 'transition') return duration;
  return duration * (typeof repeat === 'number' ? repeat : PREVIEW_CYCLES);
}

/** 预览一组（或其中单独一段，单独播放时不计延迟）的总时长。 */
export function previewLength(group: MotionGroup, only?: string): number {
  const motions = only ? group.motions.filter(motion => motion.id === only) : group.motions;
  return Math.max(0, ...motions.map(motion => (only ? 0 : motion.values.delay) + previewMotionLength(motion)));
}

/** 效果属性 → Web Animations 关键帧（独立的 translate / scale / rotate，与元素自己的 transform 叠加）。 */
export function effectKeyframe(effects: MotionEffects): Record<string, string> {
  const frame: Record<string, string> = {};
  if (effects.opacity !== undefined) frame.opacity = String(effects.opacity);
  if (effects.x !== undefined || effects.y !== undefined) frame.translate = `${effects.x ?? 0}px ${effects.y ?? 0}px`;
  if (effects.scale !== undefined) frame.scale = String(effects.scale);
  if (effects.rotate !== undefined) frame.rotate = `${effects.rotate}deg`;
  if (effects.blur !== undefined) frame.filter = `blur(${effects.blur}px)`;
  return frame;
}
