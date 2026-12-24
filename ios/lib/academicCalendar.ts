import calendar from '../../demo/academic-calendar.json';
import { demo, demoTime } from './demo';
import type { Locale, Translate } from './i18n';
import { assignments } from './assignments';
import { DAY_MS, parseDemoTime } from './time';

/** Taipei days, both included, by the start of each. */
interface Span {
  start: number;
  end: number;
}
export interface Term extends Span {
  /** `1151`: the school year and its semester. */
  code: string;
}
export interface Holiday extends Span {
  id: number;
  nameZh: string;
  nameEn: string;
}

const spans = <T extends { start: string; end: string }>(rows: T[]) =>
  rows.map((row) => ({ ...row, start: parseDemoTime(row.start)!, end: parseDemoTime(row.end)! }));

/** The school's own terms and holidays, whose days do not move with the demo's. */
export const TERMS: Term[] = spans(calendar.terms);
export const HOLIDAYS: Holiday[] = spans(calendar.holidays);

const on = (day: number) => (span: Span) => span.start <= day && day < span.end + DAY_MS;

export const holidayName = (holiday: Holiday, locale: Locale) => (locale === 'zh' ? holiday.nameZh : holiday.nameEn);
export const holidaysOn = (day: number) => HOLIDAYS.filter(on(day));
export const isInSession = (day: number) => TERMS.some(on(day));
/** Whether a holiday takes the classes from a day, unless the student still has class on one of its holidays. */
export const isDayOff = (day: number, attended?: ReadonlySet<number>) => holidaysOn(day).length > 0 && !holidaysOn(day).some(({ id }) => attended?.has(id));
export const isClassDay = (day: number, attended: ReadonlySet<number>) => isInSession(day) && !isDayOff(day, attended);

export interface CalendarEvent {
  id: string;
  title: string;
  date: number;
  source: 'moodle' | 'school' | 'exam' | 'holiday' | 'semester';
  allDay: boolean;
  /** The holiday this is a day of. */
  holiday?: number;
}

/** What the app's calendar page shows, as CalendarViewModel.setEvents gathers it. */
export function calendarEvents(locale: Locale, t: Translate): CalendarEvent[] {
  const moodle = assignments(locale).map((a): CalendarEvent => ({ id: a.id, title: a.title, date: a.due, source: 'moodle', allDay: false }));
  const school = (demo.calendar ?? []).flatMap((entry, index): CalendarEvent[] => {
    const date = demoTime(entry.date);
    const source = (entry.source ?? 'school') as CalendarEvent['source'];
    // The academic calendar's own holidays and terms take the place of the school's.
    if (date === null || source === 'holiday' || source === 'semester') return [];
    return [{ id: entry.id ?? `demo-calendar-${index}`, title: entry.title, date, source, allDay: source === 'school' }];
  });
  const holidays = HOLIDAYS.flatMap((holiday) =>
    Array.from({ length: (holiday.end - holiday.start) / DAY_MS + 1 }, (_, i): CalendarEvent => ({
      id: `holiday:${holiday.id}:${i}`, title: holidayName(holiday, locale), date: holiday.start + i * DAY_MS, source: 'holiday', allDay: true, holiday: holiday.id,
    })));
  const terms = TERMS.flatMap((term): CalendarEvent[] => {
    const label = `${term.code.slice(0, 3)}-${term.code.slice(3)}`;
    return [
      { id: `term-start:${term.code}`, title: t('calendar_semester_start', label), date: term.start, source: 'semester', allDay: true },
      { id: `term-end:${term.code}`, title: t('calendar_semester_end', label), date: term.end, source: 'semester', allDay: true },
    ];
  });
  return [...moodle, ...school, ...holidays, ...terms];
}
