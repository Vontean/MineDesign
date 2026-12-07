// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  createViewportStore,
  isArtboardInViewport,
  sameViewport,
  viewportTransformCss,
} from './viewport-store';

describe('画布镜头', () => {
  it('把世界坐标变换写成 CSS', () => {
    expect(viewportTransformCss({ x: 10, y: -20, scale: 2 })).toBe(
      'translate(-20px, 40px) scale(2)',
    );
  });

  it('只有位置和缩放都相同才算同一镜头', () => {
    expect(sameViewport({ x: 1, y: 2, scale: 3 }, { x: 1, y: 2, scale: 3 })).toBe(true);
    expect(sameViewport({ x: 1, y: 2, scale: 3 }, { x: 1, y: 2, scale: 4 })).toBe(false);
  });

  it('画板已完整在视口内时保留镜头，否则把它移到视口中心', () => {
    const viewport = { x: 0, y: 0, scale: 1 };
    const screen = { w: 1200, h: 800, top: 0 };
    expect(isArtboardInViewport(viewport, { x: 100, y: 100, w: 200, h: 100 }, screen)).toBe(viewport);
    expect(isArtboardInViewport(viewport, { x: 2000, y: 1000, w: 200, h: 100 }, screen)).toEqual({
      x: 2100 - 600,
      y: 1050 - 400,
      scale: 1,
    });
  });

  it('立即设置会提交并通知订阅者，读取到的是新镜头', () => {
    const commits: { x: number; y: number; scale: number }[] = [];
    const store = createViewportStore({ x: 0, y: 0, scale: 1 }, (viewport) => {
      commits.push(viewport);
    });
    store.set({ x: 30, y: 40, scale: 2 }, true);
    expect(store.get()).toEqual({ x: 30, y: 40, scale: 2 });
    expect(store.rest()).toEqual({ x: 30, y: 40, scale: 2 });
    expect(commits).toEqual([{ x: 30, y: 40, scale: 2 }]);
  });
});
