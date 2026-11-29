import { describe, expect, it } from 'vitest';
import {
  applyMotionEdit,
  bezierProgress,
  checkMotion,
  cssEasing,
  editFromValues,
  effectKeyframe,
  groupLength,
  previewLength,
  motionRefTokens,
  readMotion,
  springProgress,
} from './motion';

const declaration = () => [
  {
    id: 'enter', name: '进场', trigger: 'load', motions: [
      { id: 'titleIn', name: '标题淡入', kind: 'transition', duration: 400, easing: 'ease-out', from: { opacity: 0, y: 8 } },
      { id: 'cardIn', name: '卡片入场', kind: 'transition', duration: 600, delay: 120, easing: { spring: 0.3 }, from: { y: 24 }, edited: { delay: 200 } },
    ],
  },
  {
    id: 'sendCode', name: '发送验证码', trigger: 'click', motions: [
      { id: 'spin', name: '加载转圈', kind: 'loop', duration: 800, repeat: 3, to: { rotate: 360 } },
    ],
  },
];
const refs = { targets: new Set(['titleIn', 'cardIn', 'spin']), triggers: new Set(['sendCode']) };

describe('声明校验', () => {
  it('合法声明与引用没有问题', () => {
    expect(checkMotion(declaration(), refs)).toEqual([]);
  });

  it('没有 $motion 时，markup 里的引用会被报告', () => {
    expect(checkMotion(undefined, { targets: new Set(['a']), triggers: new Set() })).toEqual(['data-motion="a" has no motion in data-props "$motion"']);
    expect(checkMotion(undefined)).toEqual([]);
  });

  it('报告类型不符的字段、越界值与重复 id', () => {
    const bad = declaration();
    bad[0]!.motions[0] = { id: 'titleIn', name: 'x', kind: 'transition', duration: 0, repeat: 3, from: { opacity: 2 } } as never;
    bad[0]!.motions[1]!.id = 'titleIn';
    bad[1]!.motions[0] = { id: 'spin', name: 'y', kind: 'loop', duration: 800, from: { y: 1 }, to: {} } as never;
    const issues = checkMotion(bad);
    expect(issues).toContain('motion "titleIn": duration must be milliseconds from 1 to 10000');
    expect(issues).toContain('motion "titleIn": "from.opacity" must be a number between 0 and 1');
    expect(issues).toContain('motion "titleIn": a transition plays once; "repeat" belongs to a loop');
    expect(issues).toContain('motion "titleIn": the motion id is used twice in this artboard');
    expect(issues.some(i => i.startsWith('motion "spin": "to" needs at least one effect'))).toBe(true);
    expect(issues).toContain('motion "spin": a loop has "to" only; "from" belongs to a transition');
  });

  it('edited 只能放可调字段，叠加后也要合法', () => {
    const bad = declaration();
    (bad[0]!.motions[1] as Record<string, unknown>).edited = { name: 'x', delay: -1 };
    expect(checkMotion(bad)).toContain('motion "cardIn": edited may only hold duration, delay, easing, repeat, from, to; remove name');
    (bad[0]!.motions[1] as Record<string, unknown>).edited = { easing: { bezier: [2, 0, 1, 1] } };
    expect(checkMotion(bad)).toContain('motion "cardIn" with its edited values: easing bezier x1 and x2 must be between 0 and 1');
  });

  it('元素触发的组需要触发元素，引用要对得上', () => {
    const issues = checkMotion(declaration(), { targets: new Set(['titleIn', 'cardIn', 'spin', 'ghost']), triggers: new Set(['enter']) });
    expect(issues).toEqual([
      'data-motion="ghost" has no motion in data-props "$motion"',
      'group "sendCode" plays on an element; add data-motion-trigger="sendCode" to the element that starts it',
      'data-motion-trigger="enter": the group\'s trigger is not click, hover or press, so the element never starts it',
    ]);
  });

  it('data-motion 按空格分开，{{ }} 绑定的部分不计；有动态绑定时不报缺少元素', () => {
    expect(motionRefTokens(' a  b ')).toEqual(['a', 'b']);
    expect(motionRefTokens('a {{ item.motion }}')).toEqual(['a']);
    expect(checkMotion(declaration(), { targets: new Set(), triggers: new Set(['sendCode']), dynamic: true })).toEqual([]);
  });
});

