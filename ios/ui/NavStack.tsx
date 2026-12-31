import { createContext, useCallback, useContext, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { useMotionValue, useTransform } from 'motion/react';
import { UIKIT_SLOP, usePan, type PanHandlers } from '../lib/gesture';
import { animateTo, prefersReducedMotion, spring } from '../lib/springs';
import { useSheet } from './overlays';
import { Motion } from './Motion';
import { useNavBars } from './navBars';
import './nav.css';

export interface Nav {
  push: (page: ReactNode) => void;
  pop: () => void;
  popToRoot: () => void;
  /** Goes back over several pages at once. */
  popTo: (depth: number) => void;
  /** What the pages under this one are called, the nearest first. */
  titles: () => string[];
  /** 0 on the stack's first page. */
  depth: number;
}

const NavContext = createContext<Nav>({ push: () => {}, pop: () => {}, popToRoot: () => {}, popTo: () => {}, titles: () => [], depth: 0 });
export const useNav = () => useContext(NavContext);
const ShowsContext = createContext(true);
/** SwiftUI's `onAppear` and `onDisappear`: whether the page's tab is open and no page lies over it, but for one that is leaving. */
export const useShows = () => useContext(ShowsContext);

interface Entry {
  key: number;
  page: ReactNode;
  opener?: Element | null;
}

const EDGE = 28;
/** The page underneath sits this share of the width to the left, as UIKit's parallax: 0.3 of it, to the next point. */
const PARALLAX = 121 / 402;
const within = (p: number) => Math.min(1, Math.max(0, p));

/** In its first moments a page that is swiped back is behind the finger. */
const CATCHES_UP_MS = 52;

export interface Stack {
  tappedAgain: () => void;
  /** Leaves this page alone on the first one. */
  show: (page: ReactNode) => void;
}

/**
 * UINavigationController: pages slide in from the right; a swipe from the edge, or anywhere on the page,
 * goes back. A sheet grows to its largest height with a page pushed in it, unless `expands` is false.
 * `shows`: whether its tab is the open one.
 */
export function NavStack({ root, expands = true, shows = true, ref }: { root: ReactNode; expands?: boolean; shows?: boolean; ref?: Ref<Stack> }) {
  const [entries, setEntries] = useState<Entry[]>([{ key: 0, page: null }]);
  const [leaving, setLeaving] = useState(false);
  // 0: the top page is in place. 1: it is off to the right.
  const progress = useMotionValue(0);
  const topX = useTransform(progress, (p) => `${within(p) * 100}%`);
  const belowX = useTransform(progress, (p) => `${(within(p) - 1) * PARALLAX * 100}%`);
  const dim = useTransform(progress, (p) => (1 - within(p)) * 0.1);
  const busy = useRef<false | 'stays' | 'leaves'>(false);
  /** A finger moves the page: the swipe from the edge and the one from anywhere are one gesture. */
  const held = useRef(false);
  const nextKey = useRef(1);
  const pushing = useRef(false);
  const alone = useRef(false);
  const frame = useRef<HTMLDivElement>(null);
  /** Where the finger was when the swipe started, when, and where the page was. */
  const from = useRef({ x: 0, at: 0, progress: 0 });
  const sheet = useSheet();
  const { copies, fade, clear } = useNavBars(frame, progress);

  const push = useCallback((page: ReactNode) => {
    if (busy.current) return;
    busy.current = 'stays';
    pushing.current = true;
    if (expands) sheet?.expand();
    setEntries((list) => [...list, { key: nextKey.current++, page, opener: document.activeElement }]);
  }, [sheet, expands]);

  const drop = useCallback((count: number) => {
    busy.current = false;
    setLeaving(false);
    setEntries((list) => {
      const opener = list[list.length - count]?.opener;
      // A tap leaves the focus on nothing in Safari; then the page takes it, for the keys to go on working.
      requestAnimationFrame(() => {
        const page = [...frame.current?.querySelectorAll<HTMLElement>(':scope > .nav-page') ?? []].at(-1);
        (opener instanceof HTMLElement && opener !== document.body && opener.isConnected ? opener : page)?.focus({ preventScroll: true });
      });
      return list.slice(0, list.length - count);
    });
  }, []);

  const pop = useCallback(() => {
    if (busy.current || entries.length < 2) return;
    busy.current = 'leaves';
    // Its bar is copied with what it shows as it comes.
    flushSync(() => setLeaving(true));
    fade('pop');
    void animateTo(progress, 1, { ...spring('navigation'), onComplete: () => drop(1) });
  }, [drop, entries.length, fade, progress]);

  const popTo = useCallback((depth: number) => {
    if (busy.current || entries.length < depth + 2) return;
    busy.current = 'leaves';
    flushSync(() => {
      setEntries((list) => [...list.slice(0, depth + 1), list[list.length - 1]]);
      setLeaving(true);
    });
    fade('pop');
    void animateTo(progress, 1, { ...spring('navigation'), onComplete: () => drop(1) });
  }, [drop, entries.length, fade, progress]);

  // As UIKit does when the tab that shows is tapped: back to its first page, or to the top of that.
  useImperativeHandle(ref, () => ({
    tappedAgain: () => {
      if (entries.length > 1) popTo(0);
      else frame.current!.querySelector('.page-scroll')?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    },
    show: (page) => {
      alone.current = !busy.current;
      push(page);
    },
  }), [entries.length, popTo, push]);

  useLayoutEffect(() => {
    if (!pushing.current) {
      if (!busy.current) {
        progress.set(0);
        clear();
      }
      return;
    }
    // Pushed by the first page as it came up, it is not here yet.
    if (entries.length < 2) return;
    pushing.current = false;
    const page = frame.current!.querySelector<HTMLElement>(':scope > .nav-page-top')!;
    if (!page.contains(document.activeElement)) page.focus({ preventScroll: true });
    progress.set(1);
    fade('push');
    void animateTo(progress, 0, {
      ...spring('navigation'),
      onComplete: () => {
        busy.current = false;
        if (alone.current) setEntries((list) => [list[0], ...list.slice(1).slice(-1)]);
        alone.current = false;
      },
    });
  }, [clear, entries, fade, progress]);

  const swipe = (edgeOnly: boolean): PanHandlers => ({
    axis: 'x',
    slop: UIKIT_SLOP,
    canStart: (info) => {
      if (entries.length < 2 || held.current || busy.current === 'leaves' || info.dx <= 0) return false;
      return edgeOnly ? info.startX - frame.current!.getBoundingClientRect().left < EDGE : !(info.target as Element).closest?.('.segmented, [data-no-sheet-drag], [data-rows-swipe-right]');
    },
    onStart: (info) => {
      held.current = true;
      busy.current = 'stays';
      setLeaving(true);
      progress.stop();
      from.current = { x: info.dx, at: performance.now(), progress: progress.get() };
    },
    onMove: (info) => {
      const left = Math.max(0, 1 - (performance.now() - from.current.at) / CATCHES_UP_MS);
      progress.set(within(from.current.progress + ((info.dx - from.current.x) * (1 - left * left)) / frame.current!.offsetWidth));
    },
    onEnd: (info, cancelled) => {
      held.current = false;
      const velocity = info.vx / frame.current!.offsetWidth;
      const leaves = !cancelled && (velocity > 0.5 || (progress.get() > 0.5 && velocity > -0.2));
      if (leaves) {
        busy.current = 'leaves';
        fade('pop');
      }
      void animateTo(progress, leaves ? 1 : 0, {
        ...spring('swipeBack'),
        velocity,
        onComplete: () => {
          if (leaves) return drop(1);
          busy.current = false;
          setLeaving(false);
        },
      });
    },
  });
  usePan(frame, swipe(true), { capture: true });
  usePan(frame, swipe(false));

  const count = entries.length;
  const apis = useMemo(() => {
    const titles = (depth: number) => [...frame.current!.querySelectorAll<HTMLElement>(':scope > .nav-page')].slice(0, depth).reverse().map((page) => page.querySelector<HTMLElement>('.page')?.dataset.name ?? page.querySelector('h1')?.textContent ?? '');
    return entries.map((_, depth): Nav => ({ push, pop: () => pop(), popToRoot: () => popTo(0), popTo, titles: () => titles(depth), depth }));
  }, [entries, push, pop, popTo]);

  return (
    <div
      ref={frame}
      className="nav"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || count < 2 || event.defaultPrevented) return;
        event.preventDefault();
        pop();
      }}
    >
      {entries.map((entry, index) => {
        const top = index === count - 1;
        const below = index === count - 2;
        return (
          <Motion
            key={entry.key}
            className={top && count > 1 ? 'nav-page nav-page-top' : below ? 'nav-page nav-page-below' : 'nav-page'}
            inert={!top}
            tabIndex={-1}
            data-away={index < count - 2 ? '' : undefined}
            live={{ x: top && count > 1 ? topX : below ? belowX : 0 }}
          >
            <NavContext.Provider value={apis[index]}>
              <ShowsContext.Provider value={shows && (top || (below && leaving))}>{index === 0 ? root : entry.page}</ShowsContext.Provider>
            </NavContext.Provider>
            {below ? <Motion className="nav-dim" live={{ opacity: dim }} /> : null}
          </Motion>
        );
      })}
      <div ref={copies} className="nav-bars" aria-hidden="true" inert />
    </div>
  );
}
