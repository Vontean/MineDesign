import { en as en3 } from './ui-text/feedback.en.ts';
import { zh as zh3 } from './ui-text/feedback.zh-Hans.ts';
import { en as en4 } from './ui-text/errors.en.ts';
import { zh as zh4 } from './ui-text/errors.zh-Hans.ts';
import { en as en5 } from './ui-text/start.en.ts';
import { zh as zh5 } from './ui-text/start.zh-Hans.ts';
import { getUiLocale } from './ui-locale.ts';
export const englishMessages = { ...en3, ...en4, ...en5 };
export const chineseMessages: Record<keyof typeof englishMessages, string> = { ...zh3, ...zh4, ...zh5 };
export type ShellMessageKey = keyof typeof englishMessages;
export function uiMessage(key: string, values?: Record<string, string | number>): string {
  const dict = (getUiLocale() === 'zh-Hans' ? chineseMessages : englishMessages) as Record<string, string>;
  const text = dict[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (token, name) => values?.[name] === undefined ? token : String(values[name]));
}
