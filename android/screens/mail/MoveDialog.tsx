import { useRef } from 'react';
import { useLocale } from '../../lib/i18n';
import { Dialog } from '../../ui/Dialog';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { useFolderName } from './folders';
import { FOLDERS, useMail, type Message } from './mailbox';

/** Asks which folder a mail goes to. */
export function MoveDialog({ mail, onClose, onMoved }: { mail?: Message; onClose: () => void; onMoved?: () => void }) {
  const { t } = useLocale();
  const { change } = useMail();
  const nameOf = useFolderName();
  const last = useRef(mail);
  if (mail) last.current = mail;
  return (
    <Dialog isOpen={mail !== undefined} title={t('school_mail_move_to')} dismiss={t('action_cancel')} onDismiss={onClose}>
      {FOLDERS.filter((one) => one !== last.current?.folder).map((folder) => (
        <Pressable key={folder} className="text-button dialog-choice" onClick={() => { change(mail!.id, { folder }); onClose(); onMoved?.(); }}><Text of="label-large">{nameOf(folder)}</Text></Pressable>
      ))}
    </Dialog>
  );
}
