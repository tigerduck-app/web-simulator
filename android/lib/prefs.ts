import { createContext, createElement, useContext, useMemo, useState, type ReactNode } from 'react';
import { solid } from './color';
import { TABS } from './features';
import type { Locale } from './i18n';

/** What the notification that counts down shows, and when. */
export const LIVE = { inClass: true, soon: true, assignment: true, soundInClass: false, soundSoon: true, soundAssignment: true, onLockScreen: false, assignmentLead: 480, classLead: 15 };

/** What the student has set, as a new install has it. */
const DEFAULTS = {
  /** The bar's tabs, More aside. */
  tabs: TABS,
  /** The building of empty classrooms that was picked last. */
  building: null as string | null,
  /** Links open in the app's own browser, not in the phone's. */
  opensLinksInApp: false,
  /** What that browser keeps of each site, and how it shows them all. */
  browserZoom: {} as Readonly<Record<string, number>>,
  desktopSites: [] as readonly string[],
  browserLook: 'light' as 'auto' | 'light' | 'dark',
  accent: solid('#007AFF'),
  /** The accent is the wallpaper's instead. */
  followsWallpaper: false,
  gradientOnWidgets: false,
  look: 'TigerDuck' as 'TigerDuck' | 'TAT',
  theme: 'system' as 'system' | 'dark' | 'light',
  /** Of the app and of its widgets: how large all is, and how large the letters are besides. */
  sizes: { appUi: 1, appText: 1, widgetUi: 1, widgetText: 1 },
  courseNameSize: 1,
  /** Without one the app speaks what the host has it speak, as if that had been picked. */
  language: null as null | 'system' | Locale,
  icon: 'default' as 'default' | 'tigerduck' | 'naihu' | 'christmas',
  /** So long before it is due an assignment is told of. */
  reminders: ['48h', '24h', '8h', '2h', '1h', '30m'] as readonly string[],
  live: LIVE,
  haptics: {} as Readonly<Record<string, { strength: number; length: number }>>,
  rotation: 'auto' as 'auto' | 'enabled' | 'disabled',
  analytics: false,
  sync: { courses: true, push: true, table: true, assignments: true, reminders: true, live: true },
  /** The sign-in asks for letters on the phone's usual keyboard, as it does from the start where the phone has a real one. */
  standardKeyboard: true,
  pinsToday: false,
  showsRooms: true,
  outlinesRequired: false,
  showsAllPeriods: false,
  showsWithdrawn: false,
  shortNames: true,
  shortRooms: true,
  mandarinRooms: 'original' as 'original' | 'pinyin' | 'translated',
  mailName: null as string | null,
  mailNotifies: true,
  mailQuiet: false,
  mailQuietDays: [1, 2, 3, 4, 5, 6, 7] as readonly number[],
  mailMuted: [] as readonly string[],
  /** What of the kept files was deleted since the app started. */
  cleared: [] as readonly string[],
};
export type Prefs = typeof DEFAULTS;

function usePrefsState() {
  const [prefs, setPrefs] = useState<Readonly<Prefs>>(DEFAULTS);
  return useMemo(() => ({ prefs, set: (change: Partial<Prefs>) => setPrefs((all) => ({ ...all, ...change })) }), [prefs]);
}
const Context = createContext<ReturnType<typeof usePrefsState> | null>(null);
/** The app's settings, for as long as it runs. */
export const PrefsState = ({ children }: { children: ReactNode }) => createElement(Context.Provider, { value: usePrefsState() }, children);
export function usePrefs() {
  const value = useContext(Context);
  if (!value) throw new Error('usePrefs needs PrefsState above it');
  return value;
}
