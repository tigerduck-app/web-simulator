import { useState } from 'react';
import { k, useLocale, type Translate } from '../../lib/i18n';
import { LIVE, usePrefs } from '../../lib/prefs';
import { Dialog } from '../../ui/Dialog';
import { PushedPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Card, Note, Title, ToggleRow, useFlash } from '../../ui/settings';
import { Slider } from '../../ui/Slider';
import { Text } from '../../ui/Text';
import { useHome } from '../home/state';

const lead = (minutes: number, t: Translate) => {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  if (!hours) return t('live_activity_settings_minutes_label', rest);
  return rest ? t('live_activity_settings_hours_minutes_label', hours, rest) : t('live_activity_settings_hours_label', hours);
};

/** How long before it is time the notification comes: in halves of an hour from one to eight, or in fives of minutes from five to four hours. */
const ASSIGNMENT = { least: 60, step: 30, count: 15 };
const CLASS = { least: 5, step: 5, count: 48 };

/** The settings of the notification that counts down (LiveActivitySettingsScreen.kt). The phone has given the app all that it takes. */
export function LivePage() {
  const { t } = useLocale();
  const { prefs: { live }, set } = usePrefs();
  const { switches, turn } = useHome();
  const [isAsking, setAsking] = useState(false);
  const isOff = !switches.liveUpdates;
  const change = (to: Partial<typeof LIVE>) => set({ live: { ...live, ...to } });
  const row = (label: string, name: 'inClass' | 'soon' | 'assignment' | 'soundInClass' | 'soundSoon' | 'soundAssignment' | 'onLockScreen', needs = true) => <ToggleRow label={label} isOn={live[name]} isOff={isOff || !needs} onToggle={() => change({ [name]: !live[name] })} />;
  return (
    <PushedPage title={t('live_activity_channel_name')}>
      <div className="settings">
        <Card><ToggleRow label={t('live_activity_settings_enable')} isOn={switches.liveUpdates} onToggle={() => turn('liveUpdates')} /></Card>
        <Note>{t('live_activity_settings_description')}</Note>
        <Title>{t('live_activity_settings_section_display_scenarios')}</Title>
        <Card>{row(t('live_activity_status_in_class'), 'inClass')}{row(t('live_activity_status_class_preparing'), 'soon')}{row(t('home_section_upcoming_assignments'), 'assignment')}</Card>
        <Title>{t('live_activity_settings_section_sound')}</Title>
        <Card>
          {row(t('live_activity_settings_sound_in_class'), 'soundInClass', live.inClass)}
          {row(t('live_activity_settings_sound_class_preparing'), 'soundSoon', live.soon)}
          {row(t('live_activity_settings_sound_assignment'), 'soundAssignment', live.assignment)}
        </Card>
        <Note>{t('live_activity_settings_sound_hint')}</Note>
        <Title>{t('live_activity_settings_section_lock_screen')}</Title>
        <Card>{row(t('live_activity_settings_show_on_lock_screen'), 'onLockScreen')}</Card>
        <Note>{t('live_activity_settings_lock_screen_hint')}</Note>
        <Title>{t('live_activity_settings_section_timing')}</Title>
        <Card>
          <Lead label={t('live_activity_settings_assignment_warning')} told={lead(live.assignmentLead, t)} minutes={live.assignmentLead} range={ASSIGNMENT} isOff={isOff} onChange={(assignmentLead) => change({ assignmentLead })} />
          <Lead label={t('live_activity_status_class_preparing')} told={t('live_activity_settings_minutes_label', live.classLead)} minutes={live.classLead} range={CLASS} isOff={isOff} onChange={(classLead) => change({ classLead })} />
        </Card>
        <Pressable className="wide-button outlined risky-outline" onClick={() => setAsking(true)}><span><Text of="label-large">{t('live_activity_settings_reset_defaults')}</Text></span></Pressable>
        <Dialog
          isOpen={isAsking} title={t('live_activity_settings_reset_confirm_title')} message={t('live_activity_settings_reset_confirm_message')} dismiss={t('action_cancel')} onDismiss={() => setAsking(false)}
          confirm={{ label: t('live_activity_settings_reset'), onConfirm: () => { setAsking(false); set({ live: LIVE }); if (isOff) turn('liveUpdates'); } }}
        />
      </div>
    </PushedPage>
  );
}

