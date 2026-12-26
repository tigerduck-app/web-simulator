import demo from '../../demo/demo.json' with { type: 'json' };
import { assignmentsOf, demoTime } from '../../lib/demo.ts';
import { k } from '../../lib/i18n.ts';
import { dayOf, weekdayOf } from '../../lib/time.ts';

/** Where an event comes from, in the order of its dots (EventSource). */
export type Source = 'moodle' | 'school' | 'exam';
export const SOURCES: Record<Source, { name: string; color: string }> = {
  moodle: { name: k('calendar_source_moodle'), color: '#4a90d9' }, school: { name: k('calendar_source_school'), color: '#ff9500' }, exam: { name: k('calendar_source_exam'), color: '#ff3b30' },
};
export interface CalendarEvent {
  id: string;
  title: string;
  at: number;
  source: Source;
  isWholeDay: boolean;
  /** Of an assignment, its course. */
  courseNo?: string;
}
/** The demo's events and deadlines. Terms and holidays come from the published calendar alone, which the demo account does not fetch (withAcademicEvents). */
export function eventsOf(now: number): CalendarEvent[] {
  return [
    ...(demo.calendar as { title: string; date: string; source: string }[]).filter(({ source }) => source in SOURCES)
      .map(({ title, date, source }): CalendarEvent => ({ id: `${source}-${date}`, title, at: demoTime(`${date}T00:00`, now), source: source as Source, isWholeDay: true })),
    ...assignmentsOf(now).map(({ id, title, due, courseNo }): CalendarEvent => ({ id, title, at: due, source: 'moodle', isWholeDay: false, courseNo })),
  ].sort((a, b) => a.at - b.at);
}
const MOST_DOTS = 3;
export const dotsOf = (events: readonly CalendarEvent[]) => (Object.keys(SOURCES) as Source[]).filter((source) => events.some((event) => event.source === source)).slice(0, MOST_DOTS);

/* A month is its number since year 0. */
export const monthOf = (day: number) => {
  const at = new Date(day * 86_400_000);
  return at.getUTCFullYear() * 12 + at.getUTCMonth();
};
const firstOf = (month: number) => dayOf(Date.UTC(Math.floor(month / 12), month % 12, 1));
/** A month's days, and how many of its first week are not of it: that starts on Monday. */
export const daysOf = (month: number) => {
  const first = firstOf(month);
  return { blank: weekdayOf(first) - 1, days: Array.from({ length: firstOf(month + 1) - first }, (_, i) => first + i) };
};
