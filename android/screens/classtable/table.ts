import demo from '../../demo/demo.json' with { type: 'json' };
import { CHANGES, CLUBS, clubColor, comingDay, COURSES, text, type Course, type DemoText } from '../../lib/demo.ts';
import type { Locale } from '../../lib/i18n.ts';
import { ORDER, PERIODS, USUAL } from '../../lib/periods.ts';
import { minutesOf, midnightOf, MINUTE_MS } from '../../lib/time.ts';

const { classmates, penPal, studentId } = demo;

/** Whose class table shows: the student's own, or one of the people they keep. */
export type Owner = 'own' | 'classmate' | 'penPal';
export interface Person {
  id: Exclude<Owner, 'own'>;
  name: DemoText;
}
/** This term and the ones before it that the app offers. */
export const TERMS: readonly string[] = ['115-1', '114-2', '114-1', '113-2'];
export const OWN_NAME = studentId;
export const PEOPLE: readonly Person[] = [{ id: 'classmate', name: classmates[0].nickname }, { id: 'penPal', name: penPal.name }];

/** The colors that a course without one of its own gets (pickFreeCourseColor), as the app deals them to the classmate's. */
const DEALT: Record<string, string> = { MA2012301: '#16A085', CS3011301: '#F39C12', PE1018301: '#D35400' };
export function coursesOf(owner: Owner): Course[] {
  if (owner === 'own') return COURSES;
  const theirs = (owner === 'classmate' ? classmates[0].courses : penPal.courses) as unknown as Course[];
  return theirs.map((course) => ({ ...course, colorHex: course.colorHex ?? COURSES.find(({ courseNo }) => courseNo === course.courseNo)?.colorHex ?? DEALT[course.courseNo] }));
}

export interface Activity {
  id: number;
  club: DemoText;
  name: DemoText;
  location: DemoText | undefined;
  color: string;
  weekday: number;
  start: string;
  end: string;
}
/** The clubs that the student follows, in their order, and the colors of theirs that they have changed. */
export interface Followed {
  ids: readonly number[];
  colors: Readonly<Record<number, string>>;
}
export const FIRST_CLUBS: Followed = { ids: CLUBS.filter(({ subscribed }) => subscribed).map(({ id }) => id), colors: {} };
export const colorOfClub = (id: number, { colors }: Followed) => colors[id] ?? clubColor(id);

export function activitiesOf(owner: Owner, followed: Followed): Activity[] {
  if (owner === 'classmate') return [];
  const shared = owner === 'penPal' ? new Map(penPal.clubs.map(({ id, colorHex }) => [id, colorHex])) : undefined;
  return CLUBS.filter(({ id }) => (shared ? shared.has(id) : followed.ids.includes(id)))
    .flatMap((club) => club.activities.map((one) => ({ id: one.id, club: club.name, name: one.name, location: one.location, color: shared?.get(club.id) ?? colorOfClub(club.id, followed), weekday: one.weekday, start: one.start, end: one.end })));
}

/** A course's lesson: what follows without a break on one day. */
export interface Lesson {
  course: Course;
  weekday: number;
  periods: string[];
  room: string;
  /** What the school changed of it this week. */
  moved: boolean;
  isAssessment: boolean;
  note?: DemoText;
}
/** The room or rooms that a course has for these periods, but for a change. */
export const roomOf = (course: Course, weekday: number, periods: readonly string[]) => [...new Set(periods.map((period) => course.classroomMap?.[`${weekday}-${period}`] ?? course.classroom ?? ''))].join(', ');

export function lessonsOf(course: Course, online: string): Lesson[] {
  return Object.entries(course.schedule).flatMap(([day, periods]) => {
    const weekday = Number(day);
    const runs: string[][] = [];
    for (const period of periods) {
      const run = runs.at(-1);
      if (run && ORDER.indexOf(run.at(-1)!) === ORDER.indexOf(period) - 1) run.push(period);
      else runs.push([period]);
    }
    return runs.map((run) => {
      const changes = CHANGES.filter((change) => change.courseNo === course.courseNo && change.weekday === weekday && change.periods.some((period) => run.includes(period)));
      const moved = changes.find(({ kind }) => kind === 'room' || kind === 'online');
      return {
        course, weekday, periods: run, moved: moved !== undefined, isAssessment: changes.some(({ kind }) => kind === 'assessment'), note: changes.find(({ kind }) => kind === 'note')?.note,
        room: moved ? moved.room ?? online : roomOf(course, weekday, run),
      };
    });
  });
}

/** Only a room's short code fits a cell (CourseRoomHint). */
export const isShortRoom = (room: string) => /^([A-Za-z0-9]{2}-[A-Za-z0-9]{3}(-[A-Za-z0-9])?|[A-Za-z0-9]{2} [A-Za-z0-9] [A-Za-z0-9]{3}|\p{Script=Han}{1,3}[A-Za-z]?[0-9]{2,4}(-[0-9])?)$/u.test(room);

/** The rows: the usual ones, and any that a course or a club takes, or all that there are. */
export function rowsOf(courses: readonly Course[], activities: readonly Activity[], hasAll = false): string[] {
  const taken = new Set([...USUAL, ...courses.flatMap(({ schedule }) => Object.values(schedule).flat())]);
  return ORDER.filter((period) => hasAll || taken.has(period) || activities.some(({ start, end }) => start < PERIODS[period][1] && PERIODS[period][0] < end));
}
export function weekdaysOf(courses: readonly Course[], activities: readonly Activity[]): number[] {
  const taken = new Set([...courses.flatMap(({ schedule }) => Object.keys(schedule).map(Number)), ...activities.map(({ weekday }) => weekday)]);
  return [1, 2, 3, 4, 5, 6, 7].filter((day) => day <= 5 || taken.has(day));
}

/** How many rows down a minute of the day lies. Between two rows there is no time, and before the first there is nothing. */
export function rowOf(minute: number, rows: readonly string[]): number {
  for (const [i, row] of rows.entries()) {
    const [start, end] = PERIODS[row].map(minutesOf);
    if (minute < start) return i;
    if (minute <= end) return i + (minute - start) / (end - start);
  }
  return rows.length;
}
/** Where the line of the time now goes, on a day whose rows it is among (ClassTableThisWeek.nowLineOffset). */
export function nowRow(now: number, today: number, rows: readonly string[]): number | undefined {
  const minute = Math.floor((now - midnightOf(today)) / MINUTE_MS);
  const [first, last] = [PERIODS[rows[0]][0], PERIODS[rows.at(-1)!][1]].map(minutesOf);
  return minute < first || minute > last ? undefined : rowOf(minute, rows);
}

/** Keeps a long name's two ends, `most` letters in all (middleEllipsize). */
export function shortened(name: string, most: number): string {
  if (most < 5 || name.length <= most) return name;
  return `${name.slice(0, Math.ceil((most - 1) / 2))}…${name.slice(name.length - Math.floor((most - 1) / 2))}`;
}

export const changesOf = (courseNo: string, today: number) => CHANGES.filter((change) => change.courseNo === courseNo).map((change) => ({ ...change, day: comingDay(change.weekday, today) })).sort((a, b) => a.day - b.day);
export const nameOf = (course: Course, names: Readonly<Record<string, string>>, locale: Locale) => names[course.courseNo] ?? text(course.name, locale);
