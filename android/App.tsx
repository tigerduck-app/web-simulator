import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useBack, useBackKey } from './lib/back';
import { drawnAccent, PRESETS, WALLPAPER } from './lib/color';
import { FEATURES } from './lib/features';
import { useNoBrowserMenu } from './lib/gesture';
import { LocaleContext, translator, useLocale, type Locale } from './lib/i18n';
import { BrowserState } from './lib/link';
import { NavHost, useNav, type Route } from './lib/nav';
import { later } from './lib/later';
import { PrefsState, usePrefs } from './lib/prefs';
import { HomeScreen } from './screens/home/HomeScreen';
import { HomeState } from './screens/home/state';
import { SessionState } from './lib/session';
import { BulletinState } from './screens/bulletins/bulletins';
import { BulletinPage } from './screens/bulletins/BulletinPages';
import { BulletinsScreen } from './screens/bulletins/BulletinsScreen';
import { CalendarScreen } from './screens/calendar/CalendarScreen';
import { ClassTableScreen } from './screens/classtable/ClassTableScreen';
import { TablesState, useTables } from './screens/classtable/state';
import { switcherItems } from './screens/classtable/switcher';
import type { Owner } from './screens/classtable/table';
import { AnnouncementPage, AnnouncementsPage } from './screens/course/AnnouncementPages';
import { AssignmentPage, AssignmentsPage } from './screens/course/AssignmentPages';
import { FilesPage, TextPage } from './screens/course/FilePages';
import { ForumPage, ThreadPage } from './screens/course/ForumPages';
import { GradesPage } from './screens/course/GradesPage';
import { MemberPage, MembersPage } from './screens/course/MemberPages';
import { PalAssignmentPage } from './screens/course/PalAssignmentPage';
import { MoodleState } from './screens/course/state';
import { LibraryScreen } from './screens/library/LibraryScreen';
import { ComposePage } from './screens/mail/ComposePage';
import { MailState } from './screens/mail/mailbox';
import { MailScreen } from './screens/mail/MailScreen';
import { MessagePage } from './screens/mail/MessagePage';
import { MoreScreen } from './screens/more/MoreScreen';
import { BottomBar } from './ui/BottomBar';
import { icon } from './ui/Icon';
import { LayerHost } from './ui/layers';
import { Menu } from './ui/Menu';
import { SystemBars } from './ui/SystemBars';
import { toast, Toast } from './ui/toast';

const Scores = later(() => import('./screens/scores/ScoresScreen').then((all) => all.ScoresScreen));
const Evaluation = later(() => import('./screens/evaluation/EvaluationScreen').then((all) => all.EvaluationScreen));
const Information = later(() => import('./screens/information/InformationScreen').then((all) => all.InformationScreen));
const Classrooms = later(() => import('./screens/classrooms/ClassroomsScreen').then((all) => all.ClassroomsScreen));

const Licenses = later(() => import('./screens/settings/LicensePages').then((all) => all.LicensePages));
const Settings = later(() => import('./screens/settings/pages').then((all) => all.SettingsPages));
const Overlays = later(() => import('./screens/classtable/Overlays').then((all) => all.TableOverlays));
const Browser = later(() => import('./screens/browser/Browser').then((all) => all.Browser));

const PAGES: Record<Exclude<Route, `settings/${string}`>, () => React.ReactNode> = {
  home: () => <HomeScreen />, classTable: () => <ClassTableScreen />, mail: () => <MailScreen />, library: () => <LibraryScreen />, more: () => <MoreScreen />, calendar: () => <CalendarScreen />, announcements: () => <BulletinsScreen />,
  'mail/message': () => <MessagePage />, 'mail/compose': () => <ComposePage />, bulletin: () => <BulletinPage />,
  'course/announcements': () => <AnnouncementsPage />, 'course/announcement': () => <AnnouncementPage />, 'course/files': () => <FilesPage />, 'course/text': () => <TextPage />, 'course/assignments': () => <AssignmentsPage />,
  'course/grades': () => <GradesPage />, 'course/members': () => <MembersPage />, 'course/member': () => <MemberPage />, 'course/forum': () => <ForumPage />, 'course/thread': () => <ThreadPage />, assignment: () => <AssignmentPage />, 'course/pal-assignment': () => <PalAssignmentPage />,
  score: () => <Scores />, evaluation: () => <Evaluation />, informationSystem: () => <Information />, emptyClassroom: () => <Classrooms />, settings: () => <Settings />,
};

const isSettings = (route: Route): route is `settings/${string}` => route.startsWith('settings/');

