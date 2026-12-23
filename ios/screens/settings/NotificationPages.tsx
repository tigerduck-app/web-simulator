import { useState } from 'react';
import { demo, text } from '../../lib/demo';
import { k, useLocale } from '../../lib/i18n';
import { useSettings, type MuteRule } from '../../lib/settings';
import { Segmented } from '../../ui/controls';
import { Icon, sf } from '../../ui/Icon';
import { Lines } from '../../ui/Lines';
import { Row, Section, Slider, ToggleRow } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { MuteRuleSheet, QUIET_DAYS, QuietDaysPage, TimeRow } from './MailQuiet';
import { SwipeRow } from '../../ui/SwipeRow';
import { SettingsPage } from './parts';

/** Whether iOS lets the app do something. In the simulator it does what the reference device was asked. */
export function PermissionsPage() {
  const { t } = useLocale();
  const row = (label: string, granted: boolean) => (
    <Row
      title={label}
      tint="accent"
      label={label}
      trailing={
        <span className="settings-status">
          <Icon name={granted ? sf('checkmark.circle.fill') : sf('exclamationmark.triangle.fill')} size={17} style={{ color: granted ? 'var(--green)' : 'var(--ios-orange)' }} />
          <span className="caption">{t(granted ? k('permission_granted') : k('permission_not_granted_tap_settings'))}</span>
        </span>
      }
      // The app opens iOS's settings.
      onClick={() => {}}
    />
  );
  return (
    <SettingsPage title={t('notification_permission_settings_nav_title')}>
      <Section>
        {row(t('permission_notifications_name'), true)}
        {row(t('live_activity_settings_nav_title'), true)}
      </Section>
    </SettingsPage>
  );
}

/** The app's formatHoursAndMinutes. */
function useDuration() {
  const { t } = useLocale();
  return (minutes: number) => {
    const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
    if (!hours) return t('live_activity_settings_minutes_label', rest);
    return rest ? t('live_activity_settings_hours_minutes_label', hours, rest) : t('live_activity_settings_hours_label', hours);
  };
}

export function LiveActivityPage() {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  const { dialog } = useOverlays();
  const off = !settings.liveActivity;
  return (
    <SettingsPage title={t('live_activity_settings_nav_title')}>
      <Section footer={t('live_activity_settings_footer')}>
        <ToggleRow label={t('live_activity_settings_enable_toggle')} on={settings.liveActivity} onChange={(on) => set('liveActivity', on)} />
      </Section>
      <Section header={t('live_activity_settings_section_display_scenarios')}>
        <ToggleRow label={t('live_activity_status_in_class')} on={settings.liveInClass} disabled={off} onChange={(on) => set('liveInClass', on)} />
        <ToggleRow label={t('live_activity_status_class_preparing')} on={settings.livePreparing} disabled={off} onChange={(on) => set('livePreparing', on)} />
        <ToggleRow label={t('live_activity_status_assignment_short')} on={settings.liveAssignment} disabled={off} onChange={(on) => set('liveAssignment', on)} />
      </Section>
      <Section header={t('live_activity_settings_section_timing')}>
        <LeadRow label={t('live_activity_settings_assignment_warning')} value={settings.liveAssignmentLead} min={60} max={480} step={30} disabled={off} onChange={(minutes) => set('liveAssignmentLead', minutes)} />
        <LeadRow label={t('live_activity_status_class_preparing')} value={settings.livePreparingLead} min={5} max={240} step={5} disabled={off} onChange={(minutes) => set('livePreparingLead', minutes)} />
      </Section>
      <Section>
        <Row
          title={t('live_activity_settings_reset_defaults')}
          tint="destructive"
          onClick={(event) => dialog({
            title: t('live_activity_settings_reset_confirm_title'),
            message: t('live_activity_settings_reset_confirm_message'),
            buttons: [
              {
                label: t('action_reset'),
                role: 'destructive',
                onSelect: () => {
                  for (const key of ['liveActivity', 'liveInClass', 'livePreparing', 'liveAssignment'] as const) set(key, true);
                  set('liveAssignmentLead', 480);
                  set('livePreparingLead', 60);
                },
              },
              { label: t('action_cancel'), role: 'cancel' },
            ],
          }, event.currentTarget)}
        />
      </Section>
    </SettingsPage>
  );
}

