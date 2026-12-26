import { colorOfClub, FIRST_CLUBS, lessonsOf, roomOf, type Followed, type Lesson } from '../screens/classtable/table.ts';
import { CLUBS, comingDay, text, type Course } from './demo.ts';
import { PERIODS } from './periods.ts';
import type { Locale } from './i18n.ts';
import { dayOf, MINUTE_MS, midnightOf, minutesOf, weekdayOf } from './time.ts';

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
  /** Of a class, for its course. */
  lesson?: Lesson;
  /** Of a club's activity, for its details. */
  club?: { name: string; location: string };
  isMoved: boolean;
  isAssessment: boolean;
}

const DAYS = 28;

/** The classes and activities from four weeks before a day to four weeks after it. No two of the demo account's overlap, so none shares its height on the track. */
export function timeline(now: number, locale: Locale, online: string, courses: readonly Course[], names: Readonly<Record<string, string>>, clubs: Followed = FIRST_CLUBS): Item[] {
  const today = dayOf(now);
  const lessons = courses.flatMap((course) => lessonsOf(course, online));
  const items: Item[] = [];
  for (let day = today - DAYS; day <= today + DAYS; day += 1) {
    const weekday = weekdayOf(day);
    const midnight = midnightOf(day);
    const at = (time: string) => midnight + minutesOf(time) * MINUTE_MS;
    for (const lesson of lessons) {
      if (lesson.weekday !== weekday) continue;
      // The school changes the coming one alone.
      const met = comingDay(weekday, today) === day ? lesson : { ...lesson, room: roomOf(lesson.course, weekday, lesson.periods), moved: false, isAssessment: false, note: undefined };
      const { course, periods, room, moved, isAssessment } = met;
      items.push({
        id: `${course.courseNo}-${day}-${periods[0]}`, start: at(PERIODS[periods[0]][0]), end: at(PERIODS[periods.at(-1)!][1]), color: course.colorHex,
        title: names[course.courseNo] ?? text(course.name, locale), person: text(course.instructor, locale), isMoved: moved, isAssessment,
        place: room, lesson: met,
      });
    }
    for (const club of CLUBS) {
      if (!clubs.ids.includes(club.id)) continue;
      for (const activity of club.activities) {
        if (comingDay(activity.weekday, today) !== day) continue;
        items.push({
          id: `club-${activity.id}`, start: at(activity.start), end: at(activity.end), color: colorOfClub(club.id, clubs), title: text(activity.name, locale),
          place: [text(club.name, locale), text(activity.location, locale)].filter(Boolean).join(' · '), person: '', club: { name: text(club.name, locale), location: text(activity.location, locale) }, isMoved: false, isAssessment: false,
        });
      }
    }
  }
  return items.sort((a, b) => a.start - b.start);
}
