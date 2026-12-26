import { icon, type IconName } from '../ui/Icon';
import { k } from './i18n';

/** The app's pages (AppFeature.kt), those that have shipped. */
export type Feature = 'home' | 'classTable' | 'calendar' | 'mail' | 'score' | 'evaluation' | 'informationSystem' | 'library' | 'announcements' | 'emptyClassroom';

export const FEATURES: Record<Feature, { name: string; short: string; icon: IconName }> = {
  home: { name: k('feature_home'), short: k('feature_home_short'), icon: icon('Home') },
  classTable: { name: k('feature_class_table'), short: k('feature_class_table_short'), icon: icon('CalendarViewDay') },
  calendar: { name: k('feature_calendar'), short: k('feature_calendar_short'), icon: icon('CalendarMonth') },
  mail: { name: k('feature_school_mail'), short: k('feature_school_mail_short'), icon: icon('Mail') },
  score: { name: k('feature_score'), short: k('feature_score_short'), icon: icon('BarChart') },
  evaluation: { name: k('feature_course_evaluation'), short: k('feature_course_evaluation_short'), icon: icon('Checklist') },
  informationSystem: { name: k('feature_information_system'), short: k('feature_information_system_short'), icon: icon('AccountBalance') },
  library: { name: k('feature_library'), short: k('feature_library_short'), icon: icon('automirrored/filled/MenuBook') },
  announcements: { name: k('feature_announcements'), short: k('feature_announcements_short'), icon: icon('Campaign') },
  emptyClassroom: { name: k('feature_empty_classroom'), short: k('feature_empty_classroom_short'), icon: icon('Business') },
};

/** The bar of a new install, More aside. */
export const TABS: readonly Feature[] = ['home', 'classTable', 'mail', 'library'];

/** More's sections, in its order (MoreScreen.kt). */
export const MORE: readonly { title: string; features: readonly Feature[] }[] = [
  { title: k('more_section_pages'), features: ['home', 'classTable', 'calendar', 'mail'] },
  { title: k('feature_category_academic'), features: ['score', 'evaluation', 'informationSystem'] },
  { title: k('feature_category_library'), features: ['library'] },
  { title: k('feature_category_life'), features: ['announcements', 'emptyClassroom'] },
];
