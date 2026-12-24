import { createContext, createElement, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react';
import { UIKIT_SLOP, usePan, useSwallowNextClick } from '../lib/gesture';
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
/** The row follows a finger that has gone this far, and does not make up for it. */
const FOLLOWS = 30.3;
/** A button appears once this much of its place is free. */
const APPEARS = 39.5;
/** Once it has come so far, the row gains this much on the finger at once, in every recording. */
const AHEAD = 1;
const AHEAD_AT = 47;
/** So much of the row must be free for a full swipe. From there on the row falls more and more behind the finger. */
const FULL = 0.54;
const resists = (over: number) => 60 * (1 - 1 / ((over * 0.34) / 60 + 1));
/** A finger that leaves slower than this throws nothing: the row settles from rest. */
const THROWS = 300;

/** An action's button. It grows by itself in its place once the row has left that, however fast the finger goes. */
function ActionButton({ action, open, appears, onClick }: { action: SwipeAction; open: MotionValue<number>; appears: number; onClick: () => void }) {
  const size = useMotionValue(0);
  const opacity = useTransform(size, (now) => 1 - (1 - Math.min(1, Math.max(0, now * 2))) ** 2);
  useLayoutEffect(() => {
    let shown = false;
    const follow = (width: number) => {
      if (shown === width >= appears) return;
      shown = !shown;
      void animateTo(size, shown ? 1 : 0, spring(shown ? 'swipeButton' : 'swipe'));
    };
    follow(open.get());
    return open.on('change', follow);
  }, [appears, open, size]);
  return (
    <Motion className="swipe-action" live={{ scale: size, opacity }}>
      <button type="button" style={{ background: action.color }} aria-label={action.label} onClick={onClick}>
        <Icon name={action.icon} size={20} />
      </button>
    </Motion>
  );
}

/** A list row with swipe actions. The first action of a side also answers a full swipe. */
export function SwipeRow({ leading = [], trailing = [], fullSwipe = true, inList, item, className, children }: {
  leading?: SwipeAction[];
  trailing?: SwipeAction[];
  fullSwipe?: boolean;
  /** A row of a `List`, which greys, rounds its end and has wider buttons. */
  inList?: boolean;
  /** Its name for `useListMotion`. */
  item?: string;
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
    // One that leaves the list with this fades where it is.
    flushSync(action.onSelect);
    if (row.current) close();
  };

  usePan(row, {
    axis: 'x',
    slop: UIKIT_SLOP,
    canStart: (info) => (info.dx > 0 ? leading.length > 0 || x.get() < 0 : trailing.length > 0 || x.get() > 0),
    onStart: () => {
      if (open.close && open.close !== close) open.close();
      x.stop();
      from.current = x.get();
    },
    onMove: (info) => {
      const far = Math.abs(info.dx) - (from.current ? UIKIT_SLOP : FOLLOWS);
      const to = from.current + Math.sign(info.dx) * Math.max(0, far + (!from.current && far > AHEAD_AT ? AHEAD : 0));
      const limit = to > 0 ? widthOf(leading) : widthOf(trailing);
      if (!limit) return x.set(0);
      const free = fullSwipe ? row.current!.offsetWidth * FULL : limit;
      const over = Math.abs(to) - free;
      x.set(over > 0 ? Math.sign(to) * (free + (fullSwipe ? resists(over) : over * 0.2)) : to);
    },
    onEnd: (info, cancelled) => {
      const side = x.get() > 0 ? leading : trailing;
      const width = widthOf(side);
      const toward = Math.sign(x.get()) * info.vx;
      if (!cancelled && fullSwipe && side.length && Math.abs(x.get()) > row.current!.offsetWidth * FULL) return run(side[0]);
      const opens = !cancelled && side.length > 0 && (Math.abs(x.get()) > width / 2 || toward > THROWS) && toward > -THROWS;
      open.close = opens ? close : null;
      void animateTo(x, opens ? Math.sign(x.get()) * width : 0, { ...spring('swipe'), velocity: Math.abs(info.vx) > THROWS ? info.vx : 0 });
    },
  });

  const side = (actions: SwipeAction[], edge: 'leading' | 'trailing') =>
    actions.length ? (
      <Motion className={`swipe-side swipe-${edge}`} live={{ width: edge === 'leading' ? right : left }}>
        {actions.map((action, i) => (
          // One that turns into its opposite stays the same button.
          <ActionButton key={i} action={action} open={edge === 'leading' ? right : left} appears={APPEARS + i * (widthOf([action]) - GAP)} onClick={() => run(action)} />
        ))}
      </Motion>
    ) : null;

  return (
    <div
      ref={row}
      data-item={item}
      className={['swipe-row', inList && 'swipe-listed', className].filter(Boolean).join(' ')}
      // A tap on an open row only closes it.
      onClickCapture={(event) => {
        if (open.close !== close || (event.target as Element).closest('.swipe-side')) return;
        event.stopPropagation();
        event.preventDefault();
        open.close = null;
        close();
      }}
    >
      {side(leading, 'leading')}
      {side(trailing, 'trailing')}
      <Motion className="swipe-content" live={{ x }}>{children}</Motion>
    </div>
  );
}
