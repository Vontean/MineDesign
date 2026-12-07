import { expect, it, vi } from 'vitest';
import { createPageScrollStore, observePageScrollAndPointer, pagePointerWithinBox } from './page-surfaces';

it('页面滚动存储：没记录时为零，位置有变化才通知', () => {
  const store = createPageScrollStore();
  const listener = vi.fn();
  const unsubscribe = store.subscribe(listener);
  expect(store.get('a.html')).toEqual({ x: 0, y: 0 });
  store.set('a.html', 0, 0);
  expect(listener).not.toHaveBeenCalled();
  store.set('a.html', 10, 20);
  expect(listener).toHaveBeenCalledTimes(1);
  expect(store.get('a.html')).toEqual({ x: 10, y: 20 });
  store.set('a.html', 10, 20);
  expect(listener).toHaveBeenCalledTimes(1);
  unsubscribe();
  store.set('a.html', 1, 1);
  expect(listener).toHaveBeenCalledTimes(1);
});

it('指针换成页面内位置，落在页面外为 null', () => {
  const box = { w: 100, h: 50 };
  expect(pagePointerWithinBox(30, 40, { x: 10, y: 20 }, box)).toEqual({ left: 20, top: 20 });
  expect(pagePointerWithinBox(5, 40, { x: 10, y: 20 }, box)).toBeNull();
  expect(pagePointerWithinBox(200, 40, { x: 10, y: 20 }, box)).toBeNull();
  expect(pagePointerWithinBox(10, 20, { x: 10, y: 20 }, box)).toEqual({ left: 0, top: 0 });
});

it('监听页面滚动和受信任的指针，停止后不再回调', () => {
  const listeners = new Map<string, (event: unknown) => void>();
  const fakeWindow = {
    scrollX: 5,
    scrollY: 7,
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
  } as unknown as Window;
  const onPointer = vi.fn();
  const onScroll = vi.fn();
  const stop = observePageScrollAndPointer(fakeWindow, onPointer, onScroll);
  expect(onScroll).toHaveBeenCalledWith(5, 7);
  expect(onPointer).not.toHaveBeenCalled();

  listeners.get('pointermove')?.({ isTrusted: false, clientX: 1, clientY: 1 });
  expect(onPointer).not.toHaveBeenCalled();
  listeners.get('pointermove')?.({ isTrusted: true, clientX: 10, clientY: 20 });
  expect(onPointer).toHaveBeenCalledWith(15, 27);

  stop?.();
  expect(listeners.size).toBe(0);
});

it('窗口不能监听时返回 null', () => {
  const brokenWindow = {
    addEventListener() {
      throw new Error('detached');
    },
  } as unknown as Window;
  expect(observePageScrollAndPointer(brokenWindow, () => {}, () => {})).toBeNull();
});
