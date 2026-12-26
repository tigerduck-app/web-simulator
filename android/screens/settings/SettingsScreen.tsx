import { useEffect, useRef, useState } from 'react';
import about from '../../demo/about.json';
import { FEATURES } from '../../lib/features';
import { requestFlash } from '../../lib/flash';
import { useLocale } from '../../lib/i18n';
import { useLink } from '../../lib/link';
import { useNav } from '../../lib/nav';
import { usePrefs } from '../../lib/prefs';
import { useSession } from '../../lib/session';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon } from '../../ui/Icon';
import { TabPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { useReveal } from '../../ui/reveal';
import { SearchField } from '../../ui/SearchList';
import { Card, Gap, LinkRow, PickRow, Title, useFlash } from '../../ui/settings';
import { Spinner } from '../../ui/Spinner';
import { Text } from '../../ui/Text';
import { useTables } from '../classtable/state';
import { OWN_NAME } from '../classtable/table';
import { useAccentLook } from './AccentPages';
import { search, type Result } from './catalog';
import { ICONS } from './IconPage';
import { LoginDialog } from './LoginDialog';
import { POOL } from './tabs';
import { URLS } from './urls';

/** The settings (SettingsScreen.kt), with a search over their top that is pulled down. */
export function SettingsScreen() {
  const { t, locale } = useLocale();
  const { push } = useNav();
  const { prefs } = usePrefs();
  const { people } = useTables();
  const { mail, library } = useSession();
  const [query, setQuery] = useState('');
  const [isTyping, setTyping] = useState(false);
  const page = useRef<HTMLElement>(null);
  const hasSearch = useReveal(page, isTyping || query !== '');
  const isSearch = query.trim() !== '';
  const found = search(query, { prefs, isSignedIn: { mail, library }, hasPeople: people.length > 0, features: POOL.map((feature) => FEATURES[feature].name) }, locale, t);
  const open = ({ to, item }: Result) => {
    requestFlash(item.title, item.section);
    if (to) return push(to);
    (document.activeElement as HTMLElement | null)?.blur();
    setQuery('');
  };
  return (
    <TabPage ref={page} title={t('feature_settings')} className="settings-page">
      {hasSearch ? <SearchField label={t('action_search')} query={query} onQuery={setQuery} onFocusChange={setTyping} /> : null}
      {!isSearch ? <Sections /> : found.length ? (
        <Card>{found.map((one) => <Pressable key={one.path.join('›')} className="settings-row" onClick={() => open(one)}><Text of="body-medium" className="lines">{one.path.join(' › ')}</Text></Pressable>)}</Card>
      ) : null}
    </TabPage>
  );
}

const CHECKS_MS = 800;

function Sections() {
  const { t, locale } = useLocale();
  const { push } = useNav();
  const open = useLink();
  const { prefs, set } = usePrefs();
  const accent = useAccentLook();
  const [check, setCheck] = useState<'runs' | 'told'>();
  useEffect(() => {
    if (check !== 'runs') return;
    const timer = setTimeout(() => setCheck('told'), CHECKS_MS);
    return () => clearTimeout(timer);
  }, [check]);
  const version = useFlash(t('settings_version'));
  const updates = useFlash(t('settings_check_for_updates'));
  return (
    <>
      <Accounts />
      <Gap high={16} />
      <Title isLarge>{t('settings_section_appearance')}</Title>
      <Card>
        <LinkRow label={t('settings_accent_color')} mark={<span className="accent-mark" role="img" aria-label={accent.name} style={{ background: accent.look }} />} onOpen={() => push('settings/accent')} />
        <LinkRow label={t('settings_accent_gradient_usage')} onOpen={() => push('settings/gradient')} />
        <PickRow label={t('settings_visual_preset_label')} chosen={prefs.look} all={[['TigerDuck', 'TigerDuck'], ['TAT', 'TAT']]} onPick={(look) => set({ look })} />
        <PickRow label={t('settings_color_theme')} chosen={prefs.theme} all={[['system', t('settings_theme_system')], ['dark', t('settings_theme_dark')], ['light', t('settings_theme_light')]]} onPick={(theme) => set({ theme })} />
        <LinkRow label={t('settings_display_size_title')} onOpen={() => push('settings/display')} />
        <LinkRow label={t('tab_editor_title')} onOpen={() => push('settings/tabs')} />
      </Card>
      <Gap high={16} />
      <Title isLarge>{t('settings_section_notifications')}</Title>
      <Card>
        <LinkRow label={t('notification_permission_settings_nav_title')} onOpen={() => push('settings/permissions')} />
        <LinkRow label={t('settings_notification_switches')} onOpen={() => push('settings/switches')} />
      </Card>
      <Gap high={16} />
      <Title isLarge>{t('settings_section_pages')}</Title>
      <Card>
        <LinkRow label={t('feature_home')} onOpen={() => push('settings/home')} />
        <LinkRow label={t('feature_class_table')} onOpen={() => push('settings/class-table')} />
        <LinkRow label={t('feature_announcements')} onOpen={() => push('settings/bulletins')} />
        <LinkRow label={t('feature_school_mail')} onOpen={() => push('settings/mail')} />
        <LinkRow label={t('feature_library')} onOpen={() => push('settings/library')} />
      </Card>
      <Gap high={16} />
      <Title isLarge>{t('cloud_sync_title')}</Title>
      <Card><LinkRow label={t('cloud_sync_title')} value={prefs.sync.courses ? t('settings_sync_status_on') : t('settings_sync_status_off')} onOpen={() => push('settings/sync')} /></Card>
      <Gap high={16} />
      <Title isLarge>{t('feature_category_language')}</Title>
      <Card><LinkRow label={t('settings_language')} value={prefs.language === 'system' ? t('settings_language_follow_system') : (prefs.language ?? locale) === 'zh' ? '中文（繁體）' : 'English'} onOpen={() => push('settings/language')} /></Card>
      <Gap high={16} />
      <Title isLarge>{t('settings_section_other_settings')}</Title>
      <Card>
        <LinkRow label={t('settings_app_icon')} value={t(ICONS.find(([id]) => id === prefs.icon)![1])} onOpen={() => push('settings/icon')} />
        <LinkRow label={t('settings_storage_title')} onOpen={() => push('settings/storage')} />
        <LinkRow label={t('settings_page_browser')} onOpen={() => push('settings/browser')} />
        <LinkRow label={t('settings_page_moodle')} onOpen={() => push('settings/moodle')} />
        <LinkRow label={t('settings_section_other_settings')} onOpen={() => push('settings/other')} />
      </Card>
      <Gap high={16} />
      <Title isLarge>{t('settings_section_about')}</Title>
      <Card>
        <div ref={version as React.RefObject<HTMLDivElement>} className="settings-row"><span className="settings-pair"><Text of="body-medium">{t('settings_version')}</Text><Text of="body-small" className="faint">{`${about.version} (${about.build})`}</Text></span></div>
        <Pressable ref={updates as React.RefObject<HTMLButtonElement>} className="settings-row checks" disabled={check === 'runs'} onClick={() => setCheck('runs')}><Text of="body-medium" className="settings-label">{t('settings_check_for_updates')}</Text>{check === 'runs' ? <Spinner size={18} /> : <Icon name={icon('ChevronRight')} size={18} className="settings-chevron" />}</Pressable>
        <LinkRow label={t('settings_whats_new')} onOpen={() => push('settings/whats-new')} />
        <LinkRow label={t('settings_official_website')} onOpen={() => open(URLS.website)} />
        <LinkRow label={t('settings_user_guide')} onOpen={() => open(URLS.guide[locale])} />
        <LinkRow label={t('settings_about_others')} onOpen={() => push('settings/about')} />
      </Card>
      <Dialog isOpen={check === 'told'} title={t('update_up_to_date_title')} message={t('update_up_to_date_message', t('app_name'))} confirm={{ label: t('action_got_it'), onConfirm: () => setCheck(undefined) }} onDismiss={() => setCheck(undefined)} />
    </>
  );
}

type Account = 'school' | 'library' | 'mail';
/** The three accounts, each signed in and out by itself. The school's stays: without it the simulator would have nothing to show. */
function Accounts() {
  const { t } = useLocale();
  const { library, setLibrary, mail, setMail } = useSession();
  const { people } = useTables();
  const [asked, setAsked] = useState<Account>('library');
  const [isAsking, setAsking] = useState(false);
  const [entered, setEntered] = useState<'library' | 'mail'>('mail');
  const [isEntering, setEntering] = useState(false);
  const signedIn = { school: true, library, mail };
  const names: [Account, string][] = [['school', t('settings_account_ntust_system')], ['library', t('settings_account_library_system')], ['mail', t('school_mail_account_title')]];
  const leave = () => {
    setAsking(false);
    if (asked === 'library') setLibrary(false);
    if (asked === 'mail') setMail(false);
  };
  return (
    <>
      <Title isLarge>{t('settings_section_account')}</Title>
      <Card>
        {names.map(([id, name]) => (
          <AccountRow
            key={id} name={name} isIn={signedIn[id]} account={signedIn[id] ? OWN_NAME : undefined}
            onPress={() => { if (signedIn[id]) { setAsked(id); setAsking(true); } else if (id !== 'school') { setEntered(id); setEntering(true); } }}
          />
        ))}
      </Card>
      <Dialog
        isOpen={isAsking} dismiss={t('action_cancel')} onDismiss={() => setAsking(false)} confirm={{ label: t('action_sign_out'), isRisky: true, onConfirm: leave }}
        title={asked === 'library' ? t('settings_library_sign_out') : asked === 'mail' ? t('settings_mail_sign_out') : t('action_sign_out')} message={asked === 'school' && people.length ? t('settings_sign_out_imported_tables') : undefined}
      />
      <LoginDialog account={entered} isOpen={isEntering} onClose={() => setEntering(false)} onSignIn={() => { setEntering(false); if (entered === 'mail') setMail(true); else setLibrary(true); }} />
    </>
  );
}

function AccountRow({ name, account, isIn, onPress }: { name: string; account?: string; isIn: boolean; onPress: () => void }) {
  const { t } = useLocale();
  const row = useFlash(name);
  return (
    <div ref={row as React.RefObject<HTMLDivElement>} className="account">
      <i className={isIn ? 'in' : ''} />
      <span><Text of="body-medium" className="lines">{name}</Text>{account ? <Text of="label-small" className="faint">{account}</Text> : null}</span>
      <Pressable className={`wide-button ${isIn ? 'outlined out' : 'filled'}`} onClick={onPress}><span><Text of="label-large">{isIn ? t('action_sign_out') : t('action_sign_in')}</Text></span></Pressable>
    </div>
  );
}
