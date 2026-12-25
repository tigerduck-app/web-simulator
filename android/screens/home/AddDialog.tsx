import { useEffect, useRef, useState } from 'react';
import { FEATURES } from '../../lib/features';
import { useLocale } from '../../lib/i18n';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon, type IconName } from '../../ui/Icon';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { missingKinds, missingShortcuts, TITLES, withShortcut } from './sections';
import { useHome } from './state';

const ICONS = { today: icon('HourglassBottom'), assignments: icon('CheckCircle'), quick: icon('GridView') };

/** What can be added to Home (AddSectionDialog): sections it lacks, one of the student's own, and shortcuts. A tap adds and closes. */
export function AddDialog({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t } = useLocale();
  const { sections, setSections } = useHome();
  const [name, setName] = useState('');
  const next = useRef(1);
  const idOf = () => `added-${next.current++}`;
  useEffect(() => {
    if (isOpen) setName('');
  }, [isOpen]);
  const add = (change: Parameters<typeof setSections>[0]) => {
    setSections(change);
    onClose();
  };
  const kinds = missingKinds(sections);
  const shortcuts = missingShortcuts(sections);
  const title = name.trim();
  return (
    <Dialog isOpen={isOpen} title={t('home_add_section_title')} dismiss={t('action_cancel')} onDismiss={onClose}>
      <div className="add">
        {kinds.length ? <Text of="label-medium">{t('home_builtin_sections')}</Text> : null}
        {kinds.length ? (
          <div className="add-rows">
            {kinds.map((kind) => (
              <AddRow
                key={kind}
                icon={ICONS[kind]}
                label={t(kind === 'today' ? 'home_section_today_courses' : TITLES[kind])}
                onAdd={() => add((all) => [...all, { id: kind === 'quick' ? idOf() : kind, kind, shortcuts: [] }])}
              />
            ))}
          </div>
        ) : null}
        <Text of="label-medium">{t('home_custom_section')}</Text>
        <div className="add-own">
          <TextField label={t('home_section_name')} value={name} onChange={setName} />
          <Pressable className="icon-button accent" aria-label={t('action_add')} disabled={!title} onClick={() => add((all) => [...all, { id: idOf(), kind: 'custom', title, shortcuts: [] }])}><Icon name={icon('AddCircle')} /></Pressable>
        </div>
        <Text of="label-medium">{t('home_section_add_quick_features')}</Text>
        {shortcuts.length
          ? <div className="add-rows">{shortcuts.map((feature) => <AddRow key={feature} icon={FEATURES[feature].icon} label={t(FEATURES[feature].name)} onAdd={() => add((all) => withShortcut(all, feature, idOf()))} />)}</div>
          : <Text of="body-medium" className="add-none">{t('home_section_all_widgets_added')}</Text>}
      </div>
    </Dialog>
  );
}

const AddRow = ({ icon: name, label, onAdd }: { icon: IconName; label: string; onAdd: () => void }) => (
  <Pressable className="add-row" onClick={onAdd}>
    <Icon name={name} size={20} />
    <Text of="body-medium">{label}</Text>
    <Icon name={icon('AddCircle')} size={18} />
  </Pressable>
);
