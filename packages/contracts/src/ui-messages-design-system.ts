import { en as en2 } from './ui-text/design-system.en.ts';
import { zh as zh2 } from './ui-text/design-system.zh-Hans.ts';
import { en as en3 } from './ui-text/feedback.en.ts';
import { zh as zh3 } from './ui-text/feedback.zh-Hans.ts';
import { en as en4 } from './ui-text/errors.en.ts';
import { zh as zh4 } from './ui-text/errors.zh-Hans.ts';
import { formatUiMessage } from './ui-message-format.ts';

// packages/cds、ui-format 与 design-system-runtime 共用的少量跨端键（与 canvas/inspector 词典保持一致，由单测与构建覆盖测试守卫）
const sharedEn = {
  'canvas.counter.warning': 'Warning',
  'canvas.group.auto': 'auto',
  'canvas.layout.auto': 'auto',
  'canvas.layout.none': 'none',
  'canvas.shortcut.control': 'Control',
  'canvas.shortcut.delete': 'Delete',
  'canvas.toast.warning': 'Warning',
  'inspector.fontWeight.thin': 'Thin',
  'inspector.fontWeight.extraLight': 'Extra light',
  'inspector.fontWeight.light': 'Light',
  'inspector.fontWeight.regular': 'Regular',
  'inspector.fontWeight.medium': 'Medium',
  'inspector.fontWeight.semibold': 'Semibold',
  'inspector.fontWeight.bold': 'Bold',
  'inspector.fontWeight.extraBold': 'Extra bold',
  'inspector.fontWeight.black': 'Black',
} as const;
const sharedZh = {
  'canvas.counter.warning': '警告',
  'canvas.group.auto': '自动',
  'canvas.layout.auto': '自动',
  'canvas.layout.none': '无',
  'canvas.shortcut.control': '控件',
  'canvas.shortcut.delete': '删除',
  'canvas.toast.warning': '警告',
  'inspector.fontWeight.thin': '极细',
  'inspector.fontWeight.extraLight': '特细',
  'inspector.fontWeight.light': '细',
  'inspector.fontWeight.regular': '常规',
  'inspector.fontWeight.medium': '中等',
  'inspector.fontWeight.semibold': '半粗',
  'inspector.fontWeight.bold': '粗',
  'inspector.fontWeight.extraBold': '特粗',
  'inspector.fontWeight.black': '极粗',
} as const;

export const englishMessages = { ...sharedEn, ...en2, ...en3, ...en4 };
export const chineseMessages: Record<keyof typeof englishMessages, string> = { ...sharedZh, ...zh2, ...zh3, ...zh4 };
export type DesignSystemMessageKey = keyof typeof englishMessages;
export function uiMessage(key: string, values?: Record<string, string | number>): string {
  return formatUiMessage(englishMessages, chineseMessages, key, values);
}