export function App({ locale, theme }: { locale: Locale; theme: 'light' | 'dark' }) {
  useNoBrowserMenu();
  useBackKey();
  return (
    <PrefsState>
      <Look locale={locale} theme={theme}><BrowserState><SessionState><MailState><TablesState><MoodleState><BulletinState><HomeState>
        <LayerHost><Pages /></LayerHost>
        <Toast />
        <SystemBars />
      </HomeState></BulletinState></MoodleState></TablesState></MailState></SessionState></BrowserState></Look>
    </PrefsState>
  );
}

/** Has the app speak and look as its settings have it, and where they leave it to the system, as the host does. */
function Look({ locale: hosts, theme: system, children }: { locale: Locale; theme: 'light' | 'dark'; children: ReactNode }) {
  const { prefs: { language, theme: picked, accent, followsWallpaper } } = usePrefs();
  const locale = language === 'system' || !language ? hosts : language;
  const theme = picked === 'system' ? system : picked;
  const value = useMemo(() => ({ locale, t: translator(locale) }), [locale]);
  const root = document.documentElement;
  useLayoutEffect(() => {
    root.dataset.theme = theme;
    root.style.colorScheme = theme === 'dark' ? 'only dark' : 'only light';
    root.lang = locale === 'en' ? 'en' : 'zh-Hant';
  }, [theme, locale]);
  useLayoutEffect(() => {
    const color = followsWallpaper ? WALLPAPER[theme][0] : accent.stops[0] === PRESETS[0][0] ? undefined : drawnAccent(accent.stops[0], theme === 'dark');
    if (!color) return;
    root.style.setProperty('--primary', color);
    for (const look of ['light', 'dark'] as const) root.style.setProperty(`--accent-${look}`, followsWallpaper ? WALLPAPER[look][0] : drawnAccent(accent.stops[0], look === 'dark'));
    root.dataset.accent = '';
    return () => {
      for (const name of ['--primary', '--accent-light', '--accent-dark']) root.style.removeProperty(name);
      delete root.dataset.accent;
    };
  }, [theme, accent, followsWallpaper]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

function Pages() {
  const { prefs } = usePrefs();
  return <NavHost tabs={[...prefs.tabs, 'more']} page={(route) => (route === 'settings/licenses' || route === 'settings/license' ? <Licenses /> : isSettings(route) ? <Settings /> : PAGES[route]())}>{(pages) => <>{pages}<Tabs /><Overlays /><Browser /></>}</NavHost>;
}

/** A second back so soon after the first leaves the app, which the site around the phone then takes. */
const LEAVES_MS = 2000;
const DOUBLE_MS = 300;

function Tabs() {
  const { t, locale } = useLocale();
  const { route, openTab } = useNav();
  const { prefs } = usePrefs();
  const { owner, show, ownName, people, open, share } = useTables();
  const tapped = useRef(-Infinity);
  /** A second tap on the class table's tab, so soon after the first, goes on to the next one who stands in turn (ClassTableTabTaps). */
  const onSelect = (id: string) => {
    const isSecond = id === 'classTable' && route === 'classTable' && performance.now() - tapped.current < DOUBLE_MS;
    tapped.current = isSecond || id !== 'classTable' || route !== 'classTable' ? -Infinity : performance.now();
    if (!isSecond) return openTab(id as Route);
    const turn: Owner[] = ['own', ...people.filter(({ placement }) => placement === 'rotation').map((one) => one.id)];
    show(turn[(turn.indexOf(owner) + 1) % turn.length]);
  };
  const [hasMenu, setMenu] = useState(false);
  const table = useRef<HTMLElement>(null);
  const told = useRef(-Infinity);
  // The app starts on Home, also when the bar has another first tab now.
  useBack(route === 'home' || route === prefs.tabs[0], () => {
    if (performance.now() - told.current < LEAVES_MS) return false;
    told.current = performance.now();
    toast(t('app_exit_confirm_toast'));
  });
  // It has the bar in itself, to be arranged.
  if (route === 'settings/tabs') return null;
  return (
    <>
      <BottomBar
        // Where More opens the settings the bar still tells it.
        selected={route === 'settings' ? 'more' : route}
        onSelect={onSelect}
        held={{ id: 'classTable', ref: table, onHold: () => setMenu(true) }}
        tabs={[...prefs.tabs.map((id) => ({ id, label: t(FEATURES[id].short), icon: FEATURES[id].icon })), { id: 'more', label: t('feature_more_short'), icon: icon('MoreHoriz') }]}
      />
      <Menu
        isOpen={hasMenu} from={table} onClose={() => setMenu(false)}
        sections={switcherItems({
          first: owner === 'own' ? { label: t('class_table_share'), icon: icon('QrCode'), onSelect: () => openTab('classTable', () => share('penPal')) } : { label: t('action_scan'), icon: icon('QrCodeScanner'), onSelect: () => open('scanner') },
          owner, ownName, people, others: t('class_table_list_section_other'), locale, onShow: (one) => openTab('classTable', () => show(one)),
        })}
      />
    </>
  );
}
