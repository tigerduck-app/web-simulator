import { createContext, createElement, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useMotionValue, useMotionValueEvent, useTransform } from 'motion/react';
import { usePan, useSwallowNextClick } from '../lib/gesture';
import { animateTo, spring } from '../lib/springs';
import { Icon, type Symbol } from './Icon';
import { Motion } from './Motion';
import './swiperow.css';

export interface SwipeAction {
  label: string;
  icon: Symbol;
  color: string;
  onSelect: () => void;
}

/** The one open row of the screen: opening another, or touching elsewhere, closes it. */
const OpenRow = createContext<{ close: (() => void) | null }>({ close: null });
export function SwipeScope({ children }: { children: ReactNode }) {
  const [row] = useState<{ close: (() => void) | null }>(() => ({ close: null }));
  return createElement(OpenRow.Provider, { value: row }, children);
}

const BUTTON = 50;
const GAP = 10;
/** A `List`'s own. */
const LIST_BUTTON = 60;

/** A list row with swipe actions. The first action of a side also answers a full swipe. */
export function SwipeRow({ leading = [], trailing = [], fullSwipe = true, inList, className, children }: {
  leading?: SwipeAction[];
  trailing?: SwipeAction[];
  fullSwipe?: boolean;
  /** A row of a `List`, which greys, rounds its end and has wider buttons. */
  inList?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const x = useMotionValue(0);
  const row = useRef<HTMLDivElement>(null);
  const widthOf = (actions: SwipeAction[]) => (actions.length ? actions.length * ((inList ? LIST_BUTTON : BUTTON) + GAP) + GAP : 0);
  const from = useRef(0);
  const open = useContext(OpenRow);
  const swallow = useSwallowNextClick();
  const right = useTransform(x, (v) => Math.max(0, v));
  const left = useTransform(x, (v) => Math.max(0, -v));

  const close = useRef(() => {
    void animateTo(x, 0, spring('swipe'));
  }).current;
  useMotionValueEvent(x, 'change', (at) => row.current?.toggleAttribute('data-swiped', at !== 0));

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (open.close !== close || row.current?.contains(event.target as Node)) return;
      open.close = null;
      close();
      swallow(event);
    };
    addEventListener('pointerdown', outside, true);
    return () => removeEventListener('pointerdown', outside, true);
  }, [close, open, swallow]);

  const run = (action: SwipeAction) => {
    open.close = null;
    close();
    action.onSelect();
  };

  usePan(row, {
    axis: 'x',
    canStart: (info) => (info.dx > 0 ? leading.length > 0 || x.get() < 0 : trailing.length > 0 || x.get() > 0),
    onStart: () => {
      if (open.close && open.close !== close) open.close();
      x.stop();
      from.current = x.get();
    },
    onMove: (info) => {
      const to = from.current + info.dx;
      const limit = to > 0 ? widthOf(leading) : widthOf(trailing);
      if (!limit) return x.set(0);
      const over = Math.abs(to) - limit;
      x.set(over > 0 && !fullSwipe ? Math.sign(to) * (limit + over * 0.2) : to);
    },
    onEnd: (info, cancelled) => {
      const side = x.get() > 0 ? leading : trailing;
      const width = widthOf(side);
      const toward = Math.sign(x.get()) * info.vx;
      if (!cancelled && fullSwipe && side.length && Math.abs(x.get()) > row.current!.offsetWidth * 0.55) return run(side[0]);
      const opens = !cancelled && side.length > 0 && (Math.abs(x.get()) > width / 2 || toward > 300) && toward > -300;
      open.close = opens ? close : null;
      void animateTo(x, opens ? Math.sign(x.get()) * width : 0, { ...spring('swipe'), velocity: info.vx });
    },
  });

  const side = (actions: SwipeAction[], edge: 'leading' | 'trailing') =>
    actions.length ? (
      <Motion className={`swipe-side swipe-${edge}`} live={{ width: edge === 'leading' ? right : left }}>
        {actions.map((action) => (
          <button key={action.label} type="button" className="swipe-action" style={{ background: action.color }} aria-label={action.label} onClick={() => run(action)}>
            <Icon name={action.icon} size={20} />
          </button>
        ))}
      </Motion>
    ) : null;

  return (
    <div ref={row} className={['swipe-row', inList && 'swipe-listed', className].filter(Boolean).join(' ')}>
      {side(leading, 'leading')}
      {side(trailing, 'trailing')}
      <Motion className="swipe-content" live={{ x }}>{children}</Motion>
    </div>
  );
}
