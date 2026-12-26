import { createContext, createElement, useContext, useMemo, useState, type ReactNode } from 'react';
import { COURSES, courseOf } from '../../lib/demo';
import type { Locale } from '../../lib/i18n';
import { activitiesOf, coursesOf, FIRST_CLUBS, nameOf, OWN_NAME, PEOPLE, TERMS, type Owner } from './table';

/** Where somebody stands: among those that a double tap on the tab goes through, in the menu of a long press, or apart. */
export type Placement = 'rotation' | 'menu' | 'other';
export interface Placed {
  id: Exclude<Owner, 'own'>;
  placement: Placement;
}
export type Shared = 'classTable' | 'clubs' | 'assignments';

function useTablesState() {
  const [owner, setOwner] = useState<Owner>('own');
  const [term, setTerm] = useState(TERMS[0]);
  const [names, setNames] = useState<Readonly<Record<string, string>>>({});
  const [colors, setColors] = useState<Readonly<Record<string, string>>>({});
  /** Whom they keep no more, and what they call the others. */
  const [removed, setRemoved] = useState<ReadonlySet<Owner>>(() => new Set());
  const [nicknames, setNicknames] = useState<Readonly<Partial<Record<Owner, string>>>>({});
  const [placements, setPlacements] = useState<readonly Placed[]>(() => PEOPLE.map(({ id }) => ({ id, placement: 'rotation' })));
  const [ownName, setOwnName] = useState('');
  /** Which sheet with a code of the student's is open. */
  const [sharing, setSharing] = useState<'penPal' | 'export'>();
  /** What of the class table's own lies over the page. */
  const [opened, open] = useState<'scanner' | 'clubs' | 'course'>();
  const [clubs, setClubs] = useState(FIRST_CLUBS);
  /** What the pen pal may see. */
  const [allowed, setAllowed] = useState<Readonly<Record<Shared, boolean>>>({ classTable: true, clubs: true, assignments: true });
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(() => new Set());
  return useMemo(() => {
    const own = COURSES.filter(({ courseNo }) => !deleted.has(courseNo)).map((course) => ({ ...course, colorHex: colors[course.courseNo] ?? course.colorHex }));
    return {
      owner, show: setOwner, opened, open, sharing, share: setSharing, endSharing: () => setSharing(undefined),
      ownName: ownName || OWN_NAME, callOwn: setOwnName, clubs, setClubs, allowed, allow: (what: Shared) => setAllowed((all) => ({ ...all, [what]: !all[what] })),
      people: placements.filter(({ id }) => !removed.has(id)).map(({ id, placement }) => ({ id, placement, name: nicknames[id] ? { zh: nicknames[id], en: nicknames[id] } : PEOPLE.find((one) => one.id === id)!.name })),
      place: setPlacements,
      callPerson: (id: Owner, name: string) => setNicknames((all) => ({ ...all, [id]: name })),
      removePerson: (id: Owner) => {
        setRemoved((all) => new Set(all).add(id));
        setOwner((now) => (now === id ? 'own' : now));
      }, own, term, setTerm,
      /** What the student calls their courses, by course code. */
      names,
      /** What an assignment's course is called: as on the class table while it is on there, else by its own name (assignmentCourseName). */
      courseName: (courseNo: string, locale: Locale) => nameOf(courseOf(courseNo)!, deleted.has(courseNo) ? {} : names, locale),
      // The demo account has courses in this term alone, and so do the people it keeps.
      courses: owner !== 'own' ? coursesOf(owner) : term === TERMS[0] ? own : [],
      activities: owner === 'own' && term !== TERMS[0] ? [] : activitiesOf(owner, clubs),
      rename: (courseNo: string, name?: string) => setNames(({ [courseNo]: _, ...others }) => (name ? { ...others, [courseNo]: name } : others)),
      paint: (courseNo: string, color: string) => setColors((all) => ({ ...all, [courseNo]: color })),
      remove: (courseNo: string) => setDeleted((all) => new Set(all).add(courseNo)),
      /** Has the shown term as the school gave it, without what the student did to it. Only this one has courses to do something to. */
      reset: (what?: 'colors') => {
        if (what) return setColors({});
        if (term !== TERMS[0]) return;
        setNames({});
        setColors({});
        setDeleted(new Set());
      },
    };
  }, [owner, term, names, colors, deleted, removed, nicknames, sharing, opened, placements, ownName, clubs, allowed]);
}

const Context = createContext<ReturnType<typeof useTablesState> | null>(null);
/** The class tables, for as long as the app runs. Home shows the courses of the student's own. */
export const TablesState = ({ children }: { children: ReactNode }) => createElement(Context.Provider, { value: useTablesState() }, children);
export function useTables() {
  const value = useContext(Context);
  if (!value) throw new Error('useTables needs TablesState above it');
  return value;
}
