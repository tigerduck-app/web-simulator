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
const FOLLOWS = 25;
/** A button appears once this much of its place is free. */
const APPEARS = 39.5;
/** While the finger moves, the row is this much behind, less once it has come so far. It makes up for that when the finger rests. */
const BEHIND = 5.3;
const CLOSER = 4.3;
const CLOSER_AT = 47;
const RESTS_MS = 18;
/** So much of the row must be free for a full swipe. From there on the row falls more and more behind the finger. */
const FULL = 0.54;
const resists = (over: number) => 60 * (1 - 1 / ((over * 0.34) / 60 + 1));
/** The first of several buttons is about to take the room of all where the row would be past `FULL` after so many seconds. */
const FORESEES = 0.05;
/** Drawn out over the others it ends this much further from the row. */
const NARROWER = 2.3;
/** How much is left of the others within their own room, beyond it, and in a full swipe. */
const LEFT = [1, 0.3, 0] as const;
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
        <Icon name={action.icon} size={18} />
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
  const behind = useRef(false);
  const rests = useRef<ReturnType<typeof setTimeout>>(undefined);
  const open = useContext(OpenRow);
  const swallow = useSwallowNextClick();
  const past = useRef<0 | 1 | 2>(0);
  const takes = useMotionValue(0);
  const others = useMotionValue(1);
  const right = useTransform(x, (v) => Math.max(0, v));
  const left = useTransform(x, (v) => Math.max(0, -v));

  const close = useRef(() => {
    void animateTo(x, 0, spring('swipe'));
  }).current;
  useMotionValueEvent(x, 'change', (at) => row.current?.toggleAttribute('data-swiped', at !== 0));
  useMotionValueEvent(takes, 'change', (share) => row.current?.style.setProperty('--takes', `${share * (((x.get() > 0 ? leading : trailing).length - 1) * (BUTTON + GAP) - NARROWER)}px`));
  useMotionValueEvent(others, 'change', (share) => row.current?.style.setProperty('--others', String(share)));
  const reaches = (now: 0 | 1 | 2, by: 'swipeTakes' | 'swipe') => {
    if (past.current === now) return;
    past.current = now;
    void animateTo(takes, now === 2 ? 1 : 0, spring(by));
    void animateTo(others, LEFT[now], spring(by));
  };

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
      // The last of a row's way back is no way.
      from.current = Math.abs(x.get()) < 1 ? 0 : x.get();
      behind.current = !from.current;
    },
    onMove: (info) => {
      const place = () => {
        const far = Math.abs(info.dx) - (from.current ? UIKIT_SLOP : FOLLOWS);
        const to = from.current + Math.sign(info.dx) * Math.max(0, far - (!behind.current ? 0 : far - BEHIND > CLOSER_AT ? CLOSER : BEHIND));
        const limit = to > 0 ? widthOf(leading) : widthOf(trailing);
        if (!limit) return 0;
        const free = fullSwipe ? row.current!.offsetWidth * FULL : limit;
        const over = Math.abs(to) - free;
        return over > 0 ? Math.sign(to) * (free + (fullSwipe ? resists(over) : over * 0.2)) : to;
      };
      const follow = (vx: number) => {
        const at = place();
        const far = Math.abs(at) + Math.sign(at) * vx * FORESEES;
        reaches(fullSwipe && far > row.current!.offsetWidth * FULL ? 2 : Math.abs(at) + (behind.current ? CLOSER : 0) > widthOf(at > 0 ? leading : trailing) ? 1 : 0, 'swipeTakes');
        return at;
      };
      x.set(follow(info.vx));
      clearTimeout(rests.current);
      if (behind.current) rests.current = setTimeout(() => {
        behind.current = false;
        void animateTo(x, follow(0), spring('swipeFollows'));
      }, RESTS_MS);
    },
    onEnd: (info, cancelled) => {
      clearTimeout(rests.current);
      const side = x.get() > 0 ? leading : trailing;
      const width = widthOf(side);
      const toward = Math.sign(x.get()) * info.vx;
      const full = past.current === 2;
      reaches(0, 'swipe');
      if (!cancelled && full && side.length) return run(side[0]);
      const opens = !cancelled && side.length > 0 && (Math.abs(x.get()) > width / 2 || toward > THROWS) && toward > -THROWS;
      open.close = opens ? close : null;
      void animateTo(x, opens ? Math.sign(x.get()) * width : 0, { ...spring('swipe'), velocity: Math.abs(info.vx) > THROWS ? info.vx : 0 });
    },
  });

  const side = (actions: SwipeAction[], edge: 'leading' | 'trailing') =>
    actions.length ? (
      <Motion className={`swipe-side swipe-${edge}${actions.length > 1 ? ' swipe-several' : ''}`} live={{ width: edge === 'leading' ? right : left }}>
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
