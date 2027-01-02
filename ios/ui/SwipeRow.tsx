import { createContext, createElement, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react';
import { fold } from '../lib/fold';
import { UIKIT_SLOP, past, usePan, useSwallowNextClick } from '../lib/gesture';
import { CLOSES_UP, SHRINKS } from '../lib/listMotion';
import { animateTo, prefersReducedMotion, spring, type SpringName } from '../lib/springs';
import { LEAVES, pulledOut, reachOf, resisted, sentOn, staysOpen, thrown, type Reach, type Side } from '../lib/swipe';
import { Icon, type Symbol } from './Icon';
import { Motion } from './Motion';
import './swiperow.css';

export interface SwipeAction {
  label: string;
  icon: Symbol;
  color: string;
  /** The app's `isHardToUndo`: only a swipe to the row's other edge runs it. The list then closes over a row that `onSelect` takes out of it at once. */
  hard?: boolean;
  onSelect: () => void;
}

/** What ends the rows that still close up is in `gone`. */
interface Open { close: (() => void) | null; held?: unknown; gone: Set<() => void> }
/** The one open row of the screen: opening another, or touching elsewhere, closes it. While a finger has one, `held`, no other moves. */
const OpenRow = createContext<Open>({ close: null, gone: new Set() });
export function SwipeScope({ children }: { children: ReactNode }) {
  const [row] = useState<Open>(() => ({ close: null, gone: new Set() }));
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
/** How much is left of the others. Beside what is hard to undo they keep their room, and fade with the row's way to `FADED`. */
const LEFT = { own: 1, beyond: 0.3, full: 0 };
const FADED = 0.3;
/** The symbol of what is hard to undo then stands this far inside the button's edge that follows the row. */
const ASIDE = 19;
/** So much further than its width goes a row that closes up. */
const GONE = 5;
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
export function SwipeRow({ leading = [], trailing = [], inList, tall, item, className, children }: {
  leading?: SwipeAction[];
  trailing?: SwipeAction[];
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
  /** Where the finger has the row, which stands further out once it is sent on. */
  const pulled = useMotionValue(0);
  const held = useRef(false);
  const shrinks = useRef<Animation[]>([]);
  const sentAt = useRef(0);
  const width = useRef(0);
  const right = useTransform(x, (v) => Math.max(0, v));
  const left = useTransform(x, (v) => Math.max(0, -v));

  const close = useRef(() => {
    goTo('own', 'swipe');
    void animateTo(x, 0, spring('swipe'));
  }).current;
  const actionsAt = (out: number) => (out > 0 ? leading : trailing);
  const sideAt = (out: number): Side => ({ room: widthOf(actionsAt(out)), full: width.current, hard: actionsAt(out)[0]?.hard });
  /** Lays the buttons out behind the row. */
  const paint = (node = row.current) => {
    if (!node) return;
    const at = x.get();
    const room = (actionsAt(at).length - 1) * each;
    const { hard, full } = sideAt(at);
    const aside = Math.sign(at) * takes.get() * Math.max(0, (Math.abs(at) - room) / 2 - GAP - ASIDE);
    node.style.setProperty('--takes', `${hard ? (others.get() - 1) * NARROWER : takes.get() * (room - NARROWER)}px`);
    node.style.setProperty('--others', String(hard ? 1 - (1 - others.get()) * (1 - FADED) * Math.min(1, Math.abs(at) / (full - LEAVES)) : others.get()));
    node.style.setProperty('--aside', `${hard ? aside : 0}px`);
  };
  const follow = () => {
    if (!held.current) return;
    const out = pulled.get();
    const way = Math.abs(out);
    const side = sideAt(out);
    x.set(side.hard ? Math.sign(out) * (way + takes.get() * (sentOn(way, side, sentAt.current) - way)) : out);
  };
  useMotionValueEvent(pulled, 'change', follow);
  useMotionValueEvent(x, 'change', (at) => {
    row.current?.toggleAttribute('data-swiped', at !== 0);
    paint();
  });
  useMotionValueEvent(takes, 'change', () => {
    follow();
    paint();
  });
  useMotionValueEvent(others, 'change', () => paint());
  const goTo = (now: Reach, by: SpringName) => {
    if (reach.current === now) return;
    reach.current = now;
    void animateTo(takes, now === 'full' ? 1 : 0, spring(by));
    void animateTo(others, actionsAt(x.get())[0]?.hard && now !== 'own' ? 0 : LEFT[now], spring(by));
  };

  // One that comes back finds its place free.
  useLayoutEffect(() => open.gone.forEach((end) => end()), [open]);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (open.held || open.close !== close || row.current?.contains(event.target as Node)) return;
      open.close = null;
      close();
      swallow(event);
    };
    addEventListener('pointerdown', outside, true);
    return () => {
      removeEventListener('pointerdown', outside, true);
      clearTimeout(rests.current);
      if (open.close === close) open.close = null;
      if (open.held === close) open.held = undefined;
    };
  }, [close, open, swallow]);

  const run = (action: SwipeAction) => {
    open.close = null;
    const node = row.current!;
    const around: [HTMLElement, HTMLElement, Node | null][] = [];
    for (let at: HTMLElement = node; at.parentElement; at = at.parentElement) around.push([at, at.parentElement, at.nextSibling]);
    // One that leaves the list with this fades where it is.
    flushSync(action.onSelect);
    const [content, buttons] = ['.swipe-content', x.get() > 0 ? '.swipe-leading' : '.swipe-trailing'].map((part) => node.querySelector<HTMLElement>(`:scope > ${part}`)!);
    const moves = action.hard && !prefersReducedMotion();
    if (row.current) {
      const kept = { width: buttons.style.width };
      if (moves) {
        shrinks.current = [buttons.animate([kept, kept], SHRINKS), buttons.firstElementChild!.animate([{ scale: 1, opacity: 1 }, { scale: 0, opacity: 0 }], SHRINKS)];
      }
      return close();
    }
    const gone = around.find(([at]) => !at.parentNode);
    if (!moves || !gone) return;
    // React has let go of it: it closes up in its old place, without its names.
    const [ghost, parent, next] = gone;
    parent.insertBefore(ghost, next?.parentNode === parent ? next : null);
    ghost.inert = true;
    for (const name of ['data-item', 'data-reorder']) for (const at of [ghost, node]) at.removeAttribute(name);
    const off = x.on('change', (at) => {
      content.style.transform = `translate3d(${at}px, 0, 0)`;
      buttons.style.width = `${Math.abs(at)}px`;
      paint(node);
    });
    goTo('full', 'swipeTakes');
    void animateTo(x, Math.sign(x.get()) * (width.current + GONE), spring('swipeGoes'));
    const end = fold(ghost, parseFloat(getComputedStyle(ghost).height), false, () => {
      open.gone.delete(end);
      off();
      ghost.remove();
    }, CLOSES_UP);
    open.gone.add(end);
  };

  usePan(row, {
    axis: 'x',
    slop: UIKIT_SLOP,
    canStart: (info) => !open.held && (info.dx > 0 ? leading.length > 0 || x.get() < 0 : trailing.length > 0 || x.get() > 0),
    onStart: () => {
      if (open.close && open.close !== close) open.close();
      x.stop();
      for (const shrink of shrinks.current.splice(0)) shrink.cancel();
      held.current = true;
      open.held = close;
      width.current = row.current!.offsetWidth;
      // The last of a row's way back is no way.
      from.current = Math.abs(x.get()) < 1 ? 0 : x.get();
      behind.current = !from.current;
    },
    onMove: (info) => {
      const place = (speed: number) => {
        const out = from.current ? from.current + past(info.dx) : Math.sign(info.dx) * pulledOut(Math.abs(info.dx), behind.current);
        const at = resisted(Math.abs(out), sideAt(out));
        const page = row.current!.closest('.page-scroll')!.getBoundingClientRect();
        const grip = (out > 0 ? page.right - info.startX : info.startX - page.left) + Math.sign(out) * from.current - at;
        const now = reachOf(at, sideAt(out), Math.sign(out) * speed, grip);
        if (now === 'full' && reach.current !== 'full') sentAt.current = at;
        goTo(now, 'swipeTakes');
        return Math.sign(out) * at;
      };
      pulled.stop();
      pulled.set(place(info.vx));
      follow();
      clearTimeout(rests.current);
      rests.current = setTimeout(() => {
        behind.current = false;
        void animateTo(pulled, place(0), spring('swipeFollows'));
      }, RESTS_MS);
    },
    onEnd: (info, cancelled) => {
      clearTimeout(rests.current);
      pulled.stop();
      held.current = false;
      open.held = undefined;
      const out = x.get();
      const speed = Math.sign(out) * info.vx;
      // What the row offers may have gone while the finger had it.
      const action = actionsAt(out)[0];
      if (action && reach.current === 'full' && !cancelled) return run(action);
      goTo('own', 'swipe');
      const opens = action && !cancelled && staysOpen(Math.abs(out), sideAt(out), speed);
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
