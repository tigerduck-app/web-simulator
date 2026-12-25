import { useEffect, useRef, type MouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

/** How far a finger goes before Android takes it for a drag, and how long it rests before that counts as a long press. */
const SLOP = 8;
const HOLD_MS = 400;
const RESTS_MS = 60;

export interface Drag {
  /** Follows the finger across, without the first points it took to be known for a drag. */
  onMove: (dx: number) => void;
  onStart?: () => void;
  /** `isCancelled`: the finger was taken away before it lifted, which decides nothing. */
  onEnd: (isCancelled: boolean) => void;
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

/** Whether an element is on the screen and takes touches: its page may have left, and something may have opened over it. */
const isThere = (element: Element) => element.isConnected && !element.closest('[inert]');

/**
 * Follows a pointer that came down on `element`, wherever it goes, until it lifts. It ends sooner, as `isCancelled`, when the browser
 * takes the pointer or the element takes no more touches, and without a word when the element is gone, for then nobody is left to
 * hear it. Every gesture goes through here. Returns what ends it unheard.
 */
export function follow(pointerId: number, element: Element, { onMove, onEnd }: { onMove: (at: PointerEvent) => void; onEnd: (at: PointerEvent, isCancelled: boolean) => void }): () => void {
  const over = new AbortController();
  const hear = (at: PointerEvent) => {
    if (at.pointerId !== pointerId) return;
    // A button let go over the site around the phone is told to nobody here.
    if (isThere(element) && at.type === 'pointermove' && at.buttons) return onMove(at);
    over.abort();
    if (element.isConnected) onEnd(at, at.type === 'pointercancel' || !isThere(element));
  };
  for (const type of ['pointermove', 'pointerup', 'pointercancel'] as const) addEventListener(type, hear, { signal: over.signal });
  return () => over.abort();
}

/**
 * A finger on an element that may drag it across, hold it or tap it: one of the three. It is followed wherever it goes until it lifts.
 * The browser keeps what goes up and down, through `touch-action: pan-y` of the element's own style, and then ends the finger with a
 * `pointercancel`.
 */
export function useFinger({ drag, onHold }: { drag?: Drag; onHold?: (event: ReactPointerEvent<HTMLElement> | MouseEvent<HTMLElement>) => void }) {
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
    const drop = follow(pointerId, element, {
      onMove: (at) => {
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
      },
      onEnd: (_, isCancelled) => {
        clearTimeout(timer);
        if (isDrag) latest.current.drag?.onEnd(isCancelled);
      },
    });
    const timer = window.setTimeout(() => {
      if (!latest.current.onHold) return;
      drop();
      if (!isThere(element)) return;
      spent.current = true;
      latest.current.onHold(event);
    }, HOLD_MS);
    // Out of the phone, a mouse's button may be let go unseen, and nothing would tell the timer.
    const out = () => clearTimeout(timer);
    document.documentElement.addEventListener('pointerleave', out, { once: true });
    letGo.current = () => {
      drop();
      out();
      document.documentElement.removeEventListener('pointerleave', out);
    };
  };
  const onContextMenu = (event: MouseEvent<HTMLElement>) => {
    if (isSecondButton(event)) latest.current.onHold?.(event);
  };
  return { spent: spent as RefObject<boolean>, handlers: { onPointerDown, onContextMenu } };
}

/**
 * Follows a pointer that is down until it lifts, from the first move that goes past the slop, or from the start for one that is held
 * already. `onMove` gets how far it is from there, and `onEnd` how fast it went last, in points a second.
 */
export function track(event: Pick<ReactPointerEvent<HTMLElement>, 'pointerId' | 'clientX' | 'clientY' | 'timeStamp' | 'currentTarget'>, { isHeld = false, onStart, onMove, onEnd }: {
  isHeld?: boolean;
  onStart?: () => void;
  onMove: (dx: number, dy: number) => void;
  onEnd: (speed: { x: number; y: number }, isCancelled: boolean) => void;
}): void {
  const { pointerId, currentTarget: element } = event;
  let [fromX, fromY] = [event.clientX, event.clientY];
  let isOn = isHeld;
  let last = { x: fromX, y: fromY, time: event.timeStamp };
  let speed = { x: 0, y: 0 };
  follow(pointerId, element, {
    onMove: (at) => {
      if (!isOn) {
        const [dx, dy] = [at.clientX - fromX, at.clientY - fromY];
        const far = Math.hypot(dx, dy);
        if (far <= SLOP) return;
        isOn = true;
        [fromX, fromY] = [fromX + (dx / far) * SLOP, fromY + (dy / far) * SLOP];
        onStart?.();
      }
      if (!element.hasPointerCapture(pointerId)) element.setPointerCapture(pointerId);
      const passed = Math.max(1, at.timeStamp - last.time) / 1000;
      speed = { x: (at.clientX - last.x) / passed, y: (at.clientY - last.y) / passed };
      last = { x: at.clientX, y: at.clientY, time: at.timeStamp };
      onMove(at.clientX - fromX, at.clientY - fromY);
    },
    // A finger that has rested lets go of nothing that flies on.
    onEnd: (at, isCancelled) => isOn && onEnd(isCancelled || at.timeStamp - last.time > RESTS_MS ? { x: 0, y: 0 } : speed, isCancelled),
  });
}
