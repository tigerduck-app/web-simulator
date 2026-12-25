import { anchor, assignments, clubs, courseChanges, courses } from '../demo/demo.json';
import type { Locale } from './i18n';
import { DAY_MS, dayOf, HOUR_MS, midnightOf, minutesOf, weekdayOf } from './time';

/** A field of demo.json that is one string or a pair of them. */
export type DemoText = string | { zh?: string; en?: string };
export const text = (value: DemoText | undefined, locale: Locale): string =>
  typeof value === 'string' ? value : (locale === 'zh' ? value?.zh || value?.en : value?.en || value?.zh) ?? '';

export interface Course {
  courseNo: string;
  name: DemoText;
  instructor?: DemoText;
  classroom?: string;
  colorHex: string;
  /** Weekday ("1" is Monday) to period ids. */
  schedule: Record<string, string[]>;
  /** `weekday-period` to the room that meeting uses instead. */
  classroomMap?: Record<string, string>;
}
/** A change of the school's course feed on the coming `weekday`, counted from today. */
interface Change {
  courseNo: string;
  kind: string;
  weekday: number;
  periods: string[];
  room?: string;
}
interface Club {
  id: number;
  name: DemoText;
  subscribed: boolean;
  activities: { id: number; name: DemoText; weekday: number; start: string; end: string; location?: DemoText }[];
}

export const COURSES = courses as unknown as Course[];
export const CHANGES = courseChanges as Change[];
export const CLUBS = clubs as Club[];
export const courseOf = (courseNo: string) => COURSES.find((course) => course.courseNo === courseNo);

const dayNumber = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / DAY_MS;

/** The first day from today on that is this weekday, where the app puts the demo's changes and activities. */
export function comingDay(weekday: number, today: number): number {
  return today + ((weekday - weekdayOf(today) + 7) % 7);
}

export interface Assignment {
  id: string;
  courseNo: string;
  title: string;
  due: number;
  submitted: boolean;
}

/** The demo's assignments, moved so that the day they were written on is today. */
export function assignmentsOf(now: number): Assignment[] {
  const moved = dayOf(now) - dayNumber(anchor);
  return assignments.map(({ id, courseNo, title, due, completed }) => ({
    id, courseNo, title, submitted: completed, due: midnightOf(dayNumber(due) + moved) + minutesOf(due.slice(11)) * (HOUR_MS / 60),
  }));
}

const PALETTE = ['FF6B6B', '4ECDC4', '45B7D1', 'F39C12', 'DDA0DD', '2ECC71', 'E74C3C', '3498DB', 'F7DC6F', '9B59B6', '1ABC9C', 'E67E22', '85C1E9', 'D35400', '27AE60', 'C0392B', '8E44AD', '16A085', 'F1C40F', '2980B9'];
/** The color a club has until the student picks one (ClubColors.defaultColor). */
export function clubColor(id: number): string {
  let hash = 2_166_136_261;
  for (const digit of String(id)) hash = Math.imul(hash ^ digit.charCodeAt(0), 16_777_619) >>> 0;
  return `#${PALETTE[hash % PALETTE.length]}`;
}
