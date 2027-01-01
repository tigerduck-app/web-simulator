import type { Feature } from '../../features';
import { k, type Translate } from '../../lib/i18n';
import { phoneState } from '../../lib/phoneState';
import { onto } from '../../lib/slots';
import { sf, type Symbol } from '../../ui/Icon';

export type SectionType = 'todayCourses' | 'upcomingAssignments' | 'quickWidgets' | 'custom';
export interface HomeSection {
  id: string;
  type: SectionType;
  /** Typed by the student, on a section of their own. */
  title?: string;
  widgets: Feature[];
}

export const SECTION_TYPES: Record<SectionType, { title: string; icon: Symbol }> = {
  todayCourses: { title: k('home_time_slider_title'), icon: sf('book.fill') },
  upcomingAssignments: { title: k('live_activity_status_assignment_short'), icon: sf('checklist') },
  quickWidgets: { title: k('home_section_quick_widgets'), icon: sf('square.grid.2x2.fill') },
  custom: { title: k('home_custom_section'), icon: sf('rectangle.stack.fill') },
};
/** The app's AppFeature.widgetFeatures. */
export const WIDGETS: Feature[] = ['announcements', 'emptyClassroom', 'gpa'];
/** A list draws its labels' symbols at the large scale. */
export const LIST_ICONS: Partial<Record<SectionType | Feature, Symbol>> = {
  todayCourses: sf('book.fill', 'regular', 'large'),
  upcomingAssignments: sf('checklist', 'regular', 'large'),
  quickWidgets: sf('square.grid.2x2.fill', 'regular', 'large'),
  announcements: sf('megaphone.fill', 'regular', 'large'),
  emptyClassroom: sf('building.2.fill', 'regular', 'large'),
  gpa: sf('chart.bar.fill', 'regular', 'large'),
};

/** The app's AssignmentFilter, which it keeps. */
export type Filter = 'incomplete' | 'all' | 'ignored';
export const HomeFilter = phoneState<Filter>('HomeFilter', () => 'incomplete');

/** The app's HomeLayout: what Home shows, and in which order. */
const store = phoneState<HomeSection[]>('HomeLayout', () => [
  { id: 'today-courses', type: 'todayCourses', widgets: [] },
  { id: 'upcoming-assignments', type: 'upcomingAssignments', widgets: [] },
]);
export const HomeLayoutProvider = store.Provider;

let added = 0;
const holdsShortcuts = ({ type }: HomeSection) => type === 'quickWidgets' || type === 'custom';
export const titleOf = (section: HomeSection, t: Translate) => section.title ?? t(SECTION_TYPES[section.type].title);

export function useHomeLayout() {
  const [sections, setSections] = store.useValue();
  const change = (id: string, widgets: (now: Feature[]) => Feature[]) => setSections((all) => all.map((one) => (one.id === id ? { ...one, widgets: widgets(one.widgets) } : one)));
  const add = (type: SectionType, title?: string, widgets: Feature[] = []) => setSections((all) => [...all, { id: `added-${added++}`, type, title, widgets }]);
  return {
    sections,
    add,
    remove: (id: string) => setSections((all) => all.filter((one) => one.id !== id)),
    move: (from: string, to: string) => setSections((all) => {
      const [a, b] = [all.find((one) => one.id === from), all.find((one) => one.id === to)];
      return a && b ? onto(all, a, b) : all;
    }),
    /** A shortcut goes to the first section that takes any, or a new one. */
    addShortcut: (feature: Feature) => {
      const target = sections.find(holdsShortcuts);
      if (target) change(target.id, (widgets) => [...widgets, feature]);
      else add('quickWidgets', undefined, [feature]);
    },
    removeShortcut: (id: string, feature: Feature) => change(id, (widgets) => widgets.filter((one) => one !== feature)),
    moveShortcut: (id: string, from: Feature, to: Feature) => change(id, (widgets) => onto(widgets, from, to)),
  };
}
