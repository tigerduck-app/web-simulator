import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { prefersReducedMotion } from './springs';

/**
 * Folds `by` points at the end of `part` away, or out, in SwiftUI's easeInOut(duration: 0.25): all that is
 * below moves with its edge, and the cards around it are cut there. `done` hears it before the parts are free.
 */
function fold(part: HTMLElement, by: number, opens: boolean, done: () => void) {
  const [from, to] = opens ? [by, 0] : [0, by];
  const timing: KeyframeAnimationOptions = { duration: 250, easing: 'ease-in-out', fill: 'forwards' };
  const cut = (at: HTMLElement, hidden: number) => `inset(-12px -12px ${hidden}px${at.matches('.card') ? ' round 18px' : ''})`;
  const moves: Animation[] = [];
  for (let at = part; !at.matches('.page-content') && at.parentElement; at = at.parentElement) {
    moves.push(at.animate([{ clipPath: cut(at, from) }, { clipPath: cut(at, to) }], timing));
    for (let next = at.nextElementSibling; next; next = next.nextElementSibling) {
      moves.push(next.animate([{ transform: `translateY(${-from}px)` }, { transform: `translateY(${-to}px)` }], timing));
    }
  }
  void Promise.allSettled(moves.map((move) => move.finished)).then(() => {
    done();
    for (const move of moves) move.cancel();
  });
}

/** Whether what `part` can unfold shows, and what turns that around, which says whether it does: it waits for the last turn to end. */
export function useFold(part: RefObject<HTMLElement | null>): [boolean, () => boolean] {
  const [open, setOpen] = useState(false);
  const closed = useRef(0);
  const moving = useRef(false);
  useLayoutEffect(() => {
    if (!open || prefersReducedMotion()) return;
    moving.current = true;
    fold(part.current!, part.current!.offsetHeight - closed.current, true, () => (moving.current = false));
  }, [open, part]);
  const turn = () => {
    if (moving.current) return false;
    if (!open) closed.current = part.current!.offsetHeight;
    if (!open || prefersReducedMotion()) {
      setOpen(!open);
      return true;
    }
    moving.current = true;
    fold(part.current!, part.current!.offsetHeight - closed.current, false, () => {
      moving.current = false;
      flushSync(() => setOpen(false));
    });
    return true;
  };
  return [open, turn];
}
