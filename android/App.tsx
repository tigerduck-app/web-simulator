import { useMemo } from 'react';
import { useNoBrowserMenu } from './lib/gesture';
import { LocaleContext, translator, type Locale } from './lib/i18n';
import { HomeScreen } from './screens/home/HomeScreen';
import { HomeState } from './screens/home/state';
import { BottomBar } from './ui/BottomBar';
import { icon } from './ui/Icon';
import { StatusBar } from './ui/StatusBar';

export function App({ locale }: { locale: Locale }) {
  const value = useMemo(() => ({ locale, t: translator(locale) }), [locale]);
  const { t } = value;
  useNoBrowserMenu();
  return (
    <LocaleContext.Provider value={value}>
      <HomeState>
        <HomeScreen />
        <BottomBar
          selected="home"
          // The other tabs are not drawn yet.
          onSelect={() => {}}
          tabs={[
            { id: 'home', label: t('feature_home_short'), icon: icon('Home') },
            { id: 'classTable', label: t('feature_class_table_short'), icon: icon('CalendarViewDay') },
            { id: 'mail', label: t('feature_school_mail_short'), icon: icon('Mail') },
            { id: 'library', label: t('feature_library_short'), icon: icon('automirrored/filled/MenuBook') },
            { id: 'more', label: t('feature_more_short'), icon: icon('MoreHoriz') },
          ]}
        />
        <StatusBar />
      </HomeState>
    </LocaleContext.Provider>
  );
}
