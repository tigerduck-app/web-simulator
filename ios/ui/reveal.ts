import { useEffect, useRef, type RefObject } from 'react';
import type { MotionValue } from 'motion/react';
import { UIKIT_SLOP } from '../lib/gesture';
import { useLatest } from '../lib/latest';
import { animateTo, rubberBand, spring, unband } from '../lib/springs';
import { restAt } from './pageEnd';

const HEIGHT = 874;
/** A page that has not scrolled for this long, in milliseconds, has come to rest: Safari has only lately learned to say so. */
const STILL = 100;

/**
 * The app's SearchReveal: the search field above a page's first row. A pull brings it out with the finger, and where that lets
 * go it opens or folds. An open one is a row of the page until the page has been scrolled past it, unless it is in use.
 * `scrolls` moves the page as `pull` does what lies past its top.
 */
export function useReveal(scroller: RefObject<HTMLDivElement | null>, pull: MotionValue<number>, scrolls: MotionValue<number>) {
  const row = useRef<HTMLDivElement>(null);
  const open = useRef(false);
  const still = useRef(0);
  /** A finger has the page. */
  const held = useRef(false);
  /** Its height, read once: a scroll asks for it at every step. */
  const measured = useRef(0);

  const height = () => (row.current ? (measured.current ||= parseFloat(getComputedStyle(row.current).height)) : 0);
  /** How far the page can be pulled down before it resists. */
  const free = () => (open.current ? 0 : height());
  const inUse = () => {
    const input = row.current!.querySelector('input')!;
    return input === document.activeElement || input.value !== '';
  };

  /** Shows as much of the field as is below the bar, and that as faint as iOS does. */
  const draw = () => {
    const field = row.current;
    if (!field) return;
    const high = height();
    const hidden = Math.min(high, Math.max(0, (open.current ? scroller.current!.scrollTop : high) - pull.get()));
    // Folded, the clip alone hides it: assistive technology passes over what is transparent.
    field.style.opacity = hidden < high ? `${1 - hidden / high}` : '';
    field.style.clipPath = hidden ? `inset(${hidden}px 0 0)` : '';
  };

  /** Makes the field a row of the page or takes it out, and leaves everything where it is on the screen. */
  const turn = (to: boolean) => {
    if (open.current === to) return;
    const node = scroller.current!;
    const high = height();
    open.current = to;
    row.current!.toggleAttribute('data-open', to);
    // A page shorter than the screen can be scrolled past its field too.
    node.style.setProperty('--field', `${to ? high : 0}px`);
    if (to) pull.set(pull.get() - high);
    else restAt(node, node.scrollTop - high < 1 ? 0 : node.scrollTop - high);
    draw();
  };

  const settle = () => {
    if (!row.current || !open.current || inUse()) return;
    const node = scroller.current!;
    const at = node.scrollTop;
    const high = height();
    if (at >= high - 0.5) turn(false);
    else if (at > 0.5) {
      const folds = at > high / 2;
      const end = folds ? Math.min(Math.ceil(high), node.scrollHeight - node.clientHeight) : 0;
      scrolls.set(at);
      if (folds) {
        // The app takes the field away as soon as less than a point is left.
        const leave = () => stops.forEach((stop) => stop());
        const stops = [
          scrolls.on('change', (now) => {
            if (end - now >= 1) return;
            leave();
            if (!row.current || inUse()) return;
            scrolls.stop();
            turn(false);
          }),
          scrolls.on('animationCancel', leave),
          scrolls.on('animationComplete', leave),
        ];
      }
      void animateTo(scrolls, end, spring('settle'));
    }
  };
  const latest = useLatest(settle);
  const wait = () => {
    clearTimeout(still.current);
    // An animation can still have a part of a point to go.
    if (open.current && !held.current) still.current = window.setTimeout(() => (scrolls.isAnimating() ? wait() : latest.current()), STILL);
  };

  useEffect(() => {
    draw();
    const stop = pull.on('change', draw);
    return () => {
      stop();
      scrolls.stop();
      clearTimeout(still.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pull]);

  // A finger that scrolls takes the keyboard away: `scrollDismissesKeyboard(.immediately)`.
  useEffect(() => {
    const node = scroller.current!;
    let from: Touch | undefined;
    const take = (e: TouchEvent) => {
      from = e.touches[0];
    };
    // One that goes sideways moves the caret.
    const leave = ({ touches }: TouchEvent) => {
      const now = [...touches].find(({ identifier }) => identifier === from?.identifier);
      if (!from || !now) return;
      const focused = document.activeElement;
      const down = Math.abs(now.clientY - from.clientY);
      if (down > UIKIT_SLOP && down > Math.abs(now.clientX - from.clientX) && focused instanceof HTMLElement && row.current?.contains(focused)) focused.blur();
    };
    node.addEventListener('touchstart', take, { passive: true });
    node.addEventListener('touchmove', leave, { passive: true });
    return () => {
      node.removeEventListener('touchstart', take);
      node.removeEventListener('touchmove', leave);
    };
  }, [scroller]);

  return {
    row,
    free,
    draw,
    wait,
    /** A finger takes hold of the page. */
    hold: () => {
      held.current = true;
      clearTimeout(still.current);
    },
    /** And is gone. */
    release: () => {
      held.current = false;
      wait();
    },
    /** Opens the field, wherever it is. */
    show: () => {
      if (open.current) return;
      turn(true);
      void animateTo(pull, 0, spring('settle'));
    },
    /** UIKit's `scrollsToTop`, which a tap on the time asks for. The app shows the field with it. */
    toTop: () => {
      const node = scroller.current!;
      if (row.current && !open.current) {
        turn(true);
        node.scrollTop += height();
        pull.set(0);
      }
      scrolls.set(node.scrollTop);
      void animateTo(scrolls, 0, spring(row.current ? 'settle' : 'toTop'));
    },
    /** How far the page is scrolled past its first row. */
    past: (offset: number) => (open.current ? Math.max(0, offset - height()) : offset),
    /** Lets go of the pulled page. */
    letGo: () => {
      const pulled = pull.get();
      const beyond = pulled - free();
      if (free() && pulled >= free() / 2) turn(true);
      void animateTo(pull, 0, spring(!row.current || beyond > 0 ? 'rubber' : 'settle'));
    },
    /** How far the page moves under a finger that is `over` past its top, and back. */
    stretch: (over: number) => (over <= free() ? over : free() + rubberBand(over - free(), HEIGHT)),
    unstretch: (pulled: number) => (pulled <= free() ? (pulled < 0 ? unband(pulled, HEIGHT) : pulled) : free() + unband(pulled - free(), HEIGHT)),
  };
}
