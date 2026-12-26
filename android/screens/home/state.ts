import { createContext, createElement, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { FIRST, type Section } from './sections';

export type Filter = 'incomplete' | 'all' | 'ignored';

function useHomeState() {
  const [filter, setFilter] = useState<Filter>('incomplete');
  const [ignored, setIgnored] = useState<ReadonlySet<string>>(() => new Set());
  const [ignoredCourses, setIgnoredCourses] = useState<ReadonlySet<string>>(() => new Set());
  const [switches, setSwitches] = useState({ invertSlider: false, reminders: true, liveUpdates: true, flipToPass: false });
  const [sections, setSections] = useState<readonly Section[]>(FIRST);
  /** Every Home that is open adds to the same sections. */
  const added = useRef(0);
  return useMemo(() => {
    const toggle = (set: typeof setIgnored) => (id: string) => set((last) => {
      const next = new Set(last);
      if (!next.delete(id)) next.add(id);
      return next;
    });
    return {
      filter, setFilter, ignored, toggleIgnored: toggle(setIgnored), ignoredCourses, toggleIgnoredCourse: toggle(setIgnoredCourses),
      sections, setSections, newId: () => `added-${(added.current += 1)}`, switches, turn: (name: keyof typeof switches) => setSwitches((last) => ({ ...last, [name]: !last[name] })),
    };
  }, [filter, ignored, ignoredCourses, sections, switches]);
}

const Context = createContext<ReturnType<typeof useHomeState> | null>(null);
/** What Home remembers for as long as the app runs, its page left or not. */
export const HomeState = ({ children }: { children: ReactNode }) => createElement(Context.Provider, { value: useHomeState() }, children);
export function useHome() {
  const value = useContext(Context);
  if (!value) throw new Error('useHome needs HomeState above it');
  return value;
}
