// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { runWhenConditionReady } from './shared';

afterEach(() => vi.useRealTimers());

it('条件已成立时立即执行就绪动作', () => {
  const ready = vi.fn();
  runWhenConditionReady(() => true, ready);
  expect(ready).toHaveBeenCalledTimes(1);
});

it('条件未成立时每 30 毫秒重试，成立后只执行一次', () => {
  vi.useFakeTimers();
  let count = 0;
  const ready = vi.fn();
  runWhenConditionReady(() => ++count >= 3, ready);
  expect(ready).not.toHaveBeenCalled();
  vi.advanceTimersByTime(60);
  expect(ready).toHaveBeenCalledTimes(1);
});

it('重试次数用尽后不再执行就绪动作', () => {
  vi.useFakeTimers();
  const ready = vi.fn();
  runWhenConditionReady(() => false, ready, 2);
  vi.advanceTimersByTime(10_000);
  expect(ready).not.toHaveBeenCalled();
});
