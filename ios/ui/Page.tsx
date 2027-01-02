import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref, type RefObject } from 'react';
import { useMotionValue, useTransform, type MotionValue } from 'motion/react';
import { wait } from '../lib/background';
import { cut } from '../lib/fit';
import { useLocale } from '../lib/i18n';
import { UIKIT_SLOP, panClaims, past, usePan } from '../lib/gesture';
import { useLatest } from '../lib/latest';
import { isWide } from '../lib/marks';
import { PULLS_WITHIN, notePull, pullWaits } from '../lib/pullLimit';
import { decay, prefersReducedMotion, rubberBand } from '../lib/springs';
import { BackButton } from './bar';
import { Motion } from './Motion';
import { useNav, useShows } from './NavStack';
import { drawn, han, setText, TITLE, widthsOf } from './Lines';
import { useOverlays, useSheet } from './overlays';
import { endAsInIOS, restAt, restSharp } from './pageEnd';
import { useReveal } from './reveal';

interface PageProps {
  title: string;
  /** What iOS calls the page in the menu of a held back button, where its heading says something else. */
  name?: string;
  /** `leading`: the app's `pageHeading`. `center`: UIKit's inline title. `large`: UIKit's large one, which goes into the bar as the
      page scrolls. `none`: the page heads its content itself. */
  heading?: 'leading' | 'center' | 'large' | 'none';
  /** What the app's `pageHeading` takes of the bar, its `phoneWidth`. */
  headingWidth?: number;
  /** What lies over the content under the bar. `material`: the app's `.toolbarBackground(.ultraThinMaterial)`. `edge`: iOS 26's
      own, with a line. `soft`: a hidden one, which blurs only what is under the status bar. */
  bar?: 'material' | 'edge' | 'soft';
  leading?: ReactNode;
  trailing?: ReactNode;
  /** The app hides the back button of a feature opened from More, and keeps the swipe. */
  hidesBack?: boolean;
  /** A sheet's search field, which stays under the bar while the page scrolls. */
  search?: ReactNode;
  /** The page's search field, which a pull brings out from above its first row. */
  hiddenSearch?: ReactNode;
  /** Floats over the page, placed by itself. */
  overlay?: ReactNode;
  /** Nothing is loaded where it answers nothing. */
  onRefresh?: () => Promise<void> | void;
  /** Each new value stands for a load that is over at once, of which the app still shows the dot; it loads again whenever the page comes to show. */
  load?: unknown;
  scrollRef?: Ref<HTMLDivElement>;
  /** Hears how far the page is scrolled as iOS counts it: below zero while it is pulled past its top. */
  onOffset?: (offset: number) => void;
  /** Its rows swipe to the right, so only a swipe from the edge goes back (the app's `rowsSwipeRight`). */
  rowsSwipeRight?: boolean;
  className?: string;
  children: ReactNode;
}

/** The app refreshes a page pulled this far (its PullRefresh), and shows how far in a ring in the header. */
const REFRESH_AT = 110;
/** The ring of the wait fades once that is over. */
const WAIT_FADES = 350;
const HEIGHT = 874;

const HEADING_WIDTH = 180;

const BARS = { leading: 'material', center: 'edge', large: 'edge', none: 'soft' } as const;
/** Scrolled this far, a large title is under the bar, which shows it from then on. */
const TITLE_GOES = 41;

/** The app's PageHeading: too wide a one is set as a headline, on two lines if it must. */
function Heading({ width, children }: { width: number; children: string }) {
  const node = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const heading = node.current!;
    heading.className = 'page-heading title-2 bold one-line';
    if (heading.scrollWidth > width) heading.className = 'page-heading page-heading-small headline';
  }, [width, children]);
  return <h1 ref={node} style={{ width }}>{han(children)}</h1>;
}

const SIDE = 16;
const GAP = 12;

