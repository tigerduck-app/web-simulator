import { useMemo, useRef, useState } from 'react';
import { useBack, useBackKey } from './lib/back';
import { FEATURES, TABS } from './lib/features';
import { useNoBrowserMenu } from './lib/gesture';
import { LocaleContext, translator, useLocale, type Locale } from './lib/i18n';
import { NavHost, useNav, type Route } from './lib/nav';
import { HomeScreen } from './screens/home/HomeScreen';
import { HomeState } from './screens/home/state';
import { SessionState } from './lib/session';
import { BulletinState } from './screens/bulletins/bulletins';
import { BulletinPage, BulletinSettings } from './screens/bulletins/BulletinPages';
import { BulletinsScreen } from './screens/bulletins/BulletinsScreen';
import { CalendarScreen } from './screens/calendar/CalendarScreen';
import { ClassTableScreen } from './screens/classtable/ClassTableScreen';
import { TablesState, useTables } from './screens/classtable/state';
import { switcherItems } from './screens/classtable/switcher';
import { AnnouncementPage, AnnouncementsPage } from './screens/course/AnnouncementPages';
import { AssignmentPage, AssignmentsPage } from './screens/course/AssignmentPages';
import { FilesPage, TextPage } from './screens/course/FilePages';
import { ForumPage, ThreadPage } from './screens/course/ForumPages';
import { GradesPage } from './screens/course/GradesPage';
import { MemberPage, MembersPage } from './screens/course/MemberPages';
import { MoodleState } from './screens/course/state';
import { LibraryScreen } from './screens/library/LibraryScreen';
import { ComposePage } from './screens/mail/ComposePage';
import { MailState } from './screens/mail/mailbox';
import { MailScreen } from './screens/mail/MailScreen';
import { MessagePage } from './screens/mail/MessagePage';
import { MoreScreen } from './screens/more/MoreScreen';
import { HomeSettings } from './screens/settings/HomeSettings';
import { BottomBar } from './ui/BottomBar';
import { icon } from './ui/Icon';
import { LayerHost } from './ui/layers';
import { Menu } from './ui/Menu';
import { SystemBars } from './ui/SystemBars';
import { toast, Toast } from './ui/toast';

const PAGES: Record<Route, () => React.ReactNode> = {
  home: () => <HomeScreen />, classTable: () => <ClassTableScreen />, mail: () => <MailScreen />, library: () => <LibraryScreen />, more: () => <MoreScreen />, calendar: () => <CalendarScreen />, announcements: () => <BulletinsScreen />,
  'mail/message': () => <MessagePage />, 'mail/compose': () => <ComposePage />, 'settings/home': () => <HomeSettings />, 'settings/bulletins': () => <BulletinSettings />, bulletin: () => <BulletinPage />,
  'course/announcements': () => <AnnouncementsPage />, 'course/announcement': () => <AnnouncementPage />, 'course/files': () => <FilesPage />, 'course/text': () => <TextPage />, 'course/assignments': () => <AssignmentsPage />,
  'course/grades': () => <GradesPage />, 'course/members': () => <MembersPage />, 'course/member': () => <MemberPage />, 'course/forum': () => <ForumPage />, 'course/thread': () => <ThreadPage />, assignment: () => <AssignmentPage />,
};

export function App({ locale }: { locale: Locale }) {
  const value = useMemo(() => ({ locale, t: translator(locale) }), [locale]);
  useNoBrowserMenu();
  useBackKey();
  return (
    <LocaleContext.Provider value={value}>
      <SessionState><MailState><TablesState><MoodleState><BulletinState><HomeState>
        <LayerHost>
          <NavHost page={(route) => PAGES[route]()}>{(pages) => <>{pages}<Tabs /></>}</NavHost>
        </LayerHost>
        <Toast />
        <SystemBars />
      </HomeState></BulletinState></MoodleState></TablesState></MailState></SessionState>
    </LocaleContext.Provider>
  );
}

/** A second back so soon after the first leaves the app, which the site around the phone then takes. */
const LEAVES_MS = 2000;

function Tabs() {
  const { t, locale } = useLocale();
  const { route, openTab } = useNav();
  const { owner, show } = useTables();
  const [hasMenu, setMenu] = useState(false);
  const table = useRef<HTMLElement>(null);
  const told = useRef(-Infinity);
  useBack(route === 'home', () => {
    if (performance.now() - told.current < LEAVES_MS) return false;
    told.current = performance.now();
    toast(t('app_exit_confirm_toast'));
  });
  return (
    <>
      <BottomBar
        selected={route}
        onSelect={(id) => openTab(id as Route)}
        held={{ id: 'classTable', ref: table, onHold: () => setMenu(true) }}
        tabs={[...TABS.map((id) => ({ id, label: t(FEATURES[id].short), icon: FEATURES[id].icon })), { id: 'more', label: t('feature_more_short'), icon: icon('MoreHoriz') }]}
      />
      <Menu
        isOpen={hasMenu} from={table} onClose={() => setMenu(false)}
        sections={switcherItems({
          first: owner === 'own' ? { label: t('class_table_share'), icon: icon('QrCode'), onSelect: () => {} } : { label: t('action_scan'), icon: icon('QrCodeScanner'), onSelect: () => {} },
          owner, locale, onShow: (one) => openTab('classTable', () => show(one)),
        })}
      />
    </>
  );
}
