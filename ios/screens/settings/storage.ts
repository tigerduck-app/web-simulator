import { fileSize } from '../../lib/fileSize';
import type { Locale } from '../../lib/i18n';
import { phoneState } from '../../lib/phoneState';

export type StorageKind = 'moodleFiles' | 'moodleData' | 'mailAttachments' | 'mailCache' | 'mail' | 'browserDownloads' | 'websiteData';

/** What the demo account keeps on the reference device, in bytes; the simulator itself stores nothing. */
const DEMO_BYTES: Record<StorageKind, number> = { moodleFiles: 0, moodleData: 2263, mailAttachments: 0, mailCache: 2407, mail: 0, browserDownloads: 0, websiteData: 0 };
/** What the app keeps of each demo mail once it was opened, by the mail's id: the oldest is 0. */
const MAIL_BYTES = { zh: [1196, 580, 821, 566, 903], en: [1210, 571, 837, 567, 927] };
const store = phoneState('Storage', () => ({ sizes: DEMO_BYTES, mails: [] as number[] }));
export const StorageProvider = store.Provider;

/** Takes note that a mail was opened. */
export function useKeepMail() {
  const [, set] = store.useValue();
  return (id: number) => set((all) => (all.mails.includes(id) ? all : { ...all, mails: [...all.mails, id] }));
}

export function useStorage(locale: Locale) {
  const [{ sizes: others, mails }, set] = store.useValue();
  const sizes = { ...others, mail: mails.reduce((sum, id) => sum + (MAIL_BYTES[locale][id] ?? 0), 0) };
  return {
    sizes,
    total: Object.values(sizes).reduce((sum, size) => sum + size, 0),
    clear: (kind: StorageKind) => set((all) => (kind === 'mail' ? { ...all, mails: [] } : { ...all, sizes: { ...all.sizes, [kind]: 0 } })),
  };
}

export const bytes = (size: number, locale: Locale) => (size ? fileSize(size, locale) : locale === 'zh' ? '0 KB' : 'Zero KB');
