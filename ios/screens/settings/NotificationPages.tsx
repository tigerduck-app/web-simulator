import { useLayoutEffect, useRef, useState } from 'react';
import { demo, text } from '../../lib/demo';
import { k, useLocale } from '../../lib/i18n';
import { useSettings, type MuteRule } from '../../lib/settings';
import { Segmented } from '../../ui/controls';
import { Disclosure } from '../../ui/controls';
import { Icon, sf } from '../../ui/Icon';
import { Lines } from '../../ui/Lines';
import { Row, Section, ToggleRow, useJoined } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { MuteRuleSheet, QUIET_DAYS, QuietDaysPage, TimeRow } from './MailQuiet';
import { SwipeRow } from '../../ui/SwipeRow';
import { SettingsPage } from './parts';

/** Whether iOS lets the app do something. In the simulator it does what the reference device was asked. */
export function PermissionsPage() {
  const { t } = useLocale();
  const joined = useJoined();
  const row = (label: string, granted: boolean) => (
    <Row
      title={label}
      tint="accent"
      label={joined(label, t(granted ? k('permission_granted') : k('permission_not_granted_tap_settings')))}
      trailing={
        <span className="settings-status settings-allowed">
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

/** SwiftUI's `truncationMode(.middle)`: what does not fit goes from the middle, and the end keeps the odd letter. */
function CutInMiddle({ children }: { children: string }) {
  const node = useRef<HTMLElement>(null);
  // Every time: the words before it change its room with the rule and the language.
  useLayoutEffect(() => {
    const line = node.current!;
    const letters = [...children];
    line.textContent = children;
    for (let kept = letters.length - 2; kept > 0 && line.scrollWidth > line.clientWidth; kept -= 1) {
      line.textContent = `${letters.slice(0, Math.floor(kept / 2)).join('')}…${letters.slice(-Math.ceil(kept / 2)).join('')}`;
    }
  });
  return <code ref={node} className="subheadline" />;
}

export function MailNotificationsPage() {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  const { sheet } = useOverlays();
  const joined = useJoined();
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
          <SwipeRow key={rule.id} inList trailing={off ? [] : [{ label: t('action_delete'), icon: sf('trash'), color: 'var(--ios-red)', hard: true, onSelect: () => set('muteRules', settings.muteRules.filter(({ id }) => id !== rule.id)) }]}>
            <Row
              className="settings-rule"
              label={joined(t(FIELDS[rule.field]), t(OPERATORS[rule.op]), rule.value)}
              disabled={off}
              trailing={<Disclosure />}
              onClick={() => sheet(<MuteRuleSheet rule={rule} onSave={save} />)}
            >
              <span className="settings-rule-texts"><span>{t(FIELDS[rule.field])}</span><span>{t(OPERATORS[rule.op])}</span><CutInMiddle>{rule.value}</CutInMiddle></span>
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
