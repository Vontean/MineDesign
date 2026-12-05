import { expect, it } from 'vitest';
import { artboardFullscreenCamera, artboardIsNotExpandedFill, defaultCanvasCamera } from './playback';

const board = { x: 100, y: 200, w: 400, h: 800 };

it('只有撑满视口的画板不做适配缩放', () => {
  expect(artboardIsNotExpandedFill({ expand: 'fill' })).toBe(false);
  expect(artboardIsNotExpandedFill({})).toBe(true);
  expect(artboardIsNotExpandedFill(undefined)).toBe(true);
});

it('不适配时按 1:1 对齐画板左上角，并让出顶部占位', () => {
  expect(artboardFullscreenCamera(board, false, 1200, 800, 48)).toEqual({ x: 100, y: 152, scale: 1 });
});

it('适配时缩小到恰好放进可用区域并居中', () => {
  // 可用高度 800 - 0 = 800，画板高 800，宽度 1200 足够：缩放 1，横向居中
  expect(artboardFullscreenCamera(board, true, 1200, 800)).toEqual({ x: 100 - (1200 - 400) / 2, y: 200, scale: 1 });
  // 视口矮于画板：按高度缩小
  const small = artboardFullscreenCamera(board, true, 1200, 400);
  expect(small.scale).toBe(0.5);
  expect(small.y).toBe(200);
});

it('适配时不放大；扣掉留白后空间不足时最小缩放 0.01', () => {
  expect(artboardFullscreenCamera({ x: 0, y: 0, w: 10, h: 10 }, true, 1000, 1000).scale).toBe(1);
  expect(artboardFullscreenCamera({ x: 0, y: 0, w: 100000, h: 100000 }, true, 10, 10).scale).toBe(0.01);
});

it('顶部占位与留白会压缩可用高度', () => {
  const camera = artboardFullscreenCamera(board, true, 1200, 800, 100, 50);
  expect(camera.scale).toBeCloseTo(600 / 800);
  expect(camera.y).toBeCloseTo(200 - (100 + 50) / camera.scale);
});

it('默认画布镜头', () => {
  expect(defaultCanvasCamera).toEqual({ x: -60, y: -80, scale: 0.5 });
});
