import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useTakePointers } from './gesture';
import { useLatest } from './latest';
import { prefersReducedMotion } from './springs';

const MOVE_MS = 300;
const HOLD_MS = 300;
const SLOP = 10;

/**
 * Drags the rows of a list into another order. Give the list `list`, each row `row(id)` and what
 * takes the drag `handle(id)`. `onMove` hears each place the finger reaches, by the row to stand
 * before; it changes the order at once, and the other rows glide to their new places.
 * `held`: the row lifts only after a moment's hold, as a SwiftUI list without edit mode does.
 */
export function useReorder(onMove: (id: string, y: number, rows: { id: string; middle: number }[]) => void, held = false) {
  const list = useRef<HTMLDivElement>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const finger = useRef({ y: 0, from: 0, top: 0 });
  const tops = useRef(new Map<string, number>());
  const take = useTakePointers();
  const move = useLatest(onMove);
  /** Lets go of the finger that is down. */
  const drop = useRef(() => {});
  useEffect(() => () => drop.current(), []);

  const rows = () => [...(list.current?.querySelectorAll<HTMLElement>('[data-reorder]') ?? [])];
  const follow = useCallback(() => {
    const row = rows().find((one) => one.dataset.reorder === dragged);
    if (row) row.style.translate = `0 ${finger.current.top + finger.current.y - finger.current.from - row.offsetTop}px`;
  }, [dragged]);

  // Every row that another order puts elsewhere glides there from where it was.
  useLayoutEffect(() => {
    for (const row of rows()) {
      const id = row.dataset.reorder!;
      const was = tops.current.get(id);
      const now = row.getBoundingClientRect().top;
      tops.current.set(id, now);
      if (dragged === null || id === dragged || was === undefined || Math.abs(was - now) < 1 || prefersReducedMotion()) continue;
      row.animate([{ transform: `translateY(${was - now}px)` }, { transform: 'none' }], { duration: MOVE_MS, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' });
    }
    if (dragged !== null) follow();
  });

  // A finger with a row neither scrolls the page nor moves the sheet. A browser asks only listeners
  // that were there when the finger came down.
  const holds = useRef(false);
  useEffect(() => {
    const node = list.current;
    if (!node) return;
    const keep = (event: TouchEvent) => {
      if (!holds.current) return;
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
    };
    node.addEventListener('touchmove', keep, { passive: false });
    return () => node.removeEventListener('touchmove', keep);
  });

  const start = (id: string, event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    const { pointerId, clientX, clientY } = event;
    let lifted = false;
    let last = clientY;
    const lift = () => {
      const row = rows().find((one) => one.dataset.reorder === id);
      if (!row) return stop();
      lifted = holds.current = true;
      take(pointerId);
      tops.current = new Map(rows().map((one) => [one.dataset.reorder!, one.getBoundingClientRect().top]));
      finger.current = { y: last, from: clientY, top: row.offsetTop };
      setDragged(id);
    };
    const timer = held ? window.setTimeout(lift, HOLD_MS) : 0;
    const stop = () => {
      clearTimeout(timer);
      removeEventListener('pointermove', moved);
      removeEventListener('pointerup', ended);
      removeEventListener('pointercancel', ended);
    };
    const moved = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      last = e.clientY;
      if (!lifted) return void (held && Math.hypot(e.clientX - clientX, e.clientY - clientY) > SLOP && stop());
      finger.current.y = e.clientY;
      const others = rows().filter((one) => one.dataset.reorder !== id).map((one) => {
        const box = one.getBoundingClientRect();
        return { id: one.dataset.reorder!, middle: box.top + box.height / 2 };
      });
      const row = rows().find((one) => one.dataset.reorder === id);
      if (row) row.style.translate = `0 ${finger.current.top + finger.current.y - finger.current.from - row.offsetTop}px`;
      move.current(id, e.clientY, others);
    };
    const ended = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      stop();
      if (!lifted) return;
      holds.current = false;
      const row = rows().find((one) => one.dataset.reorder === id);
      if (!row || prefersReducedMotion()) {
        if (row) row.style.translate = '';
        return setDragged(null);
      }
      const from = row.style.translate;
      row.style.translate = '';
      // It lies over the others until it has settled.
      const settles = row.animate([{ translate: from }, { translate: '0 0' }], { duration: MOVE_MS, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' });
      void settles.finished.catch(() => {}).then(() => setDragged((now) => (now === id && !holds.current ? null : now)));
    };
    drop.current = stop;
    addEventListener('pointermove', moved);
    addEventListener('pointerup', ended);
    addEventListener('pointercancel', ended);
    if (!held) lift();
  };

  return {
    list,
    row: (id: string) => ({ 'data-reorder': id, 'data-dragged': dragged === id ? '' : undefined }),
    handle: (id: string) => ({ onPointerDown: (event: ReactPointerEvent) => start(id, event) }),
  };
}
