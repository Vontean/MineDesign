import { en as en2 } from './ui-text/design-system.en.ts';
import { zh as zh2 } from './ui-text/design-system.zh-Hans.ts';
import { en as en3 } from './ui-text/feedback.en.ts';
import { zh as zh3 } from './ui-text/feedback.zh-Hans.ts';
import { en as en4 } from './ui-text/errors.en.ts';
import { zh as zh4 } from './ui-text/errors.zh-Hans.ts';
import { getUiLocale } from './ui-locale.ts';

// packages/cds 与 design-system-runtime 共用的 7 个 canvas.* 键（与 canvas.en/zh-Hans.ts 保持一致，由单测守卫）
const cdsSharedEn = {
  'canvas.counter.warning': 'Warning',
  'canvas.group.auto': 'auto',
  'canvas.layout.auto': 'auto',
  'canvas.layout.none': 'none',
  'canvas.shortcut.control': 'Control',
  'canvas.shortcut.delete': 'Delete',
  'canvas.toast.warning': 'Warning',
} as const;
const cdsSharedZh = {
  'canvas.counter.warning': '警告',
  'canvas.group.auto': '自动',
  'canvas.layout.auto': '自动',
  'canvas.layout.none': '无',
  'canvas.shortcut.control': '控件',
  'canvas.shortcut.delete': '删除',
  'canvas.toast.warning': '警告',
} as const;

export const englishMessages = { ...cdsSharedEn, ...en2, ...en3, ...en4 };
export const chineseMessages: Record<keyof typeof englishMessages, string> = { ...cdsSharedZh, ...zh2, ...zh3, ...zh4 };
export type DesignSystemMessageKey = keyof typeof englishMessages;
export function uiMessage(key: string, values?: Record<string, string | number>): string {
  const dict = (getUiLocale() === 'zh-Hans' ? chineseMessages : englishMessages) as Record<string, string>;
  const text = dict[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (token, name) => values?.[name] === undefined ? token : String(values[name]));
}
