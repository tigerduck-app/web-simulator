import { fileSize } from '../../lib/fileSize';
import type { Locale } from '../../lib/i18n';
import { phoneState } from '../../lib/phoneState';

export type StorageKind = 'moodleFiles' | 'moodleData' | 'mailAttachments' | 'mailCache' | 'mail' | 'browserDownloads' | 'websiteData';

/** What the demo account keeps on the reference device, in bytes; the simulator itself stores nothing. */
const DEMO_BYTES: Record<StorageKind, number> = { moodleFiles: 0, moodleData: 2263, mailAttachments: 0, mailCache: 2407, mail: 0, browserDownloads: 0, websiteData: 0 };
/** What the app keeps of each demo mail once it was opened, the oldest first. */
const MAIL_BYTES = { zh: [1196, 580, 821, 566, 903], en: [1210, 571, 837, 567, 927] };
/** One a visitor wrote is as short as the shortest of them. */
const SHORT_BYTES = 570;
/** The index of the mails for its search, which the app makes as soon as the mailbox is open and counts among them. */
const INDEX_BYTES = 20480;
const store = phoneState('Storage', () => ({ sizes: DEMO_BYTES, mails: [] as number[] }));
export const StorageProvider = store.Provider;

/** Takes note that a mail was opened. */
export function useKeepMail() {
  const [, set] = store.useValue();
  return (id: number) => set((all) => (all.mails.includes(id) ? all : { ...all, mails: [...all.mails, id] }));
}

/** The mailbox keeps its lists, and their index, as it loads them: one who signs in again has them back. */
export function useKeepLists() {
  const [, set] = store.useValue();
  return () => set((all) => ({ ...all, sizes: { ...all.sizes, mailCache: DEMO_BYTES.mailCache, mail: INDEX_BYTES } }));
}

export function useStorage(locale: Locale) {
  const [{ sizes: others, mails }, set] = store.useValue();
  const sizes = { ...others, mail: mails.reduce((sum, id) => sum + (MAIL_BYTES[locale][id] ?? SHORT_BYTES), others.mail) };
  return {
    sizes,
    total: Object.values(sizes).reduce((sum, size) => sum + size, 0),
    clear: (kind: StorageKind) => set((all) => ({ mails: kind === 'mail' ? [] : all.mails, sizes: { ...all.sizes, [kind]: 0 } })),
  };
}

export const bytes = (size: number, locale: Locale) => (size ? fileSize(size, locale) : locale === 'zh' ? '0 KB' : 'Zero KB');
