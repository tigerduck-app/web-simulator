import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { track } from '../lib/gesture';

const HOLD_MS = 400;
const SLOP = 8;

/**
 * Has a row of a list go up and down with the finger on its handle, by how far it is off its place as `lifted`. Each time it is past half
 * of the next one, `onStep` puts it there and says how high that was, or 0 where it can not go. `onEnd` hears that the finger let go.
 */
export function useLift({ afterHold, onStart, onStep, onEnd }: { /** Only a finger that stays takes it up. */ afterHold?: boolean; onStart?: () => void; onStep: (step: 1 | -1, off: number) => number; onEnd?: (isCancelled: boolean) => void }) {
  const [lifted, setLifted] = useState<number>();
  const latest = useRef({ onStart, onStep, onEnd });
  latest.current = { onStart, onStep, onEnd };
  const timer = useRef(0);
  const watch = useRef<AbortController>(undefined);
  useEffect(() => () => {
    clearTimeout(timer.current);
    watch.current?.abort();
  }, []);
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button || !event.isPrimary) return;
    // What it lies on would scroll, or close, under the finger.
    event.stopPropagation();
    const { pointerId, clientX, clientY, timeStamp, currentTarget } = event;
    const take = (isHeld: boolean) => {
      let taken = 0;
      const start = () => {
        latest.current.onStart?.();
        setLifted(0);
      };
      if (isHeld) start();
      track({ pointerId, clientX, clientY, timeStamp, currentTarget }, {
        isHeld,
        onStart: start,
        onMove: (_, dy) => {
          // A fast finger passes more than one between two moves. Each has to be drawn before the next is asked about.
          for (let went = -1; went && dy !== taken; taken += went) {
            const way = dy > taken ? 1 : -1;
            flushSync(() => void (went = way * latest.current.onStep(way, Math.abs(dy - taken))));
          }
          setLifted(dy - taken);
        },
        onEnd: (_, isCancelled) => {
          setLifted(undefined);
          latest.current.onEnd?.(isCancelled);
        },
      });
    };
    if (!afterHold) return take(false);
    clearTimeout(timer.current);
    watch.current?.abort();
    const over = new AbortController();
    watch.current = over;
    const end = (at: globalThis.PointerEvent) => {
      if (at.type === 'pointermove' && Math.hypot(at.clientX - clientX, at.clientY - clientY) <= SLOP) return;
      clearTimeout(timer.current);
      over.abort();
    };
    for (const type of ['pointerup', 'pointercancel', 'pointermove'] as const) addEventListener(type, end, { signal: over.signal });
    timer.current = window.setTimeout(() => {
      over.abort();
      if (currentTarget.isConnected && !currentTarget.closest('[inert]')) take(true);
    }, HOLD_MS);
  };
  return { lifted, onPointerDown };
}
