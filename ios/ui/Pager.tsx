import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { useMotionValue, useTransform } from 'motion/react';
import { UIKIT_SLOP, past, usePan } from '../lib/gesture';
import { useLatest } from '../lib/latest';
import { animateTo, rubberBand, spring, unband } from '../lib/springs';
import { Motion } from './Motion';
import './pager.css';

const WIDTH = 402;

export interface PagerHandle {
  /** Goes to the page after or before the one it rests on, or is on its way to. */
  step: (by: 1 | -1) => void;
  /** A page next to the resting one slides in, and any other is there at once. */
  go: (page: number) => void;
}

/** The app's Pager: pages side by side that a finger turns one at a time. They have no end without a `count`, which counts them from 0. */
export function Pager({ ref, start, count, height, onPage, onVisible, children }: {
  ref: Ref<PagerHandle>;
  start: number;
  count?: number;
  height?: number;
  /** The page under the middle of the screen changed. */
  onPage: (page: number) => void;
  /** The pages on screen changed. */
  onVisible?: (first: number, last: number) => void;
  children: (page: number) => ReactNode;
}) {
  const offset = useMotionValue(0);
  const x = useTransform(offset, (at) => -at);
  const frame = useRef<HTMLDivElement>(null);
  const settled = useRef(start);
  const from = useRef(0);
  const [page, setPage] = useState(start);
  const seen = useRef({ page: start, first: start, last: start });
  const report = useLatest({ onPage, onVisible });
  const [first, last] = count === undefined ? [-Infinity, Infinity] : [0, count - 1];
  /** An offset, or the end that it lies past. */
  const within = (at: number) => Math.min((last - start) * WIDTH, Math.max((first - start) * WIDTH, at));

  useEffect(() => offset.on('change', (at) => {
    // Thrown past an end, it may swing beyond the middle of a page that is not there.
    const now = { page: start + Math.round(within(at) / WIDTH), first: start + Math.floor((at + 0.5) / WIDTH), last: start + Math.ceil((at - 0.5) / WIDTH) };
    const last = seen.current;
    seen.current = now;
    if (now.page !== last.page) {
      setPage(now.page);
      report.current.onPage(now.page);
    }
    if (now.first !== last.first || now.last !== last.last) report.current.onVisible?.(now.first, now.last);
  }), [offset, start]);

  const turn = (to: number, velocity = 0) => {
    const target = Math.min(last, Math.max(first, to));
    settled.current = target;
    void animateTo(offset, (target - start) * WIDTH, { ...spring('pageTurn'), velocity });
  };
  useImperativeHandle(ref, () => ({
    step: (by) => turn(settled.current + by),
    go: (target) => {
      if (Math.abs(target - settled.current) === 1) return turn(target);
      settled.current = target;
      offset.stop();
      offset.set((target - start) * WIDTH);
    },
  }));

  usePan(frame, {
    axis: 'x',
    slop: UIKIT_SLOP,
    onStart: () => {
      offset.stop();
      const end = within(offset.get());
      from.current = end + unband(offset.get() - end, WIDTH);
    },
    onMove: (info) => {
      const at = from.current - past(info.dx);
      offset.set(within(at) + rubberBand(at - within(at), WIDTH));
    },
    onEnd: (info, cancelled) => {
      const at = offset.get() / WIDTH;
      const rest = Math.round(within(from.current) / WIDTH);
      const thrown = Math.round(at - (cancelled ? 0 : (info.vx * 0.2) / WIDTH));
      turn(start + Math.min(rest + 1, Math.max(rest - 1, thrown)), -info.vx);
    },
  });

  const pages = useMemo(() => [...new Set([page - 1, page, page + 1, settled.current])].filter((at) => at >= first && at <= last), [page, first, last]);
  return (
    <div ref={frame} className="pager" style={{ height }}>
      <Motion className="pager-strip" live={{ x }}>
        {pages.map((at) => (
          <div key={at} className="pager-page" style={{ left: (at - start) * WIDTH }} inert={at !== page}>{children(at)}</div>
        ))}
      </Motion>
    </div>
  );
}
