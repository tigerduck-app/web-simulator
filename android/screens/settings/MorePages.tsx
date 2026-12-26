import { useEffect, useState } from 'react';
import { k, useLocale } from '../../lib/i18n';
import { useLink } from '../../lib/link';
import { useNav } from '../../lib/nav';
import { usePrefs } from '../../lib/prefs';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon } from '../../ui/Icon';
import { PushedPage } from '../../ui/Page';
import { Paragraph } from '../../ui/Paragraph';
import { Pressable } from '../../ui/Pressable';
import { Card, Gap, LinkRow, Note, PickRow, Title, ToggleRow, useFlash } from '../../ui/settings';
import { Slider } from '../../ui/Slider';
import { Spinner } from '../../ui/Spinner';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { useSession } from '../../lib/session';
import { URLS } from './urls';

/** Where the accent shows as the gradient that it is (GradientUsageRows). */
export function GradientPage() {
  const { t } = useLocale();
  const { prefs: { accent, gradientOnWidgets }, set } = usePrefs();
  return (
    <PushedPage title={t('settings_accent_gradient_usage')}>
      <div className="settings"><Card><ToggleRow label={t('settings_accent_gradient_on_widgets')} isOn={gradientOnWidgets} isOff={accent.stops.length < 2} onToggle={() => set({ gradientOnWidgets: !gradientOnWidgets })} /></Card></div>
    </PushedPage>
  );
}

/** What the app tells of, each with settings of its own (NotificationSwitchRows). The demo account has none for Moodle. */
export function SwitchesPage() {
  const { t } = useLocale();
  const { push } = useNav();
  const { mail } = useSession();
  return (
    <PushedPage title={t('settings_notification_switches')}>
      <div className="settings">
        <Card>
          <LinkRow label={t('live_activity_channel_name')} onOpen={() => push('settings/live')} />
          <LinkRow label={t('settings_assignment_due_reminder')} onOpen={() => push('settings/reminders')} />
          <LinkRow label={t('bulletin_notifications_title')} onOpen={() => push('settings/bulletins')} />
          <LinkRow label={t('school_mail_settings_notifications')} closed={mail ? undefined : t('settings_gate_mail_sign_in')} onOpen={() => push('settings/mail-notifications')} />
        </Card>
      </div>
    </PushedPage>
  );
}

export function OtherPage() {
  const { t } = useLocale();
  const { push } = useNav();
  const { prefs: { rotation, analytics }, set } = usePrefs();
  return (
    <PushedPage title={t('settings_section_other_settings')}>
      <div className="settings">
        <Card>
          <LinkRow label={t('settings_api_endpoint')} onOpen={() => push('settings/endpoint')} />
          <LinkRow label={t('vibration_settings_title')} onOpen={() => push('settings/vibration')} />
          <PickRow label={t('settings_screen_rotation')} chosen={rotation} all={[['auto', t('common_automatic')], ['enabled', t('common_enabled')], ['disabled', t('common_disabled')]]} onPick={(rotation) => set({ rotation })} />
          <ToggleRow label={t('settings_analytics_enabled')} isOn={analytics} onToggle={() => set({ analytics: !analytics })} />
        </Card>
        <Note>{t('settings_analytics_description')}</Note>
      </div>
    </PushedPage>
  );
}

export function AboutPage() {
  const { t } = useLocale();
  const { push } = useNav();
  const open = useLink();
  return (
    <PushedPage title={t('settings_about_others')}>
      <div className="settings">
        <Card>
          <LinkRow label={t('settings_check_server_status')} onOpen={() => open(URLS.status)} />
          <LinkRow label={t('settings_feedback_bug_report')} onOpen={() => open(URLS.issues)} />
          <LinkRow label={t('settings_privacy_policy')} onOpen={() => open(URLS.privacy)} />
          <LinkRow label={t('settings_delete_account')} onOpen={() => open(URLS.deletion)} />
          <LinkRow label={t('settings_open_source_licenses')} onOpen={() => push('settings/licenses')} />
          <LinkRow label={t('settings_view_source_code')} onOpen={() => push('settings/source')} />
        </Card>
      </div>
    </PushedPage>
  );
}

