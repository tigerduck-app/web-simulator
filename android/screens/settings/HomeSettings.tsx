import { useLocale } from '../../lib/i18n';
import { useNav } from '../../lib/nav';
import { PushedPage } from '../../ui/Page';
import { Card, Gap, LinkRow, ToggleRow } from '../../ui/settings';
import { useHome } from '../home/state';

/** Home's settings (HomePageSettings). */
export function HomeSettings() {
  const { t } = useLocale();
  const { push } = useNav();
  const { switches, turn } = useHome();
  return (
    <PushedPage title={t('feature_home')}>
      <div className="settings">
        <Card><ToggleRow label={t('settings_invert_slider_direction')} isOn={switches.invertSlider} onToggle={() => turn('invertSlider')} /></Card>
        <Gap />
        <Card>
          <LinkRow label={t('settings_assignment_due_reminder')} onOpen={() => push('settings/reminders')} />
          <LinkRow label={t('live_activity_channel_name')} onOpen={() => push('settings/live')} />
        </Card>
      </div>
    </PushedPage>
  );
}
