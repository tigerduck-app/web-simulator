import { createContext, createElement, useContext, useMemo, useState, type ReactNode } from 'react';
import { COURSES, courseOf } from '../../lib/demo';
import type { Locale } from '../../lib/i18n';
import { activitiesOf, coursesOf, nameOf, PEOPLE, TERMS, type Owner } from './table';

function useTablesState() {
  const [owner, setOwner] = useState<Owner>('own');
  const [term, setTerm] = useState(TERMS[0]);
  const [names, setNames] = useState<Readonly<Record<string, string>>>({});
  const [colors, setColors] = useState<Readonly<Record<string, string>>>({});
  /** Whom they keep no more, and what they call the others. */
  const [removed, setRemoved] = useState<ReadonlySet<Owner>>(() => new Set());
  const [nicknames, setNicknames] = useState<Readonly<Partial<Record<Owner, string>>>>({});
  /** Whether the sheet with the student's code is open. */
  const [isSharing, setSharing] = useState(false);
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(() => new Set());
  return useMemo(() => {
    const own = COURSES.filter(({ courseNo }) => !deleted.has(courseNo)).map((course) => ({ ...course, colorHex: colors[course.courseNo] ?? course.colorHex }));
    return {
      owner, show: setOwner, isSharing, share: () => setSharing(true), endSharing: () => setSharing(false),
      people: PEOPLE.filter(({ id }) => !removed.has(id)).map(({ id, name }) => ({ id, name: nicknames[id] ? { zh: nicknames[id], en: nicknames[id] } : name })),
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
      activities: owner === 'own' && term !== TERMS[0] ? [] : activitiesOf(owner),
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
  }, [owner, term, names, colors, deleted, removed, nicknames, isSharing]);
}

const Context = createContext<ReturnType<typeof useTablesState> | null>(null);
/** The class tables, for as long as the app runs. Home shows the courses of the student's own. */
export const TablesState = ({ children }: { children: ReactNode }) => createElement(Context.Provider, { value: useTablesState() }, children);
export function useTables() {
  const value = useContext(Context);
  if (!value) throw new Error('useTables needs TablesState above it');
  return value;
}
