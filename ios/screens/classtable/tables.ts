import { useCallback, useMemo } from 'react';
import shortNames from '../../../demo/short-names.json';
import { hex, readable } from '../../lib/accent';
import type { Assignment } from '../../lib/assignments';
import { demo, moodleCourse, text, type Allows, type DemoCourse, type DemoPenPal, type Shared } from '../../lib/demo';
import { useLocale, type Locale } from '../../lib/i18n';
import { phoneState } from '../../lib/phoneState';
import { currentTerm, fnv1a, PALETTE, termsBefore, type Term } from '../../lib/schedule';
import { assignColor, unusedColor, type Colors } from './colors';
import type { SharedTerm } from './shareCode';

/** Where the switcher lists someone: in the double tap's rotation, in the long press's menu on their own, or under Other. */
export type Placement = 'rotation' | 'longPress' | 'other';

/** Someone else's class table: a classmate's, imported once, or a pen pal's, which stays current. */
export interface Person {
  id: string;
  /** The student's own word for them, over the default. */
  nickname?: string;
  placement: Placement;
  /** What this pen pal may see of the student; absent on a classmate. */
  allows?: Allows;
}

interface Tables {
  people: Person[];
  /** The person whose table shows, or null for the student's own. */
  shown: string | null;
  previous?: string | null;
  ownNickname: string;
  /** The term picked on the student's own table, until it is the current one. The others' tables have only the current one. */
  term: Term | null;
  names: Record<string, Partial<Record<Locale, string>>>;
  colors: Colors;
  deleted: ReadonlySet<string>;
  /** What a change of the English abbreviations has rewritten. Nothing brings it back: the app keeps no original of the demo's courses. */
  relabeled?: 'rooms' | 'names';
}

export const OWN_ID = demo.studentId;
const EVERYTHING: Allows = { latest_class_table: true, past_class_tables: true, clubs: true, assignments: true };
const PLACEMENTS: Record<NonNullable<DemoPenPal['placement']>, Placement> = { rotation: 'rotation', longPressMenu: 'longPress', other: 'other' };
export const penPalData = (id: string | null) => demo.penPals?.find(({ studentId }) => studentId === id);
/** The app's PenPalRecord.mayRead. */
export function mayRead(penPal: DemoPenPal, shared: 'clubs' | 'assignments' | 'classTable'): boolean {
  const allows = penPal.allowsMe ?? EVERYTHING;
  const tables = allows.latest_class_table || allows.past_class_tables;
  return !penPal.pausedBy && (shared === 'clubs' ? allows.clubs : tables && (shared === 'classTable' || allows.assignments));
}
const store = phoneState<Tables>('ClassTables', () => ({
  people: [
    ...(demo.classmates ?? []).map(({ studentId }): Person => ({ id: studentId, placement: 'rotation' })),
    ...(demo.penPals ?? []).map(({ studentId, placement = 'rotation', iAllow = EVERYTHING }): Person => ({ id: studentId, placement: PLACEMENTS[placement], allows: iAllow })),
  ],
  shown: null,
  ownNickname: '',
  term: null,
  names: Object.fromEntries((demo.courses ?? []).flatMap(({ courseNo, customName }) => (customName ? [[courseNo, { zh: text(customName, 'zh'), en: text(customName, 'en') }]] : []))),
  colors: Object.fromEntries((demo.courses ?? []).flatMap((course) => (course.colorHex ? [[course.courseNo, course.colorHex]] : []))),
  deleted: new Set(),
}));
export const ClassTablesProvider = store.Provider;

/** Moodle's own colors for its courses. */
const MOODLE_COLORS = [0x81ecec, 0x74b9ff, 0xa29bfe, 0xdfe6e9, 0x00b894, 0x0984e3, 0xb2bec3, 0xfdcb6e, 0xfd79a8, 0x6c5ce7].map((color) => hex(readable(color)).toUpperCase());
/** Each course in the color of its id on Moodle, or of its number where Moodle does not list it. */
const moodleColors = (courseNos: string[]): Colors => Object.fromEntries(courseNos.map((courseNo) => [courseNo, MOODLE_COLORS[(moodleCourse(courseNo)?.moodleId ?? fnv1a(courseNo)) % MOODLE_COLORS.length]]));

/** The school's courses of the student's own in `term`, by the current one's `now`; of the current term with the one they left at the end. */
function taken(term: Term | null, now = Date.now()): DemoCourse[] {
  if (!term || sameTerm(term, currentTerm(now))) return [...(demo.courses ?? []), ...(demo.withdrawnCourses ?? []).map((course) => ({ ...course, withdrawn: true }))];
  return demo.pastTerms?.find(({ termsAgo }) => sameTerm(termsBefore(currentTerm(now), termsAgo), term))?.courses ?? [];
}

export const termLabel = (term: Term) => `${term.year}-${term.semester}`;
export const sameTerm = (a: Term, b: Term) => a.year === b.year && a.semester === b.semester;