const ORG = 'tigerduck-app';
const REPOS: readonly [name: string, note: string][] = [
  ['tigerduck-app-android', k('source_code_picker_repo_android_description')], ['tigerduck-app', k('source_code_picker_repo_apple_description')], ['app-translation', k('source_code_picker_repo_translation_description')],
  ['name-abbr', k('source_code_picker_repo_name_abbr_description')], ['tigerduck-web', k('source_code_picker_repo_web_description')],
];
/** Where the code is (SourceCodePickerScreen.kt). */
export function SourcePage() {
  const { t } = useLocale();
  const open = useLink();
  const row = (name: string, note: string, url: string, isThis = false) => (
    <Pressable key={name} className="repo" onClick={() => open(url)}>
      <span><span><Text of="body-medium" className="cut">{name}</Text>{isThis ? <i><Text of="label-small">{t('source_code_picker_current_app_badge')}</Text></i> : null}</span><Text of="body-small" className="faint cut">{t(note)}</Text></span>
      <Icon name={icon('ChevronRight')} size={18} className="settings-chevron" />
    </Pressable>
  );
  return (
    <PushedPage title={t('settings_view_source_code')}>
      <div className="settings close">
        <Card>{row(ORG, k('source_code_picker_org_description'), `https://github.com/${ORG}`)}</Card>
        <Title>{t('source_code_picker_section_repositories')}</Title>
        <Card className="repos">{REPOS.map(([name, note], i) => row(name, note, `https://github.com/${ORG}/${name}`, i === 0))}</Card>
      </div>
    </PushedPage>
  );
}

const SCENES: readonly [id: string, name: string, strength: number, length: number][] = [
  ['tab', k('haptic_scenario_tab_switch'), 75, 14], ['pull', k('haptic_scenario_pull_to_refresh'), 60, 12], ['tick', k('haptic_scenario_time_slider_tick'), 60, 6], ['reorder', k('haptic_scenario_tab_reorder'), 70, 12],
  ['hold', k('haptic_scenario_class_table_long_press'), 80, 20], ['copy', k('course_detail_copy_code'), 60, 12], ['flip', k('haptic_scenario_flip_to_library'), 60, 20],
];
const STRENGTHS: readonly [string, number][] = [[k('haptic_preset_subtle'), 30], [k('haptic_preset_medium'), 60], [k('haptic_preset_strong'), 100]];
const LENGTHS: readonly [string, number][] = [[k('haptic_preset_short'), 8], [k('haptic_preset_medium'), 20], [k('haptic_preset_long'), 40]];
const LENGTH = { least: 5, most: 60 };

/** How the phone shakes (VibrationSettingsScreen.kt). A phone that can does so for each change, as the app has it do. */
export function VibrationPage() {
  const { t } = useLocale();
  const { prefs: { haptics }, set } = usePrefs();
  return (
    <PushedPage title={t('vibration_settings_title')}>
      <div className="settings vibration">
        <Paragraph of="body-small" className="vibration-note">{t('vibration_settings_motor_warning')}</Paragraph>
        {SCENES.map(([id, name, strength, length]) => (
          <Scene
            key={id} name={t(name)} now={haptics[id] ?? { strength, length }}
            onChange={(now) => set({ haptics: { ...haptics, [id]: now } })}
            onRevert={() => { const { [id]: _, ...others } = haptics; set({ haptics: others }); }}
          />
        ))}
      </div>
    </PushedPage>
  );
}

const shake = ({ length }: { length: number }) => void navigator.vibrate?.(length);

