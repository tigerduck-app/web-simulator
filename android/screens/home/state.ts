import { createContext, createElement, useContext, useMemo, useState, type ReactNode } from 'react';

export type Filter = 'incomplete' | 'all' | 'ignored';

function useHomeState() {
  const [filter, setFilter] = useState<Filter>('incomplete');
  const [ignored, setIgnored] = useState<ReadonlySet<string>>(() => new Set());
  const [ignoredCourses, setIgnoredCourses] = useState<ReadonlySet<string>>(() => new Set());
  const [switches, setSwitches] = useState({ invertSlider: false, reminders: true, liveUpdates: true });
  return useMemo(() => {
    const toggle = (set: typeof setIgnored) => (id: string) => set((last) => {
      const next = new Set(last);
      if (!next.delete(id)) next.add(id);
      return next;
    });
    return {
      filter, setFilter, ignored, toggleIgnored: toggle(setIgnored), ignoredCourses, toggleIgnoredCourse: toggle(setIgnoredCourses),
      switches, turn: (name: keyof typeof switches) => setSwitches((last) => ({ ...last, [name]: !last[name] })),
    };
  }, [filter, ignored, ignoredCourses, switches]);
}

const Context = createContext<ReturnType<typeof useHomeState> | null>(null);
/** What Home remembers for as long as the app runs, its page left or not. */
export const HomeState = ({ children }: { children: ReactNode }) => createElement(Context.Provider, { value: useHomeState() }, children);
export function useHome() {
  const value = useContext(Context);
  if (!value) throw new Error('useHome needs HomeState above it');
  return value;
}