const defaultNickname = (id: string, locale: Locale) => text(penPalData(id)?.name, locale) || id;
const firstNickname = (id: string, locale: Locale) =>
  text((demo.classmates?.find((one) => one.studentId === id) ?? penPalData(id))?.nickname, locale) || defaultNickname(id, locale);

export interface ShownPerson extends Person {
  name: string;
  /** The name an empty nickname stands for. */
  fallback: string;
  isPenPal: boolean;
  /** Shares nothing for now. */
  isPaused: boolean;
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
      isPaused: penPalData(person.id)?.pausedBy !== undefined,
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
      /** A course without a color takes Moodle's when its term first shows. */
      pickTerm: (term: Term | null) => update((all) => ({ term, colors: { ...moodleColors(taken(term).map(({ courseNo }) => courseNo)), ...all.colors } })),
      renameCourse: (courseNo: string, locale: Locale, name: string | undefined) => update((all) => ({ names: { ...all.names, [courseNo]: { ...all.names[courseNo], [locale]: name } } })),
      setColor: (courseNo: string, color: string) => update((all) => ({ colors: assignColor(all.colors, courseNo, color, PALETTE, MOODLE_COLORS) })),
      resetColors: () => update((all) => ({ colors: { ...all.colors, ...moodleColors((demo.courses ?? []).map(({ courseNo }) => courseNo).filter((courseNo) => !all.deleted.has(courseNo))) } })),
      /** The app writes all labels anew at any change of an abbreviation, the names only while theirs is on. */
      relabel: (names: boolean) => update((all) => ({ relabeled: names ? 'names' : all.relabeled ?? 'rooms' })),
      deleteCourse: (courseNo: string) => update((all) => ({ deleted: new Set([...all.deleted, courseNo]) })),
      /** The app clears the term and asks the school for it again, which never answers the demo account. */
      reset: (term: Term | null) => update((all) => {
        const gone = taken(term).map(({ courseNo }) => courseNo);
        return { deleted: new Set([...all.deleted, ...gone]), names: Object.fromEntries(Object.entries(all.names).filter(([courseNo]) => !gone.includes(courseNo))) };
      }),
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

/** The student's courses of a term, this one without any, under the names the school gives them. */
export function useSchoolCourses(term: Term | null = null): DemoCourse[] {
  const [{ deleted, relabeled }] = store.useValue();
  const { locale } = useLocale();
  return useMemo(() => {
    const courses = taken(term).filter(({ courseNo, withdrawn }) => !withdrawn && !deleted.has(courseNo));
    // The app keeps the courses of each language apart, and only the English ones have these settings.
    return relabeled && locale === 'en' ? courses.map((course) => relabel(course, relabeled === 'names')) : courses;
  }, [deleted, relabeled, locale, term]);
}

/** A course in its color, or in its own place of the palette without one. */
const colored = (course: DemoCourse, color?: string): DemoCourse => ({ ...course, colorHex: color ?? unusedColor(course.courseNo, new Set(), [], PALETTE) });

/** The same courses, as renamed and recolored here. */
export function useOwnCourses(term: Term | null = null): DemoCourse[] {
  const [{ names, colors }] = store.useValue();
  const { locale } = useLocale();
  const courses = useSchoolCourses(term);
  return useMemo(
    () => courses.map((course) => ({ ...colored(course, colors[course.courseNo]), name: names[course.courseNo]?.[locale] ?? course.name })),
    [courses, names, colors, locale]
  );
}

/** The courses the student has left, which a setting brings back to the table. */
export function useWithdrawnCourses(term: Term | null): DemoCourse[] {
  const [{ deleted, colors }] = store.useValue();
  return useMemo(
    () => taken(term).filter(({ courseNo, withdrawn }) => withdrawn && !deleted.has(courseNo)).map((course) => colored(course, colors[course.courseNo])),
    [term, deleted, colors]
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
  const penPal = penPalData(id);
  if (penPal) return (penPal.courses ?? []).map((course) => colored(course, course.colorHex));
  const courses = demo.classmates?.find(({ studentId }) => studentId === id)?.courses ?? [];
  return courses.map((course) => colored(course, colors[course.courseNo]));
}

const TERMS_LISTED = 4;
export const termsUntil = (now: number): Term[] => Array.from({ length: TERMS_LISTED }, (_, count) => termsBefore(currentTerm(now), count));

/** What the student can share: the courses of each term listed, the newest first. */
export function useSharedTerms(now: number): (SharedTerm & { term: Term })[] {
  const [{ deleted }] = store.useValue();
  return useMemo(
    () => termsUntil(now).map((term) => ({
      term, semester: `${term.year}${term.semester}`, courses: taken(term, now).filter(({ courseNo, withdrawn }) => !withdrawn && !deleted.has(courseNo)),
    })).filter(({ courses }) => courses.length),
    [deleted, now]
  );
}