function LeadRow({ label, value, ...slider }: { label: string; value: number; min: number; max: number; step: number; disabled: boolean; onChange: (minutes: number) => void }) {
  const duration = useDuration();
  return (
    <Row mark={label}>
      <span className="settings-lead" data-off={slider.disabled ? '' : undefined}>
        <span className="settings-lead-texts"><span>{label}</span><span className="settings-second digits">{duration(value)}</span></span>
        <Slider {...slider} value={value} label={label} valueText={duration(value)} />
      </span>
    </Row>
  );
}

const OFFSETS = [
  [2880, k('assignment_reminder_offset_48h')], [1440, k('assignment_reminder_offset_24h')], [960, k('assignment_reminder_offset_16h')],
  [480, k('assignment_reminder_offset_8h')], [240, k('assignment_reminder_offset_4h')], [120, k('assignment_reminder_offset_2h')],
  [60, k('assignment_reminder_offset_1h')], [30, k('assignment_reminder_offset_30m')], [15, k('assignment_reminder_offset_15m')],
  [10, k('assignment_reminder_offset_10m')], [5, k('assignment_reminder_offset_5m')],
] as const;

export function AssignmentRemindersPage() {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  const chosen = settings.reminderOffsets;
  return (
    <SettingsPage title={t('settings_assignment_due_reminder')}>
      <Section footer={t('live_activity_settings_assignment_notification_footer')}>
        <ToggleRow label={t('settings_assignment_due_reminder')} on={settings.assignmentReminders} onChange={(on) => set('assignmentReminders', on)} />
      </Section>
      <Section>
        {OFFSETS.map(([minutes, label]) => (
          <ToggleRow
            key={minutes}
            label={t(label)}
            on={chosen.includes(minutes)}
            disabled={!settings.assignmentReminders}
            onChange={(on) => set('reminderOffsets', on ? [...chosen, minutes] : chosen.filter((other) => other !== minutes))}
          />
        ))}
      </Section>
    </SettingsPage>
  );
}

export function BulletinPushPage() {
  const { t } = useLocale();
  const [failed, setFailed] = useState(false);
  return (
    <SettingsPage title={t('bulletin_notifications_title')}>
      <Section
        header={t('bulletin_push_settings_header')}
        footer={<>
          <Lines>{t('bulletin_push_footer')}</Lines>
          {failed ? <Lines className="settings-warning">{t('settings_server_push_update_failed')}</Lines> : null}
        </>}
      >
        <Row>
          <span className="settings-stack">
            <Lines className="callout">{t('bulletin_push_enable_description')}</Lines>
            <Lines className="caption settings-second">{t('bulletin_push_content_description')}</Lines>
          </span>
        </Row>
        {/* The demo account has no server to subscribe with, so the app says that it failed. */}
        <Row icon={sf('bell.badge', 'regular', 'large')} title={t('bulletin_push_enable_action')} onClick={() => setFailed(true)} />
      </Section>
    </SettingsPage>
  );
}

const PRESETS = [['mutesBulletins', k('school_mail_filter_preset_bulletin')], ['mutesMoodle', k('school_mail_filter_preset_moodle_submission')]] as const;
export const FIELDS: Record<MuteRule['field'], string> = { from: k('school_mail_filter_field_from'), toOrCc: k('school_mail_filter_field_to_cc'), subject: k('school_mail_filter_field_subject') };
export const OPERATORS: Record<MuteRule['op'], string> = { contains: k('school_mail_filter_op_contains'), is: k('school_mail_filter_op_is') };

/** A long value is cut in its middle, so its last letters stand apart from the part that shrinks. */
const TAIL = 8;

