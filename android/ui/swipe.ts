import { useEffect, useRef } from 'react';
import type { Drag } from '../lib/gesture';
import { run, SPRINGS } from '../lib/motion';

/** So far a row goes for its action, and it goes slower than the finger (SwipeableRow). */
const SWIPE_FROM = 100;
const FOLLOWS = 0.6;

/**
 * Has a row follow a finger across, off its place by `--swiped`, with how near it is to its action as `--share`. Let go far enough it
 * flies off and does what lies on that side; else it goes back.
 */
export function useSwipe({ onLeft, onRight }: { onLeft?: () => void; onRight?: () => void }) {
  const row = useRef<HTMLDivElement>(null);
  const offset = useRef(0);
  const stop = useRef(() => {});
  // A row that is gone before it has flown off does nothing, as in the app.
  useEffect(() => () => stop.current(), []);
  const move = (to: number) => {
    offset.current = to;
    row.current?.style.setProperty('--swiped', `${Math.round(to * 3) / 3}px`);
    row.current?.style.setProperty('--share', String(Math.min(1, Math.abs(to) / SWIPE_FROM)));
    row.current?.toggleAttribute('data-right', to > 0);
  };
  const drag: Drag = {
    onStart: () => stop.current(),
    onMove: (dx) => move(Math.max(onLeft ? -Infinity : 0, Math.min(onRight ? Infinity : 0, offset.current + dx * FOLLOWS))),
    onEnd: (isCancelled) => {
      const act = offset.current > 0 ? onRight : onLeft;
      if (isCancelled || !act || Math.abs(offset.current) < SWIPE_FROM) stop.current = run(offset.current, 0, move, { spring: SPRINGS.plain });
      // It flies 2000 points off in the app, too: the screen's edge takes it within the first of them.
      else stop.current = run(offset.current, Math.sign(offset.current) * 2000, move, { ms: 200, onEnd: () => { act(); move(0); } });
    },
  };
  return { row, drag };
}
