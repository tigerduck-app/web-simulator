import type { Feature } from '../features';
import type { Accent } from './accent';
import { phoneState } from './phoneState';

/** A mail the app stays quiet about (its MailMuteRule). */
export interface MuteRule {
  id: number;
  field: 'from' | 'toOrCc' | 'subject';
  op: 'contains' | 'is';
  value: string;
}

/** What the settings pages and the page menus switch, at the demo account's start. */
const DEFAULTS = {
  invertSlider: false,
  assignmentScores: false,
  assignmentReminders: true,
  liveActivity: true,
  mailSignedIn: true,
  librarySignedIn: true,
  mailNotifications: true,
  inboxNotifications: true,
  penPalNotifications: true,
  mailTextZoom: 100,
  /** How source code is shown. */
  codeWraps: true,
  codeNumbers: true,
  codeDark: true,
  codeSpaces: false,
  codeSize: 12,
  pinTodayCourses: false,
  /** The line of the current time in the class table. */
  marksNow: true,
  showClassroom: true,
  outlineRequiredCourses: false,
  showAllPeriods: false,
  showWithdrawnCourses: false,
  /** The class table's course names, as a multiple of their usual size. */
  courseNameSize: 1,
  englishCourseNames: true,
  englishClassroomNames: true,
  mandarinClassroomNames: 'original' as 'original' | 'pinyin' | 'translated',

  theme: 'system' as 'system' | 'light' | 'dark',
  visualPreset: 'default' as 'default' | 'iosInspired' | 'tat',
  accent: { stops: [0x007aff], style: 'linear', direction: 1 } as Accent,
  accentOnWidgets: false,
  accentOnLiveActivities: false,
  /** The id of one of the app's icons. */
  appIcon: 'default',
  /** The tab bar before More. */
  tabs: ['home', 'classTable', 'schoolMail', 'library'] as Feature[],

  schoolSignedIn: true,
  mailDisplayName: null as string | null,
  addressBar: 'top' as 'top' | 'bottom',
  pinMyself: true,
  guessDepartments: false,

  browserAppearance: 'automatic' as 'automatic' | 'light' | 'dark',
  /** The browser's zoom in percent and its desktop sites, by host. */
  browserZoom: {} as Readonly<Record<string, number>>,
  browserDesktopSites: [] as readonly string[],

  serverPush: true,

  quietHours: { on: false, start: 23 * 60, end: 7 * 60, days: [0, 1, 2, 3, 4, 5, 6] as readonly number[] },
  mutesBulletins: false,
  mutesMoodle: false,
  muteRules: [] as readonly MuteRule[],
  /** Moodle's preferences the student changed, as `method key`. */
  moodleNotifications: {} as Readonly<Record<string, boolean>>,
};
export type Settings = typeof DEFAULTS;

const store = phoneState<Settings>('Settings', () => DEFAULTS);
export const SettingsProvider = store.Provider;

export function useSettings() {
  const [settings, setSettings] = store.useValue();
  return {
    settings,
    set: <K extends keyof Settings>(key: K, value: Settings[K]) => setSettings((all) => ({ ...all, [key]: value })),
  };
}
