import type { ReactNode } from 'react';
import { k, useLocale } from './lib/i18n';
import { sf, type Symbol } from './ui/Icon';
import { Page } from './ui/Page';
import { HomeScreen } from './screens/home/HomeScreen';
import { MoreScreen } from './screens/more/MoreScreen';

export type Feature =
  | 'home' | 'classTable' | 'calendar' | 'schoolMail'
  | 'gpa' | 'courseEvaluation' | 'informationSystem'
  | 'library' | 'announcements' | 'emptyClassroom' | 'more' | 'settings';

interface Entry {
  title: string;
  short: string;
  icon: Symbol;
  /** Opened as a tab, or pushed from More with `embedded`. */
  page: (embedded?: boolean) => ReactNode;
}

/** Every feature but the first screens loads on its own when it is first opened: `const Scores = lazy(() => import('./screens/scores/ScoresScreen'))`. */
function Soon({ title }: { title: string }) {
  const { t } = useLocale();
  return <Page title={t(title)} hidesBack>{null}</Page>;
}

/** The app's AppFeature: what a tab or a card of More opens. */
export const FEATURES: Record<Feature, Entry> = {
  home: { title: k('feature_home'), short: k('feature_home_short'), icon: sf('house.fill'), page: () => <HomeScreen /> },
  classTable: { title: k('feature_class_table'), short: k('feature_class_table_short'), icon: sf('calendar.day.timeline.left'), page: () => <Soon title="feature_class_table" /> },
  calendar: { title: k('feature_calendar'), short: k('feature_calendar_short'), icon: sf('calendar'), page: () => <Soon title="feature_calendar" /> },
  schoolMail: { title: k('feature_school_mail'), short: k('feature_school_mail_short'), icon: sf('envelope.fill'), page: () => <Soon title="feature_school_mail" /> },
  gpa: { title: k('feature_score'), short: k('feature_score_short'), icon: sf('chart.bar.fill'), page: () => <Soon title="feature_score" /> },
  courseEvaluation: { title: k('feature_course_evaluation'), short: k('feature_course_evaluation_short'), icon: sf('checklist'), page: () => <Soon title="feature_course_evaluation" /> },
  informationSystem: { title: k('feature_information_system'), short: k('feature_information_system_short'), icon: sf('building.columns.fill'), page: () => <Soon title="feature_information_system" /> },
  library: { title: k('feature_library'), short: k('feature_library_short'), icon: sf('books.vertical.fill'), page: () => <Soon title="feature_library" /> },
  announcements: { title: k('feature_announcements'), short: k('feature_announcements_short'), icon: sf('megaphone.fill'), page: () => <Soon title="feature_announcements" /> },
  emptyClassroom: { title: k('feature_empty_classroom'), short: k('feature_empty_classroom_short'), icon: sf('building.2.fill'), page: () => <Soon title="feature_empty_classroom" /> },
  more: { title: k('feature_more'), short: k('feature_more_short'), icon: sf('ellipsis.circle.fill'), page: () => <MoreScreen /> },
  settings: { title: k('feature_settings'), short: k('feature_settings'), icon: sf('gearshape.fill', 'medium', 'large'), page: () => <Soon title="feature_settings" /> },
};