function Scene({ name, now, onChange, onRevert }: { name: string; now: { strength: number; length: number }; onChange: (now: { strength: number; length: number }) => void; onRevert: () => void }) {
  const { t } = useLocale();
  const [shown, setShown] = useState(now);
  useEffect(() => setShown(now), [now.strength, now.length]);
  const row = useFlash(name);
  const commit = (next: typeof now) => {
    setShown(next);
    onChange(next);
    shake(next);
  };
  return (
    <Card>
      <div ref={row as React.RefObject<HTMLDivElement>} className="scene">
        <div><Text of="title-small" className="lines">{name}</Text><Pressable className="text-button" onClick={onRevert}><Icon name={icon('Refresh')} size={16} /><Text of="label-large">{t('vibration_settings_revert')}</Text></Pressable></div>
        <Part label={t('vibration_settings_section_strength_pct')} told={String(shown.strength)} presets={STRENGTHS} onPreset={(strength) => commit({ ...shown, strength })}>
          <Slider label={t('vibration_settings_section_strength_pct')} told={String(shown.strength)} value={shown.strength / 5} count={21} onChange={(place) => setShown({ ...shown, strength: place * 5 })} onDone={() => commit(shown)} />
        </Part>
        <Part label={t('vibration_settings_section_length_ms')} told={`${shown.length} ms`} presets={LENGTHS} onPreset={(length) => commit({ ...shown, length })}>
          <Slider label={t('vibration_settings_section_length_ms')} told={`${shown.length} ms`} value={shown.length - LENGTH.least} count={LENGTH.most - LENGTH.least + 1} onChange={(place) => setShown({ ...shown, length: LENGTH.least + place })} onDone={() => commit(shown)} />
        </Part>
      </div>
    </Card>
  );
}

function Part({ label, told, presets, onPreset, children }: { label: string; told: string; presets: typeof STRENGTHS; onPreset: (value: number) => void; children: React.ReactNode }) {
  const { t } = useLocale();
  return (
    <div className="scene-part">
      <div><Text of="label-large">{label}</Text><Text of="label-medium">{told}</Text></div>
      <div className="presets">{presets.map(([name, value]) => <Pressable key={name} className="preset" onClick={() => onPreset(value)}><span><Text of="label-large">{t(name)}</Text></span></Pressable>)}</div>
      {children}
    </div>
  );
}

const PRIVATE = /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|localhost$)/;
/** Which server the app talks to (ApiEndpointDebugScreen.kt). The simulator asks none, so none that is typed answers. */
export function EndpointPage() {
  const { t } = useLocale();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [isChecking, setChecking] = useState(false);
  const label = useFlash(t('settings_api_endpoint_effective_title'));
  useEffect(() => {
    if (!isChecking) return;
    const timer = setTimeout(() => {
      setChecking(false);
      setError(t('settings_api_endpoint_error_unreachable', new URL(draft.trim()).host));
    }, 1000);
    return () => clearTimeout(timer);
  }, [isChecking]);
  const save = () => {
    setError('');
    let url: URL;
    try {
      url = new URL(draft.trim());
    } catch {
      return setError(t('settings_api_endpoint_error_malformed'));
    }
    if (!/^https?:$/.test(url.protocol)) return setError(t('settings_api_endpoint_error_malformed'));
    if (url.protocol === 'http:' && !PRIVATE.test(url.hostname)) return setError(t('settings_api_endpoint_error_insecure'));
    setChecking(true);
  };
  return (
    <PushedPage title={t('settings_api_endpoint')}>
      <div className="endpoint">
        <span ref={label}><Text of="label-medium">{t('settings_api_endpoint_effective_title')}</Text></span>
        <span className="text endpoint-url">{URLS.api}</span>
        <Text of="label-medium" className="endpoint-change">{t('settings_api_endpoint_change_title')}</Text>
        <div>
          <TextField label="" name={t('settings_api_endpoint_change_title')} hint={t('settings_api_endpoint_placeholder')} value={draft} isWrong={error !== ''} onChange={(words) => { setDraft(words); setError(''); }} />
          {error ? <Paragraph of="body-small" className="endpoint-error">{error}</Paragraph> : null}
        </div>
        <div className="endpoint-buttons">
          <Pressable className="fill-button" disabled={isChecking || !draft.trim()} onClick={save}><span>{isChecking ? <Spinner size={16} /> : null}<Text of="label-large">{isChecking ? t('settings_api_endpoint_checking') : t('action_save')}</Text></span></Pressable>
          <Pressable className="fill-button outlined" disabled><span><Text of="label-large">{t('settings_api_endpoint_reset_action')}</Text></span></Pressable>
        </div>
        <Paragraph of="body-small" className="endpoint-note">{t('settings_api_endpoint_https_note')}</Paragraph>
      </div>
    </PushedPage>
  );
}

