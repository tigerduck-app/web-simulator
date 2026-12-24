import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref, type RefObject } from 'react';
import { useMotionValue, useTransform, type MotionValue } from 'motion/react';
import { useLocale } from '../lib/i18n';
import { UIKIT_SLOP, panClaims, past, usePan } from '../lib/gesture';
import { useLatest } from '../lib/latest';
import { animateTo, decay, prefersReducedMotion, rubberBand, spring, unband } from '../lib/springs';
import { BackButton } from './bar';
import { Motion } from './Motion';
import { useNav } from './NavStack';
import { han, setText } from './Lines';
import { useSheet } from './overlays';

interface PageProps {
  title: string;
  /** `leading`: the app's `pageHeading`. `center`: UIKit's inline title. `none`: the page heads its content itself. */
  heading?: 'leading' | 'center' | 'none';
  /** What lies over the content under the bar. `material`: the app's `.toolbarBackground(.ultraThinMaterial)`. `edge`: iOS 26's
      own, with a line. `soft`: a hidden one, which blurs only what is under the status bar. */
  bar?: 'material' | 'edge' | 'soft';
  leading?: ReactNode;
  trailing?: ReactNode;
  /** The app hides the back button of a feature opened from More, and keeps the swipe. */
  hidesBack?: boolean;
  /** A sheet's search field, which stays under the bar while the page scrolls. */
  search?: ReactNode;
  /** Floats over the page, placed by itself. */
  overlay?: ReactNode;
  onRefresh?: () => Promise<void>;
  scrollRef?: Ref<HTMLDivElement>;
  /** Hears how far the page is scrolled as iOS counts it: below zero while it is pulled past its top. */
  onOffset?: (offset: number) => void;
  className?: string;
  children: ReactNode;
}

/** The app refreshes a page pulled this far (its PullRefresh), and shows how far in a ring in the header. */
const REFRESH_AT = 110;
const HEIGHT = 874;

const HEADING_WIDTH = 180;

const contentOf = (node: HTMLElement) => node.querySelector<HTMLElement>(':scope > .page-content')!;

/** Where iOS ends a page: at a third of a point. */
function endOf(node: HTMLElement) {
  const { paddingTop, paddingBottom } = getComputedStyle(node);
  const exact = parseFloat(paddingTop) + parseFloat(getComputedStyle(contentOf(node)).height) + parseFloat(paddingBottom) - node.clientHeight;
  return Math.round(exact * 3) / 3;
}

/** The browser ends a page at a whole point: at its end the content moves by what is between them. */
function endAsInIOS(node: HTMLElement) {
  if (rests.get(node) === node.scrollTop) return;
  rests.delete(node);
  const most = node.scrollHeight - node.clientHeight;
  const by = most > 0 && node.scrollTop >= most - 0.5 ? most - endOf(node) : 0;
  contentOf(node).style.translate = Math.abs(by) > 0.1 && Math.abs(by) < 1 ? `0 ${by}px` : '';
}

/** Where a page was put by `restBefore`, until it scrolls on. */
const rests = new WeakMap<HTMLElement, number>();

/** Puts a page `short` of its end, where iOS leaves one whose content has shrunk under it, also between two whole points. */
export function restBefore(node: HTMLElement, short: number) {
  const offset = endOf(node) - short;
  node.scrollTop = offset;
  rests.set(node, node.scrollTop);
  contentOf(node).style.translate = `0 ${node.scrollTop - offset}px`;
}

const BARS = { leading: 'material', center: 'edge', none: 'soft' } as const;

/** Too wide a heading is set smaller, not cut off. */
function Heading({ children }: { children: string }) {
  const node = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const { style } = node.current!;
    style.fontSize = '';
    // SF spaces its letters wider at a smaller size, so that once is not enough.
    for (let i = 0; i < 4 && node.current!.scrollWidth > HEADING_WIDTH; i += 1) {
      style.fontSize = `${(parseFloat(getComputedStyle(node.current!).fontSize) * HEADING_WIDTH) / node.current!.scrollWidth - 0.05}px`;
    }
  }, [children]);
  return <h1 ref={node} className="page-heading title-2 bold one-line">{han(children)}</h1>;
}

