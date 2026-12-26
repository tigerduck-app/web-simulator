import { useMemo } from 'react';
import { useBackKey } from './lib/back';
import { FEATURES, TABS } from './lib/features';
import { useNoBrowserMenu } from './lib/gesture';
import { LocaleContext, translator, useLocale, type Locale } from './lib/i18n';
import { NavHost, useNav, type Route } from './lib/nav';
import { HomeScreen } from './screens/home/HomeScreen';
import { HomeState } from './screens/home/state';
import { MoreScreen } from './screens/more/MoreScreen';
import { HomeSettings } from './screens/settings/HomeSettings';
import { BottomBar } from './ui/BottomBar';
import { icon } from './ui/Icon';
import { LayerHost } from './ui/layers';
import { SystemBars } from './ui/SystemBars';

const PAGES: Record<Route, () => React.ReactNode> = { home: () => <HomeScreen />, more: () => <MoreScreen />, 'settings/home': () => <HomeSettings /> };

export function App({ locale }: { locale: Locale }) {
  const value = useMemo(() => ({ locale, t: translator(locale) }), [locale]);
  useNoBrowserMenu();
  useBackKey();
  return (
    <LocaleContext.Provider value={value}>
      <HomeState>
        <LayerHost>
          <NavHost page={(route) => PAGES[route]()}>{(pages) => <>{pages}<Tabs /></>}</NavHost>
        </LayerHost>
        <SystemBars />
      </HomeState>
    </LocaleContext.Provider>
  );
}

function Tabs() {
  const { t } = useLocale();
  const { route, openTab } = useNav();
  return (
    <BottomBar
      selected={route}
      // The class table, mail and the library are not drawn yet.
      onSelect={(id) => (id === 'home' || id === 'more') && openTab(id)}
      tabs={[...TABS.map((id) => ({ id, label: t(FEATURES[id].short), icon: FEATURES[id].icon })), { id: 'more', label: t('feature_more_short'), icon: icon('MoreHoriz') }]}
    />
  );
}