const LANGUAGES = 'bg bn ca cs da de el en en-AU en-CA en-IN en-GB es et fi fil fr gu hi hr hu id is it ja kk kn ko lt lv ml mr ms nl no pa pl pt-BR pt-PT ro ru sk sl sr sv ta te th tr uk vi yue-HK zh-Hans zh-Hant'.split(' ');
/** What a browser does not know by its own name. */
const NAMED: Record<string, string> = { 'yue-HK': '粵語（香港）' };
const OWN = { en: 'en', zh: 'zh-Hant' } as const;
/** The app's languages (LanguagePickerScreen.kt), of which the simulator speaks two. */
export function LanguagePage() {
  const { t, locale } = useLocale();
  const { pop } = useNav();
  const { prefs: { language }, set } = usePrefs();
  const [query, setQuery] = useState('');
  const chosen = language === 'system' ? 'system' : OWN[language ?? locale];
  const rows = LANGUAGES.map((tag) => ({ tag, own: NAMED[tag] ?? new Intl.DisplayNames(tag, { type: 'language', languageDisplay: 'standard' }).of(tag)!, name: new Intl.DisplayNames(OWN[locale], { type: 'language', languageDisplay: 'standard' }).of(tag)! })).sort((a, b) => a.own.localeCompare(b.own, 'en'));
  const words = query.trim().toLowerCase();
  const found = rows.filter(({ tag, own, name }) => [tag, own, name].some((one) => one.toLowerCase().includes(words)));
  const pick = (next: typeof language) => {
    set({ language: next });
    pop();
  };
  const speaks = (tag: string) => Object.entries(OWN).find(([, one]) => one === tag)?.[0] as keyof typeof OWN | undefined;
  return (
    <PushedPage title={t('settings_language')}>
      <div className="settings close languages">
        <Paragraph of="body-small" className="languages-note">{t('language_picker_ai_translation_note')}</Paragraph>
        <label className="small-search">
          <Icon name={icon('Search')} size={18} />
          <input type="text" enterKeyHint="search" autoComplete="off" spellCheck={false} aria-label={t('action_search')} placeholder={t('action_search')} value={query} onChange={({ target }) => setQuery(target.value)} />
          {query ? <Pressable aria-label={t('action_clear_text')} onClick={() => setQuery('')}><Icon name={icon('Clear')} size={18} /></Pressable> : null}
        </label>
        <Card><Language name={t('settings_language_follow_system')} isChosen={chosen === 'system'} onPick={() => pick('system')} /></Card>
        {found.length ? <Card className="language-rows">{found.map(({ tag, own, name }) => <Language key={tag} name={own} note={own === name ? undefined : name} isChosen={tag === chosen} onPick={() => { const one = speaks(tag); if (one) pick(one); }} />)}</Card> : null}
      </div>
    </PushedPage>
  );
}

function Language({ name, note, isChosen, onPick }: { name: string; note?: string; isChosen: boolean; onPick: () => void }) {
  return <Pressable className="language" role="radio" aria-checked={isChosen} onClick={onPick}><i className="menu-radio" /><span><Text of="body-medium" className="cut">{name}</Text>{note ? <Text of="body-small" className="cut faint">{note}</Text> : null}</span></Pressable>;
}

