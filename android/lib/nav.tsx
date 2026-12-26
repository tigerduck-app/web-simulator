import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { goBack, useBack } from './back';
import { follow } from './gesture';
import { ShownContext } from './seen';
import { fastOutSlowIn, isInstant, run } from './motion';

/** One place in the app: a tab, or a page opened over it. */
export type Route = 'home' | 'classTable' | 'mail' | 'library' | 'more' | 'calendar' | 'announcements' | 'mail/message' | 'mail/compose' | 'bulletin'
  | 'course/announcements' | 'course/announcement' | 'course/files' | 'course/text' | 'course/assignments' | 'course/grades' | 'course/members' | 'course/member' | 'course/forum' | 'course/thread' | 'course/pal-assignment' | 'assignment'
  | 'score' | 'evaluation' | 'informationSystem' | 'emptyClassroom' | 'settings' | `settings/${string}`;
const SLIDE_MS = 300;
/** The page underneath goes this share of the way. */
const DRIFT = 1 / 4;
/** Android takes a swipe that starts so near to an edge for a back. */
const EDGE = 30;
const SLOP = 8;
/** Let go this far in, a page goes. */
const COMMITS = 20;
/** A finger that goes this many screens takes a page all the way, along the curve that it slides on by itself. Both measured on the reference device. */
const FULL_SWIPE = 1.143;

interface Entry {
  key: number;
  route: Route;
  /** What of its kind the page shows. */
  of?: string;
}
interface Nav {
  /** The page that shows. */
  route: Route;
  push: (route: Route, of?: string) => void;
  pop: () => void;
  /** Goes to a tab, and does `first` on the way, once the page that shows lets go of itself. */
  openTab: (route: Route, first?: () => void) => void;
  /** Goes to one of the app's features: to its tab while the bar has it, else to a page of its own over this one. */
  openFeature: (route: Route) => void;
  asker: { current?: (move: () => void) => void };
  /** Has what stands over a page, as its sheet, go with it. */
  over: (key: number, node: HTMLElement | null) => void;
}
const Context = createContext<Nav | null>(null);
export function useNav(): Nav {
  const nav = useContext(Context);
  if (!nav) throw new Error('useNav needs a NavHost above it');
  return nav;
}

interface Place {
  key: number;
  route: Route;
  of?: string;
  /** No page lies over it. */
  isTop: boolean;
}
const PlaceContext = createContext<Place>({ key: 0, route: 'home', isTop: true });
/** The place in the stack of the page that something is on. */
export const usePlace = () => useContext(PlaceContext);

/** Asks the page before the bar's tabs take its place (LeaveGuard). It makes the `move` that `ask` is given at once, later or never. */
export function useAskBeforeLeaving(ask: (move: () => void) => void) {
  const { asker } = useNav();
  const latest = useRef(ask);
  latest.current = ask;
  useLayoutEffect(() => {
    const own = (move: () => void) => latest.current(move);
    asker.current = own;
    return () => {
      if (asker.current === own) asker.current = undefined;
    };
  }, []);
}

