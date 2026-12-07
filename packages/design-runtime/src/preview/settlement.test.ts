import { expect, it } from 'vitest';
import { buildSettlementScript } from './settlement';

it('脚本带上耗时上限，默认不做预处理', () => {
  const script = buildSettlementScript({ capMs: 1500 });
  expect(script).toContain('cap=1500,eager=0,scroll=0,openDets=0,fin=0');
  expect(script).not.toContain('__CAP__');
});

it('选项对应的预处理开关写成 1', () => {
  const script = buildSettlementScript({
    capMs: 800,
    eagerImages: true,
    scrollThrough: true,
    openDetails: true,
    finishAnimations: true,
  });
  expect(script).toContain('cap=800,eager=1,scroll=1,openDets=1,fin=1');
});