describe('读取与生效值', () => {
  it('叠加 edited 得到生效值，并补齐默认的延迟、缓动与重复', () => {
    const [enter, send] = readMotion(declaration());
    const title = enter!.motions[0]!;
    expect(title.values).toEqual({ duration: 400, delay: 0, easing: 'ease-out', effects: { opacity: 0, y: 8 }, repeat: 1 });
    const card = enter!.motions[1]!;
    expect(card.base.delay).toBe(120);
    expect(card.values.delay).toBe(200);
    expect(card.edited).toEqual({ delay: 200 });
    expect(send!.motions[0]!.values.easing).toBe('linear');
    expect(groupLength(enter!)).toBe(800);
    expect(groupLength(send!)).toBe(2400);
    expect(previewLength(enter!)).toBe(800);
    expect(previewLength(enter!, 'cardIn')).toBe(600);
    const infinite = readMotion([{ ...declaration()[1], motions: [{ id: 'spin', name: 's', kind: 'loop', duration: 800, to: { rotate: 360 } }] }])[0]!;
    expect(previewLength(infinite)).toBe(1600);
  });

  it('非法的 edited 被忽略，Agent 的值照常生效', () => {
    const raw = declaration();
    (raw[0]!.motions[1] as Record<string, unknown>).edited = { duration: -5 };
    const card = readMotion(raw)[0]!.motions[1]!;
    expect(card.values.duration).toBe(600);
    expect(card.edited).toBeNull();
  });

  it('跳过非法的动效与重复 id，不影响其余动效', () => {
    const raw = declaration();
    raw[0]!.motions.push({ id: 'titleIn', name: 'dup', kind: 'transition', duration: 1, from: { y: 1 } } as never);
    raw[1]!.motions.push({ id: 'bad', kind: 'loop' } as never);
    const groups = readMotion(raw);
    expect(groups[0]!.motions.map(m => m.id)).toEqual(['titleIn', 'cardIn']);
    expect(groups[1]!.motions.map(m => m.id)).toEqual(['spin']);
  });
});

describe('修改写回', () => {
  it('只记录与 Agent 不同的字段；改回原值时为 null', () => {
    const card = readMotion(declaration())[0]!.motions[1]!;
    expect(editFromValues(card, { ...card.base, duration: 500, effects: { y: 24, blur: 4 } })).toEqual({ duration: 500, from: { y: 24, blur: 4 } });
    expect(editFromValues(card, { ...card.base })).toBeNull();
  });

  it('写进原始声明时保留其余字段与其他动效；null 删除 edited', () => {
    const raw = declaration();
    const next = applyMotionEdit(raw, 'titleIn', { duration: 300 }) as typeof raw;
    expect(next[0]!.motions[0]).toEqual({ ...raw[0]!.motions[0], edited: { duration: 300 } });
    expect(next[1]).toEqual(raw[1]);
    const reset = applyMotionEdit(raw, 'cardIn', null) as typeof raw;
    expect('edited' in reset[0]!.motions[1]!).toBe(false);
    expect((raw[0]!.motions[1] as Record<string, unknown>).edited).toEqual({ delay: 200 });
  });

  it('找不到动效时返回 null', () => {
    expect(applyMotionEdit(declaration(), 'gone', null)).toBeNull();
    expect(applyMotionEdit(undefined, 'titleIn', null)).toBeNull();
  });
});

describe('缓动计算', () => {
  it('贝塞尔两端固定，线性等于时间进度，ease-out 前快后慢', () => {
    expect(bezierProgress([0, 0, 1, 1], 0.3)).toBeCloseTo(0.3, 5);
    expect(bezierProgress([0, 0, 0.58, 1], 0)).toBe(0);
    expect(bezierProgress([0, 0, 0.58, 1], 1)).toBe(1);
    expect(bezierProgress([0, 0, 0.58, 1], 0.5)).toBeGreaterThan(0.6);
    // 回弹曲线会越过终点
    expect(Math.max(...Array.from({ length: 50 }, (_, i) => bezierProgress([0.34, 1.56, 0.64, 1], i / 50)))).toBeGreaterThan(1);
  });

  it('弹簧在时长内收敛；弹性为 0 不越过终点，弹性越大回弹越多', () => {
    const peak = (bounce: number) => Math.max(...Array.from({ length: 200 }, (_, i) => springProgress(bounce, i / 200)));
    expect(peak(0)).toBeLessThanOrEqual(1);
    expect(peak(0.3)).toBeGreaterThan(1);
    expect(peak(0.6)).toBeGreaterThan(peak(0.3));
    expect(Math.abs(springProgress(0.5, 0.999) - 1)).toBeLessThan(0.01);
  });

  it('输出给浏览器的缓动字符串', () => {
    expect(cssEasing('ease-out')).toBe('cubic-bezier(0, 0, 0.58, 1)');
    expect(cssEasing({ bezier: [0.1, 0.2, 0.3, 1.4] })).toBe('cubic-bezier(0.1, 0.2, 0.3, 1.4)');
    const spring = cssEasing({ spring: 0.3 }, 4);
    expect(spring.startsWith('linear(0, ')).toBe(true);
    expect(spring.endsWith(', 1)')).toBe(true);
  });

  it('效果属性转成独立的变换关键帧', () => {
    expect(effectKeyframe({ opacity: 0, y: 8, scale: 0.9, rotate: -6, blur: 4 })).toEqual({
      opacity: '0', translate: '0px 8px', scale: '0.9', rotate: '-6deg', filter: 'blur(4px)',
    });
  });
});
