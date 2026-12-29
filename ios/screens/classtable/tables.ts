import { useCallback, useMemo } from 'react';
import shortNames from '../../../demo/short-names.json';
import { hex, readable } from '../../lib/accent';
import type { Assignment } from '../../lib/assignments';
import { demo, moodleCourse, text, type DemoCourse, type DemoPenPal } from '../../lib/demo';
import { useLocale, type Locale } from '../../lib/i18n';
import { phoneState } from '../../lib/phoneState';
import { currentTerm, PALETTE, termsBefore, type Term } from '../../lib/schedule';

/** Where the switcher lists someone: in the double tap's rotation, in the long press's menu on their own, or under Other. */
export type Placement = 'rotation' | 'longPress' | 'other';
/** What a pen pal lets another see. */
export type Shared = 'classTable' | 'clubs' | 'assignments';

/** Someone else's class table: a classmate's, imported once, or a pen pal's, which stays current. */
export interface Person {
  id: string;
  /** The student's own word for them, over the default. */
  nickname?: string;
  placement: Placement;
  /** What this pen pal may see of the student; absent on a classmate. */
  allows?: Record<Shared, boolean>;
}

interface Tables {
  people: Person[];
  /** The person whose table shows, or null for the student's own. */
  shown: string | null;
  previous?: string | null;
  ownNickname: string;
  /** The term picked, whoever's table it was picked on, until it is the current one. The others' tables have only the current one. */
  term: Term | null;
  names: Record<string, Partial<Record<Locale, string>>>;
  colors: Record<string, string>;
  deleted: ReadonlySet<string>;
  /** What a change of the English abbreviations has rewritten. Nothing brings it back: the app keeps no original of the demo's courses. */
  relabeled?: 'rooms' | 'names';
}

export const OWN_ID = demo.studentId;
const penPal = demo.penPal;
const store = phoneState<Tables>('ClassTables', () => ({
  people: [
    ...(demo.classmates ?? []).map(({ studentId }): Person => ({ id: studentId, placement: 'rotation' })),
    ...(penPal ? [{ id: penPal.studentId, placement: 'rotation', allows: { classTable: true, clubs: true, assignments: true } } as Person] : []),
  ],
  shown: null,
  ownNickname: '',
  term: null,
  names: {},
  colors: Object.fromEntries((demo.courses ?? []).flatMap((course) => (course.colorHex ? [[course.courseNo, course.colorHex]] : []))),
  deleted: new Set(),
}));
export const ClassTablesProvider = store.Provider;

/** The app's ColorState.pickUnusedHex: a course's place in the palette, or the next free one. */
function unusedColor(courseNo: string, used: ReadonlySet<string>): string {
  let hash = 0;
  for (const char of courseNo) hash = (hash * 31 + char.codePointAt(0)!) & 0x7fffffff;
  const start = hash % PALETTE.length;
  const order = [...PALETTE.slice(start), ...PALETTE.slice(0, start)];
  return order.find((color) => !used.has(color)) ?? order[0];
}

/** Gives a course a color; another course that had it takes a free one. */
export function assignColor(colors: Readonly<Record<string, string>>, courseNo: string, color: string): Record<string, string> {
  const next = { ...colors, [courseNo]: color };
  for (const other of Object.keys(colors).sort()) {
    if (other === courseNo || colors[other] !== color) continue;
    delete next[other];
    next[other] = unusedColor(other, new Set(Object.values(next)));
  }
  return next;
}

const MOODLE_COLORS = [0x81ecec, 0x74b9ff, 0xa29bfe, 0xdfe6e9, 0x00b894, 0x0984e3, 0xb2bec3, 0xfdcb6e, 0xfd79a8, 0x6c5ce7];

/** Moodle's own color for each course it has, and a free one of the palette for the rest. */
function freshColors(courseNos: string[]): Record<string, string> {
  const colors: Record<string, string> = {};
  for (const courseNo of [...courseNos].sort()) {
    const id = moodleCourse(courseNo)?.moodleId;
    colors[courseNo] = id === undefined ? unusedColor(courseNo, new Set(Object.values(colors))) : hex(readable(MOODLE_COLORS[id % 10])).toUpperCase();
  }
  return colors;
}

export const termLabel = (term: Term) => `${term.year}-${term.semester}`;
export const sameTerm = (a: Term, b: Term) => a.year === b.year && a.semester === b.semester;

const defaultNickname = (id: string, locale: Locale) => (id === penPal?.studentId ? text(penPal.name, locale) : id);
const firstNickname = (id: string, locale: Locale) => {
  const classmate = demo.classmates?.find((one) => one.studentId === id);
  return classmate ? text(classmate.nickname, locale) : defaultNickname(id, locale);
};

export interface ShownPerson extends Person {
  name: string;
  /** The name an empty nickname stands for. */
  fallback: string;
  isPenPal: boolean;
}

