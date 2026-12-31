import { useEffect, useImperativeHandle, useRef, useState, type ButtonHTMLAttributes, type PointerEvent, type Ref } from 'react';
import { panClaims, useTakePointers } from '../lib/gesture';
import { useLatest } from '../lib/latest';
import { takesNearby } from '../lib/nearby';
import { busy } from '../lib/springs';

/** How far a finger may leave a control and still press it, as UIKit allows. */
const REACH = 70;
/** A finger that has moved less than this gets its click from every browser. */
const SLOP = 6;
/** A finger that stays on a button with a menu opens it after this long. */
const OPENS_MS = 417;
/** In a page that scrolls a press shows only now, as the finger may still begin to scroll (UIScrollView's delaysContentTouches). */
export const SCROLL_WAITS_MS = 150;
/** A tap that is over before that shows as it lifts, for a frame, and fades. */
const FLASH_MS = 25;
/** So long a browser may take to click what a finger has lifted on. */
const CLICKS_MS = 30;
/** How much larger a finger makes a piece of glass, in points. */
const SWELLS = 16;

/** What a finger last came down on, and when it lifted: a menu waits for its button's glass to spring back. */
export const lastPress = { on: null as Element | null, over: -Infinity };

/** Clicks a button once, also where the browser does, which leaves out a finger that has moved. */
function clickOnce(button: HTMLElement) {
  let clicked = false;
  const native = (event: MouseEvent) => {
    if (event.detail === 0) return;
    if (clicked) event.stopImmediatePropagation();
    clicked = true;
  };
  button.addEventListener('click', native, true);
  const over = () => button.removeEventListener('click', native, true);
  // The next touch has a click of its own.
  button.addEventListener('pointerdown', over, { once: true, capture: true });
  setTimeout(() => {
    if (!clicked) button.click();
    clicked = true;
  }, CLICKS_MS);
  setTimeout(over, 400);
}

export type Press = 'fade' | 'glass' | 'row' | 'card' | 'none';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** How it answers a finger: SwiftUI's plain fade, interactive glass, a list row's grey, or not at all. */
  press?: Press;
  /** Whether it takes the touches beside it, which a button without an answer to the finger does only if asked. */
  near?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * A button that follows a finger as iOS does: it answers at once or, in a page that scrolls, a little later, lets go when the finger leaves by
 * more than `REACH` or starts a scroll, and answers again when the finger comes back.
 */
export function Pressable({ press = 'fade', near: takes = press !== 'none' && press !== 'row', className, onPointerDown, ref, ...props }: Props) {
  const [pressed, setPressed] = useState(false);
  const flash = useRef<() => void>(undefined);
  const letGo = useRef<() => void>(undefined);
  const take = useTakePointers();
  useEffect(() => () => letGo.current?.(), []);

  const follow = (button: HTMLButtonElement, { button: key, ctrlKey, pointerId: id, clientX, clientY }: Pick<PointerEvent, 'button' | 'ctrlKey' | 'pointerId' | 'clientX' | 'clientY'>) => {
    if (key !== 0 || ctrlKey || props.disabled) return;
    const glass = press === 'glass' ? button : button.closest<HTMLElement>('.bar-glass');
    glass?.style.setProperty('--swell', `${1 + SWELLS / Math.max(glass.offsetWidth, glass.offsetHeight)}`);
    lastPress.on = button;
    lastPress.over = -Infinity;
    const opens = props['aria-haspopup'] !== 'menu' ? undefined : setTimeout(() => {
      end();
      take(id);
      button.click();
    }, OPENS_MS);
    let isNear = true;
    let shows = !button.closest('.page-scroll, .side-scroll');
    const waiting = shows ? undefined : setTimeout(() => {
      shows = true;
      setPressed(isNear);
    }, SCROLL_WAITS_MS);
    const near = (e: globalThis.PointerEvent) => {
      const box = button.getBoundingClientRect();
      return e.clientX > box.left - REACH && e.clientX < box.right + REACH && e.clientY > box.top - REACH && e.clientY < box.bottom + REACH;
    };
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== id) return;
      isNear = near(e);
      if (shows) setPressed(isNear);
      if (!isNear) clearTimeout(opens);
    };
    const end = (e?: globalThis.PointerEvent) => {
      if (e && e.pointerId !== id) return;
      clearTimeout(opens);
      clearTimeout(waiting);
      setPressed(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', end);
      panClaims.removeEventListener('claim', claimed);
    };
    const claimed = () => end();
    const up = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== id) return;
      // The browser clicks only what the finger lifts on; iOS still presses a control it left by a little.
      const outside = !button.contains(document.elementFromPoint(e.clientX, e.clientY));
      const presses = near(e);
      lastPress.over = performance.now();
      end();
      if (presses && !shows) {
        setPressed(true);
        busy(1);
        const over = () => {
          clearTimeout(timer);
          flash.current = undefined;
          busy(-1);
        };
        const timer = setTimeout(() => {
          over();
          setPressed(false);
        }, FLASH_MS);
        flash.current = over;
      }
      if (!presses) return;
      const [across, down] = [Math.abs(e.clientX - clientX), Math.abs(e.clientY - clientY)];
      if (outside) button.click();
      // One that moved the way the page scrolls would have scrolled it.
      else if (e.pointerType !== 'mouse' && Math.max(across, down) > SLOP && !(down > SLOP && button.closest('.page-scroll')) && !(across > SLOP && button.closest('.side-scroll'))) clickOnce(button);
    };
    letGo.current = end;
    flash.current?.();
    setPressed(shows);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', end);
    panClaims.addEventListener('claim', claimed);
  };

  const own = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => own.current!, []);
  const latest = useLatest(follow);
  // The buttons of a menu, of a bar and of a list's rows are UIKit's and keep to their own place.
  const nearby = takes && !props['aria-haspopup'];
  useEffect(() => {
    const button = own.current;
    if (nearby && button) return takesNearby(button, (event) => latest.current(button, event));
  }, [nearby, latest]);

  return (
    <button
      ref={own}
      type="button"
      {...props}
      className={className ? `press-${press} ${className}` : `press-${press}`}
      data-pressed={pressed ? '' : undefined}
      onPointerDown={(event) => {
        onPointerDown?.(event);
        follow(event.currentTarget, event);
      }}
    />
  );
}
