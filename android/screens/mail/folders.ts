import { useLocale } from '../../lib/i18n';
import type { Folder } from './mailbox';

/** What the app calls a folder (SpecialFolder.labelRes). */
export function useFolderName() {
  const { t } = useLocale();
  const names: Record<Folder | 'all', string> = {
    all: t('school_mail_folder_all'), inbox: t('school_mail_folder_inbox'), sent: t('school_mail_folder_sent'), drafts: t('school_mail_folder_drafts'), junk: t('school_mail_folder_junk'), trash: t('school_mail_folder_trash'),
  };
  return (folder: Folder | 'all') => names[folder];
}
