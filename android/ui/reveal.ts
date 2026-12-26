import { useEffect, useState, type RefObject } from 'react';
import { track } from '../lib/gesture';

/** So far a page is pulled down at its top before what waits over it comes. */
const PULL = 32;

/** Opens what waits over the top of a page once that is pulled down there, and shuts it once the page scrolls on, but not while it `isPinned` (SearchRevealState). */
export function useReveal(page: RefObject<HTMLElement | null>, isPinned: boolean): boolean {
  const [isOpen, setOpen] = useState(false);
  useEffect(() => {
    const room = page.current!;
    const over = new AbortController();
    const pull = (dy: number) => {
      if (dy > PULL && room.scrollTop <= 0) setOpen(true);
      else if (dy < -PULL) setOpen(false);
    };
    let from = 0;
    room.addEventListener('wheel', ({ deltaY }) => pull(-deltaY * PULL), { passive: true, signal: over.signal });
    // A browser takes a real finger that scrolls away from the pointer events, but not from these.
    room.addEventListener('touchstart', ({ touches }) => void (from = touches[0].clientY), { passive: true, signal: over.signal });
    room.addEventListener('touchmove', ({ touches }) => pull(touches[0].clientY - from), { passive: true, signal: over.signal });
    room.addEventListener('pointerdown', (event) => event.isPrimary && !event.button && track({ pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, timeStamp: event.timeStamp, currentTarget: room } as never, { onMove: (_, dy) => pull(dy), onEnd: () => {} }), { signal: over.signal });
    return () => over.abort();
  }, []);
  return isOpen || isPinned;
}
