import { en as en0 } from './ui-text/canvas.en.ts';
import { zh as zh0 } from './ui-text/canvas.zh-Hans.ts';
import { en as en1 } from './ui-text/inspector.en.ts';
import { zh as zh1 } from './ui-text/inspector.zh-Hans.ts';
import { en as en3 } from './ui-text/feedback.en.ts';
import { zh as zh3 } from './ui-text/feedback.zh-Hans.ts';
import { en as en4 } from './ui-text/errors.en.ts';
import { zh as zh4 } from './ui-text/errors.zh-Hans.ts';
import { getUiLocale } from './ui-locale.ts';
export const englishMessages = { ...en0, ...en1, ...en3, ...en4 };
export const chineseMessages: Record<keyof typeof englishMessages, string> = { ...zh0, ...zh1, ...zh3, ...zh4 };
export type DesignMessageKey = keyof typeof englishMessages;
export function uiMessage(key: string, values?: Record<string, string | number>): string {
  const dict = (getUiLocale() === 'zh-Hans' ? chineseMessages : englishMessages) as Record<string, string>;
  const text = dict[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (token, name) => values?.[name] === undefined ? token : String(values[name]));
}
