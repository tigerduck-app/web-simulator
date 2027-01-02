import { createContext, createElement, useContext, useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { useLatest } from '../../lib/latest';
import { prefersReducedMotion } from '../../lib/springs';
import { useNav, type Nav } from '../../ui/NavStack';
import { restAt } from '../../ui/pageEnd';
import type { Destination, Mark } from './search';

/** Where a search result leads: the pages still to open, and what to light up on the last one. */
export interface Jump {
  route: Destination[];
  mark: Mark;
  view: (page: Destination) => ReactNode;
}
export const JumpContext = createContext<Jump | null>(null);

const PEAK = 0.24;
const PULSE_MS = 250;
/** Until a page that was just pushed takes another one. */
const PUSHED_MS = 450;

const text = (node: Element | null | undefined) => node?.textContent ?? '';

/** The part a mark means: named by `data-mark`, or a row with that title, in the section with that header. */
function find(page: HTMLElement, { title, section }: Mark): HTMLElement | null {
  const rows = [...page.querySelectorAll<HTMLElement>('[data-mark], .list-row')];
  const fits = (row: HTMLElement) => (row.dataset.mark ?? text(row.querySelector('.list-texts > .lines, .list-texts'))) === title;
  const inSection = (row: HTMLElement) => !section || text(row.closest('.list-section, [data-section]')?.querySelector('.list-header')) === section || row.dataset.mark !== undefined;
  return rows.find((row) => fits(row) && inSection(row)) ?? rows.find(fits) ?? null;
}

/** The app's SettingsJump: brings the part to the middle of what the bars leave of the page and lights it up twice. */
export function flash(page: HTMLElement, mark: Mark) {
  const target = find(page, mark);
  if (!target) return;
  // What floats over the page is in sight already.
  const scroller = target.closest<HTMLElement>('.page-scroll');
  if (scroller) {
    const [box, view] = [target.getBoundingClientRect(), scroller.getBoundingClientRect()];
    const { paddingTop, paddingBottom } = getComputedStyle(scroller);
    const offset = scroller.scrollTop + box.top + box.height / 2 - view.top - (view.height + parseFloat(paddingTop) - parseFloat(paddingBottom)) / 2;
    restAt(scroller, Math.round(offset * 3) / 3);
  }
  const glow = document.createElement('i');
  glow.className = target.classList.contains('list-row') ? 'settings-glow' : 'settings-glow settings-glow-tile';
  target.append(glow);
  const [off, on] = [{ opacity: 0 }, { opacity: PEAK }];
  void glow
    .animate(prefersReducedMotion() ? [on, on] : [off, on, off, on, off], { duration: 4 * PULSE_MS, easing: 'ease-in-out' })
    .finished.catch(() => {})
    .finally(() => glow.remove());
}

/** Opens the next page on the way to a search result. */
export function follow(nav: Nav, { route: [next, ...route], ...jump }: Jump) {
  nav.push(createElement(JumpContext.Provider, { value: { ...jump, route } }, jump.view(next)));
}

/** On a page a search opened: goes on to the next page, or lights up what was looked for. */
export function useArrival(page: RefObject<HTMLElement | null>) {
  const jump = useContext(JumpContext);
  const nav = useNav();
  const latest = useLatest(nav);
  const arrived = useRef(false);
  useEffect(() => {
    if (!jump || arrived.current) return;
    const timer = setTimeout(() => {
      arrived.current = true;
      if (jump.route.length) follow(latest.current, jump);
      else if (page.current) flash(page.current, jump.mark);
    }, jump.route.length ? PUSHED_MS : 0);
    return () => clearTimeout(timer);
  }, [jump, page]);
}