/** UIKit draws the letters of a large title this much closer, at most, before it cuts one that is too long, but not the dots. */
const TIGHTEST = 0.455;
/** UIKit's large title. The bar has the page's heading. */
function LargeTitle({ children }: { children: string }) {
  const node = useRef<HTMLDivElement>(null);
  const [set, setSet] = useState<{ tight: number; end?: number }>({ tight: 0 });
  useLayoutEffect(() => {
    const title = node.current!;
    const room = title.clientWidth;
    const over = title.scrollWidth - room;
    if (over <= 0) return;
    // Chinese keeps its room.
    const tight = Math.min(TIGHTEST, over / [...children].filter((letter) => !isWide(letter)).length);
    const { fontWeight, fontFamily, fontSize } = getComputedStyle(title);
    const width = widthsOf(fontWeight, fontFamily);
    const size = parseFloat(fontSize);
    const [end] = cut(children, 0, { room, size, weight: 700, styled: false, measure: (part) => width(part, size) - (part === '…' ? 0 : tight * part.length) });
    setSet({ tight, end: tight === TIGHTEST ? end : undefined });
  }, [children]);
  return <div className="page-large"><div ref={node} className="large-title bold one-line" style={{ letterSpacing: -set.tight, textOverflow: 'clip' }} aria-hidden="true">{drawn(children, [], set.end, TITLE)}</div></div>;
}

/** UIKit's inline title: in the middle of the bar if it fits there, or else right after the leading button. */
function InlineTitle({ children }: { children: string }) {
  const node = useRef<HTMLHeadingElement>(null);
  // After every render, as the bar's buttons change too.
  useLayoutEffect(() => {
    const title = node.current!;
    const bar = title.parentElement!;
    const before = title.previousElementSibling as HTMLElement | null;
    const tools = bar.querySelector<HTMLElement>('.page-tools > .bar-glass');
    const left = before ? before.offsetLeft + before.offsetWidth + GAP : SIDE;
    const right = tools ? bar.offsetWidth - tools.offsetLeft - (tools.offsetParent === bar ? 0 : (tools.offsetParent as HTMLElement).offsetLeft) + GAP : SIDE;
    // A sheet that comes up may be drawn smaller.
    const drawn = bar.getBoundingClientRect().width / bar.offsetWidth;
    // UIKit starts a text on a whole pixel, at or before the middle's.
    const middle = Math.floor((3 * (bar.offsetWidth - title.firstElementChild!.getBoundingClientRect().width / drawn)) / 2) / 3;
    const fits = middle >= Math.max(left, right);
    title.style.left = `${fits ? middle : left}px`;
    title.style.right = `${fits ? 0 : right}px`;
  });
  return <h1 ref={node} className="page-title one-line"><span>{setText(children)}</span></h1>;
}

/** What stands in for asking the school again. */
export const refreshed = () => wait(600);

