import { useContext, useEffect, useState } from 'react';
import type { Locale } from './i18n.ts';
import { ShownContext, whileSeen } from './seen.ts';

/** The app shows every time in Taipei, which keeps UTC+8 all year. */
const TAIPEI_MS = 8 * 3600_000;
export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

/** The days since 1970 of a moment in Taipei, and back to that day's midnight. */
export const dayOf = (ms: number) => Math.floor((ms + TAIPEI_MS) / DAY_MS);
export const midnightOf = (day: number) => day * DAY_MS - TAIPEI_MS;
/** 1 is Monday and 7 Sunday. */
export const weekdayOf = (day: number) => ((day + 3) % 7) + 1;
/** Minutes after midnight for `HH:mm`. */
export const minutesOf = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));

const pad = (value: number) => String(value).padStart(2, '0');

/** `HH:mm`. */
export function clock(ms: number): string {
  const at = new Date(ms + TAIPEI_MS);
  return `${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}`;
}

/** The status bar's, which has no zero in front. */
export const barClock = (ms: number) => clock(ms).replace(/^0/, '');

/** `M/d`. */
export function monthDay(ms: number): string {
  const at = new Date(ms + TAIPEI_MS);
  return `${at.getUTCMonth() + 1}/${at.getUTCDate()}`;
}

export const yearOf = (ms: number) => new Date(ms + TAIPEI_MS).getUTCFullYear();

const WEEKDAYS = { zh: '一二三四五六日', en: 'MTWTFSS' };
/** The app's `M/d (EEEEE)`. */
export const dayLabel = (ms: number, locale: Locale) => `${monthDay(ms)} (${WEEKDAYS[locale][weekdayOf(dayOf(ms)) - 1]})`;

/** The time now, told again every `step` for as long as the page that asks is seen, and at once when it is again. */
export function useNow(step: number): number {
  const [now, setNow] = useState(() => Date.now());
  const isShown = useContext(ShownContext);
  useEffect(() => (isShown ? whileSeen(() => {
    let timer = 0;
    const tick = () => {
      setNow(Date.now());
      timer = window.setTimeout(tick, step - (Date.now() % step) + 20);
    };
    tick();
    return () => window.clearTimeout(timer);
  }) : undefined), [step, isShown]);
  return now;
}
