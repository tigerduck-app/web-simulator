import { useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import about from '../../../demo/about.json';
import { FEATURES } from '../../features';
import { accentFill, hex, whiteReads } from '../../lib/accent';
import { demo } from '../../lib/demo';
import { k, LocaleSwitch, useLocale } from '../../lib/i18n';
import { useSettings, type Settings } from '../../lib/settings';
import { BarSearch, PullSearch, usePullSearch } from '../../ui/fields';
import { Icon, sf } from '../../ui/Icon';
import { PickerRow, Row, Section, useJoined } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { Pressable } from '../../ui/Pressable';
import { AboutOthersPage } from './AboutPages';
import { AccentEditor, AccentUsagePage, COLORS } from './AccentPages';
import { AppIconPage, ICONS } from './AppIconPage';
import { EndpointPage } from './EndpointPage';
import { flash, follow, JumpContext, type Jump } from './jump';
import { AssignmentRemindersPage, BulletinPushPage, LiveActivityPage, MailNotificationsPage, MoodleNotificationsPage, PermissionsPage } from './NotificationPages';
import { CourseNameSizePage, PageSettingsPage, PAGE_SETTINGS } from './pageSettings';
import { LinkRow, Out, SettingsPage } from './parts';
import { search, type Destination, type Result } from './search';
import { bytes, useStorage } from './storage';
import { StoragePage } from './StoragePage';
import { SyncContentPage, SyncPage } from './SyncPages';
import { TabEditor } from './TabEditor';
import { WhatsNew } from './WhatsNew';

const PRESETS = [{ value: 'default', label: 'TigerDuck' }, { value: 'iosInspired', label: 'Apple' }, { value: 'tat', label: 'TAT' }] as const;
const THEMES = [['system', k('settings_theme_system')], ['light', k('settings_theme_light')], ['dark', k('settings_theme_dark')]] as const;

const PAGES: Record<Exclude<Destination, 'tabEditor'>, () => ReactNode> = {
  home: () => <PageSettingsPage page="home" />,
  classTable: () => <PageSettingsPage page="classTable" />,
  schoolMail: () => <PageSettingsPage page="schoolMail" />,
  library: () => <PageSettingsPage page="library" />,
  browser: () => <PageSettingsPage page="browser" />,
  moodle: () => <PageSettingsPage page="moodle" />,
  accentUsage: () => <AccentUsagePage />,
  aboutOthers: () => <AboutOthersPage />,
  permissions: () => <PermissionsPage />,
  liveActivity: () => <LiveActivityPage />,
  reminders: () => <AssignmentRemindersPage />,
  mailNotifications: () => <MailNotificationsPage />,
  sync: () => <SyncPage />,
  syncContent: () => <SyncContentPage />,
  appIcon: () => <AppIconPage />,
  endpoint: () => <EndpointPage />,
  storage: () => <StoragePage />,
  nameSize: () => <CourseNameSizePage />,
};
const view = (page: Destination) => PAGES[page as keyof typeof PAGES]();

export default function SettingsScreen() {
  const { t, locale } = useLocale();
  const { settings, set } = useSettings();
  const nav = useNav();
  const { alert, sheet } = useOverlays();
  const setLocale = useContext(LocaleSwitch);
  const storage = useStorage();
  const joined = useJoined();
  const syncGate = settings.tigerSync ? undefined : t('settings_gate_tigersync');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(false);
  const { shown, onOffset } = usePullSearch(active || query !== '');
  const results = useMemo(() => search(query, t, locale, settings), [query, t, locale, settings]);
  const sections = useRef<HTMLDivElement>(null);

  const open = ({ route, mark }: Result) => {
    const jump: Jump = { route, mark, view };
    if (route[0] === 'tabEditor') return sheet(<JumpContext.Provider value={{ ...jump, route: [] }}><TabEditor /></JumpContext.Provider>);
    if (route.length) return follow(nav, jump);
    // The result is on this page: the search ends and the page shows it.
    setQuery('');
    setActive(false);
    requestAnimationFrame(() => sections.current && flash(sections.current, mark));
  };

  const all = () => (
    <>
      <Section header={t('settings_section_account')}>
        <AccountRow
          name={t('settings_account_ntust_system')}
          signedIn
          // What follows a sign-out is not simulated, so its button only closes the question.
          onSignOut={() => alert({
            title: t('action_sign_out'),
            message: `${t('settings_sign_out_unsynced_data')}\n${t('settings_sign_out_imported_tables')}`,
            buttons: [{ label: t('action_cancel'), role: 'cancel' }, { label: t('action_sign_out'), role: 'destructive' }],
          })}
        />
        <AccountRow name={t('settings_account_library_system')} signedIn={settings.librarySignedIn} onSignOut={() => set('librarySignedIn', false)} onSignIn={() => set('librarySignedIn', true)} />
        <AccountRow name={t('school_mail_account_title')} signedIn={settings.mailSignedIn} onSignOut={() => set('mailSignedIn', false)} onSignIn={() => set('mailSignedIn', true)} />
      </Section>

      <Section header={t('settings_section_appearance')}>
        <AccentRow onCustom={() => sheet(<AccentEditor />)} />
        <Row title={t('settings_accent_gradient_usage')} navigates disabled={settings.accent.stops.length < 2} onClick={() => nav.push(<AccentUsagePage />)} />
        <PickerRow title={t('settings_visual_preset_label')} value={settings.visualPreset} options={[...PRESETS]} onChange={(value) => set('visualPreset', value)} />
        <PickerRow title={t('settings_color_theme')} value={settings.theme} options={THEMES.map(([value, label]) => ({ value, label: t(label) }))} onChange={(value: Settings['theme']) => set('theme', value)} />
        <Row title={t('tab_editor_title')} tint="accent" onClick={() => sheet(<TabEditor />)} />
      </Section>

      <Section header={t('settings_section_notifications')}>
        <Row title={t('notification_permission_settings_nav_title')} navigates onClick={() => nav.push(<PermissionsPage />)} />
        <Row title={t('live_activity_settings_nav_title')} navigates closed={syncGate} onClick={() => nav.push(<LiveActivityPage />)} />
        <Row title={t('settings_assignment_due_reminder')} navigates closed={syncGate} onClick={() => nav.push(<AssignmentRemindersPage />)} />
        <Row title={t('bulletin_notifications_title')} navigates onClick={() => nav.push(<BulletinPushPage />)} />
        <Row title={t('school_mail_settings_notifications')} navigates closed={settings.mailSignedIn ? undefined : t('settings_gate_mail_sign_in')} onClick={() => nav.push(<MailNotificationsPage />)} />
        <Row title={t('moodle_notification_settings_title')} navigates onClick={() => nav.push(<MoodleNotificationsPage />)} />
      </Section>

      <Section header={t('settings_section_pages')}>
        {(['home', 'classTable', 'schoolMail'] as const).map((page) => (
          <Row key={page} title={t(FEATURES[page].title)} navigates onClick={() => nav.push(<PageSettingsPage page={page} />)} />
        ))}
      </Section>

      <Section header={t('cloud_sync_title')}>
        <Row title={t('cloud_sync_title')} value={t(settings.tigerSync ? k('settings_sync_status_on') : k('settings_sync_status_off'))} navigates onClick={() => nav.push(<SyncPage />)} />
      </Section>

      <Section header={t('feature_category_language')}>
        {/* The app opens iOS's own settings, where the language is picked and the app starts again. */}
        <Row title={t('settings_language')} tint="accent" trailing={<Out />} onClick={() => setLocale(locale === 'zh' ? 'en' : 'zh')} />
      </Section>

      <Section header={t('settings_section_other_settings')}>
        <Row title={t('settings_app_icon')} value={t(ICONS.find(({ id }) => id === settings.appIcon)!.name)} navigates onClick={() => nav.push(<AppIconPage />)} />
        <Row title={t('settings_api_endpoint')} navigates onClick={() => nav.push(<EndpointPage />)} />
        <Row title={t('settings_storage_title')} value={<span className="digits">{bytes(storage.total)}</span>} label={joined(t('settings_storage_title'), bytes(storage.total))} navigates onClick={() => nav.push(<StoragePage />)} />
        {(['browser', 'moodle'] as const).map((page) => (
          <Row key={page} title={t(PAGE_SETTINGS[page].title)} navigates onClick={() => nav.push(<PageSettingsPage page={page} />)} />
        ))}
      </Section>

      <Section header={t('settings_section_about')}>
        <Row title={t('settings_version')} value={`${about.version} (Build ${about.build})`} />
        <CheckForUpdates />
        <Row title={t('settings_whats_new')} tint="accent" trailing={<Out name={sf('chevron.right')} />} onClick={() => sheet(<WhatsNew />, { grabber: true })} />
        <LinkRow title={t('settings_official_website')} />
        <Row title={t('settings_about_others')} navigates onClick={() => nav.push(<AboutOthersPage />)} />
      </Section>
    </>
  );

  return (
    <SettingsPage title={t('feature_settings')} back={t('feature_more')} onOffset={onOffset}>
      <PullSearch shown={shown} field={<BarSearch value={query} prompt={t('action_search')} onChange={setQuery} onActive={setActive} />}>
        {query.trim() ? <Results results={results} query={query} onOpen={open} /> : <div ref={sections}>{all()}</div>}
      </PullSearch>
    </SettingsPage>
  );
}

function Results({ results, query, onOpen }: { results: Result[]; query: string; onOpen: (result: Result) => void }) {
  return results.length ? (
    <Section>
      {results.map((result) => <Row key={result.path.join() + result.route.join()} title={result.path.join(' › ')} navigates={result.route.length > 0 && result.route[0] !== 'tabEditor'} onClick={() => onOpen(result)} />)}
    </Section>
  ) : <NoResults query={query} />;
}

/** SwiftUI's ContentUnavailableView.search, in iOS's own words. */
function NoResults({ query }: { query: string }) {
  const { locale } = useLocale();
  return (
    <div className="settings-nothing">
      <Icon name={sf('magnifyingglass', 'semibold')} size={48} />
      <span className="title-2 bold">{locale === 'zh' ? `沒有「${query}」的結果` : `No Results for “${query}”`}</span>
      <span className="subheadline settings-second">{locale === 'zh' ? '請檢查拼字或嘗試新搜尋。' : 'Check the spelling or try a new search.'}</span>
    </div>
  );
}

function AccountRow({ name, signedIn, onSignOut, onSignIn }: { name: string; signedIn: boolean; onSignOut: () => void; onSignIn?: () => void }) {
  const { t } = useLocale();
  return (
    <Row className="settings-account" mark={name}>
      <i style={{ background: signedIn ? 'var(--green)' : 'var(--red)' }} />
      <span className="list-texts"><span>{name}</span>{signedIn ? <span className="caption settings-second">{demo.studentId}</span> : null}</span>
      <Pressable press="fade" className={signedIn ? 'settings-bordered callout semibold' : 'settings-bordered settings-prominent callout semibold'} onClick={signedIn ? onSignOut : onSignIn}>
        {t(signedIn ? k('action_sign_out') : k('action_sign_in'))}
      </Pressable>
    </Row>
  );
}

function AccentRow({ onCustom }: { onCustom: () => void }) {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  const { stops } = settings.accent;
  const custom = stops.length > 1 || COLORS.every(([, rgb]) => rgb !== stops[0]);
  return (
    <Row mark={t('settings_accent_color')}>
      <span className="settings-accents">
        <span>{t('settings_accent_color')}</span>
        <span>
          {COLORS.map(([name, rgb]) => {
            const on = !custom && rgb === stops[0];
            return (
              <Pressable key={name} press="fade" aria-label={t(name)} aria-pressed={on} style={{ background: hex(rgb), color: '#fff' }} onClick={() => set('accent', { ...settings.accent, stops: [rgb], style: 'linear', direction: 1 })}>
                {on ? <Icon name={sf('checkmark', 'bold')} size={12} /> : null}
              </Pressable>
            );
          })}
          <Pressable press="fade" className="settings-wheel-button" aria-label={t('settings_accent_gradient_custom')} aria-pressed={custom} style={{ color: whiteReads(stops[0]) ? '#fff' : '#000' }} onClick={onCustom}>
            <i style={{ background: accentFill(settings.accent) }} />
            {custom ? <Icon name={sf('checkmark', 'bold')} size={11} /> : null}
          </Pressable>
        </span>
      </span>
    </Row>
  );
}

/** The app asks the App Store, which nothing here does, so it reports that it could not. */
function CheckForUpdates() {
  const { t } = useLocale();
  const { alert } = useOverlays();
  return (
    <Row
      title={t('settings_check_for_updates')}
      tint="accent"
      onClick={() => alert({ title: t('update_check_failed_title'), message: t('update_check_failed_message'), buttons: [{ label: t('action_got_it'), role: 'cancel' }] })}
    />
  );
}