const SIDE = 16;
const GAP = 12;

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
export const refreshed = () => new Promise<void>((resolve) => setTimeout(resolve, 600));

/** A page of a navigation stack: its bar, and content that scrolls under it with iOS's rubber band for a mouse too. */
export function Page({ title, heading = 'leading', bar = BARS[heading], leading, trailing, hidesBack, search, overlay, onRefresh, scrollRef, onOffset, className, children }: PageProps) {
  const { t } = useLocale();
  const nav = useNav();
  const sheet = useSheet();
  const scroller = useRef<HTMLDivElement>(null);
  const scrollY = useMotionValue(0);
  const pull = useMotionValue(0);
  const edge = useTransform(scrollY, [0, 16], [0, 1]);
  const wide = useTransform(edge, (it) => it * 0.6);
  /** How full the pull is, while a finger holds it. */
  const holds = useMotionValue(0);
  const [refreshing, setRefreshing] = useState(false);
  const [again, setAgain] = useState(false);
  const refresh = useLatest(onRefresh);
  const heard = useLatest(onOffset);
  const running = useRef(false);

  const letGo = async () => {
    const pulled = pull.get();
    holds.set(0);
    setAgain(false);
    void animateTo(pull, 0, spring('rubber'));
    if (!refresh.current || running.current || pulled < REFRESH_AT) return;
    running.current = true;
    setRefreshing(true);
    await refresh.current();
    running.current = false;
    setRefreshing(false);
  };
  /** Follows a finger that pulls the page down from its top. */
  const pullTo = (by: number) => {
    pull.set(by);
    if (by > 0) heard.current?.(-by);
    holds.set(refresh.current && !running.current ? Math.max(0, by) / REFRESH_AT : 0);
    setAgain(running.current && by > 0);
  };

  /** Puts an offset that may lie past either end onto the scroller and the pull. */
  const place = (offset: number) => {
    const node = scroller.current!;
    const max = node.scrollHeight - node.clientHeight;
    node.scrollTop = Math.min(max, Math.max(0, offset));
    if (offset < 0) pullTo(rubberBand(-offset, HEIGHT));
    else if (offset > max) pull.set(-rubberBand(offset - max, HEIGHT));
    else pullTo(0);
  };

  // A mouse drags the page as a finger does; a finger scrolls it natively.
  const fling = useMotionValue(0);
  const from = useRef(0);
  usePan(scroller, {
    axis: 'y',
    slop: UIKIT_SLOP,
    pointerTypes: ['mouse', 'pen'],
    canStart: (info) => !sheet || (sheet.isLargest() && (!!refresh.current || !(scroller.current!.scrollTop <= 0 && info.dy > 0))),
    onStart: () => {
      fling.stop();
      pull.stop();
      from.current = scroller.current!.scrollTop - unband(pull.get(), HEIGHT);
    },
    onMove: (info) => place(from.current - past(info.dy)),
    onEnd: (info) => {
      const node = scroller.current!;
      if (Math.abs(pull.get()) > 0.5) {
        void letGo();
        return;
      }
      if (prefersReducedMotion() || Math.abs(info.vy) < 60) return;
      fling.set(node.scrollTop);
      decay(fling, { velocity: -info.vy, min: 0, max: node.scrollHeight - node.clientHeight });
    },
  });
  useEffect(() => fling.on('change', place), [fling]);

  // At the top, a finger's pull moves the sheet the page is in, unless that is at its largest and the page refreshes.
  useEffect(() => {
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
    const claimed = () => {
      if (claiming || startY === null) return;
      moved?.end(0, true);
      if (before || (pulling && !moved && !idle)) void letGo();
      moved = null;
      startY = null;
      held = pulling = false;
    };
    const start = (event: TouchEvent) => {
      if (event.touches.length > 1) return;
      finger = event.touches[0].identifier;
      fling.stop();
      before = unband(pull.get(), HEIGHT);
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
      moved?.end(event.timeStamp - last.t > 90 ? 0 : last.v, event.type === 'touchcancel');
      if (before || (pulling && !moved && !idle)) void letGo();
      moved = null;
      startY = null;
      held = pulling = false;
    };
    node.addEventListener('touchstart', start, { passive: true });
    node.addEventListener('touchmove', move, { passive: false });
    node.addEventListener('touchend', end);
    node.addEventListener('touchcancel', end);
    panClaims.addEventListener('claim', claimed);
    return () => {
      moved?.end(0, true);
      panClaims.removeEventListener('claim', claimed);
      node.removeEventListener('touchstart', start);
      node.removeEventListener('touchmove', move);
      node.removeEventListener('touchend', end);
      node.removeEventListener('touchcancel', end);
    };
  }, [sheet]);

  const back = !leading && nav.depth > 0 && !hidesBack;
  return (
    <div className={['page', search && 'searched', className].filter(Boolean).join(' ')}>
      <div className="page-bar">
        {leading}
        {back ? <BackButton label={t('action_back')} onClick={nav.pop} /> : null}
        {heading === 'leading' ? <Heading>{title}</Heading> : null}
        {heading === 'center' ? <InlineTitle>{title}</InlineTitle> : null}
        <span className="page-bar-space" />
        {onRefresh || trailing ? (
          <div className="page-tools">
            {onRefresh ? <RefreshRing pulled={holds} refreshing={refreshing} /> : null}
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
        onScroll={(event) => {
          // The bar blurs only while something is under it: a page at its top costs nothing.
          event.currentTarget.parentElement!.toggleAttribute('data-scrolled', event.currentTarget.scrollTop > 0);
          endAsInIOS(event.currentTarget);
          scrollY.set(event.currentTarget.scrollTop);
          heard.current?.(event.currentTarget.scrollTop);
        }}
      >
        {onRefresh ? <div className="refresh-again caption" data-shown={again ? '' : undefined}>{t('refreshing_message')}</div> : null}
        <Motion className="page-content" live={{ y: pull }}>
          {children}
        </Motion>
      </div>
      {/* iOS blurs more and more towards the top: a browser needs a layer for each step. The glass above them blurs more than the narrow ones do. */}
      {(bar === 'material' ? [0] : [1, 2, 3, 4, 5]).map((step) => <Motion key={step} className="page-edge" data-bar={bar} data-step={step || undefined} data-glass-skip={step && step < (bar === 'edge' ? 4 : 5) ? '' : undefined} live={{ opacity: bar === 'edge' && step === 4 ? wide : edge }} />)}
      <ScrollIndicator scroller={scroller} pull={pull} />
      {search ? <div className="page-search">{search}</div> : null}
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
    page.addEventListener('scroll', place, { passive: true });
    page.addEventListener('wheel', roll, { passive: true });
    for (const type of ['touchstart', 'mousedown']) page.addEventListener(type, grab, { passive: true });
    for (const type of ['touchend', 'touchcancel', 'mouseup', 'blur']) window.addEventListener(type, free);
    return () => {
      stop();
      clearTimeout(hiding);
      page.removeEventListener('scroll', place);
      page.removeEventListener('wheel', roll);
      for (const type of ['touchstart', 'mousedown']) page.removeEventListener(type, grab);
      for (const type of ['touchend', 'touchcancel', 'mouseup', 'blur']) window.removeEventListener(type, free);
    };
  }, [scroller, pull]);
  return <div ref={thumb} className="page-thumb" aria-hidden="true" />;
}

/** The app's SyncStatusMark: fills as the page is pulled, then turns until the page is fresh. */
function RefreshRing({ pulled, refreshing }: { pulled: MotionValue<number>; refreshing: boolean }) {
  const ring = useRef<SVGCircleElement>(null);
  useEffect(
    () =>
      pulled.on('change', (share) => {
        ring.current!.style.strokeDashoffset = `${1 - Math.min(1, share)}`;
        ring.current!.style.opacity = share > 0 ? '1' : '0';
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
    </span>
  );
}
