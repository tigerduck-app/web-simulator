import { k } from '../../lib/i18n.ts';

export type Kind = 'moodleFiles' | 'moodleData' | 'mailFiles' | 'tableImages' | 'mailCache' | 'mailBodies' | 'siteData';
interface KindFacts {
  name: string;
  /** What a fresh demo account has of it. */
  size: number;
  /** It asks before it deletes: the title, the words and the button. */
  asks?: readonly [title: string, message: string, confirm: string];
}
export const KINDS: Record<Kind, KindFacts> = {
  moodleFiles: { name: k('settings_downloaded_files_moodle'), size: 0 },
  moodleData: { name: k('settings_storage_moodle_data'), size: 0 },
  mailFiles: { name: k('settings_downloaded_files_mail'), size: 0 },
  tableImages: { name: k('settings_downloaded_files_images'), size: 0 },
  mailCache: { name: k('school_mail_cache_size'), size: 0 },
  mailBodies: { name: k('school_mail_storage_title'), size: 0, asks: [k('school_mail_storage_delete_title'), k('school_mail_storage_delete_message'), k('school_mail_delete')] },
  siteData: { name: k('settings_storage_browser_data'), size: 26_020, asks: [k('settings_storage_browser_data_delete_title'), k('settings_storage_browser_data_delete_message'), k('action_delete')] },
};
export const DOWNLOADED: readonly Kind[] = ['moodleFiles', 'moodleData', 'mailFiles', 'tableImages'];

/** A size as Android writes it, in steps of a thousand. */
export function sizeOf(bytes: number): string {
  const units = ['B', 'kB', 'MB', 'GB'];
  let [value, at] = [bytes, 0];
  while (value > 900 && at < units.length - 1) {
    value /= 1000;
    at += 1;
  }
  return `${at === 0 ? value : value < 1 || value < 10 ? value.toFixed(2) : value < 100 ? value.toFixed(1) : value.toFixed(0)} ${units[at]}`;
}
