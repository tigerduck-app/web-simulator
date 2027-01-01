import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Theme } from '../embed/messages';
import { IgnoredAssignments, IgnoredCourses, ReadSubmissions } from './lib/assignments';
import { ClubSubscriptionsProvider } from './lib/clubs';
import { GestureScope } from './lib/gesture';
import { LocaleContext, LocaleSwitch, translator, useLocale, type Locale } from './lib/i18n';
import { Look } from './lib/look';
import { SettingsProvider, useSettings } from './lib/settings';
import { TabRoute } from './lib/tabRoute';
import { FEATURES, type Feature } from './features';
import { useCodes, useTableTab } from './screens/classtable/switcher';
import { ClassTablesProvider } from './screens/classtable/tables';
import { Downloads, ReadDiscussions } from './screens/course/moodle';
import { MailboxProvider } from './screens/mail/mailbox';
import { SendHoldProvider } from './screens/mail/sendHold';
import { ReadBulletins } from './screens/bulletins/read';
import { HomeFilter, HomeLayoutProvider } from './screens/home/layout';
import { HolidayClasses } from './screens/calendar/holidayClasses';
import { InboxMarks } from './screens/inbox/items';
import { PenPalBlocksProvider } from './screens/penpals/blocks';
import { PenPalsOrderProvider } from './screens/penpals/order';
import { PenPalRequestsProvider } from './screens/penpals/requests';
import { StorageProvider } from './screens/settings/storage';
import { BuildingChoice } from './screens/emptyclassrooms/picked';
import { ManualGrades } from './screens/scores/manual';
import { NavStack, type Stack } from './ui/NavStack';
import { sf } from './ui/Icon';
import { OverlayHost, useOverlays } from './ui/overlays';
import { SwipeScope } from './ui/SwipeRow';
import { StatusBar } from './ui/StatusBar';
import { TabBar } from './ui/TabBar';
import './app.css';

export function App({ locale, setLocale, theme }: { locale: Locale; setLocale: (locale: Locale) => void; theme: Theme }) {
  const value = useMemo(() => ({ locale, t: translator(locale) }), [locale]);
  return (
    <LocaleContext.Provider value={value}>
      <GestureScope>
        <Stores>
          {/* An app whose language changes starts again, so pages never mix two languages. */}
          <LocaleSwitch.Provider value={setLocale}>
            <Look theme={theme}>
              <OverlayHost key={locale}>
                <Tabs />
              </OverlayHost>
            </Look>
          </LocaleSwitch.Provider>
        </Stores>
        <StatusBar />
      </GestureScope>
    </LocaleContext.Provider>
  );
}

/** What the app keeps for as long as it runs. */
const STORES = [ClubSubscriptionsProvider, ClassTablesProvider, IgnoredAssignments.Provider, IgnoredCourses.Provider, ReadSubmissions.Provider, ReadDiscussions.Provider, Downloads.Provider, SettingsProvider, StorageProvider, HomeLayoutProvider, HomeFilter.Provider, MailboxProvider, SendHoldProvider, ReadBulletins.Provider, PenPalRequestsProvider, PenPalsOrderProvider, PenPalBlocksProvider, InboxMarks.Provider, HolidayClasses.Provider, BuildingChoice.Provider, ManualGrades.Provider, SwipeScope];
function Stores({ children }: { children: ReactNode }) {
  return STORES.reduceRight<ReactNode>((inside, Store) => <Store>{inside}</Store>, children);
}

function Tabs() {
  const { t } = useLocale();
  const { settings } = useSettings();
  const tabs: Feature[] = [...settings.tabs, 'more'];
  const [chosen, setSelected] = useState<Feature>('home');
  // A tab that was taken out of the bar hands over to the first one, as in the app.
  const selected = tabs.includes(chosen) ? chosen : tabs[0];
  // A tab is built when it is first opened, and then keeps its pages.
  const [opened, setOpened] = useState<ReadonlySet<Feature>>(() => new Set(['home']));
  const select = (id: Feature) => {
    setSelected(id);
    setOpened((ids) => (ids.has(id) ? ids : new Set(ids).add(id)));
  };
  const showTab = (id: Feature) => {
    if (!tabs.includes(id)) return false;
    select(id);
    return true;
  };
  /** Of the tab that shows. */
  const stack = useRef<Stack>(null);
  const { contextMenu } = useOverlays();
  /** Counts how often the held More tab was asked for the settings. */
  const [asked, setAsked] = useState(0);
  useEffect(() => { if (asked) stack.current?.show(FEATURES.settings.page()); }, [asked]);
  const { scan } = useCodes();
  const tables = useTableTab(() => select('classTable'));
  const hold = (id: Feature, button: HTMLElement): boolean => {
    const edge = button.querySelector<HTMLElement>('.tabbar-edge')!;
    if (id === 'classTable') tables.hold(edge);
    else if (id === 'home') contextMenu(edge, [{ items: [{ label: t('action_scan'), icon: sf('qrcode.viewfinder'), onSelect: scan }] }]);
    else if (id === 'more') contextMenu(edge, [{ items: [{ label: t('feature_settings'), icon: sf('gearshape'), onSelect: () => { select('more'); setAsked((count) => count + 1); } }] }]);
    else return false;
    return true;
  };
  return (
    <TabRoute.Provider value={showTab}>
      {tabs.filter((id) => opened.has(id) || id === selected).map((id) => (
        <div key={id} className="tab-page" role="tabpanel" inert={id !== selected} data-away={id !== selected ? '' : undefined}>
          <NavStack ref={id === selected ? stack : null} shows={id === selected} root={FEATURES[id].page()} />
        </div>
      ))}
      <TabBar
        tabs={tabs.map((id) => ({ id, label: t(FEATURES[id].short), icon: FEATURES[id].tab }))}
        selected={selected}
        onSelect={(id) => {
          if (selected === id) stack.current?.tappedAgain();
          if (id === 'classTable' && selected === id) tables.tapped();
          select(id);
        }}
        onHold={hold}
        label={t('tab_editor_section_current_tabs')}
      />
    </TabRoute.Provider>
  );
}
