import { Suspense, createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMotionValue, useTransform } from 'motion/react';
import { usePan, type PanHandlers } from '../lib/gesture';
import { animateTo, busy, spring } from '../lib/springs';
import { useSheet } from './overlays';
import { Motion } from './Motion';
import './nav.css';

export interface Nav {
  push: (page: ReactNode) => void;
  pop: () => void;
  popToRoot: () => void;
  /** 0 on the stack's first page. */
  depth: number;
}

const NavContext = createContext<Nav>({ push: () => {}, pop: () => {}, popToRoot: () => {}, depth: 0 });
export const useNav = () => useContext(NavContext);

interface Entry {
  key: number;
  page: ReactNode;
  opener?: Element | null;
}

const EDGE = 28;
/** The page underneath sits this share of the width to the left, as UIKit's parallax. */
const PARALLAX = 0.3;
const within = (p: number) => Math.min(1, Math.max(0, p));

/** Nothing to see: a page's code comes in a moment. */
function Loading() {
  useLayoutEffect(() => {
    busy(1);
    return () => busy(-1);
  }, []);
  return null;
}

/**
 * UINavigationController: pages slide in from the right; a swipe from the edge, or anywhere on the page,
 * goes back. A sheet grows to its largest height with a page pushed in it, unless `expands` is false.
 */
export function NavStack({ root, expands = true }: { root: ReactNode; expands?: boolean }) {
  const [entries, setEntries] = useState<Entry[]>([{ key: 0, page: null }]);
  // 0: the top page is in place. 1: it is off to the right.
  const progress = useMotionValue(0);
  const topX = useTransform(progress, (p) => `${within(p) * 100}%`);
  const belowX = useTransform(progress, (p) => `${(within(p) - 1) * PARALLAX * 100}%`);
  const dim = useTransform(progress, (p) => (1 - within(p)) * 0.1);
  const busy = useRef(false);
  const nextKey = useRef(1);
  const pushing = useRef(false);
  const frame = useRef<HTMLDivElement>(null);
  const sheet = useSheet();

  const push = useCallback((page: ReactNode) => {
    if (busy.current) return;
    busy.current = true;
    pushing.current = true;
    if (expands) sheet?.expand();
    setEntries((list) => [...list, { key: nextKey.current++, page, opener: document.activeElement }]);
  }, [sheet, expands]);

  const drop = useCallback((count: number) => {
    busy.current = false;
    setEntries((list) => {
      const opener = list[list.length - count]?.opener;
      requestAnimationFrame(() => {
        if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
      });
      return list.slice(0, list.length - count);
    });
  }, []);

  const pop = useCallback((velocity = 0) => {
    if (busy.current || entries.length < 2) return;
    busy.current = true;
    void animateTo(progress, 1, { ...spring('navigation'), velocity, onComplete: () => drop(1) });
  }, [drop, entries.length, progress]);

  const popToRoot = useCallback(() => {
    if (busy.current || entries.length < 2) return;
    busy.current = true;
    setEntries((list) => [list[0], list[list.length - 1]]);
    void animateTo(progress, 1, { ...spring('navigation'), onComplete: () => drop(1) });
  }, [drop, entries.length, progress]);

  useLayoutEffect(() => {
    if (!pushing.current) {
      if (!busy.current) progress.set(0);
      return;
    }
    pushing.current = false;
    progress.set(1);
    void animateTo(progress, 0, { ...spring('navigation'), onComplete: () => (busy.current = false) });
  }, [entries, progress]);

  const swipe = (edgeOnly: boolean): PanHandlers => ({
    axis: 'x',
    canStart: (info) => {
      if (entries.length < 2 || busy.current || info.dx <= 0) return false;
      return !edgeOnly || info.startX - frame.current!.getBoundingClientRect().left < EDGE;
    },
    onStart: () => {
      busy.current = true;
      progress.stop();
    },
    onMove: (info) => progress.set(within(info.dx / frame.current!.offsetWidth)),
    onEnd: (info, cancelled) => {
      const velocity = info.vx / frame.current!.offsetWidth;
      const leaves = !cancelled && (velocity > 0.5 || (progress.get() > 0.5 && velocity > -0.2));
      void animateTo(progress, leaves ? 1 : 0, {
        ...spring('swipeBack'),
        velocity,
        onComplete: () => (leaves ? drop(1) : (busy.current = false)),
      });
    },
  });
  usePan(frame, swipe(true), { capture: true });
  usePan(frame, swipe(false));

  const count = entries.length;
  const apis = useMemo(
    () => entries.map((_, depth): Nav => ({ push, pop: () => pop(), popToRoot, depth })),
    [entries, push, pop, popToRoot]
  );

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
            className={top && count > 1 ? 'nav-page nav-page-top' : 'nav-page'}
            inert={!top}
            data-away={index < count - 2 ? '' : undefined}
            live={{ x: top && count > 1 ? topX : below ? belowX : 0 }}
          >
            <NavContext.Provider value={apis[index]}><Suspense fallback={<Loading />}>{index === 0 ? root : entry.page}</Suspense></NavContext.Provider>
            {below ? <Motion className="nav-dim" live={{ opacity: dim }} /> : null}
          </Motion>
        );
      })}
    </div>
  );
}
