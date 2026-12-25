import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useBack } from '../../lib/back';
import { useFinger } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { useNav } from '../../lib/nav';
import { clock, MINUTE_MS, useNow } from '../../lib/time';
import { icon, Icon } from '../../ui/Icon';
import { Menu } from '../../ui/Menu';
import { TabPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { AddDialog } from './AddDialog';
import { Assignments } from './Assignments';
import { EditableSections } from './EditableSections';
import type { Section } from './sections';
import { Shortcuts } from './Shortcuts';
import { useHome } from './state';
import { TimeMachine } from './TimeMachine';

/** Home (HomeScreen.kt): the greeting and the sections the student has, browsed or arranged. */
export function HomeScreen() {
  const { t } = useLocale();
  const { route, push } = useNav();
  const { sections, switches, turn } = useHome();
  const [hasMenu, setMenu] = useState(false);
  const [isEditing, setEditing] = useState(false);
  const [isAdding, setAdding] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const page = useRef<HTMLElement>(null);
  useBack(isEditing, () => setEditing(false));
  // Left for another page while it is arranged, Home comes back as it is browsed, at its top.
  useEffect(() => {
    if (route === 'home' || !isEditing) return;
    setEditing(false);
    page.current!.scrollTop = 0;
  }, [route]);

  const hour = parseInt(clock(useNow(MINUTE_MS)), 10);
  const greeting = hour < 6 ? t('greeting_very_early') : hour < 12 ? t('greeting_morning') : hour < 18 ? t('greeting_afternoon') : t('greeting_evening');
  const actions = isEditing ? (
    <>
      <Pressable className="icon-button plain" aria-label={t('home_add_section_title')} onClick={() => setAdding(true)}><Icon name={icon('Add')} /></Pressable>
      <Pressable className="text-button" onClick={() => setEditing(false)}><Text of="label-large">{t('action_done')}</Text></Pressable>
    </>
  ) : (
    <>
      <Pressable ref={more} className="icon-button" aria-label={t('home_more_actions')} aria-expanded={hasMenu} onClick={() => setMenu(true)}><Icon name={icon('MoreVert')} /></Pressable>
      <Menu
        isOpen={hasMenu}
        from={more}
        className="menu-of-page"
        onClose={() => setMenu(false)}
        sections={[
          [{ label: t('home_edit'), icon: icon('Edit'), onSelect: () => setEditing(true) }],
          [
            { label: t('settings_invert_slider_direction'), checked: switches.invertSlider, onSelect: () => turn('invertSlider') },
            { label: t('settings_assignment_due_reminder'), checked: switches.reminders, onSelect: () => turn('reminders') },
            { label: t('live_activity_channel_name'), checked: switches.liveUpdates, onSelect: () => turn('liveUpdates') },
          ],
          [{ label: t('action_settings'), icon: icon('Settings'), onSelect: () => push('settings/home') }],
        ]}
      />
    </>
  );
  return (
    <TabPage ref={page} title={greeting} actions={actions} className="home">
      {isEditing
        ? <EditableSections page={page} onAdd={() => setAdding(true)} />
        : sections.map((section) => <Browsed key={section.id} onEdit={() => setEditing(true)}><Content section={section} onAdd={() => setAdding(true)} /></Browsed>)}
      <AddDialog isOpen={isAdding} onClose={() => setAdding(false)} />
    </TabPage>
  );
}

function Content({ section, onAdd }: { section: Section; onAdd: () => void }) {
  if (section.kind === 'today') return <TimeMachine />;
  if (section.kind === 'assignments') return <Assignments />;
  return <Shortcuts section={section} onAdd={onAdd} />;
}

/** A section as it is browsed: a long press on it, but not on a control in it, starts to arrange them. */
function Browsed({ onEdit, children }: { onEdit: () => void; children: ReactNode }) {
  const { handlers } = useFinger({
    onHold: ({ target }) => {
      if (!(target as Element).closest('button, [role=slider]')) onEdit();
    },
  });
  return <div {...handlers}>{children}</div>;
}
