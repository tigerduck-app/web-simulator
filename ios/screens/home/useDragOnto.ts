import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { panClaims, useForgetPointers, useSwallowNextClick } from '../../lib/gesture';

const HOLD_MS = 500;
const SLOP = 10;
/** Near the page's ends a held item scrolls it, as iOS's drag and drop does. */
const EDGE = 60;
const SCROLL_PER_FRAME = 6;

export interface Lifted {
  kind: string;
  id: string;
}

/**
 * SwiftUI's draggable and onDrop: held for half a second an item lifts, its preview goes with the finger,
 * and every item of its kind that it passes over gives it its place. An item is any element
 * with `data-drag="kind"` and `data-id`.
 */
export function useDragOnto(preview: RefObject<HTMLElement | null>, onOver: (kind: string, id: string, over: string) => void) {
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const over = useRef(onOver);
  over.current = onOver;
  const finger = useRef({ x: 0, y: 0 });
  const swallow = useSwallowNextClick();
  const forget = useForgetPointers();
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);

  const place = () => {
    const box = preview.current?.offsetParent?.getBoundingClientRect();
    if (box) preview.current!.style.translate = `calc(${finger.current.x - box.left}px - 50%) calc(${finger.current.y - box.top}px - 50%)`;
  };
  useEffect(() => {
    if (lifted) place();
  });

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    const item = (event.target as Element).closest<HTMLElement>('[data-drag]');
    if (event.button !== 0 || !item || (event.target as Element).closest('button')) return;
    const { pointerId, clientX, clientY } = event;
    const page = event.currentTarget;
    const scroller = page.closest('.page-scroll')!;
    const { drag: kind = '', id = '' } = item.dataset;
    finger.current = { x: clientX, y: clientY };
    let up = false;
    let frame = 0;
    /** What the finger was last over: it gives its place once, until the finger has left it. */
    let last: string | null = null;

    const look = () => {
      const under = [...page.querySelectorAll<HTMLElement>(`[data-drag="${kind}"]`)].find((other) => {
        const box = other.getBoundingClientRect();
        return finger.current.x >= box.left && finger.current.x <= box.right && finger.current.y >= box.top && finger.current.y <= box.bottom;
      })?.dataset.id ?? null;
      if (under === last) return;
      last = under;
      if (under && under !== id) over.current(kind, id, under);
    };
    const scroll = () => {
      const box = scroller.getBoundingClientRect();
      const by = finger.current.y < box.top + 116 + EDGE ? -1 : finger.current.y > box.bottom - 83 - EDGE ? 1 : 0;
      if (by) {
        scroller.scrollTop += by * SCROLL_PER_FRAME;
        look();
      }
      frame = requestAnimationFrame(scroll);
    };
    const moved = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      if (!up) return void (Math.hypot(e.clientX - clientX, e.clientY - clientY) > SLOP && end());
      finger.current = { x: e.clientX, y: e.clientY };
      place();
      look();
    };
    // Neither the browser scrolls with a held item, nor does the page answer the pull.
    const hold = (touch: TouchEvent) => {
      if (!up) return;
      if (touch.cancelable) touch.preventDefault();
      touch.stopPropagation();
    };
    const end = (e?: PointerEvent) => {
      if (e && e.pointerId !== pointerId) return;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      removeEventListener('pointermove', moved);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      page.removeEventListener('touchmove', hold);
      if (up) setLifted(null);
      stop.current = () => {};
    };
    const timer = setTimeout(() => {
      up = true;
      panClaims.dispatchEvent(new Event('claim'));
      forget();
      addEventListener('pointerup', swallow, { capture: true, once: true });
      last = id;
      setLifted({ kind, id });
      frame = requestAnimationFrame(scroll);
    }, HOLD_MS);
    stop.current = end;
    addEventListener('pointermove', moved);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
    page.addEventListener('touchmove', hold, { passive: false });
  };
  return { lifted, onPointerDown };
}
