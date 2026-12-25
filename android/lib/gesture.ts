import { useEffect, useRef, type MouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

/** How far a finger goes before Android takes it for a drag, and how long it rests before that counts as a long press. */
const SLOP = 8;
const HOLD_MS = 400;
const RESTS_MS = 60;

export interface Drag {
  /** Follows the finger across, without the first points it took to be known for a drag. */
  onMove: (dx: number) => void;
  onStart?: () => void;
  /** `isCancelled`: the browser took the finger away, which decides nothing. */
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
    const over = new AbortController();
    const end = (isCancelled = false) => {
      if (over.signal.aborted) return;
      over.abort();
      clearTimeout(timer);
      if (isDrag) latest.current.drag?.onEnd(isCancelled);
    };
    const timer = window.setTimeout(() => {
      if (!latest.current.onHold) return;
      end();
      spent.current = true;
      latest.current.onHold(event);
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
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, (at) => at.pointerId === pointerId && end(type === 'pointercancel'), { signal });
    // Out of the phone, a mouse's button may be let go unseen, and nothing would tell the timer.
    document.documentElement.addEventListener('pointerleave', () => clearTimeout(timer), { signal });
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
  const over = new AbortController();
  const move = (at: PointerEvent) => {
    if (at.pointerId !== pointerId) return;
    if (!at.buttons) return end(at);
    if (!isOn) {
      const [dx, dy] = [at.clientX - fromX, at.clientY - fromY];
      const far = Math.hypot(dx, dy);
      if (far <= SLOP) return;
      isOn = true;
      [fromX, fromY] = [fromX + (dx / far) * SLOP, fromY + (dy / far) * SLOP];
      onStart?.();
    }
    if (element.isConnected && !element.hasPointerCapture(pointerId)) element.setPointerCapture(pointerId);
    const passed = Math.max(1, at.timeStamp - last.time) / 1000;
    speed = { x: (at.clientX - last.x) / passed, y: (at.clientY - last.y) / passed };
    last = { x: at.clientX, y: at.clientY, time: at.timeStamp };
    onMove(at.clientX - fromX, at.clientY - fromY);
  };
  const end = (at: PointerEvent) => {
    if (at.pointerId !== pointerId) return;
    over.abort();
    // A finger that has rested lets go of nothing that flies on.
    if (isOn) onEnd(at.timeStamp - last.time > RESTS_MS ? { x: 0, y: 0 } : speed, at.type === 'pointercancel');
  };
  addEventListener('pointermove', move, { signal: over.signal });
  for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, end, { signal: over.signal });
}
