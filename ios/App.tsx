import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Theme } from '../embed/messages';
import { AssignmentMarks, IgnoredCourses } from './lib/assignments';
import { ClubSubscriptionsProvider } from './lib/clubs';
import { GestureScope } from './lib/gesture';
import { LocaleContext, LocaleSwitch, translator, useLocale, type Locale } from './lib/i18n';
import { Look } from './lib/look';
import { SettingsProvider, useSettings } from './lib/settings';
import { FEATURES, type Feature } from './features';
import { useCodes, useTableTab } from './screens/classtable/switcher';
import { ClassTablesProvider } from './screens/classtable/tables';
import { Downloads, ReadDiscussions } from './screens/course/moodle';
import { MailboxProvider } from './screens/mail/mailbox';
import { SendHoldProvider } from './screens/mail/sendHold';
import { ReadBulletins } from './screens/bulletins/read';
import { HomeLayoutProvider } from './screens/home/layout';
import { HolidayClasses } from './screens/calendar/holidayClasses';
import { StorageProvider } from './screens/settings/storage';
import { PickedBuilding } from './screens/emptyclassrooms/picked';
import { NavStack, useNav } from './ui/NavStack';
import { sf } from './ui/Icon';
import { OverlayHost, useOverlays } from './ui/overlays';
import { SwipeScope } from './ui/SwipeRow';
import { HomeIndicator, StatusBar } from './ui/StatusBar';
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
        <HomeIndicator />
      </GestureScope>
    </LocaleContext.Provider>
  );
}

/** What the app keeps for as long as it runs. */
const STORES = [ClubSubscriptionsProvider, ClassTablesProvider, AssignmentMarks.Provider, IgnoredCourses.Provider, ReadDiscussions.Provider, Downloads.Provider, SettingsProvider, StorageProvider, HomeLayoutProvider, MailboxProvider, SendHoldProvider, ReadBulletins.Provider, HolidayClasses.Provider, PickedBuilding.Provider, SwipeScope];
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
  const { contextMenu } = useOverlays();
  /** Counts how often the held More tab was asked for the settings. */
  const [asked, setAsked] = useState(0);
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
    <>
      {tabs.filter((id) => opened.has(id) || id === selected).map((id) => (
        <div key={id} className="tab-page" role="tabpanel" inert={id !== selected} data-away={id !== selected ? '' : undefined}>
          {id === 'more' && asked ? <NavStack key={asked} root={<>{FEATURES.more.page()}<SettingsOnTop /></>} /> : <NavStack root={FEATURES[id].page()} />}
        </div>
      ))}
      <TabBar
        tabs={tabs.map((id) => ({ id, label: t(FEATURES[id].short), icon: FEATURES[id].tab }))}
        selected={selected}
        onSelect={(id) => {
          if (id === 'classTable' && selected === id) tables.tapped();
          select(id);
        }}
        onHold={hold}
        label={t('tab_editor_section_current_tabs')}
      />
    </>
  );
}

/** Opens the settings on More's new stack, as the app does when the held tab asks for them. */
function SettingsOnTop() {
  const { push } = useNav();
  const first = useRef(push);
  useEffect(() => first.current(FEATURES.settings.page()), []);
  return null;
}