export function MailNotificationsPage() {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  const { sheet } = useOverlays();
  const nav = useNav();
  const off = !settings.mailNotifications;
  const quiet = settings.quietHours;
  const setQuiet = (change: Partial<typeof quiet>) => set('quietHours', { ...quiet, ...change });
  const save = (rule: MuteRule) => set('muteRules', settings.muteRules.some((other) => other.id === rule.id) ? settings.muteRules.map((other) => (other.id === rule.id ? rule : other)) : [...settings.muteRules, rule]);
  const days = quiet.days.length === 7 ? t('school_mail_quiet_hours_every_day') : QUIET_DAYS.filter((_, day) => quiet.days.includes(day)).map((key) => t(key)).join(' ');
  return (
    <SettingsPage title={t('school_mail_settings_notifications')}>
      <Section footer={<><Lines>{t('school_mail_settings_notifications_hint')}</Lines><Lines>{t('school_mail_settings_background_refresh_hint')}</Lines></>}>
        <ToggleRow label={t('school_mail_settings_notifications')} on={settings.mailNotifications} onChange={(on) => set('mailNotifications', on)} />
      </Section>
      <Section header={t('school_mail_quiet_hours')}>
        <ToggleRow label={t('school_mail_quiet_hours')} on={quiet.on} disabled={off} onChange={(on) => setQuiet({ on })} />
        {quiet.on ? <>
          <TimeRow label={t('school_mail_quiet_hours_start')} minutes={quiet.start} disabled={off} onChange={(start) => setQuiet({ start })} />
          <TimeRow label={t('school_mail_quiet_hours_end')} minutes={quiet.end} disabled={off} onChange={(end) => setQuiet({ end })} />
          <Row title={t('school_mail_quiet_hours_days')} value={days} navigates disabled={off} onClick={() => nav.push(<QuietDaysPage />)} />
        </> : null}
      </Section>
      <Section header={t('school_mail_filters')}>
        {PRESETS.map(([key, label]) => <ToggleRow key={key} label={t(label)} on={settings[key]} disabled={off} onChange={(on) => set(key, on)} />)}
      </Section>
      <Section header={t('school_mail_filter_custom')}>
        {settings.muteRules.map((rule) => (
          <SwipeRow key={rule.id} trailing={off ? [] : [{ label: t('action_delete'), icon: sf('trash.fill'), color: 'var(--ios-red)', onSelect: () => set('muteRules', settings.muteRules.filter(({ id }) => id !== rule.id)) }]}>
            <Row
              className="settings-rule"
              label={[t(FIELDS[rule.field]), t(OPERATORS[rule.op]), rule.value].join(', ')}
              disabled={off}
              trailing={<Icon className="list-out" name={sf('chevron.right')} size={12} />}
              onClick={() => sheet(<MuteRuleSheet rule={rule} onSave={save} />)}
            >
              <span className="settings-rule-texts"><span>{t(FIELDS[rule.field])}</span><span>{t(OPERATORS[rule.op])}</span><code className="subheadline"><span className="one-line">{rule.value.slice(0, -TAIL)}</span>{rule.value.slice(-TAIL)}</code></span>
            </Row>
          </SwipeRow>
        ))}
        <Row title={t('school_mail_filter_add')} tint="accent" disabled={off} onClick={() => sheet(<MuteRuleSheet onSave={save} />)} />
      </Section>
    </SettingsPage>
  );
}

export function MoodleNotificationsPage() {
  const { t, locale } = useLocale();
  const { settings, set } = useSettings();
  const matrix = demo.moodle!.notifications!;
  const [method, setMethod] = useState(matrix.methods[0].id);
  return (
    <SettingsPage title={t('moodle_notification_settings_title')}>
      <Section>
        <Row>
          <span className="settings-segments">
            <Segmented value={method} onChange={setMethod} options={matrix.methods.map(({ id, name }) => ({ value: id, label: text(name, locale) }))} />
          </span>
        </Row>
      </Section>
      {matrix.components.map((component) => (
        <Section key={component.preferences[0].key} header={text(component.name, locale)}>
          {component.preferences.map((preference) => {
            const id = `${method} ${preference.key}`;
            return (
              <ToggleRow
                key={preference.key}
                label={text(preference.name, locale)}
                on={settings.moodleNotifications[id] ?? preference.enabled.includes(method)}
                onChange={(on) => set('moodleNotifications', { ...settings.moodleNotifications, [id]: on })}
              />
            );
          })}
        </Section>
      ))}
    </SettingsPage>
  );
}
