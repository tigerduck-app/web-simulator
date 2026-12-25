import { createContext, useContext } from 'react';
// Node, which runs the tests, asks for the type.
import table from '../demo/strings.json' with { type: 'json' };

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

/** What Material says by itself and app-translation does not have. */
export const MATERIAL: Record<Locale, { dragHandle: string }> = { zh: { dragHandle: '拖曳控點' }, en: { dragHandle: 'Drag handle' } };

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
