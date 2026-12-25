import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { useMotionValue, useTransform } from 'motion/react';
import { UIKIT_SLOP, past, usePan } from '../../lib/gesture';
import { useLatest } from '../../lib/latest';
import { animateTo, spring } from '../../lib/springs';
import { Motion } from '../../ui/Motion';

const WIDTH = 402;

export interface PagerHandle {
  /** Goes to the page after or before the one it rests on, or is on its way to. */
  step: (by: 1 | -1) => void;
  /** A page next to the resting one slides in, and any other is there at once. */
  go: (page: number) => void;
}

/** The app's Pager: pages side by side that a finger turns one at a time, without an end. */
export function MonthPager({ ref, start, height, onPage, onVisible, children }: {
  ref: Ref<PagerHandle>;
  start: number;
  height: number;
  /** The page under the middle of the screen changed. */
  onPage: (page: number) => void;
  /** The pages on screen changed. */
  onVisible: (first: number, last: number) => void;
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

  useEffect(() => offset.on('change', (at) => {
    const now = { page: start + Math.round(at / WIDTH), first: start + Math.floor((at + 0.5) / WIDTH), last: start + Math.ceil((at - 0.5) / WIDTH) };
    const last = seen.current;
    seen.current = now;
    if (now.page !== last.page) {
      setPage(now.page);
      report.current.onPage(now.page);
    }
    if (now.first !== last.first || now.last !== last.last) report.current.onVisible(now.first, now.last);
  }), [offset, start]);

  const turn = (target: number, velocity = 0) => {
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
      from.current = offset.get();
    },
    onMove: (info) => offset.set(from.current - past(info.dx)),
    onEnd: (info, cancelled) => {
      const at = offset.get() / WIDTH;
      const rest = Math.round(from.current / WIDTH);
      const thrown = Math.round(at - (cancelled ? 0 : (info.vx * 0.2) / WIDTH));
      turn(start + Math.min(rest + 1, Math.max(rest - 1, thrown)), -info.vx);
    },
  });

  const pages = useMemo(() => [...new Set([page - 1, page, page + 1, settled.current])], [page]);
  return (
    <div ref={frame} className="month-pager" style={{ height }}>
      <Motion className="month-strip" live={{ x }}>
        {pages.map((at) => (
          <div key={at} className="month-page" style={{ left: (at - start) * WIDTH }} aria-hidden={at !== page}>{children(at)}</div>
        ))}
      </Motion>
    </div>
  );
}
