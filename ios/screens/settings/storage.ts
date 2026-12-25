import type { Locale } from '../../lib/i18n';
import { phoneState } from '../../lib/phoneState';

export type StorageKind = 'moodleFiles' | 'moodleData' | 'mailAttachments' | 'mailCache' | 'mail' | 'browserDownloads' | 'websiteData';

/** What the demo account keeps on the reference device, in bytes; the simulator itself stores nothing. */
const DEMO_BYTES: Record<StorageKind, number> = { moodleFiles: 0, moodleData: 2300, mailAttachments: 0, mailCache: 2100, mail: 0, browserDownloads: 0, websiteData: 0 };
const store = phoneState('Storage', () => DEMO_BYTES);
export const StorageProvider = store.Provider;

/** What the mailbox downloads once it is opened. */
const MAIL_BYTES = 20400;

export function useStorage() {
  const [sizes, setSizes] = store.useValue();
  return { sizes, total: Object.values(sizes).reduce((sum, size) => sum + size, 0), clear: (kind: StorageKind) => setSizes((all) => ({ ...all, [kind]: 0 })), keepMail: () => setSizes((all) => ({ ...all, mail: MAIL_BYTES })) };
}

/** Apple's ByteCountFormatter for the sizes that come up here. */
export const bytes = (size: number, locale: Locale) => (size || locale === 'zh' ? `${Math.round(size / 1000)} KB` : 'Zero KB');