/** The app's one stack of pages: Home at its foot, and one of the bar's `tabs` in place of all that was over the first of them. `children` gives the bars around what `pages` draws. */
export function NavHost({ tabs, page, children }: { tabs: readonly Route[]; page: (route: Route) => ReactNode; children: (pages: ReactNode) => ReactNode }) {
  const bar = useRef(tabs);
  bar.current = tabs;
  /** Tabs swap at once, for they lie in no order. Every other page slides, coming and going (NavTransitions.kt). */
  const isTab = (route: Route) => bar.current.includes(route);
  const keys = useRef(1);
  const [stack, setStack] = useState<readonly Entry[]>([{ key: 0, route: 'home' }]);
  /** A page on its way in or out, over the one under it. `swiped` says how much of its time a finger has taken it through. */
  const [moving, setMoving] = useState<{ top: Entry; isLeaving: boolean; swiped?: number }>();
  const latest = useRef(stack);
  latest.current = stack;
  /** How far the page on its way has gone off, from 0 to 1. */
  const off = useRef(0);
  const stop = useRef(() => {});
  const nodes = useRef(new Map<number, HTMLElement>());
  const overs = useRef(new Map<number, HTMLElement>());

  const draw = useCallback((share: number, top: number, under?: number) => {
    off.current = share;
    const [upper, lower] = [nodes.current.get(top), under === undefined ? undefined : nodes.current.get(under)];
    if (upper) upper.style.transform = share ? `translateX(${share * 100}%)` : '';
    if (lower) Object.assign(lower.style, { visibility: 'visible', transform: share < 1 ? `translateX(${-(1 - share) * DRIFT * 100}%)` : '' });
    // A sheet over the page goes as far, and ends where the page on its way in begins (CourseSheetOver).
    const over = under === undefined ? undefined : overs.current.get(under);
    if (over) Object.assign(over.style, { visibility: 'visible', transform: share < 1 ? `translateX(${-(1 - share) * DRIFT * 100}%)` : '', clipPath: share < 1 ? `inset(0 ${(1 - share) * (1 - DRIFT) * 100}% 0 0)` : '' });
  }, []);

  /** Ends whatever moves, and has every page stand where it rests. */
  const settle = useCallback(() => {
    stop.current();
    for (const { style } of [...nodes.current.values(), ...overs.current.values()]) Object.assign(style, { visibility: '', transform: '', clipPath: '' });
  }, []);

  const push = useCallback((route: Route, of?: string) => {
    // As Android's `launchSingleTop`: what shows is not opened a second time.
    const shown = latest.current.at(-1)!;
    if (shown.route === route && shown.of === of) return;
    const top = { key: keys.current++, route, of };
    setStack((all) => [...all, top]);
    settle();
    if (isTab(route) || isInstant()) return setMoving(undefined);
    off.current = 1;
    setMoving({ top, isLeaving: false });
  }, []);
  const leave = useCallback((swiped?: number) => {
    const top = latest.current.at(-1)!;
    if (latest.current.length < 2) return;
    setStack((all) => all.slice(0, -1));
    settle();
    if (isTab(top.route) || isInstant()) {
      off.current = 0;
      return setMoving(undefined);
    }
    setMoving({ top, isLeaving: true, swiped });
  }, []);
  const pop = useCallback(() => leave(), [leave]);
  const asker = useRef<(move: () => void) => void>(undefined);
  const openTab = useCallback((route: Route, first?: () => void) => {
    const go = () => {
      first?.();
      settle();
      off.current = 0;
      setMoving(undefined);
      if (latest.current.at(-1)!.route === route) return;
      // The first tab stays under the others. One that was put there since the app started may not be there yet.
      setStack((all) => {
        const under = all.slice(0, all.findLastIndex((one) => one.route === bar.current[0]) + 1 || all.length);
        return under.at(-1)!.route === route ? under : [...under, { key: keys.current++, route }];
      });
    };
    if (asker.current) asker.current(go);
    else go();
  }, []);
  const openFeature = useCallback((route: Route) => (isTab(route) ? openTab(route) : push(route)), []);

  // A page sets off from where it is, also one that turns around halfway.
  useLayoutEffect(() => {
    if (!moving) return;
    const under = moving.isLeaving ? stack.at(-1) : stack.at(-2);
    const at = (share: number) => draw(share, moving.top.key, under?.key);
    const from = off.current;
    at(from);
    const to = moving.isLeaving ? 1 : 0;
    const { swiped } = moving;
    const way = swiped === undefined ? { from, at } : { from: swiped, at: (done: number) => at(fastOutSlowIn(done)) };
    stop.current = run(way.from, to, way.at, { ms: SLIDE_MS * Math.abs(to - way.from), isLinear: swiped !== undefined && moving.isLeaving, onEnd: () => {
      settle();
      off.current = 0;
      setMoving(undefined);
    } });
    return () => stop.current();
  }, [moving]);

  const isNext = useBack(stack.length > 1, pop);

  /** The swipe back from either edge, which drags a page that slides. */
  const swipe = (event: ReactPointerEvent<HTMLElement>) => {
    const { pointerId, clientX, clientY, currentTarget: room, button } = event;
    const { left, right, width } = room.getBoundingClientRect();
    const way = clientX - left < EDGE ? 1 : right - clientX < EDGE ? -1 : 0;
    const [under, top] = latest.current.slice(-2);
    if (!way || button || !event.isPrimary || !top || isTab(top.route) || moving) return;
    let isBack = false;
    let far = 0;
    let done = 0;
    const drop = follow(pointerId, nodes.current.get(top.key)!, {
      onMove: (at) => {
        far = (at.clientX - clientX) * way;
        if (!isBack) {
          if (Math.abs(at.clientY - clientY) > SLOP && Math.abs(at.clientY - clientY) > far) return drop();
          if (far <= SLOP) return;
          isBack = true;
          room.setPointerCapture(pointerId);
        }
        // What asks before it goes stays where it is until it has its answer.
        if (!isNext()) return;
        done = Math.max(0, Math.min(1, far / width / FULL_SWIPE));
        draw(fastOutSlowIn(done), top.key, under.key);
      },
      onEnd: (_, isCancelled) => {
        // Taken off by something else meanwhile, the page is on its way.
        if (!isBack || latest.current.at(-1) !== top) return;
        if (!isNext()) return void (!isCancelled && far * (room.offsetWidth / width) >= COMMITS && goBack());
        if (!isCancelled && far * (room.offsetWidth / width) >= COMMITS) leave(done);
        else setMoving({ top, isLeaving: false, swiped: done });
      },
    });
  };

  const over = useCallback((key: number, node: HTMLElement | null) => void (node ? overs.current.set(key, node) : overs.current.delete(key)), []);
  const top = stack.at(-1)!;
  const nav = useMemo(() => ({ route: top.route, push, pop, openTab, openFeature, asker, over }), [top.route]);
  const drawn = moving?.isLeaving ? [...stack, moving.top] : stack;
  return (
    <Context.Provider value={nav}>
      {children(
        <div className="pages" data-whole={top.route === 'settings/tabs' ? '' : undefined} onPointerDown={swipe}>
          {drawn.map((entry) => {
            const isUnder = entry !== top;
            const shows = !isUnder || moving !== undefined && entry.key === (moving.isLeaving ? moving.top.key : stack.at(-2)?.key);
            return (
              <Page key={entry.key} place={{ key: entry.key, route: entry.route, of: entry.of, isTop: !isUnder }} isAway={!shows} isInert={isUnder} node={(node) => void (node ? nodes.current.set(entry.key, node) : nodes.current.delete(entry.key))}>
                {page(entry.route)}
              </Page>
            );
          })}
        </div>,
      )}
    </Context.Provider>
  );
}

/** What of the stack does not show keeps its place and its state. The page under the one that shows is drawn as soon as that is dragged. */
function Page({ place, isAway, isInert, node, children }: { place: Place; isAway: boolean; isInert: boolean; node: (node: HTMLElement | null) => void; children: ReactNode }) {
  const own = useRef<HTMLElement>(null);
  // Before the stack above it sets off, which moves it.
  useLayoutEffect(() => {
    node(own.current);
    return () => node(null);
  }, []);
  return <section ref={own} className="nav-page" data-away={isAway ? '' : undefined} inert={isInert}><PlaceContext.Provider value={place}><ShownContext.Provider value={!isAway}>{children}</ShownContext.Provider></PlaceContext.Provider></section>;
}