/** A page of a navigation stack: its bar, and content that scrolls under it with iOS's rubber band for a mouse too. */
export function Page({ title, name, heading = 'leading', headingWidth = HEADING_WIDTH, bar = BARS[heading], leading, trailing, hidesBack, search, hiddenSearch, overlay, onRefresh, load, scrollRef, onOffset, rowsSwipeRight, className, children }: PageProps) {
  const { t } = useLocale();
  const nav = useNav();
  const sheet = useSheet();
  const scroller = useRef<HTMLDivElement>(null);
  const scrollY = useMotionValue(0);
  const pull = useMotionValue(0);
  const edge = useTransform(scrollY, [0, 16], [0, 1]);
  const wide = useTransform(edge, (it) => it * 0.53);
  /** How full the pull is, while a finger holds it. */
  const holds = useMotionValue(0);
  const [refreshing, setRefreshing] = useState(false);
  const [again, setAgain] = useState(false);
  /** Until when too many pulls hold the next one back. */
  const [heldUntil, setHeldUntil] = useState(0);
  const { toast } = useOverlays();
  const fling = useMotionValue(0);
  const field = useReveal(scroller, pull, fling);
  const refresh = useLatest(onRefresh);
  const heard = useLatest(onOffset);
  const running = useRef(false);
  /** The finger that pulls has been told that it pulls too often. */
  const refused = useRef(false);

  const isHeldBack = () => {
    const now = performance.now();
    const waits = pullWaits(now);
    setHeldUntil(waits && now + waits);
    if (waits) toast(t('refresh_too_often_message'), 'top');
    return waits > 0;
  };
  useEffect(() => {
    if (!heldUntil) return;
    const timer = setTimeout(() => setHeldUntil(0), heldUntil - performance.now() + WAIT_FADES);
    return () => clearTimeout(timer);
  }, [heldUntil]);

  const letGo = async () => {
    const pulled = pull.get() - field.free();
    const isRefused = refused.current;
    refused.current = false;
    holds.set(0);
    setAgain(false);
    field.letGo();
    if (running.current || isRefused || pulled < REFRESH_AT || !refresh.current || isHeldBack()) return;
    const loading = refresh.current();
    if (!loading) return;
    notePull(performance.now());
    running.current = true;
    setRefreshing(true);
    await loading;
    running.current = false;
    setRefreshing(false);
  };
  /** Follows a finger that pulls the page down from its top. */
  const pullTo = (by: number) => {
    pull.set(by);
    if (by > 0) heard.current?.(-by);
    const beyond = Math.max(0, by - field.free());
    const share = refresh.current && !running.current ? beyond / REFRESH_AT : 0;
    if (!beyond) refused.current = false;
    if (share >= 1 && holds.get() < 1 && !refused.current) refused.current = isHeldBack();
    holds.set(share);
    setAgain(running.current && beyond > 0);
  };

  /** Puts an offset that may lie past either end onto the scroller and the pull. */
  const place = (offset: number) => {
    const node = scroller.current!;
    const max = node.scrollHeight - node.clientHeight;
    if (offset < max) restAt(node, Math.max(0, offset));
    else {
      node.scrollTop = max;
      restSharp(node);
    }
    if (offset < 0) pullTo(field.stretch(-offset));
    else if (offset > max) pull.set(-rubberBand(offset - max, HEIGHT));
    else pullTo(0);
  };

  // A mouse drags the page as a finger does; a finger scrolls it natively.
  const from = useRef(0);
  usePan(scroller, {
    axis: 'y',
    slop: UIKIT_SLOP,
    pointerTypes: ['mouse', 'pen'],
    canStart: (info) => !sheet || (sheet.isLargest() && (!!refresh.current || !(scroller.current!.scrollTop <= 0 && info.dy > 0))),
    onStart: () => {
      fling.stop();
      pull.stop();
      field.hold();
      from.current = scroller.current!.scrollTop - field.unstretch(pull.get());
    },
    onMove: (info) => place(from.current - past(info.dy)),
    onEnd: (info) => {
      const node = scroller.current!;
      field.release();
      if (Math.abs(pull.get()) > 0.5) {
        void letGo();
        return;
      }
      if (prefersReducedMotion() || Math.abs(info.vy) < 60) return restSharp(node);
      fling.set(node.scrollTop);
      decay(fling, { velocity: -info.vy, min: 0, max: node.scrollHeight - node.clientHeight });
    },
  });
  useEffect(() => {
    const stands = () => scroller.current && restSharp(scroller.current);
    const stops = [fling.on('change', place), fling.on('animationComplete', stands), fling.on('animationCancel', stands)];
    return () => stops.forEach((stop) => stop());
  }, [fling]);

  // At the top, a finger's pull moves the sheet the page is in, unless that is at its largest and the page refreshes.
  useEffect(() => {
    const gone = new AbortController();
    const { signal } = gone;
    const node = scroller.current!;
    /** The finger that pulls: the first on the screen. Others change nothing. */
    let finger = 0;
    let startY: number | null = null;
    /** The browser is kept from scrolling with this finger. */
    let held = false;
    let pulling = false;
    /** How far the finger is past the top that takes hold of a page on its way back. */
    let before = 0;
    let moved: ReturnType<NonNullable<typeof sheet>['grab']> = null;
    /** A finger on the page of a sheet that another one has moves nothing. */
    let idle = false;
    let last = { y: 0, t: 0, v: 0 };
    let claiming = false;
    const finish = (velocity: number, cancelled: boolean) => {
      moved?.end(velocity, cancelled);
      if (before || (pulling && !moved && !idle)) void letGo();
      moved = null;
      startY = null;
      held = pulling = false;
    };
    const claimed = () => {
      if (!claiming && startY !== null) finish(0, true);
    };
    const start = (event: TouchEvent) => {
      if (event.touches.length > 1) return;
      finger = event.touches[0].identifier;
      fling.stop();
      field.hold();
      before = field.unstretch(pull.get());
      if (before) pull.stop();
      const kept = event.target instanceof Element && event.target.closest('[data-no-sheet-drag]');
      startY = node.scrollTop <= 0 && !kept ? event.touches[0].clientY : null;
      held = pulling = false;
      last = { y: event.touches[0].clientY, t: event.timeStamp, v: 0 };
    };
    const move = (event: TouchEvent) => {
      if (startY === null) return;
      const y = [...event.touches].find(({ identifier }) => identifier === finger)?.clientY;
      if (y === undefined) return;
      const dy = y - startY;
      if (!held) {
        // It would begin to scroll before iOS does.
        held = node.scrollTop <= 0 && (before > 0 || dy > 2 || (dy < -2 && !!sheet && !sheet.isLargest()));
        if (!held) {
          if (dy < -2) startY = null;
          return;
        }
      }
      if (event.cancelable) event.preventDefault();
      if (!pulling) {
        if (Math.abs(dy) < UIKIT_SLOP) return;
        pulling = true;
        // The press under the finger lets go of it.
        claiming = true;
        panClaims.dispatchEvent(new Event('claim'));
        claiming = false;
        const goes = sheet !== null && !(refresh.current && sheet.isLargest() && dy > 0);
        moved = goes ? sheet.grab() : null;
        idle = goes && !moved;
      }
      if (event.timeStamp > last.t) last = { y, t: event.timeStamp, v: ((y - last.y) / (event.timeStamp - last.t)) * 1000 };
      if (moved) moved.move(past(dy));
      else if (!idle) place(-before - past(dy));
    };
    const end = (event: TouchEvent) => {
      if ([...event.touches].some(({ identifier }) => identifier === finger)) return;
      field.release();
      finish(event.timeStamp - last.t > 90 ? 0 : last.v, event.type === 'touchcancel');
    };
    node.addEventListener('touchstart', start, { passive: true, signal });
    node.addEventListener('touchmove', move, { passive: false, signal });
    node.addEventListener('touchend', end, { signal });
    node.addEventListener('touchcancel', end, { signal });
    panClaims.addEventListener('claim', claimed, { signal });
    return () => {
      moved?.end(0, true);
      gone.abort();
    };
  }, [sheet]);

  /** The wheel takes hold of a page that moves by itself, as a finger does, but of none that springs back from beyond its end. */
  const roll = () => {
    if (!fling.isAnimating() || pull.get()) return;
    fling.stop();
    field.wait();
  };
  const top = useRef<HTMLDivElement>(null);
  const rolls = useLatest(roll);
  // The bar lies over the page, not in it: a wheel there still scrolls the page, and the host's once this one is at its end.
  useEffect(() => {
    const node = top.current!;
    const wheel = (event: WheelEvent) => {
      const before = scroller.current!.scrollTop;
      rolls.current();
      scroller.current!.scrollTop += event.deltaY;
      if (scroller.current!.scrollTop !== before) event.preventDefault();
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [rolls]);

  const back = !leading && nav.depth > 0 && !hidesBack;
  return (
    <div className={['page', search && 'searched', heading === 'large' && 'page-titles', className].filter(Boolean).join(' ')} data-name={name} data-rows-swipe-right={rowsSwipeRight ? '' : undefined}>
      <div className="page-bar">
        {leading}
        {back ? <BackButton label={t('action_back')} onClick={nav.pop} /> : null}
        {heading === 'leading' ? <Heading width={headingWidth}>{title}</Heading> : null}
        {heading === 'center' || heading === 'large' ? <InlineTitle>{title}</InlineTitle> : null}
        <span className="page-bar-space" />
        {onRefresh || trailing ? (
          <div className="page-tools">
            {onRefresh ? <RefreshRing pulled={holds} refreshing={refreshing} load={load} heldUntil={heldUntil} /> : null}
            {trailing}
          </div>
        ) : null}
      </div>
      <div
        ref={(node) => {
          scroller.current = node;
          if (typeof scrollRef === 'function') scrollRef(node);
          else if (scrollRef) scrollRef.current = node;
        }}
        className="page-scroll"
        onWheel={roll}
        onScroll={(event) => {
          // The bar blurs only while something is under it: a page at its top costs nothing.
          const past = field.past(event.currentTarget.scrollTop);
          event.currentTarget.parentElement!.toggleAttribute('data-scrolled', past > 0);
          event.currentTarget.parentElement!.toggleAttribute('data-titled', past > TITLE_GOES);
          endAsInIOS(event.currentTarget);
          scrollY.set(past);
          field.draw();
          field.wait();
          heard.current?.(event.currentTarget.scrollTop);
        }}
      >
        {onRefresh ? <div className="refresh-again caption" data-shown={again ? '' : undefined}>{t('refreshing_message')}</div> : null}
        <Motion className="page-content" live={{ y: pull }}>
          {heading === 'large' ? <LargeTitle key={title}>{title}</LargeTitle> : null}
          {hiddenSearch ? <div ref={field.row} className="search-row" onFocus={field.show} onBlur={field.wait}>{hiddenSearch}</div> : null}
          {children}
        </Motion>
      </div>
      {/* iOS blurs more and more towards the top: a browser needs a layer for each step. The glass above them blurs more than the narrow ones do. */}
      {(bar === 'material' ? [0] : [1, 2, 3, 4, 5]).map((step) => <Motion key={step} className="page-edge" data-bar={bar} data-step={step || undefined} data-glass-skip={step && (bar === 'soft' || step < 4) ? '' : undefined} live={{ opacity: bar === 'edge' && step === 4 ? wide : edge }} />)}
      <ScrollIndicator scroller={scroller} pull={pull} />
      {search ? <div className="page-search">{search}</div> : null}
      <div ref={top} className="page-time" aria-hidden="true" onClick={sheet ? undefined : field.toTop} />
      {overlay}
    </div>
  );
}

/** How long the indicator stays once the page has stopped. */
const LINGERS = 500;
const INSET = 3;

/** UIKit's scroll indicator: there while a finger, its momentum or a wheel moves the page, and shorter while the page is past an end. */
function ScrollIndicator({ scroller, pull }: { scroller: RefObject<HTMLDivElement | null>; pull: MotionValue<number> }) {
  const thumb = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const gone = new AbortController();
    const { signal } = gone;
    const page = scroller.current!;
    const node = thumb.current!;
    let held = false;
    // What the page does by itself shows nothing.
    let moved = false;
    let shown = false;
    let hiding: ReturnType<typeof setTimeout>;
    let top = 0;
    let track = 0;
    let length = 0;
    const measure = () => {
      const { paddingTop, paddingBottom } = getComputedStyle(page);
      top = parseFloat(paddingTop) + INSET;
      track = page.clientHeight - top - parseFloat(paddingBottom) - INSET;
      length = Math.max(36, (track * page.clientHeight) / page.scrollHeight);
      node.style.height = `${length}px`;
    };
    const rest = () => {
      clearTimeout(hiding);
      if (held) return;
      hiding = setTimeout(() => {
        moved = shown = false;
        node.removeAttribute('data-shown');
      }, document.documentElement.dataset.instant === undefined ? LINGERS : 0);
    };
    const place = () => {
      const most = page.scrollHeight - page.clientHeight;
      if (!moved || most <= 0) return;
      if (!shown) measure();
      const past = Math.max(Math.abs(pull.get()), -page.scrollTop, page.scrollTop - most);
      const drawn = Math.max(8, length - past);
      const share = Math.min(1, Math.max(0, page.scrollTop / most));
      node.style.transform = `translateY(${top + (track - drawn) * share}px) scaleY(${drawn / length})`;
      if (!shown) node.setAttribute('data-shown', '');
      shown = true;
      rest();
    };
    const grab = () => {
      held = moved = true;
      clearTimeout(hiding);
    };
    const free = () => {
      if (!held) return;
      held = false;
      rest();
    };
    const roll = () => {
      moved = true;
      rest();
    };
    const stop = pull.on('change', place);
    page.addEventListener('scroll', place, { passive: true, signal });
    page.addEventListener('wheel', roll, { passive: true, signal });
    for (const type of ['touchstart', 'mousedown']) page.addEventListener(type, grab, { passive: true, signal });
    for (const type of ['touchend', 'touchcancel', 'mouseup', 'blur']) window.addEventListener(type, free, { signal });
    return () => {
      stop();
      clearTimeout(hiding);
      gone.abort();
    };
  }, [scroller, pull]);
  return <div ref={thumb} className="page-thumb" aria-hidden="true" />;
}

