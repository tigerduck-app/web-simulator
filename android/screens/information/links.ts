import demo from '../../demo/demo.json' with { type: 'json' };
import { text, type DemoText } from '../../lib/demo.ts';
import { k, type Locale } from '../../lib/i18n.ts';

export type Category = 'curriculum' | 'person_info' | 'campus_life' | 'financial_support' | 'activities' | 'resources';
export const CATEGORIES: readonly { id: Category; name: string }[] = [
  { id: 'curriculum', name: k('information_system_category_curriculum') }, { id: 'person_info', name: k('information_system_category_personal_info') }, { id: 'campus_life', name: k('information_system_category_campus_life') },
  { id: 'financial_support', name: k('information_system_category_financial_support') }, { id: 'activities', name: k('information_system_category_activities') }, { id: 'resources', name: k('information_system_category_resources') },
];

export interface Service {
  category: Category;
  name: string;
  url: string;
}
const HAN = /\p{Script=Han}/u;

/** The school's services that hold `query` in either language. One found by a name of the other language has that behind its own (PortalSearch). */
export function servicesOf(query: string, category: Category | undefined, locale: Locale): Service[] {
  const words = query.trim().toLowerCase();
  const other = locale === 'zh' ? 'en' : 'zh';
  const isBilingual = HAN.test(words) === (locale === 'en');
  return (demo.informationSystem as unknown as { category: Category; name: DemoText; url: DemoText }[]).flatMap((one) => {
    const [name, theirs] = [text(one.name, locale), text(one.name, other)];
    if (category && one.category !== category) return [];
    if (words && ![name, theirs].some((each) => each.toLowerCase().includes(words))) return [];
    return [{ category: one.category, name: words && isBilingual && theirs !== name ? `${name} (${theirs})` : name, url: text(one.url, locale) }];
  });
}
