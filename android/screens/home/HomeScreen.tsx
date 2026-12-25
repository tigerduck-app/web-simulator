import { useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { icon, Icon } from '../../ui/Icon';
import { Menu } from '../../ui/Menu';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { clock, MINUTE_MS, useNow } from '../../lib/time';
import { Assignments } from './Assignments';
import { useHome } from './state';
import { TimeMachine } from './TimeMachine';

/** Home (HomeScreen.kt): the greeting, the time machine and the assignments. */
export function HomeScreen() {
  const { t } = useLocale();
  const { switches, turn } = useHome();
  const [hasMenu, setMenu] = useState(false);
  const hour = parseInt(clock(useNow(MINUTE_MS)), 10);
  const greeting = hour < 6 ? t('greeting_very_early') : hour < 12 ? t('greeting_morning') : hour < 18 ? t('greeting_afternoon') : t('greeting_evening');
  return (
    <main className="page home">
      <header className="page-header">
        <Text of="title-large" className="page-title">{greeting}</Text>
        <span className="menu-place">
          <Pressable className="icon-button" aria-label={t('home_more_actions')} aria-expanded={hasMenu} onClick={() => setMenu(true)}><Icon name={icon('MoreVert')} /></Pressable>
          <Menu
            isOpen={hasMenu}
            className="menu-of-page"
            onClose={() => setMenu(false)}
            sections={[
              [{ label: t('home_edit'), icon: icon('Edit'), onSelect: () => {} }],
              [
                { label: t('settings_invert_slider_direction'), checked: switches.invertSlider, onSelect: () => turn('invertSlider') },
                { label: t('settings_assignment_due_reminder'), checked: switches.reminders, onSelect: () => turn('reminders') },
                { label: t('live_activity_channel_name'), checked: switches.liveUpdates, onSelect: () => turn('liveUpdates') },
              ],
              [{ label: t('action_settings'), icon: icon('Settings'), onSelect: () => {} }],
            ]}
          />
        </span>
      </header>
      <TimeMachine />
      <Assignments />
    </main>
  );
}