/** The demo phone's own id on the server. */
const DEVICE = '6661b373-f865-54e6-8a2d-871e341263dd';
/** What the app keeps on its server besides (CloudSyncSettingsScreen.kt). Nothing here is sent. */
export function SyncPage() {
  const { t } = useLocale();
  const { push } = useNav();
  const open = useLink();
  const { prefs: { sync }, set } = usePrefs();
  const [isAsking, setAsking] = useState(false);
  const change = (to: Partial<typeof sync>) => set({ sync: { ...sync, ...to } });
  const link = (label: string, url: string) => <Pressable className="blue-link" onClick={() => open(url)}><Text of="body-medium" className="lines">{label}</Text><Icon name={icon('automirrored/filled/OpenInNew')} size={16} /></Pressable>;
  const id = useFlash(t('cloud_sync_device_id'));
  return (
    <PushedPage title={t('cloud_sync_title')}>
      <div className="sync">
        <Card><Kept label={t('sync_essential_toggle')} note={t('sync_essential_footer')} isOn isOff onToggle={() => {}} /></Card>
        <Card><Kept label={t('sync_courses_toggle')} note={t('sync_courses_footer')} isOn={sync.courses} onToggle={() => (sync.courses ? setAsking(true) : change({ courses: true }))} /></Card>
        {sync.courses ? <Card><LinkRow label={t('sync_content_nav_label')} onOpen={() => push('settings/sync-content')} /></Card> : <Card><div className="sync-warning"><Icon name={icon('Info')} size={20} /><Paragraph of="body-small">{t('settings_sync_disabled_note')}</Paragraph></div></Card>}
        <Card><Kept label={t('settings_server_push_label')} note={t('settings_server_push_footer')} isOn={sync.push} onToggle={() => change({ push: !sync.push })} /></Card>
        <Title>{t('sync_status_nav_label')}</Title>
        <Card className="sync-status">
          <div><Icon name={icon('CheckCircle')} size={18} /><Text of="body-medium" className="lines">{t('push_server_status_device_registration')}</Text><Text of="label-small">{t('bulletin_push_status_registration_done')}</Text></div>
          <Pressable ref={id as React.RefObject<HTMLButtonElement>} onClick={() => void navigator.clipboard?.writeText(DEVICE).catch(() => {})}>
            <span><Text of="body-medium">{t('cloud_sync_device_id')}</Text><Text of="body-small">{DEVICE}</Text></span><span role="img" aria-label={t('device_id_copy_action')}><Icon name={icon('ContentCopy')} size={20} /></span>
          </Pressable>
        </Card>
        <Gap high={8} />
        <Card>{link(t('settings_learn_more_backend'), URLS.sync)}{link(t('onboarding_privacy_policy_label'), URLS.privacy)}{link(t('onboarding_privacy_delete_account_label'), URLS.deletion)}</Card>
        <Dialog
          isOpen={isAsking} title={t('sync_off_title', t('sync_courses_toggle'))} message={t('sync_off_pen_pals_message')} dismiss={t('action_cancel')} onDismiss={() => setAsking(false)}
          confirm={{ label: t('action_turn_off'), isRisky: true, onConfirm: () => { setAsking(false); change({ courses: false }); } }}
        />
      </div>
    </PushedPage>
  );
}

function Kept({ label, note, isOn, isOff, onToggle }: { label: string; note: string; isOn: boolean; isOff?: boolean; onToggle: () => void }) {
  const row = useFlash(label);
  return (
    <div ref={row as React.RefObject<HTMLDivElement>} className="kept">
      <div><Paragraph of="body-medium">{label}</Paragraph><Paragraph of="body-small" className="faint">{note}</Paragraph></div>
      <button type="button" className="switch-button" role="switch" aria-checked={isOn} aria-label={label} disabled={isOff} onClick={onToggle}><i className="switch" /></button>
    </div>
  );
}

/** What of it goes along (SyncContentScreen.kt). Assignments go only with the class table they are of. */
export function SyncContentPage() {
  const { t } = useLocale();
  const { prefs: { sync }, set } = usePrefs();
  const row = (label: string, name: 'table' | 'assignments' | 'reminders' | 'live') => <ToggleRow label={label} isOn={sync[name]} onToggle={() => set({ sync: { ...sync, [name]: !sync[name] } })} />;
  return (
    <PushedPage title={t('sync_content_nav_label')}>
      <div className="sync">
        <Card className="inset-lines">{row(t('cloud_sync_class_table'), 'table')}{sync.table ? row(t('cloud_sync_assignments'), 'assignments') : null}</Card>
        <Card className="inset-lines">{row(t('sync_content_assignment_reminders'), 'reminders')}{row(t('sync_content_live_activity'), 'live')}</Card>
      </div>
    </PushedPage>
  );
}
