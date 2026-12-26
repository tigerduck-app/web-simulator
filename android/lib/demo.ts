import demo from '../demo/demo.json' with { type: 'json' };
import type { Locale } from './i18n.ts';
import { DAY_MS, dayOf, HOUR_MS, midnightOf, minutesOf, weekdayOf } from './time.ts';

const { anchor, assignments, clubs, courseChanges, courses } = demo;

/** A field of demo.json that is one string or a pair of them. */
export type DemoText = string | { zh?: string; en?: string };
export const text = (value: DemoText | undefined, locale: Locale): string =>
  typeof value === 'string' ? value : (locale === 'zh' ? value?.zh || value?.en : value?.en || value?.zh) ?? '';

export interface Course {
  courseNo: string;
  name: DemoText;
  instructor?: DemoText;
  credits?: number;
  classroom?: string;
  colorHex: string;
  /** Weekday ("1" is Monday) to period ids. */
  schedule: Record<string, string[]>;
  /** `weekday-period` to the room that meeting uses instead. */
  classroomMap?: Record<string, string>;
}
/** A change of the school's course feed on the coming `weekday`, counted from today. */
export interface Change {
  courseNo: string;
  kind: string;
  weekday: number;
  periods: string[];
  room?: string;
  note?: DemoText;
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

/** A time that the demo writes as `yyyy-MM-ddTHH:mm`, moved so that the day it was written on is today. */
export const demoTime = (written: string, now: number) => midnightOf(dayNumber(written) + dayOf(now) - dayNumber(anchor)) + minutesOf(written.slice(11)) * (HOUR_MS / 60);

/** The demo's assignments. */
export function assignmentsOf(now: number): Assignment[] {
  return assignments.map(({ id, courseNo, title, due, completed }) => ({ id, courseNo, title, submitted: completed, due: demoTime(due, now) }));
}

/** What the app gives courses and clubs to choose from (courseColorPalette). */
export const PALETTE = ['FF6B6B', '4ECDC4', '45B7D1', 'F39C12', 'DDA0DD', '2ECC71', 'E74C3C', '3498DB', 'F7DC6F', '9B59B6', '1ABC9C', 'E67E22', '85C1E9', 'D35400', '27AE60', 'C0392B', '8E44AD', '16A085', 'F1C40F', '2980B9'];
const DARK = ['994747', '3A7A73', '366D7D', '916111', '846284', '267A4C', '8A3329', '265F83', '948448', '5E3E6E', '13715E', '8A5118', '54748C', '7E3700', '1E693D', '73281D', '562D68', '126150', '91750F', '1E4F6F'];
/** A color of the palette as it shows on a dark ground (courseColorPaletteDark). One of the student's own stays. */
export const darkOf = (color: string) => (PALETTE.includes(color.slice(1)) ? `#${DARK[PALETTE.indexOf(color.slice(1))]}` : color);
/** The color a club has until the student picks one (ClubColors.defaultColor). */
export function clubColor(id: number): string {
  let hash = 2_166_136_261;
  for (const digit of String(id)) hash = Math.imul(hash ^ digit.charCodeAt(0), 16_777_619) >>> 0;
  return `#${PALETTE[hash % PALETTE.length]}`;
}
