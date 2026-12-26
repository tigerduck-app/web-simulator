import { useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { useNav } from '../../lib/nav';
import { usePrefs, type Prefs } from '../../lib/prefs';
import { useSession } from '../../lib/session';
import { Dialog } from '../../ui/Dialog';
import { PushedPage } from '../../ui/Page';
import { Paragraph } from '../../ui/Paragraph';
import { ActionRow, Card, Gap, LinkRow, Note, PickRow, Title, ToggleRow } from '../../ui/settings';
import { TextField } from '../../ui/TextField';
import { useTables } from '../classtable/state';
import { OWN } from '../mail/mailbox';
import { useHome } from '../home/state';
import { useMoodle } from '../course/state';
import { PageStorage } from './StoragePage';

type Switches = { [Name in keyof Prefs]: Prefs[Name] extends boolean ? Name : never }[keyof Prefs];
/** A row that turns one of the settings on and off. */
export function PrefRow({ label, pref, isOff }: { label: string; pref: Switches; isOff?: boolean }) {
  const { prefs, set } = usePrefs();
  return <ToggleRow label={label} isOn={prefs[pref]} isOff={isOff} onToggle={() => set({ [pref]: !prefs[pref] })} />;
}

/** The class table's settings (ClassTablePageSettings). */
export function ClassTableSettings() {
  const { t, locale } = useLocale();
  const { push } = useNav();
  const { prefs, set } = usePrefs();
  const { people, reset, own, share } = useTables();
  const [isAsking, setAsking] = useState(false);
  return (
    <PushedPage title={t('feature_class_table')}>
      <div className="settings">
        <Card>
          {people.length ? <LinkRow label={t('class_table_list_title')} onOpen={() => push('settings/people')} /> : null}
          <LinkRow label={t('class_table_export')} isOff={!own.length} onOpen={() => share('export')} />
        </Card>
        <Gap />
        <Card>
          <PrefRow label={t('settings_class_table_pin_today')} pref="pinsToday" />
          <PrefRow label={t('settings_class_table_show_classroom')} pref="showsRooms" />
          <PrefRow label={t('settings_class_table_outline_required')} pref="outlinesRequired" />
          <PrefRow label={t('settings_class_table_all_periods')} pref="showsAllPeriods" />
          <PrefRow label={t('settings_class_table_show_withdrawn')} pref="showsWithdrawn" />
        </Card>
        <Gap />
        <Card><LinkRow label={t('settings_font_size_title')} onOpen={() => push('settings/course-size')} /></Card>
        <Note>{t('settings_font_size_summary')}</Note>
        {locale === 'en' ? <>
          <Gap />
          <Title isLarge>{t('settings_section_abbreviation')}</Title>
          <Card>
            <PrefRow label={t('settings_use_english_course_abbreviation')} pref="shortNames" />
            <PrefRow label={t('settings_use_english_classroom_abbreviation')} pref="shortRooms" />
            {prefs.shortRooms ? <PickRow
              label={t('settings_classroom_mandarin_display')} chosen={prefs.mandarinRooms} onPick={(mandarinRooms) => set({ mandarinRooms })}
              all={[['original', t('settings_classroom_mandarin_display_original')], ['pinyin', t('settings_classroom_mandarin_display_pinyin')], ['translated', t('settings_classroom_mandarin_display_translated')]]}
            /> : null}
          </Card>
        </> : null}
        <Gap />
        <Card><ActionRow label={t('settings_reset_course_colors')} onDo={() => setAsking(true)} /></Card>
        <Gap />
        <PageStorage kinds={['tableImages']} />
        <Dialog
          isOpen={isAsking} title={t('settings_reset_course_colors_confirm_title')} message={t('settings_reset_course_colors_confirm_message')} dismiss={t('action_cancel')} onDismiss={() => setAsking(false)}
          confirm={{ label: t('action_reset'), onConfirm: () => { setAsking(false); reset('colors'); } }}
        />
      </div>
    </PushedPage>
  );
}

/** The browser's settings (BrowserPageSettings). */
export function BrowserSettings() {
  const { t } = useLocale();
  const { prefs: { opensLinksInApp }, set } = usePrefs();
  return (
    <PushedPage title={t('settings_page_browser')}>
      <div className="settings">
        <Card><PickRow label={t('settings_link_opening_method')} chosen={opensLinksInApp ? 'app' : 'system'} all={[['system', t('settings_browser_system_default')], ['app', t('settings_browser_in_app')]]} onPick={(way) => set({ opensLinksInApp: way === 'app' })} /></Card>
        <Gap />
        <PageStorage kinds={['siteData']} note={t('settings_downloaded_files_footer')} />
      </div>
    </PushedPage>
  );
}

/** Moodle's settings (MoodlePageSettings). The demo account has no notifications to set. */
export function MoodleSettings() {
  const { t } = useLocale();
  const { isPinned, setPinned } = useMoodle();
  return (
    <PushedPage title={t('settings_page_moodle')}>
      <div className="settings">
        <Card><ToggleRow label={t('course_members_pin_myself')} isOn={isPinned} onToggle={() => setPinned(!isPinned)} /></Card>
        <Gap />
        <PageStorage kinds={['moodleFiles', 'moodleData']} />
      </div>
    </PushedPage>
  );
}

/** The mailbox's settings (SchoolMailSettingsScreen.kt). */
export function MailSettings() {
  const { t } = useLocale();
  const { push } = useNav();
  const { mail } = useSession();
  const { prefs: { mailName }, set } = usePrefs();
  const closed = mail ? undefined : t('settings_gate_mail_sign_in');
  return (
    <PushedPage title={t('feature_school_mail')}>
      <div className="settings">
        <Card><LinkRow label={t('school_mail_settings_notifications')} closed={closed} onOpen={() => push('settings/mail-notifications')} /></Card>
        <Gap />
        <Title isLarge>{t('school_mail_settings_display_name')}</Title>
        <Card className="mail-name">
          <TextField label="" name={t('school_mail_settings_display_name')} isOff={closed} value={mail ? mailName ?? OWN.name : ''} onChange={(name) => set({ mailName: name })} />
          <Paragraph of="label-small" className={closed ? 'off-words' : 'faint'}>{t('school_mail_settings_display_name_hint')}</Paragraph>
        </Card>
        <Gap />
        <PageStorage kinds={['mailFiles', 'mailCache', 'mailBodies']} note={t('school_mail_storage_footer')} />
      </div>
    </PushedPage>
  );
}

/** The library's settings (LibrarySettingsScreen.kt). */
export function LibrarySettings() {
  const { t } = useLocale();
  const { library } = useSession();
  const { switches, turn } = useHome();
  return (
    <PushedPage title={t('feature_library')}>
      <div className="settings">
        <Card><ToggleRow label={t('settings_library_flip_to_show_qr')} isOn={library && switches.flipToPass} closed={library ? undefined : t('settings_gate_library_sign_in')} onToggle={() => turn('flipToPass')} /></Card>
        <Note>{`${t('settings_flip_to_library_summary')}\n${t('settings_flip_to_library_closed_note')}`}</Note>
      </div>
    </PushedPage>
  );
}
