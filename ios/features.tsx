import type { ReactNode } from 'react';
import { k } from './lib/i18n';
import { later } from './lib/later';
import { sf, type Symbol } from './ui/Icon';
import { HomeScreen } from './screens/home/HomeScreen';
import { MoreScreen } from './screens/more/MoreScreen';

export type Feature =
  | 'home' | 'classTable' | 'calendar' | 'schoolMail'
  | 'gpa' | 'courseEvaluation' | 'informationSystem'
  | 'library' | 'announcements' | 'emptyClassroom' | 'penPals' | 'more' | 'settings';

interface Entry {
  title: string;
  short: string;
  icon: Symbol;
  /** The same symbol as a tab draws it. */
  tab: Symbol;
  /** Opened as a tab or from Home, or pushed from More with `embedded`, which has no back button. */
  page: (embedded?: boolean) => ReactNode;
}

/** Every feature but the first screens loads on its own: when it is opened, or before that in the background, in this order. */
const ClassTableScreen = later(() => import('./screens/classtable/ClassTableScreen').then((module) => module.ClassTableScreen));
const SettingsScreen = later(() => import('./screens/settings/SettingsScreen').then((module) => module.default));
const MailScreen = later(() => import('./screens/mail/MailScreen').then((module) => module.MailScreen));
const LibraryScreen = later(() => import('./screens/library/LibraryScreen').then((module) => module.LibraryScreen));

const CalendarScreen = later(() => import('./screens/calendar/CalendarScreen').then((module) => module.default));
const ScoresScreen = later(() => import('./screens/scores/ScoresScreen').then((module) => module.default));
const EvaluationScreen = later(() => import('./screens/evaluation/EvaluationScreen').then((module) => module.default));
const InformationSystemScreen = later(() => import('./screens/informationsystem/InformationSystemScreen').then((module) => module.default));
const BulletinsScreen = later(() => import('./screens/bulletins/BulletinsScreen').then((module) => module.default));
const EmptyClassroomsScreen = later(() => import('./screens/emptyclassrooms/EmptyClassroomsScreen').then((module) => module.default));
const PenPalsScreen = later(() => import('./screens/penpals/PenPalsScreen').then((module) => module.default));

/** The app's AppFeature: what a tab or a card of More opens. */
export const FEATURES: Record<Feature, Entry> = {
  home: { title: k('feature_home'), short: k('feature_home_short'), icon: sf('house.fill'), tab: sf('house.fill', 'medium', 'large'), page: (embedded) => <HomeScreen embedded={embedded} /> },
  classTable: { title: k('feature_class_table'), short: k('feature_class_table_short'), icon: sf('calendar.day.timeline.left'), tab: sf('calendar.day.timeline.left', 'medium', 'large'), page: (embedded) => <ClassTableScreen embedded={embedded} /> },
  calendar: { title: k('feature_calendar'), short: k('feature_calendar_short'), icon: sf('calendar'), tab: sf('calendar', 'medium', 'large'), page: (embedded) => <CalendarScreen embedded={embedded} /> },
  schoolMail: { title: k('feature_school_mail'), short: k('feature_school_mail_short'), icon: sf('envelope.fill'), tab: sf('envelope.fill', 'medium', 'large'), page: (embedded) => <MailScreen embedded={embedded} /> },
  gpa: { title: k('feature_score'), short: k('feature_score_short'), icon: sf('chart.bar.fill'), tab: sf('chart.bar.fill', 'medium', 'large'), page: (embedded) => <ScoresScreen embedded={embedded} /> },
  courseEvaluation: { title: k('feature_course_evaluation'), short: k('feature_course_evaluation_short'), icon: sf('checklist'), tab: sf('checklist', 'medium', 'large'), page: (embedded) => <EvaluationScreen embedded={embedded} /> },
  informationSystem: { title: k('feature_information_system'), short: k('feature_information_system_short'), icon: sf('building.columns.fill'), tab: sf('building.columns.fill', 'medium', 'large'), page: (embedded) => <InformationSystemScreen embedded={embedded} /> },
  library: { title: k('feature_library'), short: k('feature_library_short'), icon: sf('books.vertical.fill'), tab: sf('books.vertical.fill', 'medium', 'large'), page: (embedded) => <LibraryScreen embedded={embedded} /> },
  announcements: { title: k('feature_announcements'), short: k('feature_announcements_short'), icon: sf('megaphone.fill'), tab: sf('megaphone.fill', 'medium', 'large'), page: (embedded) => <BulletinsScreen embedded={embedded} /> },
  emptyClassroom: { title: k('feature_empty_classroom'), short: k('feature_empty_classroom_short'), icon: sf('building.2.fill'), tab: sf('building.2.fill', 'medium', 'large'), page: (embedded) => <EmptyClassroomsScreen embedded={embedded} /> },
  penPals: { title: k('feature_pen_pals'), short: k('feature_pen_pals'), icon: sf('person.2.fill'), tab: sf('person.2.fill', 'medium', 'large'), page: (embedded) => <PenPalsScreen embedded={embedded} /> },
  more: { title: k('feature_more'), short: k('feature_more_short'), icon: sf('ellipsis.circle.fill'), tab: sf('ellipsis.circle.fill', 'medium', 'large'), page: () => <MoreScreen /> },
  settings: { title: k('feature_settings'), short: k('feature_settings'), icon: sf('gearshape.fill', 'medium', 'large'), tab: sf('gearshape.fill', 'medium', 'large'), page: () => <SettingsScreen /> },
};
