import { describe, expect, it } from 'vitest';
import { resolveBetween, resolveInside, spacingEdits, type Box, type SpacingContainer, type SpacingNode } from './spacing-source';

const zero = { top: 0, right: 0, bottom: 0, left: 0 };
const noAuto = { top: false, right: false, bottom: false, left: false };
const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, right: left + width, bottom: top + height });

function node(tid: number | null, b: Box, style: Partial<SpacingNode> = {}): SpacingNode {
  return {
    tid, box: b, display: 'block', position: 'static', flexDirection: 'row', flexWrap: false,
    justifyContent: 'normal', alignContent: 'normal', rowGap: 0, columnGap: 0,
    margin: zero, marginAuto: noAuto, padding: zero, border: zero, ...style,
  };
}
function container(tid: number | null, b: Box, children: Array<{ box: Box; self?: boolean; inFlow?: boolean }>, style: Partial<SpacingNode> = {}): SpacingContainer {
  return { ...node(tid, b, style), children: children.map((child) => ({ inFlow: true, ...child })) };
}
const summary = (source: ReturnType<typeof resolveBetween>) =>
  'reason' in source ? source.reason : source.parts.map((p) => `${p.kind}${p.auto ? '(auto)' : ''}=${p.value}${p.prop ? `@${p.tid}.${p.prop}` : ''}`);

describe('兄弟元素之间', () => {
  // 纵向 Stack：gap 8，第二个元素 margin-top 6。
  const a = node(2, box(0, 0, 60, 30));
  const b = node(3, box(0, 44, 60, 30), { margin: { ...zero, top: 6 } });
  const stack = container(1, box(0, 0, 200, 200), [{ box: a.box, self: true }, { box: b.box, self: true }], {
    display: 'flex', flexDirection: 'column', rowGap: 8, columnGap: 8,
  });

  it('纵向 Stack：间隔 + 上外边距按线上顺序排列', () => {
    expect(summary(resolveBetween({ parent: stack, first: a, second: b, axis: 'y', distance: 14 })))
      .toEqual(['gap=8@1.gap', 'margin=6@3.margin-top']);
  });

  it('中间隔着其他元素时不可编辑', () => {
    const parent = { ...stack, children: [...stack.children, { box: box(0, 34, 60, 4), inFlow: true }] };
    expect(summary(resolveBetween({ parent, first: a, second: b, axis: 'y', distance: 14 }))).toBe('between');
  });

  it('横向 Stack 的交叉轴距离由对齐决定', () => {
    const row = { ...stack, flexDirection: 'row' };
    expect(summary(resolveBetween({ parent: row, first: a, second: b, axis: 'y', distance: 14 }))).toBe('align');
  });

  it('换行的 flex 只改对应方向的 row-gap', () => {
    const wrap = { ...stack, flexDirection: 'row', flexWrap: true, rowGap: 6 };
    const below = node(4, box(0, 36, 60, 30));
    expect(summary(resolveBetween({ parent: wrap, first: a, second: below, axis: 'y', distance: 6 }))).toEqual(['gap=6@1.row-gap']);
  });

  it('space-between：间隔显示为 Auto，改为固定值时同时改排列方式', () => {
    const left = node(41, box(0, 0, 60, 30));
    const right = node(42, box(340, 0, 60, 30));
    const row = container(40, box(0, 0, 400, 30), [], { display: 'flex', justifyContent: 'space-between', columnGap: 4 });
    const source = resolveBetween({ parent: row, first: left, second: right, axis: 'x', distance: 280 });
    expect(summary(source)).toEqual(['gap(auto)=280@40.gap']);
    if ('parts' in source) expect(spacingEdits(source.parts[0], 12)).toEqual([['gap', '12px'], ['justify-content', 'flex-start']]);
  });

  it('margin-left:auto：外边距显示为 Auto', () => {
    const left = node(51, box(0, 0, 60, 30));
    const right = node(52, box(340, 0, 60, 30), { margin: { ...zero, left: 280 }, marginAuto: { ...noAuto, left: true } });
    const row = container(50, box(0, 0, 400, 30), [], { display: 'flex' });
    expect(summary(resolveBetween({ parent: row, first: left, second: right, axis: 'x', distance: 280 })))
      .toEqual(['gap=0@50.gap', 'margin(auto)=280@52.margin-left']);
  });

  it('Grid 轨道留白是只读 Auto，紧跟第一个元素', () => {
    const grid = container(20, box(0, 0, 216, 30), [], { display: 'grid', columnGap: 16, rowGap: 4 });
    const first = node(21, box(0, 0, 60, 30));
    const second = node(22, box(116, 0, 60, 30));
    expect(summary(resolveBetween({ parent: grid, first, second, axis: 'x', distance: 56 })))
      .toEqual(['auto(auto)=40', 'gap=16@20.column-gap']);
  });

  it('块级上下外边距合并：两项重叠，可分别编辑', () => {
    const first = node(73, box(0, 0, 100, 20), { margin: { ...zero, bottom: 8 } });
    const second = node(74, box(0, 30, 100, 20), { margin: { ...zero, top: 10 } });
    const flow = container(70, box(0, 0, 100, 100), []);
    const source = resolveBetween({ parent: flow, first, second, axis: 'y', distance: 10 });
    expect(source).toMatchObject({ overlap: true });
    expect(summary(source)).toEqual(['margin=8@73.margin-bottom', 'margin=10@74.margin-top']);
  });

  it('行内空白、行高这类无法对应属性的距离', () => {
    const flow = container(80, box(0, 0, 200, 30), []);
    expect(summary(resolveBetween({ parent: flow, first: node(81, box(0, 0, 60, 30)), second: node(82, box(63.8, 0, 60, 30)), axis: 'x', distance: 3.8 })))
      .toBe('flow');
  });

  it('绝对定位不可编辑', () => {
    const flow = container(60, box(0, 0, 300, 80), []);
    const first = node(61, box(20, 10, 60, 30), { position: 'absolute' });
    expect(summary(resolveBetween({ parent: flow, first, second: node(62, box(120, 10, 60, 30)), axis: 'x', distance: 40 }))).toBe('absolute');
  });

  it('全部来源都不可写时提示到组件里修改', () => {
    const locked = { ...stack, tid: null };
    expect(summary(resolveBetween({ parent: locked, first: a, second: { ...b, tid: null }, axis: 'y', distance: 14 }))).toBe('locked');
  });
});

