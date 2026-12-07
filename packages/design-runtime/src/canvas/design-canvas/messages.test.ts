import { afterEach, expect, it } from 'vitest';
import { setUiLocale } from '@minedesign/contracts/ui-locale';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import * as messages from './messages';

afterEach(() => setUiLocale('en'));

// 每个文案都是读取时取值的函数：同一个导出在切换语言前后必须返回不同文字
it('运行时切换语言后，画布文案立即跟随，不停留在启动时的语言', () => {
  const read = () => Object.entries(messages).map(([name, fn]) => [name, (fn as (n?: string) => string)('页面甲')] as const);
  setUiLocale('en');
  const english = read();
  setUiLocale('zh-Hans');
  const chinese = read();
  expect(english.length).toBeGreaterThanOrEqual(12);
  for (const [i, [name, text]] of english.entries()) {
    expect(typeof text, name).toBe('string');
    expect(chinese[i][1], name).not.toBe(text);
    expect(chinese[i][1], name).toMatch(/[一-鿿]/);
  }
  setUiLocale('en');
  expect(messages.fitArtboardsLabel()).toBe('Fit artboards');
});

it('页面已被删到只剩一个时的提示是完整句子，页面名按参数代入', () => {
  setUiLocale('zh-Hans');
  expect(messages.staleDeleteFailureMessage('封面')).toBe('未删除任何内容：“封面”现在是唯一的页面。');
  setUiLocale('en');
  expect(messages.staleDeleteFailureMessage('Cover')).toBe('Nothing was deleted: “Cover” is now the only page.');
});

it('翻转菜单项是带空格的完整词条，不再由词条与英文轴名拼接', () => {
  setUiLocale('en');
  expect(uiMessage('canvas.designCanvas.flipHorizontal')).toBe('Flip horizontal');
  expect(uiMessage('inspector.session.flipVertical')).toBe('Flip vertical');
  setUiLocale('zh-Hans');
  expect(uiMessage('canvas.designCanvas.flipHorizontal')).toBe('水平翻转');
  expect(uiMessage('inspector.session.flipVertical')).toBe('垂直翻转');
});
