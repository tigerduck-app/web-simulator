import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useMotionValue } from 'motion/react';
import { usePan } from '../lib/gesture';
import { animateTo, decay, prefersReducedMotion, rubberBand, spring } from '../lib/springs';
import { Motion } from './Motion';
import './sidescroll.css';

const WIDTH = 402;
const MARGIN = 16;

/**
 * A row that scrolls sideways as iOS's, for a mouse too. It starts with its child number `at` in place and
 * moves to it when that changes; at its left end a finger going right is left to the page's way back.
 */
export function SideScroll({ at = 0, starts = 'center', follows = 'center', className, children }: {
  at?: number;
  starts?: 'leading' | 'center';
  follows?: 'nearest' | 'center';
  className?: string;
  children: ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const offset = useMotionValue(0);
  const over = useMotionValue(0);
  const from = useRef(0);
  const most = () => row.current!.scrollWidth - row.current!.clientWidth;
  const place = (to: number) => {
    const max = most();
    row.current!.scrollLeft = Math.min(max, Math.max(0, to));
    over.set(to < 0 ? rubberBand(-to, WIDTH) : to > max ? -rubberBand(to - max, WIDTH) : 0);
  };
  useEffect(() => offset.on('change', place), [offset]);

  const first = useRef(true);
  useLayoutEffect(() => {
    const child = row.current!.firstElementChild!.children[at] as HTMLElement;
    const [left, right] = [child.offsetLeft, child.offsetLeft + child.offsetWidth];
    const now = row.current!.scrollLeft;
    const way = first.current ? starts : follows;
    const to = way === 'leading' ? left - MARGIN : way === 'center' ? (left + right - WIDTH) / 2 : Math.max(right + MARGIN - WIDTH, Math.min(left - MARGIN, now));
    const within = Math.min(most(), Math.max(0, to));
    if (first.current) row.current!.scrollLeft = within;
    else if (within !== now) {
      offset.jump(now);
      void animateTo(offset, within, spring('smooth'));
    }
    first.current = false;
  }, [at]);

  usePan(row, {
    axis: 'x',
    canStart: (info) => most() > 0 && !(row.current!.scrollLeft <= 0 && info.dx > 0),
    onStart: () => {
      offset.stop();
      from.current = row.current!.scrollLeft;
    },
    onMove: (info) => place(from.current - info.dx),
    onEnd: (info) => {
      const now = row.current!.scrollLeft;
      if (over.get()) return void animateTo(over, 0, spring('rubber'));
      if (prefersReducedMotion() || Math.abs(info.vx) < 60) return;
      offset.jump(now);
      decay(offset, { velocity: -info.vx, power: 0.5, timeConstant: 500, min: 0, max: most(), bounceStiffness: 320, bounceDamping: 36, restDelta: 0.5 });
    },
  });

  return (
    <div ref={row} className="side-scroll">
      <Motion className={className ? `side-scroll-row ${className}` : 'side-scroll-row'} live={{ x: over }}>{children}</Motion>
    </div>
  );
}