describe('元素到容器边缘', () => {
  it('边框只读，内边距可改，从外到内排列', () => {
    const inner = node(11, box(10, 10, 60, 30));
    const outer = container(10, box(0, 0, 300, 50), [{ box: inner.box, self: true }], {
      display: 'flex', padding: { top: 8, right: 8, bottom: 8, left: 8 }, border: { top: 2, right: 2, bottom: 2, left: 2 },
    });
    expect(summary(resolveInside({ inner, chain: [outer], side: 'left', distance: 10 })))
      .toEqual(['border=2', 'padding=8@10.padding-left']);
    // 右侧（坐标大的一端）顺序翻转：内容在前，边框在后。
    const wide = { ...outer, box: box(0, 0, 80, 50) };
    expect(summary(resolveInside({ inner, chain: [wide], side: 'right', distance: 10 })))
      .toEqual(['padding=8@10.padding-right', 'border=2']);
  });

  it('嵌套容器的两层内边距分别可改', () => {
    const inner = node(32, box(16, 16, 60, 30));
    const middle = container(31, box(10, 10, 72, 42), [{ box: inner.box, self: true }], { display: 'flex', padding: { top: 6, right: 6, bottom: 6, left: 6 } });
    const outer = container(30, box(0, 0, 92, 62), [{ box: middle.box, self: true }], { display: 'flex', padding: { top: 10, right: 10, bottom: 10, left: 10 } });
    expect(summary(resolveInside({ inner, chain: [middle, outer], side: 'top', distance: 16 })))
      .toEqual(['padding=10@30.padding-top', 'padding=6@31.padding-top']);
  });

  it('居中留出的空间是只读 Auto，位于内边距与元素之间', () => {
    const inner = node(91, box(130, 0, 60, 30));
    const outer = container(90, box(0, 0, 320, 30), [{ box: inner.box, self: true }], { display: 'flex', justifyContent: 'center', padding: { ...zero, left: 10, right: 10 } });
    expect(summary(resolveInside({ inner, chain: [outer], side: 'left', distance: 130 })))
      .toEqual(['padding=10@90.padding-left', 'auto(auto)=120']);
  });

  it('前面还有兄弟元素时不可编辑', () => {
    const inner = node(3, box(0, 44, 60, 30));
    const outer = container(1, box(0, 0, 60, 74), [{ box: box(0, 0, 60, 30) }, { box: inner.box, self: true }], { display: 'flex', flexDirection: 'column' });
    expect(summary(resolveInside({ inner, chain: [outer], side: 'top', distance: 44 }))).toBe('between');
  });

  it('块级容器没有内边距时，子元素上外边距穿出容器不计入', () => {
    const inner = node(111, box(0, 0, 60, 30), { margin: { ...zero, top: 20 } });
    const outer = container(110, box(0, 0, 300, 30), [{ box: inner.box, self: true }]);
    expect(summary(resolveInside({ inner, chain: [outer], side: 'top', distance: 0 }))).toEqual(['padding=0@110.padding-top']);
  });

  it('超过三段的叠加不拆分', () => {
    const inner = node(4, box(10, 10, 10, 10), { margin: { ...zero, left: 1 } });
    const level = (tid: number, left: number) => container(tid, box(left, 0, 100, 100), [], { display: 'flex', padding: { ...zero, left: 2 }, margin: { ...zero, left: 1 } });
    expect(summary(resolveInside({ inner, chain: [level(3, 7), level(2, 4), level(1, 0)], side: 'left', distance: 10 }))).toBe('complex');
  });
});

describe('写回数值', () => {
  const padding = { kind: 'padding' as const, value: 8, tid: 1, prop: 'padding-top' };
  it('内边距和间隔不能为负，外边距可以', () => {
    expect(spacingEdits(padding, -2)).toBeNull();
    expect(spacingEdits({ ...padding, kind: 'margin', prop: 'margin-top' }, -2)).toEqual([['margin-top', '-2px']]);
    expect(spacingEdits({ ...padding, prop: null }, 4)).toBeNull();
  });
});
