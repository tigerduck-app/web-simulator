import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { prefersReducedMotion } from './springs';

/** `part` and what it lies in, up to the page's content. */
function* around(part: HTMLElement) {
  for (let at = part; !at.matches('.page-content') && at.parentElement; at = at.parentElement) yield at;
}

/** All that is below `part` on its page goes from `from` points under its place to `to`. */
export const moveBelow = (part: HTMLElement, from: number, to: number, timing: KeyframeAnimationOptions): Animation[] =>
  [...around(part)].flatMap((at) => {
    const moves: Animation[] = [];
    // What is on its way already goes by both.
    for (let next = at.nextElementSibling; next; next = next.nextElementSibling) moves.push(next.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }], { ...timing, composite: next.getAnimations().length ? 'add' : 'replace' }));
    return moves;
  });

/**
 * Folds `by` points at the end of `part` away, or out, in SwiftUI's easeInOut(duration: 0.25) or with a motion of its own: all that is
 * below moves with its edge, and the cards around it are cut there. `done` hears it before the parts are free. What it returns ends it at once.
 */
export function fold(part: HTMLElement, by: number, opens: boolean, done: () => void, motion: KeyframeAnimationOptions = { duration: 250, easing: 'ease-in-out' }): () => void {
  const [from, to] = opens ? [by, 0] : [0, by];
  const timing: KeyframeAnimationOptions = { ...motion, fill: 'forwards' };
  const cut = (at: HTMLElement, hidden: number) =>
    at.matches('.list-card') ? `inset(0 0 ${hidden}px round 0 0 26px 26px)` : `inset(-12px -12px ${hidden}px${at.matches('.card') ? ' round 18px' : ''})`;
  const moves = [...around(part)].map((at) => at.animate([{ clipPath: cut(at, from) }, { clipPath: cut(at, to) }], timing)).concat(moveBelow(part, -from, -to, timing));
  const end = () => {
    if (!moves.length) return;
    done();
    for (const move of moves.splice(0)) move.cancel();
  };
  void Promise.allSettled(moves.map((move) => move.finished)).then(end);
  return end;
}

/** Whether what `part` can unfold shows, and what turns that around, once the last turn has ended. */
export function useFold(part: RefObject<HTMLElement | null>): [boolean, () => void] {
  const [open, setOpen] = useState(false);
  const closed = useRef(0);
  const moving = useRef(false);
  useLayoutEffect(() => {
    if (!open || prefersReducedMotion()) return;
    moving.current = true;
    fold(part.current!, part.current!.offsetHeight - closed.current, true, () => (moving.current = false));
  }, [open, part]);
  const turn = () => {
    if (moving.current) return;
    if (!open) closed.current = part.current!.offsetHeight;
    if (!open || prefersReducedMotion()) {
      setOpen(!open);
      return;
    }
    moving.current = true;
    fold(part.current!, part.current!.offsetHeight - closed.current, false, () => {
      moving.current = false;
      flushSync(() => setOpen(false));
    });
  };
  return [open, turn];
}
