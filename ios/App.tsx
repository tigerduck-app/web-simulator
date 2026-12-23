import { useMemo, useState, type ReactNode } from 'react';
import { AssignmentMarks, IgnoredCourses } from './lib/assignments';
import { ClubSubscriptionsProvider } from './lib/clubs';
import { GestureScope } from './lib/gesture';
import { LocaleContext, translator, useLocale, type Locale } from './lib/i18n';
import { SettingsProvider } from './lib/settings';
import { FEATURES, type Feature } from './features';
import { NavStack } from './ui/NavStack';
import { OverlayHost } from './ui/overlays';
import { SwipeScope } from './ui/SwipeRow';
import { StatusBar } from './ui/StatusBar';
import { TabBar } from './ui/TabBar';
import './theme.css';
import './app.css';

const TABS: Feature[] = ['home', 'classTable', 'schoolMail', 'library', 'more'];

export function App({ locale }: { locale: Locale }) {
  const value = useMemo(() => ({ locale, t: translator(locale) }), [locale]);
  return (
    <LocaleContext.Provider value={value}>
      <GestureScope>
        <Stores>
          {/* An app whose language changes starts again, so pages never mix two languages. */}
          <OverlayHost key={locale}>
            <Tabs />
          </OverlayHost>
        </Stores>
        <StatusBar />
      </GestureScope>
    </LocaleContext.Provider>
  );
}

/** What the app keeps for as long as it runs. */
const STORES = [ClubSubscriptionsProvider, AssignmentMarks.Provider, IgnoredCourses.Provider, SettingsProvider, SwipeScope];
function Stores({ children }: { children: ReactNode }) {
  return STORES.reduceRight<ReactNode>((inside, Store) => <Store>{inside}</Store>, children);
}

function Tabs() {
  const { t } = useLocale();
  const [selected, setSelected] = useState<Feature>('home');
  return (
    <>
      {TABS.map((id) => (
        <div key={id} className="tab-page" role="tabpanel" inert={id !== selected} data-away={id !== selected ? '' : undefined}>
          <NavStack root={FEATURES[id].page()} />
        </div>
      ))}
      <TabBar
        tabs={TABS.map((id) => ({ id, label: t(FEATURES[id].short), icon: FEATURES[id].icon }))}
        selected={selected}
        onSelect={setSelected}
        label={t('tab_editor_section_current_tabs')}
      />
    </>
  );
}
