import { getUiLocale } from './ui-locale.ts';

export function formatUiMessage(
  english: Record<string, string>,
  chinese: Record<string, string>,
  key: string,
  values?: Record<string, string | number>,
): string {
  const dict = getUiLocale() === 'zh-Hans' ? chinese : english;
  const text = dict[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (token, name) => values?.[name] === undefined ? token : String(values[name]));
}
