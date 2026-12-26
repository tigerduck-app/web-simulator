import { k, useLocale, type Locale } from '../../lib/i18n';
import { ORDER, PERIODS } from '../../lib/periods';
import { midnightOf } from '../../lib/time';
import { SITE_NAMES } from './usage';

const NAMES: Record<string, string> = {
  AD: k('empty_classroom_building_ad'), AU: k('empty_classroom_building_au'), E1: k('empty_classroom_building_e1'), E2: k('empty_classroom_building_e2'), EE: k('empty_classroom_building_ee'),
  IA: k('empty_classroom_building_ia'), IB: k('empty_classroom_building_ib'), LB: k('empty_classroom_building_lb'), MA: k('empty_classroom_building_ma'), RB: k('empty_classroom_building_rb'),
  T1: k('empty_classroom_building_t1'), T2: k('empty_classroom_building_t2'), T3: k('empty_classroom_building_t3'), T4: k('empty_classroom_building_t4'), TR: k('empty_classroom_building_tr'),
};
/** What a building is called, by its code. */
export function useNames(): (code: string) => string {
  const { t } = useLocale();
  return (code) => (NAMES[code] ? t(NAMES[code]) : SITE_NAMES[code] ?? code);
}

/** Puts together what a screen reader reads of one thing. */
export function useJoined(): (...parts: string[]) => string {
  const { locale } = useLocale();
  return (...parts) => parts.filter(Boolean).join(locale === 'zh' ? '，' : ', ');
}

/** A day with its weekday, by one letter where that tells it from the others. */
export const dateText = (day: number, locale: Locale) =>
  new Intl.DateTimeFormat(locale === 'zh' ? 'zh-Hant-TW' : 'en-US', { month: 'numeric', day: 'numeric', weekday: locale === 'zh' ? 'narrow' : 'short', timeZone: 'Asia/Taipei' }).format(midnightOf(day));

export const startOf = (period: number) => PERIODS[ORDER[period]][0];
export const timesOf = (from: number, to = from) => `${startOf(from)}–${PERIODS[ORDER[to]][1]}`;
