import { afterEach, expect, it } from 'vitest';
import { setUiLocale } from '@minedesign/contracts/ui-locale';

afterEach(() => setUiLocale('en'));

// 每个文案都是读取时取值的函数：同一个导出在切换语言前后必须返回不同文字，
// 不能停留在模块加载（或 installXxx）时的语言。
const modules: Array<[string, string[]]> = [
  ["./canvas/selection-chrome", ["selectionResizeDisabledMessage"]],
  ["./canvas/working-label-animation", ["CanvasWorkingLabelAnimationLabel"]],
  ["./properties/quick-panel-bindings", ["unsupportedQuickPanelValueMessage"]],
];

for (const [path, names] of modules) {
  it(`画布与属性面板 ${path}：切换语言后文案立即跟随`, async () => {
    const mod = (await import(/* @vite-ignore */ path)) as Record<string, unknown>;
    for (const name of names) {
      const fn = mod[name] as (arg?: unknown) => string;
      expect(typeof fn, `${name} 应是函数`).toBe('function');
      setUiLocale('en');
      const english = fn('Colors');
      setUiLocale('zh-Hans');
      const chinese = fn('Colors');
      expect(typeof english, name).toBe('string');
      expect(chinese, name).not.toBe(english);
      expect(chinese, name).toMatch(/[一-鿿]/);
    }
  });
}

it('同一条空画布提示在切换语言后更新', async () => {
  const { designCreationTips } = await import('./canvas/creation-prompt');
  const tip = designCreationTips[1]!;
  setUiLocale('en');
  const english = tip();
  setUiLocale('zh-Hans');
  expect(tip()).not.toBe(english);
  expect(tip()).toMatch(/[一-鿿]/);
});
