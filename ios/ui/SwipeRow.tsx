import { createContext, createElement, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react';
import { UIKIT_SLOP, past, usePan, useSwallowNextClick } from '../lib/gesture';
import { animateTo, spring, type SpringName } from '../lib/springs';
import { pulledOut, reachOf, resisted, staysOpen, thrown, type Reach, type Side } from '../lib/swipe';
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
/** In a row of one line of a `List`. */
const LIST_BUTTON = 60;
/** A button appears once this much of its place is free. */
const APPEARS = 39.5;
/** Drawn out over the others the first button ends this much further from the row. */
const NARROWER = 2.3;
/** How much is left of the others. */
const LEFT = { own: 1, beyond: 0.3, full: 0 };
/** A finger without news for so long rests. */
const RESTS_MS = 17;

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
        <Icon name={action.icon} size={18} inBar />
      </button>
    </Motion>
  );
}

/** A list row with swipe actions. The first action of a side also answers a full swipe. */
export function SwipeRow({ leading = [], trailing = [], fullSwipe = true, inList, tall, item, className, children }: {
  leading?: SwipeAction[];
  trailing?: SwipeAction[];
  fullSwipe?: boolean;
  /** A row of a `List`, which greys, rounds its end and has wider and lower buttons. */
  inList?: boolean;
  /** One of two lines, whose buttons are round again. */
  tall?: boolean;
  /** Its name for `useListMotion`. */
  item?: string;
  className?: string;
  children: ReactNode;
}) {
  const x = useMotionValue(0);
  const row = useRef<HTMLDivElement>(null);
  const each = (inList && !tall ? LIST_BUTTON : BUTTON) + GAP;
  const widthOf = (actions: SwipeAction[]) => (actions.length ? actions.length * each + GAP : 0);
  const from = useRef(0);
  const behind = useRef(false);
  const rests = useRef<ReturnType<typeof setTimeout>>(undefined);
  const open = useContext(OpenRow);
  const swallow = useSwallowNextClick();
  const reach = useRef<Reach>('own');
  const takes = useMotionValue(0);
  const others = useMotionValue(1);
  const right = useTransform(x, (v) => Math.max(0, v));
  const left = useTransform(x, (v) => Math.max(0, -v));

  const close = useRef(() => {
    void animateTo(x, 0, spring('swipe'));
  }).current;
  useMotionValueEvent(x, 'change', (at) => row.current?.toggleAttribute('data-swiped', at !== 0));
  useMotionValueEvent(takes, 'change', (share) => row.current?.style.setProperty('--takes', `${share * (((x.get() > 0 ? leading : trailing).length - 1) * each - NARROWER)}px`));
  useMotionValueEvent(others, 'change', (share) => row.current?.style.setProperty('--others', String(share)));
  const goTo = (now: Reach, by: SpringName) => {
    if (reach.current === now) return;
    reach.current = now;
    void animateTo(takes, now === 'full' ? 1 : 0, spring(by));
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
    return () => {
      removeEventListener('pointerdown', outside, true);
      clearTimeout(rests.current);
      if (open.close === close) open.close = null;
    };
  }, [close, open, swallow]);

  const sideAt = (out: number): Side => ({ room: widthOf(out > 0 ? leading : trailing), full: fullSwipe ? row.current!.offsetWidth : undefined });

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
      const follow = (speed: number) => {
        const out = from.current ? from.current + past(info.dx) : Math.sign(info.dx) * pulledOut(Math.abs(info.dx), behind.current);
        const at = resisted(Math.abs(out), sideAt(out));
        goTo(reachOf(at, sideAt(out), Math.sign(out) * speed), 'swipeTakes');
        return Math.sign(out) * at;
      };
      x.stop();
      x.set(follow(info.vx));
      clearTimeout(rests.current);
      rests.current = setTimeout(() => {
        behind.current = false;
        void animateTo(x, follow(0), spring('swipeFollows'));
      }, RESTS_MS);
    },
    onEnd: (info, cancelled) => {
      clearTimeout(rests.current);
      const out = x.get();
      const speed = Math.sign(out) * info.vx;
      const full = reach.current === 'full';
      goTo('own', 'swipe');
      if (full && !cancelled) return run((out > 0 ? leading : trailing)[0]);
      const opens = !cancelled && staysOpen(Math.abs(out), sideAt(out), speed);
      open.close = opens ? close : null;
      void animateTo(x, opens ? Math.sign(out) * sideAt(out).room : 0, { ...spring('swipe'), velocity: thrown(info.vx) });
    },
  });

  const side = (actions: SwipeAction[], edge: 'leading' | 'trailing') =>
    actions.length ? (
      <Motion className={`swipe-side swipe-${edge}${actions.length > 1 ? ' swipe-several' : ''}`} live={{ width: edge === 'leading' ? right : left }}>
        {actions.map((action, i) => (
          // One that turns into its opposite stays the same button.
          <ActionButton key={i} action={action} open={edge === 'leading' ? right : left} appears={APPEARS + i * each} onClick={() => run(action)} />
        ))}
      </Motion>
    ) : null;

  return (
    <div
      ref={row}
      data-item={item}
      className={['swipe-row', inList && 'swipe-listed', tall && 'swipe-tall', className].filter(Boolean).join(' ')}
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
