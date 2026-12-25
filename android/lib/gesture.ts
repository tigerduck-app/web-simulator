import { useEffect, useRef, type MouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

/** How far a finger goes before Android takes it for a drag, and how long it rests before that counts as a long press. */
const SLOP = 8;
const HOLD_MS = 400;

export interface Drag {
  /** Follows the finger across, without the first points it took to be known for a drag. */
  onMove: (dx: number) => void;
  onStart?: () => void;
  onEnd: () => void;
}

/** A mouse's second button does at once what a finger does by staying. A finger that stays makes some browsers send the same event. */
const isSecondButton = (event: MouseEvent) => (event.nativeEvent as globalThis.PointerEvent).pointerType !== 'touch';

/** Keeps the browser's own menu, which has no place on a phone, off the whole page. */
export function useNoBrowserMenu() {
  useEffect(() => {
    const none = (event: Event) => event.preventDefault();
    addEventListener('contextmenu', none);
    return () => removeEventListener('contextmenu', none);
  }, []);
}

/**
 * A finger on an element that may drag it across, hold it or tap it: one of the three. It is followed wherever it goes until it lifts.
 * The browser keeps what goes up and down, through `touch-action: pan-y` of the element's own style, and then ends the finger with a
 * `pointercancel`.
 */
export function useFinger({ drag, onHold }: { drag?: Drag; onHold?: () => void }) {
  const latest = useRef({ drag, onHold });
  latest.current = { drag, onHold };
  /** Whether the click that follows the finger belongs to a drag or a long press. */
  const spent = useRef(false);
  const letGo = useRef(() => {});
  useEffect(() => () => letGo.current(), []);

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    // On a Mac, control and a click are the second button.
    if (!event.isPrimary || event.button || event.ctrlKey) return;
    letGo.current();
    const { pointerId, clientX, clientY, currentTarget: element } = event;
    let x = clientX;
    let isDrag = false;
    spent.current = false;
    const over = new AbortController();
    const end = () => {
      if (over.signal.aborted) return;
      over.abort();
      clearTimeout(timer);
      if (isDrag) latest.current.drag?.onEnd();
    };
    const timer = window.setTimeout(() => {
      if (!latest.current.onHold) return;
      end();
      spent.current = true;
      latest.current.onHold();
    }, HOLD_MS);
    letGo.current = end;
    const move = (at: PointerEvent) => {
      if (at.pointerId !== pointerId) return;
      // A button let go over the site around the phone is told to nobody here.
      if (!at.buttons) return end();
      if (!isDrag) {
        const far = at.clientX - x;
        if (Math.max(Math.abs(far), Math.abs(at.clientY - clientY)) <= SLOP) return;
        clearTimeout(timer);
        if (!latest.current.drag || Math.abs(far) <= SLOP) return;
        isDrag = spent.current = true;
        x += Math.sign(far) * SLOP;
        element.setPointerCapture(pointerId);
        latest.current.drag.onStart?.();
      }
      latest.current.drag?.onMove(at.clientX - x);
      x = at.clientX;
    };
    const { signal } = over;
    addEventListener('pointermove', move, { signal });
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, (at) => at.pointerId === pointerId && end(), { signal });
    // Out of the phone, a mouse's button may be let go unseen, and nothing would tell the timer.
    document.documentElement.addEventListener('pointerleave', () => clearTimeout(timer), { signal });
  };
  const onContextMenu = (event: MouseEvent<HTMLElement>) => {
    if (isSecondButton(event)) latest.current.onHold?.();
  };
  return { spent: spent as RefObject<boolean>, handlers: { onPointerDown, onContextMenu } };
}
