import { useLocale } from '../../lib/i18n';
import { PushedPage } from '../../ui/Page';
import { LinkRow, SettingsCard, ToggleRow } from '../../ui/settings';
import { useHome } from '../home/state';

/** Home's settings (HomePageSettings). */
export function HomeSettings() {
  const { t } = useLocale();
  const { switches, turn } = useHome();
  return (
    <PushedPage title={t('feature_home')}>
      <div className="settings">
        <SettingsCard><ToggleRow label={t('settings_invert_slider_direction')} isOn={switches.invertSlider} onToggle={() => turn('invertSlider')} /></SettingsCard>
        <SettingsCard>
          <LinkRow label={t('settings_assignment_due_reminder')} onOpen={() => {}} />
          <LinkRow label={t('live_activity_channel_name')} onOpen={() => {}} />
        </SettingsCard>
      </div>
    </PushedPage>
  );
}
