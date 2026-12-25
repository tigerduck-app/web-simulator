import { CHANGES, CLUBS, clubColor, comingDay, COURSES, text } from './demo';
import type { Locale } from './i18n';
import { dayOf, MINUTE_MS, midnightOf, minutesOf, weekdayOf } from './time';

/** A block on the time machine: a class, as the school changed it, or a club's activity (TimeSliderItem). */
export interface Item {
  id: string;
  start: number;
  end: number;
  color: string;
  title: string;
  /** The room, and who teaches: on one line where both fit, else on two. A club has one line of its own. */
  place: string;
  person: string;
  /** Of a club's activity, for its details. */
  club?: { name: string; location: string };
  isMoved: boolean;
  isAssessment: boolean;
}

/** Shared by the school's periods: when each begins and ends (PeriodTimes). */
const PERIODS: Record<string, [string, string]> = {
  1: ['08:10', '09:00'], 2: ['09:10', '10:00'], 3: ['10:20', '11:10'], 4: ['11:20', '12:10'], 5: ['12:20', '13:10'], 6: ['13:20', '14:10'], 7: ['14:20', '15:10'],
  8: ['15:30', '16:20'], 9: ['16:30', '17:20'], 10: ['17:30', '18:20'], A: ['18:25', '19:15'], B: ['19:20', '20:10'], C: ['20:15', '21:05'], D: ['21:10', '22:00'],
};
const ORDER = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'A', 'B', 'C', 'D'];
const DAYS = 28;

/** The classes and activities from four weeks before a day to four weeks after it. No two of the demo account's overlap, so none shares its height on the track. */
export function timeline(now: number, locale: Locale, online: string): Item[] {
  const today = dayOf(now);
  const items: Item[] = [];
  for (let day = today - DAYS; day <= today + DAYS; day += 1) {
    const weekday = weekdayOf(day);
    const midnight = midnightOf(day);
    const at = (time: string) => midnight + minutesOf(time) * MINUTE_MS;
    for (const course of COURSES) {
      const runs: string[][] = [];
      for (const period of course.schedule[weekday] ?? []) {
        const run = runs.at(-1);
        if (run && ORDER.indexOf(run.at(-1)!) === ORDER.indexOf(period) - 1) run.push(period);
        else runs.push([period]);
      }
      for (const run of runs) {
        const changes = CHANGES.filter((change) => change.courseNo === course.courseNo && comingDay(change.weekday, today) === day && change.periods.some((period) => run.includes(period)));
        const moved = changes.find(({ kind }) => kind === 'room' || kind === 'online');
        items.push({
          id: `${course.courseNo}-${day}-${run[0]}`, start: at(PERIODS[run[0]][0]), end: at(PERIODS[run.at(-1)!][1]), color: course.colorHex,
          title: text(course.name, locale), person: text(course.instructor, locale), isMoved: moved !== undefined, isAssessment: changes.some(({ kind }) => kind === 'assessment'),
          place: moved ? moved.room ?? online : [...new Set(run.map((period) => course.classroomMap?.[`${weekday}-${period}`] ?? course.classroom))].join(', '),
        });
      }
    }
    for (const club of CLUBS) {
      if (!club.subscribed) continue;
      for (const activity of club.activities) {
        if (comingDay(activity.weekday, today) !== day) continue;
        items.push({
          id: `club-${activity.id}`, start: at(activity.start), end: at(activity.end), color: clubColor(club.id), title: text(activity.name, locale),
          place: [text(club.name, locale), text(activity.location, locale)].filter(Boolean).join(' · '), person: '', club: { name: text(club.name, locale), location: text(activity.location, locale) }, isMoved: false, isAssessment: false,
        });
      }
    }
  }
  return items.sort((a, b) => a.start - b.start);
}
