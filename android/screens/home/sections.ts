import type { Feature } from '../../lib/features.ts';
import { k } from '../../lib/i18n.ts';

/** One block of Home (HomeSection.kt). `quick` and `custom` hold shortcuts. */
export interface Section {
  id: string;
  kind: 'today' | 'assignments' | 'quick' | 'custom';
  /** What the student called a section of their own. */
  title?: string;
  shortcuts: readonly Feature[];
}

export const TITLES: Record<Section['kind'], string> = {
  today: k('home_time_slider_title'), assignments: k('home_section_upcoming_assignments'), quick: k('home_section_quick_widgets'), custom: k('home_custom_section'),
};
export const FIRST: readonly Section[] = [{ id: 'today', kind: 'today', shortcuts: [] }, { id: 'assignments', kind: 'assignments', shortcuts: [] }];

/** What Home's Add dialog offers as a shortcut, in its order. */
export const SHORTCUTS: readonly Feature[] = ['announcements', 'emptyClassroom', 'score'];

const holdsShortcuts = ({ kind }: Section) => kind === 'quick' || kind === 'custom';

/** A list with what is at `from` in the place of `to`. */
export function moved<T>(list: readonly T[], from: number, to: number): readonly T[] {
  if (from === to || !(from in list) || !(to in list)) return list;
  const rest = list.filter((_, i) => i !== from);
  return [...rest.slice(0, to), list[from], ...rest.slice(to)];
}

/** Puts a shortcut in the first section that holds some, and makes one where there is none (HomeSectionLayout.addQuickFeature). */
export function withShortcut(sections: readonly Section[], feature: Feature, id: string): readonly Section[] {
  if (sections.some(({ shortcuts }) => shortcuts.includes(feature))) return sections;
  const all: readonly Section[] = sections.some(holdsShortcuts) ? sections : [...sections, { id, kind: 'quick', shortcuts: [] }];
  const first = all.find(holdsShortcuts)!;
  return all.map((section) => (section === first ? { ...section, shortcuts: [...section.shortcuts, feature] } : section));
}

/** The built-in sections and the shortcuts that Home does not have yet. */
export const missingKinds = (sections: readonly Section[]) => (['today', 'assignments', 'quick'] as const).filter((kind) => !sections.some((section) => section.kind === kind));
export const missingShortcuts = (sections: readonly Section[]) => SHORTCUTS.filter((feature) => !sections.some(({ shortcuts }) => shortcuts.includes(feature)));

/** The slot that a card dragged by this much now lies over, in a grid of two columns (ShortcutGridGeometry). */
export function slotAt(from: number, count: number, dx: number, dy: number, pitch: { x: number; y: number }): number {
  const within = (value: number, last: number) => Math.max(0, Math.min(last, value));
  const column = within((from % 2) + Math.round(dx / pitch.x), 1);
  const row = within(Math.floor(from / 2) + Math.round(dy / pitch.y), Math.floor((count - 1) / 2));
  return Math.min(count - 1, row * 2 + column);
}
