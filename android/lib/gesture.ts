import { useRef, type PointerEvent, type RefObject } from 'react';

/** How far a finger goes before Android takes it for a drag, and how long it rests before that counts as a long press. */
const SLOP = 8;
const HOLD_MS = 400;

export interface Drag {
  /** Follows the finger across, without the first points it took to be known for a drag. */
  onMove: (dx: number) => void;
  onStart?: () => void;
  onEnd: () => void;
}

/**
 * A finger on an element that may drag it across, hold it or tap it: one of the three. The browser keeps what goes up and down,
 * through `touch-action: pan-y` of the element's own style, and then ends the finger with a `pointercancel`.
 */
export function useFinger({ drag, onHold }: { drag?: Drag; onHold?: () => void }) {
  const finger = useRef<{ id: number; x: number; y: number; isDrag: boolean; timer: number }>(undefined);
  /** Whether the click that follows the finger belongs to a drag or a long press. */
  const spent = useRef(false);
  const end = () => {
    const last = finger.current;
    finger.current = undefined;
    if (!last) return;
    clearTimeout(last.timer);
    if (last.isDrag) drag?.onEnd();
  };
  return {
    spent: spent as RefObject<boolean>,
    handlers: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (!event.isPrimary || event.button) return;
        const { pointerId: id, clientX: x, clientY: y } = event;
        spent.current = false;
        const timer = onHold ? window.setTimeout(() => {
          if (!finger.current || finger.current.isDrag) return;
          spent.current = true;
          finger.current = undefined;
          onHold();
        }, HOLD_MS) : 0;
        finger.current = { id, x, y, isDrag: false, timer };
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const at = finger.current;
        if (!at || at.id !== event.pointerId) return;
        const far = event.clientX - at.x;
        if (!at.isDrag) {
          if (Math.max(Math.abs(far), Math.abs(event.clientY - at.y)) <= SLOP) return;
          clearTimeout(at.timer);
          if (!drag || Math.abs(far) <= SLOP) return;
          at.isDrag = true;
          at.x += Math.sign(far) * SLOP;
          spent.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.onStart?.();
        }
        drag!.onMove(event.clientX - at.x);
        at.x = event.clientX;
      },
      onPointerUp: end,
      onPointerCancel: end,
    },
  };
}