/** The app's WaitRing: what is left of the wait, a second late, as the app draws each second in the one after it. */
function WaitRing({ until }: { until: number }) {
  const [left] = useState(() => Math.max(0, until - performance.now()));
  const style = { '--left': left / PULLS_WITHIN, animationDuration: `${left}ms`, animationTimingFunction: prefersReducedMotion() ? `steps(${Math.ceil(left / 1000)})` : undefined } as CSSProperties;
  return (
    <svg className="refresh-waits" style={{ animation: `fade-out ${WAIT_FADES}ms ease-out ${left}ms both` }} width="28" height="28" viewBox="0 0 28 28">
      <circle cx="14" cy="14" r="9" pathLength="1" strokeDasharray="1 1" transform="rotate(-90 14 14)" style={style} />
    </svg>
  );
}

/** The app's SyncStatusMark: fills as the page is pulled, then turns until the page is fresh. */
function RefreshRing({ pulled, refreshing, load, heldUntil }: { pulled: MotionValue<number>; refreshing: boolean; load: unknown; heldUntil: number }) {
  const ring = useRef<SVGCircleElement>(null);
  const [loads, setLoads] = useState(0);
  const shows = useShows();
  useEffect(() => (refreshing ? () => setLoads((count) => count + 1) : undefined), [refreshing]);
  useLayoutEffect(() => {
    if (load !== undefined && shows && document.documentElement.dataset.instant === undefined) setLoads((count) => count + 1);
  }, [load, shows]);
  useEffect(
    () =>
      pulled.on('change', (share) => {
        ring.current!.style.strokeDashoffset = `${1 - Math.min(1, share)}`;
        ring.current!.style.opacity = share > 0 ? '1' : '0';
        ring.current!.closest('.refresh-ring')!.toggleAttribute('data-pulled', share > 0);
      }),
    [pulled]
  );
  return (
    <span className="refresh-ring" aria-hidden="true">
      <svg width="28" height="28" viewBox="0 0 28 28">
        <circle ref={ring} cx="14" cy="14" r="9" pathLength="1" strokeDasharray="1 1" transform="rotate(-90 14 14)" opacity="0" />
      </svg>
      <svg className="refresh-turning" data-shown={refreshing ? '' : undefined} width="28" height="28" viewBox="0 0 28 28">
        <circle cx="14" cy="14" r="6" pathLength="1" strokeDasharray="0.8 1" />
      </svg>
      {loads && !refreshing ? <i key={loads} className="refresh-done" /> : null}
      {heldUntil && !refreshing ? <WaitRing until={heldUntil} /> : null}
    </span>
  );
}
