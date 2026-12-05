import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ArtboardBootScheduler } from './boot-scheduler';

let scheduler: ArtboardBootScheduler;
let now = 0;
let busySince: number | null = null;
const ranks: Record<string, number> = {};

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  now = 0;
  busySince = null;
  for (const key of Object.keys(ranks)) delete ranks[key];
  scheduler = new ArtboardBootScheduler();
  scheduler.configure({ busySince: () => busySince, rank: (file) => ranks[file] ?? 0 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('同一时刻只授权一个画板启动，完成后才轮到下一个', () => {
  const granted: string[] = [];
  scheduler.request('a', () => granted.push('a'));
  scheduler.request('b', () => granted.push('b'));
  expect(granted).toEqual(['a']);
  expect(scheduler.inFlight).toBe(1);
  scheduler.done('a');
  expect(granted).toEqual(['a', 'b']);
});

it('排队的画板按优先级（rank 小的先）启动', () => {
  const granted: string[] = [];
  ranks.first = 0;
  scheduler.request('first', () => granted.push('first'));
  ranks.far = 9;
  ranks.near = 1;
  scheduler.request('far', () => granted.push('far'));
  scheduler.request('near', () => granted.push('near'));
  scheduler.done('first');
  expect(granted).toEqual(['first', 'near']);
});

it('rank 为负的画板不排队，立即启动', () => {
  const granted: string[] = [];
  scheduler.request('a', () => granted.push('a'));
  ranks.urgent = -1;
  scheduler.request('urgent', () => granted.push('urgent'));
  expect(granted).toEqual(['a', 'urgent']);
});

it('授权后迟迟不完成，2.5 秒后让位给下一个', () => {
  const granted: string[] = [];
  scheduler.request('a', () => granted.push('a'));
  scheduler.request('b', () => granted.push('b'));
  vi.advanceTimersByTime(2499);
  expect(granted).toEqual(['a']);
  vi.advanceTimersByTime(1);
  expect(granted).toEqual(['a', 'b']);
});

it('取消排队后不会再被授权；expedite 让排队中的画板立即启动', () => {
  const granted: string[] = [];
  scheduler.request('a', () => granted.push('a'));
  const cancel = scheduler.request('b', () => granted.push('b'));
  scheduler.request('c', () => granted.push('c'));
  cancel();
  scheduler.expedite('c');
  expect(granted).toEqual(['a', 'c']);
  scheduler.expedite(undefined);
  scheduler.expedite('unknown');
  scheduler.done('a');
  scheduler.done('c');
  expect(granted).toEqual(['a', 'c']);
});

it('同一画板重复申请只保留最后一次', () => {
  const first = vi.fn();
  const second = vi.fn();
  scheduler.request('busy', () => undefined);
  scheduler.request('a', first);
  scheduler.request('a', second);
  scheduler.done('busy');
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledTimes(1);
});

it('已有画板启动过且用户 2 秒内有操作时，推迟启动并每 120ms 重试', () => {
  const granted: string[] = [];
  scheduler.request('a', () => granted.push('a'));
  scheduler.done('a');
  busySince = 0;
  now = 1000;
  scheduler.request('b', () => granted.push('b'));
  expect(granted).toEqual(['a']);
  now = 2000;
  vi.advanceTimersByTime(120);
  expect(granted).toEqual(['a', 'b']);
});

it('第一个画板不受用户忙碌影响', () => {
  busySince = 0;
  now = 10;
  const grant = vi.fn();
  scheduler.request('a', grant);
  expect(grant).toHaveBeenCalledTimes(1);
});
