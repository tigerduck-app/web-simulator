import { useLocale } from '../../lib/i18n';
import { useSettings } from '../../lib/settings';
import { Icon, sf } from '../../ui/Icon';
import { Lines } from '../../ui/Lines';
import { Row, Section, ToggleRow } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { LinkRow, SettingsPage } from './parts';

/** The app's question before a sync that keeps pen pals going is turned off. */
function useSyncOff() {
  const { t } = useLocale();
  const { alert } = useOverlays();
  return (name: string, turnOff: () => void) => alert({
    title: t('sync_off_pen_pals_title', name),
    message: t('sync_off_pen_pals_message'),
    buttons: [{ label: t('action_cancel'), role: 'cancel' }, { label: t('action_turn_off'), role: 'destructive', onSelect: turnOff }],
  });
}

export function SyncPage() {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  const nav = useNav();
  const ask = useSyncOff();
  return (
    <SettingsPage title={t('cloud_sync_title')}>
      <Section footer={t('sync_essential_footer')}>
        <ToggleRow label={t('sync_essential_toggle')} on disabled onChange={() => {}} />
      </Section>
      <Section footer={<><Lines>{t('sync_courses_footer')}</Lines><Lines>{t('sync_courses_footer_platform_note')}</Lines></>}>
        <ToggleRow label={t('sync_courses_toggle')} on={settings.tigerSync} onChange={(on) => (on ? set('tigerSync', true) : ask(t('sync_courses_toggle'), () => set('tigerSync', false)))} />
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
        <Row title={t('cloud_sync_device_id')} trailing={<code className="settings-device caption">00000000-0000-4000-8000-000000000001</code>} />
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
  const { settings, set } = useSettings();
  const ask = useSyncOff();
  const on = settings.tigerSync;
  const closed = on ? undefined : t('settings_gate_tigersync');
  return (
    <SettingsPage title={t('sync_content_nav_label')} back={t('cloud_sync_title')}>
      <Section>
        {on ? <ToggleRow label={t('cloud_sync_assignments')} on={settings.syncAssignments} onChange={(next) => set('syncAssignments', next)} /> : null}
        <ToggleRow label={t('sync_content_assignment_reminders')} on={settings.syncAssignmentReminders} closed={closed} onChange={(next) => set('syncAssignmentReminders', next)} />
      </Section>
      <Section>
        <ToggleRow label={t('sync_content_live_activity')} on={settings.syncLiveActivity} closed={closed} onChange={(next) => set('syncLiveActivity', next)} />
      </Section>
      {on ? (
        <Section>
          <ToggleRow
            label={t('sync_content_class_table_all')}
            on={settings.syncCourses}
            onChange={(next) => {
              // Colours go with their courses.
              const change = () => {
                set('syncCourses', next);
                set('syncCourseColors', next);
              };
              if (next) change();
              else ask(t('sync_content_class_table_all'), change);
            }}
          />
          <ToggleRow label={t('cloud_sync_course_colours')} on={settings.syncCourseColors} disabled={!settings.syncCourses} onChange={(next) => set('syncCourseColors', next)} />
          <ToggleRow label={t('cloud_sync_custom_course_names')} on={settings.syncCourseNames} onChange={(next) => set('syncCourseNames', next)} />
        </Section>
      ) : null}
    </SettingsPage>
  );
}

