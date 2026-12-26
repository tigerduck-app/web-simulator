import { createContext, createElement, useContext, useMemo, useState, type ReactNode } from 'react';
import demo from '../../demo/demo.json' with { type: 'json' };
import { demoTime } from '../../lib/demo.ts';
import { HOUR_MS } from '../../lib/time.ts';

/** What the school announces, in its own language in every language of the app. */
export interface Bulletin {
  id: string;
  title: string;
  org: string;
  summary: string;
  tags: readonly string[];
  at: number;
}
/** The demo's bulletins, the latest first. Their times are in UTC. */
export const bulletinsOf = (now: number): Bulletin[] => (demo.bulletins as { title: string; org: string; summary: string; tags: string[]; postedAt: string }[])
  .map(({ title, org, summary, tags, postedAt }, i) => ({ id: String(i), title, org, summary, tags, at: demoTime(postedAt.slice(0, 16), now) + 8 * HOUR_MS })).sort((a, b) => b.at - a.at);
/** Whether one has what is searched for (matchesSearch). */
export const hasWords = ({ title, summary }: Bulletin, words: string) => [title, summary].some((one) => one.toLowerCase().includes(words.trim().toLowerCase()));

function useBulletinState() {
  const [read, setRead] = useState<ReadonlySet<string>>(() => new Set());
  return useMemo(() => ({
    read,
    markRead: (ids: readonly string[]) => setRead((all) => (ids.every((id) => all.has(id)) ? all : new Set([...all, ...ids]))),
    toggleRead: (id: string) => setRead((all) => new Set(all.has(id) ? [...all].filter((one) => one !== id) : [...all, id])),
  }), [read]);
}
const Context = createContext<ReturnType<typeof useBulletinState> | null>(null);
/** Which bulletins are read, for as long as the app runs. */
export const BulletinState = ({ children }: { children: ReactNode }) => createElement(Context.Provider, { value: useBulletinState() }, children);
export function useBulletins() {
  const value = useContext(Context);
  if (!value) throw new Error('useBulletins needs BulletinState above it');
  return value;
}
