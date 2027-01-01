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
 * `of` tells which child that is where they can be put into another order, which scrolls nothing.
 */
export function SideScroll({ at = 0, of = at, starts = 'center', follows = 'center', children }: {
  at?: number;
  of?: number | string;
  starts?: 'nearest' | 'center';
  follows?: 'nearest' | 'center';
  children: ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const offset = useMotionValue(0);
  const over = useMotionValue(0);
  const from = useRef(0);
  const most = () => row.current!.scrollWidth - row.current!.clientWidth;
  // A page scrolls by whole points only: the row itself is moved by the rest.
  const scrolled = () => row.current!.scrollLeft - (Math.abs(over.get()) < 1 ? over.get() : 0);
  const place = (to: number) => {
    const max = most();
    const whole = Math.floor(Math.min(max, Math.max(0, to)));
    row.current!.scrollLeft = whole;
    over.set(to < 0 ? rubberBand(-to, WIDTH) : to > max ? -rubberBand(to - max, WIDTH) : whole - to);
  };
  useEffect(() => offset.on('change', place), [offset]);

  const first = useRef(true);
  useLayoutEffect(() => {
    const child = row.current!.firstElementChild!.children[at] as HTMLElement;
    const [box, frame] = [child.getBoundingClientRect(), row.current!.getBoundingClientRect()];
    const now = scrolled();
    // The row may still be on its way back from beyond its end.
    const [left, right] = [box.left, box.right].map((side) => ((side - frame.left) * WIDTH) / frame.width + row.current!.scrollLeft - over.get());
    const way = first.current ? starts : follows;
    const to = way === 'center' ? (left + right - WIDTH) / 2 : Math.max(right + MARGIN - WIDTH, Math.min(left - MARGIN, now));
    const within = Math.min(most(), Math.max(0, to));
    if (first.current) place(within);
    else if (Math.abs(within - now) > 0.1) {
      offset.jump(now);
      void animateTo(offset, within, spring('smooth'));
    }
    first.current = false;
  }, [of]);

  usePan(row, {
    axis: 'x',
    canStart: (info) => most() > 0 && !(row.current!.scrollLeft <= 0 && info.dx > 0),
    onStart: () => {
      offset.stop();
      from.current = scrolled();
    },
    onMove: (info) => place(from.current - info.dx),
    onEnd: (info) => {
      const now = scrolled();
      if (now <= 0 || now >= most()) return void animateTo(over, 0, spring('rubber'));
      if (prefersReducedMotion() || Math.abs(info.vx) < 60) return;
      offset.jump(now);
      decay(offset, { velocity: -info.vx, min: 0, max: most() });
    },
  });

  return (
    <div ref={row} className="side-scroll">
      <Motion className="side-scroll-row" live={{ x: over }}>{children}</Motion>
    </div>
  );
}
