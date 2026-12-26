import { createContext, createElement, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

/** In the app the demo's files are there at once. Here the ring stays long enough to be seen, and to be stopped. */
const FETCH_MS = 500;

function useMoodleState() {
  const [read, setRead] = useState<ReadonlySet<number>>(() => new Set());
  const [isPinned, setPinned] = useState(true);
  /** The files on their way and those there, by whose they are and their name. */
  const [files, setFiles] = useState<Readonly<Record<string, 'coming' | 'here'>>>({});
  const timers = useRef(new Map<string, number>());
  useEffect(() => () => timers.current.forEach((timer) => clearTimeout(timer)), []);
  return useMemo(() => {
    const set = (key: string, to?: 'coming' | 'here') => setFiles(({ [key]: _, ...others }) => (to ? { ...others, [key]: to } : others));
    const stop = (key: string) => {
      clearTimeout(timers.current.get(key));
      timers.current.delete(key);
      set(key);
    };
    return {
      /** The discussions that the student has opened. */
      read,
      open: (id: number) => setRead((all) => (all.has(id) ? all : new Set(all).add(id))),
      isPinned, setPinned,
      files, stop,
      /** Fetches a file, and says so when it is there. */
      fetch: (key: string, onHere: () => void) => {
        clearTimeout(timers.current.get(key));
        set(key, 'coming');
        timers.current.set(key, window.setTimeout(() => {
          timers.current.delete(key);
          set(key, 'here');
          onHere();
        }, FETCH_MS));
      },
    };
  }, [read, isPinned, files]);
}
const Context = createContext<ReturnType<typeof useMoodleState> | null>(null);
/** What the student did in Moodle's pages, for as long as the app runs. */
export const MoodleState = ({ children }: { children: ReactNode }) => createElement(Context.Provider, { value: useMoodleState() }, children);
export function useMoodle() {
  const value = useContext(Context);
  if (!value) throw new Error('useMoodle needs MoodleState above it');
  return value;
}
