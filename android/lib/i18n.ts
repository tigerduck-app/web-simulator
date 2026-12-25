import { createContext, useContext } from 'react';
import table from '../demo/strings.json';

export type Locale = 'zh' | 'en';
const STRINGS = table as Record<Locale, Record<string, string>>;

/** Marks a key that is only named here. `android/demo/sync.mjs` copies every key passed to t() or k(). */
export const k = (key: string) => key;

/** Fills the format specifiers of app-translation (%@, %d, %1$@ ...). */
export function format(template: string, args: readonly (string | number)[]): string {
  let next = 0;
  return template.replace(/%(?:(\d+)\$)?(?:@|lld|ld|d|s|%)/g, (spec, position: string | undefined) => {
    if (spec === '%%') return '%';
    return String(args[position ? Number(position) - 1 : next++] ?? '');
  });
}

export type Translate = (key: string, ...args: (string | number)[]) => string;
export const translator = (locale: Locale): Translate => (key, ...args) => {
  const template = STRINGS[locale][key];
  if (template === undefined) {
    if (import.meta.env.DEV) console.error(`run android/demo/sync.mjs: no string for ${key}`);
    return key;
  }
  return args.length ? format(template, args) : template;
};

export const LocaleContext = createContext<{ locale: Locale; t: Translate }>({ locale: 'zh', t: translator('zh') });
export const useLocale = () => useContext(LocaleContext);