function Lead({ label, told, minutes, range: { least, step, count }, isOff, onChange }: { label: string; told: string; minutes: number; range: typeof CLASS; isOff: boolean; onChange: (minutes: number) => void }) {
  const { t } = useLocale();
  const row = useFlash(label, t('live_activity_settings_section_timing'));
  return (
    <div ref={row as React.RefObject<HTMLDivElement>} className="slider-row">
      <div><Text of="body-medium">{label}</Text><Text of="label-small-medium" className="faint">{told}</Text></div>
      <Slider label={label} told={told} value={(minutes - least) / step} count={count} isOff={isOff} onChange={(place) => onChange(least + place * step)} />
    </div>
  );
}

const OFFSETS: readonly [id: string, name: string][] = [
  ['48h', k('assignment_reminder_offset_48h')], ['24h', k('assignment_reminder_offset_24h')], ['16h', k('assignment_reminder_offset_16h')], ['8h', k('assignment_reminder_offset_8h')], ['4h', k('assignment_reminder_offset_4h')], ['2h', k('assignment_reminder_offset_2h')],
  ['1h', k('assignment_reminder_offset_1h')], ['30m', k('assignment_reminder_offset_30m')], ['15m', k('assignment_reminder_offset_15m')], ['10m', k('assignment_reminder_offset_10m')], ['5m', k('assignment_reminder_offset_5m')],
];
/** When an assignment is told of (AssignmentReminderSettingsScreen.kt). */
export function RemindersPage() {
  const { t } = useLocale();
  const { prefs: { reminders }, set } = usePrefs();
  const { switches, turn } = useHome();
  return (
    <PushedPage title={t('settings_assignment_due_reminder')}>
      <div className="settings">
        <Card><ToggleRow label={t('settings_assignment_due_reminder')} isOn={switches.reminders} onToggle={() => turn('reminders')} /></Card>
        <Title>{t('live_activity_settings_assignment_notification_header')}</Title>
        <Card>
          {OFFSETS.map(([id, name]) => <ToggleRow key={id} label={t(name)} isOn={reminders.includes(id)} isOff={!switches.reminders} onToggle={() => set({ reminders: reminders.includes(id) ? reminders.filter((one) => one !== id) : [...reminders, id] })} />)}
        </Card>
        <Note>{t('live_activity_settings_assignment_notification_footer')}</Note>
      </div>
    </PushedPage>
  );
}

/** What the phone lets the app do (NotificationPermissionSettingsScreen.kt): all of it. Each row opens the phone's own settings, which are no part of the app. */
export function PermissionsPage() {
  const { t } = useLocale();
  return (
    <PushedPage title={t('notification_permission_settings_nav_title')} >
      <div className="settings">
        <Title>{t('live_activity_settings_section_system_permissions')}</Title>
        <Card>
          {[t('permission_notifications_name'), t('permission_exact_alarm_name'), t('permission_battery_optimization_name'), t('permission_promoted_notifications_name')].map((name) => <Permission key={name} name={name} />)}
        </Card>
        <Note>{t('live_activity_settings_permissions_hint')}</Note>
      </div>
    </PushedPage>
  );
}

function Permission({ name }: { name: string }) {
  const { t } = useLocale();
  const row = useFlash(name);
  return <Pressable ref={row as React.RefObject<HTMLButtonElement>} className="permission"><i /><span><Text of="body-medium" className="lines">{name}</Text><Text of="label-small" className="faint">{t('permission_granted')}</Text></span></Pressable>;
}
