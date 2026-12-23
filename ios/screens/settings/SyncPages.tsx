import { useLocale } from '../../lib/i18n';
import { useSettings } from '../../lib/settings';
import { Icon, sf } from '../../ui/Icon';
import { Lines } from '../../ui/Lines';
import { Row, Section, ToggleRow } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { LinkRow, SettingsPage } from './parts';

export function SyncPage() {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  const nav = useNav();
  return (
    <SettingsPage title={t('cloud_sync_title')}>
      <Section footer={t('sync_essential_footer')}>
        <ToggleRow label={t('sync_essential_toggle')} on disabled onChange={() => {}} />
      </Section>
      <Section footer={<><Lines>{t('sync_courses_footer')}</Lines><Lines>{t('sync_courses_footer_platform_note')}</Lines></>}>
        {/* The app keeps this off for the demo account, whatever the finger does. */}
        <ToggleRow label={t('sync_courses_toggle')} on={false} onChange={() => {}} />
      </Section>
      <Section>
        <Row title={t('sync_content_nav_label')} navigates onClick={() => nav.push(<SyncContentPage />)} />
      </Section>
      <Section footer={t('settings_server_push_footer')}>
        <ToggleRow label={t('settings_server_push_label')} on={settings.serverPush} onChange={(on) => set('serverPush', on)} />
      </Section>
      <Section header={t('sync_status_nav_label')}>
        <Row
          title={t('sync_status_device_registered')}
          trailing={<span className="settings-status"><Icon name={sf('checkmark.circle.fill')} size={17} style={{ color: 'var(--green)' }} /><span className="caption">{t('push_server_status_done')}</span></span>}
        />
        <Row title={t('cloud_sync_device_id')} className="settings-device-row" trailing={<code className="settings-device caption">00000000-0000-4000-8000-000000000001</code>} />
      </Section>
      <Section>
        <LinkRow symbol={sf('server.rack', 'regular', 'large')} title={t('settings_learn_more_backend')} />
        <LinkRow symbol={sf('hand.raised.fill', 'regular', 'large')} title={t('onboarding_privacy_policy_label')} />
        <LinkRow symbol={sf('trash', 'regular', 'large')} title={t('onboarding_privacy_delete_account_label')} />
      </Section>
    </SettingsPage>
  );
}

export function SyncContentPage() {
  const { t } = useLocale();
  const closed = t('settings_gate_tigersync');
  return (
    <SettingsPage title={t('sync_content_nav_label')} back={t('cloud_sync_title')}>
      <Section><ToggleRow label={t('sync_content_assignment_reminders')} on closed={closed} onChange={() => {}} /></Section>
      <Section><ToggleRow label={t('sync_content_live_activity')} on closed={closed} onChange={() => {}} /></Section>
    </SettingsPage>
  );
}
