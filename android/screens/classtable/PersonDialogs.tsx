import { useEffect, useRef, useState } from 'react';
import { text } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { Dialog } from '../../ui/Dialog';
import { TextField } from '../../ui/TextField';
import { useTables } from './state';
import { OWN_NAME, PEOPLE, type Owner } from './table';

/** Gives somebody another name on this phone (ImportedPersonDialogs.kt). Without one they have their own again. */
export function PersonNameDialog({ who, onClose }: { who?: Owner; onClose: () => void }) {
  const { t, locale } = useLocale();
  const { people, ownName, callOwn, callPerson } = useTables();
  const last = useRef(who);
  if (who) last.current = who;
  const id = last.current ?? 'own';
  const first = id === 'own' ? OWN_NAME : text(PEOPLE.find((one) => one.id === id)!.name, locale);
  const now = id === 'own' ? ownName : text(people.find((one) => one.id === id)?.name, locale);
  const [name, setName] = useState('');
  useEffect(() => {
    if (who) setName(now === first ? '' : now);
  }, [who]);
  const save = () => {
    if (id === 'own') callOwn(name.trim());
    else callPerson(id, name.trim());
    onClose();
  };
  return (
    <Dialog isOpen={who !== undefined} title={t('class_table_rename_title')} confirm={{ label: t('action_save'), onConfirm: save }} dismiss={t('action_cancel')} onDismiss={onClose}>
      <TextField label={t('class_table_nickname')} hint={first} isFirst value={name} onChange={setName} />
    </Dialog>
  );
}

/** Asks before a class table is taken away (ImportedPersonDeleteDialog). */
export function RemoveDialog({ who, onClose }: { who?: Exclude<Owner, 'own'>; onClose: () => void }) {
  const { t, locale } = useLocale();
  const { people, removePerson } = useTables();
  const name = useRef('');
  if (who) name.current = text(people.find(({ id }) => id === who)?.name, locale) || name.current;
  return (
    <Dialog
      isOpen={who !== undefined} title={t('class_table_remove_confirm', name.current)} dismiss={t('action_cancel')} onDismiss={onClose}
      confirm={{ label: t('action_remove'), isRisky: true, onConfirm: () => { if (who) removePerson(who); onClose(); } }}
    />
  );
}
