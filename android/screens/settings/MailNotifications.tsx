import { k, useLocale, type Locale } from '../../lib/i18n';
import { usePrefs } from '../../lib/prefs';
import { PushedPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Card, Gap, LinkRow, Title, ToggleRow, useFlash } from '../../ui/settings';
import { Text } from '../../ui/Text';

/** The days from Monday on, 1 to 7. */
const DAYS = [k('weekday_mon_caption'), k('weekday_tue_caption'), k('weekday_wed_caption'), k('weekday_thu_caption'), k('weekday_fri_caption'), k('weekday_sat_caption'), k('weekday_sun_caption')];
/** A week begins on Sunday in both the languages' countries. */
const WEEK = [7, 1, 2, 3, 4, 5, 6];
const MUTED = [['bulletin', k('school_mail_filter_preset_bulletin')], ['moodle', k('school_mail_filter_preset_moodle_submission')]] as const;
const at = (minute: number, locale: Locale) => new Intl.DateTimeFormat(locale === 'zh' ? 'zh-Hant-TW' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(minute * 60_000);

/** When new mail is told of (SchoolMailNotificationSettingsScreen.kt). The clock that sets the quiet hours, and the student's own rules, are not drawn. */
export function MailNotifications() {
  const { t, locale } = useLocale();
  const { prefs: { mailNotifies, mailQuiet, mailQuietDays, mailMuted }, set } = usePrefs();
  const isOff = !mailNotifies;
  const days = useFlash(t('school_mail_quiet_hours_days'));
  return (
    <PushedPage title={t('school_mail_notification_settings_title')}>
      <div className="settings">
        <Card><ToggleRow label={t('school_mail_settings_notifications')} note={t('school_mail_settings_notifications_hint')} isOn={mailNotifies} onToggle={() => set({ mailNotifies: !mailNotifies })} /></Card>
        <Gap high={12} />
        <Title>{t('school_mail_quiet_hours')}</Title>
        <Card>
          <ToggleRow label={t('school_mail_quiet_hours')} isOn={mailQuiet} isOff={isOff} onToggle={() => set({ mailQuiet: !mailQuiet })} />
          {mailQuiet ? <LinkRow label={t('school_mail_quiet_hours_start')} value={at(22 * 60, locale)} isOff={isOff} onOpen={() => {}} /> : null}
          {mailQuiet ? <LinkRow label={t('school_mail_quiet_hours_end')} value={at(7 * 60, locale)} isOff={isOff} onOpen={() => {}} /> : null}
          {mailQuiet ? (
            <div ref={days as React.RefObject<HTMLDivElement>} className="quiet-days">
              <div><Text of="body-medium">{t('school_mail_quiet_hours_days')}</Text><Text of="body-small" className="faint">{mailQuietDays.length === 7 ? t('school_mail_quiet_hours_every_day') : WEEK.filter((day) => mailQuietDays.includes(day)).map((day) => t(DAYS[day - 1])).join(' ')}</Text></div>
              <div>{WEEK.map((day) => <Pressable key={day} className="chip" role="checkbox" aria-checked={mailQuietDays.includes(day)} disabled={isOff} onClick={() => set({ mailQuietDays: mailQuietDays.includes(day) ? mailQuietDays.filter((one) => one !== day) : [...mailQuietDays, day] })}><span><Text of="label-large">{t(DAYS[day - 1])}</Text></span></Pressable>)}</div>
            </div>
          ) : null}
        </Card>
        <Gap high={12} />
        <Title>{t('school_mail_filters')}</Title>
        <Card>{MUTED.map(([id, name]) => <ToggleRow key={id} label={t(name)} isOn={mailMuted.includes(id)} isOff={isOff} onToggle={() => set({ mailMuted: mailMuted.includes(id) ? mailMuted.filter((one) => one !== id) : [...mailMuted, id] })} />)}</Card>
        <Gap high={12} />
        <Title>{t('school_mail_filter_custom')}</Title>
        <Card><LinkRow label={t('school_mail_filter_add')} isOff={isOff} onOpen={() => {}} /></Card>
      </div>
    </PushedPage>
  );
}