export function useClassTables() {
  const [tables, setTables] = store.useValue();
  const { locale } = useLocale();

  const people = useMemo(
    () => tables.people.map((person): ShownPerson => ({
      ...person,
      name: person.nickname ?? firstNickname(person.id, locale),
      fallback: defaultNickname(person.id, locale),
      isPenPal: person.allows !== undefined,
    })),
    [tables.people, locale]
  );
  const update = useCallback((change: (tables: Tables) => Partial<Tables>) => setTables((all) => ({ ...all, ...change(all) })), [setTables]);
  const actions = useMemo(() => {
    const show = (id: string | null) => update((all) => (id === all.shown ? {} : { shown: id, previous: all.shown }));
    return {
      show,
      /** A double tap goes back to the table shown before; another one soon after goes on through the rotation. */
      cycle: (again: boolean) => update((all) => {
        const goesBack = !again && all.previous !== undefined && (all.previous === null || all.people.some(({ id }) => id === all.previous));
        const order = [null, ...all.people.filter(({ placement }) => placement === 'rotation').map(({ id }) => id)];
        const next = goesBack ? all.previous! : order[(Math.max(0, order.indexOf(all.shown)) + 1) % order.length];
        return next === all.shown ? {} : { shown: next, previous: all.shown };
      }),
      rename: (id: string, nickname: string) => update((all) => ({ people: all.people.map((one) => (one.id === id ? { ...one, nickname: nickname.trim() || undefined } : one)) })),
      renameOwn: (ownNickname: string) => update(() => ({ ownNickname: ownNickname.trim() })),
      remove: (id: string) => update((all) => ({ people: all.people.filter((one) => one.id !== id), shown: all.shown === id ? null : all.shown })),
      /** Before `next`, or after everyone there without one. */
      move: (id: string, placement: Placement, next?: string) => update((all) => {
        const moving = { ...all.people.find((one) => one.id === id)!, placement };
        const others = all.people.filter((one) => one.id !== id);
        const at = others.findIndex((one) => one.id === next);
        return { people: others.toSpliced(at < 0 ? others.length : at, 0, moving) };
      }),
      allow: (id: string, shared: Shared, on: boolean) =>
        update((all) => ({ people: all.people.map((one) => (one.id === id && one.allows ? { ...one, allows: { ...one.allows, [shared]: on } } : one)) })),
      pickTerm: (term: Term | null) => update(() => ({ term })),
      renameCourse: (courseNo: string, locale: Locale, name: string | undefined) => update((all) => ({ names: { ...all.names, [courseNo]: { ...all.names[courseNo], [locale]: name } } })),
      setColor: (courseNo: string, color: string) => update((all) => ({ colors: assignColor(all.colors, courseNo, color) })),
      resetColors: () => update((all) => ({ colors: freshColors((demo.courses ?? []).map(({ courseNo }) => courseNo).filter((courseNo) => !all.deleted.has(courseNo))) })),
      /** The app writes all labels anew at any change of an abbreviation, the names only while theirs is on. */
      relabel: (names: boolean) => update((all) => ({ relabeled: names ? 'names' : all.relabeled ?? 'rooms' })),
      deleteCourse: (courseNo: string) => update((all) => ({ deleted: new Set([...all.deleted, courseNo]) })),
      /** The app clears the term and asks the school for it again, which never answers the demo account. */
      reset: () => update(() => ({ deleted: new Set((demo.courses ?? []).map(({ courseNo }) => courseNo)), names: {} })),
    };
  }, [update]);

  return { ...tables, people, person: people.find(({ id }) => id === tables.shown) ?? null, ...actions };
}

const SHORT: Readonly<Record<string, string>> = shortNames;

/** The app's NameAbbrService.relabelInPlace: a course with rooms by period keeps only those. */
function relabel(course: DemoCourse, names: boolean): DemoCourse {
  const rooms = Object.entries(course.classroomMap ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, room]) => room);
  return {
    ...course,
    name: (names && SHORT[text(course.name, 'en')]) || course.name,
    classroom: rooms.length ? [...new Set(rooms)].join(', ') : course.classroom,
  };
}

/** The student's courses this term under the names the school gives them. */
export function useSchoolCourses(): DemoCourse[] {
  const [{ deleted, relabeled }] = store.useValue();
  const { locale } = useLocale();
  return useMemo(() => {
    const courses = (demo.courses ?? []).filter(({ courseNo }) => !deleted.has(courseNo));
    // The app keeps the courses of each language apart, and only the English ones have these settings.
    return relabeled && locale === 'en' ? courses.map((course) => relabel(course, relabeled === 'names')) : courses;
  }, [deleted, relabeled, locale]);
}

/** The same courses, as renamed and recolored here. */
export function useOwnCourses(): DemoCourse[] {
  const [{ names, colors }] = store.useValue();
  const { locale } = useLocale();
  const courses = useSchoolCourses();
  return useMemo(
    () => courses.map((course) => ({
      ...course,
      name: names[course.courseNo]?.[locale] ?? course.name,
      colorHex: colors[course.courseNo] ?? unusedColor(course.courseNo, new Set()),
    })),
    [courses, names, colors, locale]
  );
}

/** What an assignment's course is called, which is what the class table calls it. */
export function useCourseName({ courseNo, courseName }: Assignment): string {
  const { locale } = useLocale();
  const course = useOwnCourses().find((one) => one.courseNo === courseNo);
  return course ? text(course.name, locale) : courseName;
}

/** Someone else's courses: a pen pal's in the colors they gave them, a classmate's in the student's own. */
export function coursesOf(id: string, colors: Readonly<Record<string, string>>): DemoCourse[] {
  if (id === penPal?.studentId) return (penPal.courses ?? []).map((course) => ({ ...course, colorHex: course.colorHex ?? unusedColor(course.courseNo, new Set()) }));
  const courses = demo.classmates?.find(({ studentId }) => studentId === id)?.courses ?? [];
  return courses.map((course) => ({ ...course, colorHex: colors[course.courseNo] ?? unusedColor(course.courseNo, new Set()) }));
}

export const penPalData = (id: string | null): DemoPenPal | undefined => (id !== null && id === penPal?.studentId ? penPal : undefined);

const TERMS_LISTED = 4;
export const termsUntil = (now: number): Term[] => Array.from({ length: TERMS_LISTED }, (_, count) => termsBefore(currentTerm(now), count));
