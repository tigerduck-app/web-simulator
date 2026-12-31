import type { Locale } from '../../lib/i18n';
import { phoneState } from '../../lib/phoneState';

export type StorageKind = 'moodleFiles' | 'moodleData' | 'mailAttachments' | 'mailCache' | 'mail' | 'browserDownloads' | 'websiteData';

/** What the demo account has fetched by itself on the reference device, in bytes; the simulator itself stores nothing. */
const FETCHED = { zh: { moodleData: 11300, mailCache: 9300 }, en: { moodleData: 11600, mailCache: 9600 } };
/** What the members of a course add to its Moodle data. */
const COURSE_BYTES = 14400;
/** What the app keeps of a mail once it was opened, measured with the first. */
const MAIL_BYTES = 2300;
/** The index of the mails for its search, which the app makes as soon as the mailbox is open and counts among them. */
const INDEX_BYTES = 28672;
const store = phoneState('Storage', () => ({ lists: true, moodle: true, index: false, courses: [] as string[], mails: [] as number[] }));
export const StorageProvider = store.Provider;

/** Takes note that a mail was opened. */
export function useKeepMail() {
  const [, set] = store.useValue();
  return (id: number) => set((all) => (all.mails.includes(id) ? all : { ...all, mails: [...all.mails, id] }));
}

/** Takes note that a course's members were opened. */
export function useKeepMembers() {
  const [, set] = store.useValue();
  return (course: string) => set((all) => (all.courses.includes(course) ? all : { ...all, courses: [...all.courses, course] }));
}

/** The mailbox keeps its lists, and their index, as it loads them: one who signs in again has them back. */
export function useKeepLists() {
  const [, set] = store.useValue();
  return () => set((all) => ({ ...all, lists: true, index: true }));
}

const CLEARED: Partial<Record<StorageKind, object>> = { moodleData: { moodle: false, courses: [] }, mailCache: { lists: false }, mail: { index: false, mails: [] } };

export function useStorage(locale: Locale) {
  const [kept, set] = store.useValue();
  const sizes: Record<StorageKind, number> = {
    moodleFiles: 0,
    moodleData: (kept.moodle ? FETCHED[locale].moodleData : 0) + kept.courses.length * COURSE_BYTES,
    mailAttachments: 0,
    mailCache: kept.lists ? FETCHED[locale].mailCache : 0,
    mail: (kept.index ? INDEX_BYTES : 0) + kept.mails.length * MAIL_BYTES,
    browserDownloads: 0,
    websiteData: 0,
  };
  return {
    sizes,
    total: Object.values(sizes).reduce((sum, size) => sum + size, 0),
    clear: (kind: StorageKind) => set((all) => ({ ...all, ...CLEARED[kind] })),
  };
}
