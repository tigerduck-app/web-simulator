import { useEffect, useState } from 'react';
import { whileSeen } from './seen.ts';

/** The app shows every time in Taipei, which keeps UTC+8 all year. */
const TAIPEI_OFFSET_MS = 8 * 3600_000;
export const DAY_MS = 86_400_000;
export const MINUTE_MS = 60_000;

export interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 1 is Monday and 7 Sunday, as the class table counts. */
  weekday: number;
}

export function taipei(ms: number): WallClock {
  const d = new Date(ms + TAIPEI_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    weekday: ((d.getUTCDay() + 6) % 7) + 1,
  };
}

export function startOfTaipeiDay(ms: number): number {
  return Math.floor((ms + TAIPEI_OFFSET_MS) / DAY_MS) * DAY_MS - TAIPEI_OFFSET_MS;
}

/** A demo.json time: an ISO date with a zone, or a Taipei wall-clock date or date-time. */
export function parseDemoTime(text: string | undefined): number | null {
  if (!text) return null;
  const normalized = text.trim().replace(' ', 'T');
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(normalized);
  const withTime = normalized.includes('T') ? normalized : `${normalized}T00:00`;
  const ms = Date.parse(hasZone ? withTime : `${withTime}+08:00`);
  return Number.isNaN(ms) ? null : ms;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function hhmm(ms: number): string {
  const c = taipei(ms);
  return `${pad(c.hour)}:${pad(c.minute)}`;
}

const dayOf = (ms: number) => {
  const { month, day } = taipei(ms);
  return `${month}/${day}`;
};
/** The app's fullDateString: 2026/01/02. */
export function fullDate(ms: number): string {
  const { year, month, day } = taipei(ms);
  return `${year}/${pad(month)}/${pad(day)}`;
}
/** The app's shortDateString: 1/2, and 2025/01/02 in another year. */
export const shortDate = (ms: number, now = Date.now()) => (taipei(ms).year === taipei(now).year ? dayOf(ms) : fullDate(ms));
/** The app's listDateString: the time today, else the short date. */
export const listDate = (ms: number, now = Date.now()) => (startOfTaipeiDay(ms) === startOfTaipeiDay(now) ? hhmm(ms) : shortDate(ms, now));
/** The app's dateTimeString. */
export const dateTime = (ms: number, now = Date.now()) => `${shortDate(ms, now)} ${hhmm(ms)}`;
/** The app's fullDateTimeString. */
export const fullDateTime = (ms: number) => `${fullDate(ms)} ${hhmm(ms)}`;

type Tongue = 'zh' | 'en';
/** The app's language as Intl knows it. */
export const tagOf = (locale: Tongue) => (locale === 'zh' ? 'zh-Hant-TW' : 'en-US');
/** Making one takes far longer than writing a date with it. */
const formats = new Map<string, Intl.DateTimeFormat>();
function part(ms: number, locale: Tongue, options: Intl.DateTimeFormatOptions): string {
  const key = locale + JSON.stringify(options);
  let format = formats.get(key);
  if (!format) formats.set(key, (format = new Intl.DateTimeFormat(tagOf(locale), { ...options, timeZone: 'Asia/Taipei' })));
  return format.format(ms);
}

/** The app's dayWeekdayString: 11/23 (Mon), 11/23 (一). One letter would stand for two days in English. */
export const dayWeekday = (ms: number, locale: Tongue) => `${dayOf(ms)} (${part(ms, locale, { weekday: locale === 'zh' ? 'narrow' : 'short' })})`;

/** The app's dayLabel: the day with its weekday, led by today's or tomorrow's name. */
export function dayLabel(ms: number, today: number, t: (key: string) => string, locale: Tongue, write = dayWeekday): string {
  const ahead = (startOfTaipeiDay(ms) - startOfTaipeiDay(today)) / DAY_MS;
  const name = ahead === 0 ? t('calendar_today') : ahead === 1 ? t('widget_tomorrow') : '';
  return `${name}${name && ' '}${write(ms, locale)}`;
}

const LONG = { year: 'numeric', month: 'long', day: 'numeric' } as const;
/** What VoiceOver says for each, as it reads the slashes out. */
export const spokenDate = (ms: number, locale: Tongue) => part(ms, locale, LONG);
export const spokenDateTime = (ms: number, locale: Tongue) => `${spokenDate(ms, locale)} ${hhmm(ms)}`;
/** The app's `Date.FormatStyle(date: .long, time: .shortened)`. */
export const spokenLong = (ms: number, locale: Tongue) => [spokenDate(ms, locale), hhmm(ms)].join(locale === 'en' ? ' at ' : ' ');
export const spokenDay = (ms: number, locale: Tongue) => part(ms, locale, { weekday: 'long', month: 'long', day: 'numeric' }).replace('日 ', '日');
export const spokenFullDay = (ms: number, locale: Tongue) => part(ms, locale, { dateStyle: 'full' }).replace('日 ', '日');
/** The app's monthString: 2026/01. */
export const monthText = (ms: number) => fullDate(ms).slice(0, 7);
export const spokenMonth = (ms: number, locale: Tongue) => part(ms, locale, { year: 'numeric', month: 'long' });
export const spokenShortDate = (ms: number, locale: Tongue, now = Date.now()) =>
  taipei(ms).year === taipei(now).year ? part(ms, locale, { month: 'long', day: 'numeric' }) : spokenDate(ms, locale);
export const spokenListDate = (ms: number, locale: Tongue, now = Date.now()) =>
  startOfTaipeiDay(ms) === startOfTaipeiDay(now) ? hhmm(ms) : spokenShortDate(ms, locale, now);

/** The app's `MMM`: Nov, 11月. */
export const monthShort = (ms: number, locale: Tongue) => part(ms, locale, { month: 'short' });

/** The app's weekday caption and `HH:mm` (MoodleAssignmentDetails.weekdayTimeText): Tue 23:59, 週二 23:59. */
export const weekdayTime = (ms: number, locale: Tongue) => `${part(ms, locale, { weekday: 'short' })} ${hhmm(ms)}`;

/** The app's TimeRange.text. Thin spaces, the first a no-break one, so a line breaks only after the dash. */
export const timeRange = (start: string, end: string) => `${start}\u202f–\u2009${end}`;

/** The app's TimeRange.partial, with only the ends that are given. */
export const partialRange = (start: string, end: string) => (start && end ? timeRange(start, end) : end ? `–${end}` : start);

/** Minutes after Taipei midnight for `HH:mm`. */
export function minutesOf(text: string): number {
  const [h, m] = text.split(':').map(Number);
  return h * 60 + m;
}

/** The current time, ticking on whole minutes. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => whileSeen(() => {
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(tick, MINUTE_MS - (Date.now() % MINUTE_MS) + 50);
    };
    const tick = () => {
      setNow(Date.now());
      schedule();
    };
    // Minutes went by while nobody saw it.
    setNow((last) => (Math.floor(last / MINUTE_MS) === Math.floor(Date.now() / MINUTE_MS) ? last : Date.now()));
    schedule();
    return () => window.clearTimeout(timer);
  }), []);
  return now;
}
