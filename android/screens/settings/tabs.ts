import type { Feature } from '../../lib/features.ts';

/** The features that the bar can have, in the app's order, and how many it has at most, More aside (AppFeature.pinnableFeatures, MAX_CUSTOM_TABS). */
export const POOL: readonly Feature[] = ['home', 'classTable', 'calendar', 'announcements', 'mail', 'library', 'score', 'evaluation', 'informationSystem', 'emptyClassroom'];
export const MOST = 4;

/** Where something can be let go: on a tab, on the free place beside them, or up on the page, which takes it off the bar. */
export type Target = { tab: Feature } | 'slot' | 'grid';
type Tabs = readonly Feature[];

export const available = (tabs: Tabs) => POOL.filter((feature) => !tabs.includes(feature));

/** The bar once a feature is let go there, or the same one when it can not be (TabBarEdit.drop). */
export function drop(tabs: Tabs, feature: Feature, target: Target): Tabs {
  if (!tabs.includes(feature)) {
    if (target === 'grid') return tabs;
    if (target === 'slot') return tabs.length < MOST ? [...tabs, feature] : tabs;
    return tabs.map((one) => (one === target.tab ? feature : one));
  }
  const others = tabs.filter((one) => one !== feature);
  if (target === 'grid') return others.length ? others : tabs;
  const next = target === 'slot' ? (tabs.length < MOST ? [...others, feature] : tabs) : others.toSpliced(tabs.indexOf(target.tab), 0, feature);
  return next.every((one, i) => one === tabs[i]) ? tabs : next;
}
export const canDrop = (tabs: Tabs, feature: Feature, target: Target) => drop(tabs, feature, target) !== tabs;

/** What a tap does: it picks a feature, lets it go again, or puts the two that are picked in each other's place. */
export function tap(tabs: Tabs, picked: Feature | undefined, feature: Feature): [tabs: Tabs, picked?: Feature] {
  if (!picked) return [tabs, feature];
  if (picked === feature) return [tabs];
  if (tabs.includes(feature)) return [drop(tabs, picked, { tab: feature })];
  if (tabs.includes(picked)) return [drop(tabs, feature, { tab: picked })];
  return [tabs, feature];
}

/** So far over the bar a finger is on it already. */
const REACH = 24;
/** What a finger is on: a place of the bar, or the page once it is well above it. */
export function targetAt({ x, y }: { x: number; y: number }, places: readonly { target: Target; left: number; top: number; right: number; bottom: number }[]): Target | undefined {
  const on = places.find(({ left, top, right, bottom }) => x >= left && x < right && y >= top - REACH && y < bottom);
  if (on) return on.target;
  return places.length && y < Math.min(...places.map(({ top }) => top)) - REACH ? 'grid' : undefined;
}
