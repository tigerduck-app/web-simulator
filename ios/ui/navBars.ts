import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import type { MotionValue } from 'motion/react';
import { prefersReducedMotion } from '../lib/springs';

/**
 * What a page has in the bar as it goes and as the next one's comes, read frame by frame from a recording of the
 * app's More page: seconds, opacity and blur in points.
 */
const GOES = [[0, 1, 0], [0.04, 1, 0], [0.075, 0.75, 3], [0.125, 0.6, 3.5], [0.135, 0, 5], [0.245, 0, 5]];
const COMES = [[0, 0, 5], [0.125, 0, 5], [0.135, 0.6, 5], [0.16, 0.75, 3.5], [0.205, 0.85, 2.5], [0.215, 0.95, 0.8], [0.245, 1, 0]];

const play = (bar: Element | null | undefined, looks: number[][]) => bar?.animate(
  looks.map(([time, opacity, blur]) => ({ offset: time / 0.245, opacity, filter: `blur(${blur}px)` })),
  { duration: 245, fill: looks === GOES ? 'both' : 'backwards' }
);

/**
 * UIKit's bar stays where it is, over both pages, while they slide. So the top page's holds against its page's way,
 * and a copy stands for the bar of the page below, which the top page would cover.
 */
export function useNavBars(frame: RefObject<HTMLDivElement | null>, progress: MotionValue<number>) {
  const copies = useRef<HTMLDivElement>(null);
  const bar = useCallback((which: 'top' | 'below') => frame.current!.querySelector<HTMLElement>(`:scope > .nav-page-${which} .page-bar`), [frame]);

  /** Since when a new page's bar is awaited: the page's code may still be on its way. */
  const awaited = useRef<number | null>(null);
  const hold = useCallback(() => {
    const away = Math.min(1, Math.max(0, progress.get()));
    frame.current!.toggleAttribute('data-moving', away > 0);
    const top = bar('top');
    if (!top) return;
    top.style.transform = away ? `translateX(${-away * frame.current!.offsetWidth}px)` : '';
    if (awaited.current === null) return;
    play(top, COMES)!.currentTime = performance.now() - awaited.current;
    awaited.current = null;
  }, [bar, frame, progress]);
  useLayoutEffect(() => progress.on('change', hold), [hold, progress]);

  /** `way`: whether a page comes over the one below, or goes. */
  const fade = useCallback((way: 'push' | 'pop') => {
    const still = prefersReducedMotion();
    awaited.current = way === 'push' && !still ? performance.now() : null;
    hold();
    // It goes from now on, before its first step: what waits to open over it asks.
    if (way === 'pop') frame.current!.toggleAttribute('data-moving', true);
    if (still) return;
    const below = bar('below');
    // One whose code is on its way has no page yet.
    const page = below?.closest('.page')?.cloneNode() as HTMLElement | undefined;
    if (below && page) {
      page.append(below.cloneNode(true));
      copies.current!.replaceChildren(page);
      // The dot of a load would begin anew in the copy.
      const [own, copied] = [below, page].map((bar) => bar.querySelector('.refresh-done')?.getAnimations()[0]);
      if (copied) copied.currentTime = own ? own.currentTime : copied.effect!.getComputedTiming().endTime!;
      const run = play(page.firstElementChild, way === 'push' ? GOES : COMES)!;
      if (way === 'push') run.onfinish = () => page.remove();
    }
    if (way === 'pop') play(bar('top'), GOES);
  }, [bar, frame, hold]);
  /** Once the page below is the top one, its own bar shows. */
  const clear = useCallback(() => copies.current!.replaceChildren(), []);
  return { copies, fade, clear };
}
