import { expect, it } from 'vitest';
import {
  chooseMountedPreviews,
  distanceBetweenRects,
  isPreviewHighlighted,
  limitMountedPreviewPixels,
  maxInteractivePreviews,
  maxMountedPreviews,
  nextPreviewExpiry,
  previewMountPriority,
  previewScaleChanged,
  recordVisiblePreviewTimes,
  samePreviewFiles,
  shouldDelayPreviewMount,
} from './preview-mounting';

const board = (file: string, x: number, y = 0, w = 100, h = 100) => ({ file, x, y, w, h });
const viewport = { x: 0, y: 0, w: 300, h: 300 };
const desktop = { coarsePointer: false, shortSide: Infinity, ios: false };
const phone = { coarsePointer: true, shortSide: 390, ios: true };
const tablet = { coarsePointer: true, shortSide: 820, ios: true };

it('按设备给出同时交互与挂载的预览数', () => {
  expect([maxInteractivePreviews(desktop), maxInteractivePreviews(tablet), maxInteractivePreviews(phone)]).toEqual([10, 6, 3]);
  expect([maxMountedPreviews(desktop), maxMountedPreviews(tablet), maxMountedPreviews(phone)]).toEqual([40, 6, 3]);
  expect(maxMountedPreviews({ coarsePointer: false, shortSide: Infinity, ios: true })).toBe(10);
});

it('两个矩形的间距：相交为 0，否则取两轴间隙的直线距离', () => {
  expect(distanceBetweenRects(board('a', 0), board('b', 50))).toBe(0);
  expect(distanceBetweenRects(board('a', 0), board('b', 130))).toBe(30);
  expect(distanceBetweenRects(board('a', 0), board('b', 130, 140))).toBe(50);
});

it('画板数不超过上限且没有面积预算时，全部挂载', () => {
  const chosen = chooseMountedPreviews({ artboards: [board('a', 0), board('b', 5000)], viewport, cap: 3 });
  expect([...chosen].sort()).toEqual(['a', 'b']);
});

it('超过上限时：视口内的画板必选，其余按离视口的远近补满上限', () => {
  const artboards = [board('far', 5000), board('inside', 10), board('near', 400), board('mid', 1000)];
  const chosen = chooseMountedPreviews({ artboards, viewport, cap: 2 });
  expect([...chosen]).toEqual(['inside', 'near']);
});

it('required 优先入选，且不受面积预算限制', () => {
  const artboards = [board('inside', 10), board('pinned', 5000, 0, 1000, 1000)];
  const chosen = chooseMountedPreviews({ artboards, viewport, cap: 1, areaBudget: 20000, required: ['pinned', null, 'missing'] });
  expect(chosen.has('pinned')).toBe(true);
});

it('面积预算：视口外且不是当前已挂载的画板不再加入', () => {
  const artboards = [board('inside', 10), board('outside', 320), board('farOut', 500)];
  const chosen = chooseMountedPreviews({ artboards, viewport, cap: 5, areaBudget: 1_000_000 });
  expect([...chosen]).toEqual(['inside']);
  const withCurrent = chooseMountedPreviews({
    artboards,
    viewport,
    cap: 5,
    areaBudget: 1_000_000,
    current: new Set(['outside', 'farOut']),
  });
  expect([...withCurrent].sort()).toEqual(['inside', 'outside']);
});

it('ceiling 高于 cap 时，最近出现在屏幕上的已挂载预览可以超出 cap', () => {
  const artboards = [board('a', 10), board('b', 120), board('c', 230)];
  const options = { artboards, viewport, cap: 1, ceiling: 3, current: new Set(['a', 'b', 'c']) };
  const recent = chooseMountedPreviews({ ...options, now: 1000, lastOnScreen: new Map([['a', 900], ['b', 900], ['c', 900]]) });
  expect(recent.size).toBe(3);
  const stale = chooseMountedPreviews({ ...options, now: 1_000_000, lastOnScreen: new Map([['a', 0], ['b', 0], ['c', 0]]) });
  expect(stale.size).toBe(3);
});

it('手机画布上，不在编辑、预览不运行任何内容或画板超过 150 万像素时延后挂载', () => {
  expect(shouldDelayPreviewMount({ w: 100, h: 100 }, { editing: true, runsNothing: false })).toBe(false);
  expect(shouldDelayPreviewMount({ w: 100, h: 100 }, { editing: false, runsNothing: false })).toBe(true);
  expect(shouldDelayPreviewMount({ w: 100, h: 100 }, { editing: true, runsNothing: true })).toBe(true);
  expect(shouldDelayPreviewMount({ w: 1500, h: 1001 }, { editing: true, runsNothing: false })).toBe(true);
});

it('像素预算：保留仍存在的画板，再按顺序补入放得下的候选', () => {
  const artboards = [board('a', 0, 0, 10, 10), board('b', 0, 0, 10, 10), board('c', 0, 0, 10, 10)];
  expect(limitMountedPreviewPixels(['a', 'gone'], ['b', null, 'a', 'c'], artboards, 200)).toEqual(['a', 'b']);
  expect(limitMountedPreviewPixels([], ['a', 'b'], artboards, 0)).toEqual([]);
});

it('高亮：被悬停或在高亮集合里', () => {
  expect(isPreviewHighlighted('a', 'a', undefined)).toBe(true);
  expect(isPreviewHighlighted('a', 'b', new Set(['a']))).toBe(true);
  expect(isPreviewHighlighted('a', 'b', undefined)).toBe(false);
});

it('缩放比例变化超过 5% 才算变化', () => {
  expect(previewScaleChanged(null, 1)).toBe(false);
  expect(previewScaleChanged(1, 1.04)).toBe(false);
  expect(previewScaleChanged(1, 1.06)).toBe(true);
});

it('记录视口内（含额外视口）的画板的最近可见时间', () => {
  const times = new Map<string, number>();
  const artboards = [board('in', 10), board('out', 5000), board('extra', 9000)];
  recordVisiblePreviewTimes(times, artboards, viewport, { x: 9000, y: 0, w: 100, h: 100 }, 42);
  expect([...times]).toEqual([['in', 42], ['extra', 42]]);
});

it('下一个到期时刻：已挂载、不在视口、还没过期的预览里最早的那个', () => {
  const artboards = [board('in', 10), board('a', 5000), board('b', 6000), board('c', 7000)];
  const lastOnScreen = new Map([['in', 100], ['a', 500], ['b', 300], ['c', 0]]);
  const mounted = new Set(['in', 'a', 'b', 'c']);
  expect(nextPreviewExpiry(mounted, artboards, viewport, lastOnScreen, 100_000)).toBe(18e4);
  expect(nextPreviewExpiry(mounted, artboards, viewport, lastOnScreen, 1_000_000)).toBeNull();
  expect(nextPreviewExpiry(new Set(), artboards, viewport, lastOnScreen, 0)).toBeNull();
});

it('挂载顺序：视口内的排在视口外的前面', () => {
  expect(previewMountPriority(board('in', 10), viewport)).toBeLessThan(previewMountPriority(board('out', 400), viewport));
  expect(previewMountPriority(board('near', 400), viewport)).toBeLessThan(previewMountPriority(board('far', 4000), viewport));
});

it('比较两组文件是否相同', () => {
  expect(samePreviewFiles(new Set(['a', 'b']), new Set(['b', 'a']))).toBe(true);
  expect(samePreviewFiles(new Set(['a']), new Set(['a', 'b']))).toBe(false);
  expect(samePreviewFiles(new Set(['a']), new Set(['b']))).toBe(false);
});
