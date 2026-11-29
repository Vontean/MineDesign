import { afterEach, beforeAll, expect, it } from 'vitest';
import { setUiLocale } from '@minedesign/contracts/ui-locale';

afterEach(() => setUiLocale('en'));

// 容量上限在模型层启动时赋值；文案读取时才引用它
beforeAll(async () => {
  const { installModelFileTable } = await import('./model/file-table');
  installModelFileTable()();
});

// 每个文案都是读取时取值的函数：同一个导出在切换语言前后必须返回不同文字，
// 不能停留在模块加载（或 installXxx）时的语言。
const modules: Array<[string, string[]]> = [
  ["./files/migration-codec", ["MIGRATION_GREW_TOO_LARGE_MESSAGE", "MIGRATION_TOO_LARGE_MESSAGE"]],
  ["./files/ui/design-system-app", ["README_SIZE_EXCEEDED_MESSAGE"]],
  ["./files/ui/navigation", ["NAV_SEARCH_BROWSER_FIND_HINT"]],
  ["./files/ui/welcome", ["readmeStarterText"]],
];

for (const [path, names] of modules) {
  it(`设计系统 ${path}：切换语言后文案立即跟随`, async () => {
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

it('待显示的迁移通知按当前语言读取，识别切换前已经生成的通知', async () => {
  const { bootLiveNotice, get_MIGRATION_RUNNING_MESSAGE } = await import('./files/boot-decisions');
  setUiLocale('en');
  const english = get_MIGRATION_RUNNING_MESSAGE();
  setUiLocale('zh-Hans');
  const chinese = get_MIGRATION_RUNNING_MESSAGE();
  expect(chinese).not.toBe(english);
  expect(bootLiveNotice(english)).toBe(chinese);
  setUiLocale('en');
  expect(bootLiveNotice(chinese)).toBe(english);
  expect(bootLiveNotice('Unrelated message')).toBeUndefined();
});
