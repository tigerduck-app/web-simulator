import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { motionValue } from 'motion/react';
import { UIKIT_SLOP, useTakePointers, useTrack } from './gesture';
import { useLatest } from './latest';
import { targetOf, wayOf, withinRow, type Arrangement, type Slot, type Way } from './slots';
import { animateTo, rubberBand, spring } from './springs';

const HOLD_MS = 300;
/** SwiftUI counts the landing as over by then, and what an item has left closes up, though a spring still moves it by a hair. */
const LANDS_MS = 280;
/** A held item of a row leaves its line by this much at most. */
const GIVE = 16;
/** This close to an end the finger scrolls what the items lie in, the faster the closer, once it has gone some way towards it. */
const ZONE = 56;
const POINTS_PER_MS = 0.7;
const TOWARDS = 8;

/** One item at a time is lifted on the phone. */
let isLifted = false;

/** Whether it is the handle's own, not an item's within it nor its remove button's. */
const isOn = ({ target, currentTarget }: { target: EventTarget; currentTarget: EventTarget }) => (target as Element).closest('[data-handle], .remove-badge') === currentTarget;

/** An item that a finger has lifted: where the finger is, how far from the item's middle it took hold, and whether it takes it out. */
export interface Lifted { id: string; finger: Way; grab: Way; isLeaving: boolean }
/** Where else an item lands, with its middle there or under the finger, and what that changes, without a motion of its own. */
export interface Place { middle?: Way; take: () => void }
interface Beyond {
  /** No item makes room for another: each lands elsewhere or goes back. */
  alone?: boolean;
  /** A finger below this takes its item out, and the others close up. */
  leavesBelow?: () => number;
  /** Asked as the finger lets go. */
  elsewhere?: (lifted: Lifted) => Place | undefined;
  /** Hears of an item as it is lifted and with every move of its finger, and of none once it is down. */
  onFollow?: (lifted: Lifted | null) => void;
}

/**
 * The app's ReorderDrag: an item held for a moment goes with the finger, those it passes make room for it, and it lands in the nearest
 * slot once let go. Give what holds the items `area`, each of them `item(id)` and what takes the finger `handle(id)`; the arrow keys
 * move it too. `onMove` hears where it has landed, and must change the order without a motion of its own.
 * `--held` of the item goes from 0 to 1 as it is lifted, for the plate under it. `beyond` is for items that go out of what holds them.
 */
export function useArrange(arrangement: Arrangement, ids: string[], onMove: (id: string, to: string, held: boolean) => void, hold = HOLD_MS, beyond: Beyond = {}) {
  const area = useRef<HTMLDivElement>(null);
  const moved = useLatest(onMove);
  const shown = useLatest(ids);
  const other = useLatest(beyond);
  const take = useTakePointers();
  const track = useTrack();
  /** Ends what is under way at once; `true` keeps the slot it was let go over. */
  const finish = useRef<((keeps: boolean) => void) | null>(null);
  const order = ids.join();
  const drawn = useRef(order);
  useLayoutEffect(() => {
    if (drawn.current !== order) finish.current?.(false);
    drawn.current = order;
  }, [order]);
  useEffect(() => () => finish.current?.(true), []);

  // A finger with an item scrolls nothing. A browser asks only listeners that were there when it came down.
  const holds = useRef(false);
  useEffect(() => {
    const node = area.current;
    if (!node) return;
    const keep = (event: TouchEvent) => {
      if (!holds.current) return;
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
    };
    node.addEventListener('touchmove', keep, { passive: false });
    return () => node.removeEventListener('touchmove', keep);
  }, []);

  const lift = (id: string, from: Way, finger: Way) => {
    const among = other.current.alone ? [id] : shown.current;
    const index = among.indexOf(id);
    const nodes = among.map((one) => area.current!.querySelector<HTMLElement>(`[data-item='${one}']`)!);
    const slots: Slot[] = nodes.map((node) => node.getBoundingClientRect());
    const ways = nodes.map((node) => {
      const way = { x: motionValue(0), y: motionValue(0) };
      const draw = () => (node.style.translate = `${way.x.get()}px ${way.y.get()}px`);
      way.x.on('change', draw);
      way.y.on('change', draw);
      return way;
    });
    const item = nodes[index];
    const held = motionValue(0);
    held.on('change', (share) => item.style.setProperty('--held', `${share}`));
    item.setAttribute('data-held', '');
    void animateTo(held, 1, spring('pickUp'));

    let target = index;
    const { left, top, width, height } = slots[index];
    const lifted: Lifted = { id, finger, grab: { x: from.x - left - width / 2, y: from.y - top - height / 2 }, isLeaving: false };
    const tell = () => other.current.onFollow?.({ ...lifted });
    let place: Place | undefined;
    const scrolled = { x: 0, y: 0 };
    // The nearest one only: what a row that scrolls sideways holds never scrolls the page.
    const scroller = item.closest('.side-scroll, [data-sideways], .page-scroll');
    const side = scroller?.matches('.page-scroll') ? 'y' : 'x';
    const reach = { start: finger[side], end: finger[side] };
    const go = (place: number, way: Way, name: 'makesRoom' | 'lands') => Promise.all([animateTo(ways[place].x, way.x, spring(name)), animateTo(ways[place].y, way.y, spring(name))]);
    /** The items may have been put into another order, which ends this, while its finger is still down. */
    const isOver = () => finish.current !== over;
    const follow = () => {
      if (isOver()) return;
      const way = { x: finger.x - from.x + scrolled.x, y: finger.y - from.y + scrolled.y };
      const offset = arrangement === 'row' ? { x: withinRow(slots, index, way.x), y: rubberBand(way.y, GIVE) } : way;
      ways[index].x.set(offset.x);
      ways[index].y.set(offset.y);
      lifted.isLeaving = finger.y > (other.current.leavesBelow?.() ?? Infinity);
      tell();
      const now = lifted.isLeaving ? slots.length - 1 : targetOf(arrangement, slots, index, offset);
      if (now === target) return;
      target = now;
      nodes.forEach((_, place) => place !== index && void go(place, wayOf(arrangement, slots, index, target, place), 'makesRoom'));
    };
    let last = performance.now();
    const scroll = (time: number) => {
      const most = POINTS_PER_MS * (time - last);
      last = time;
      frame = requestAnimationFrame(scroll);
      if (!scroller) return;
      const [box, style] = [scroller.getBoundingClientRect(), getComputedStyle(scroller)];
      const [start, end] = side === 'x' ? [box.left, box.right] : [box.top + parseFloat(style.paddingTop), box.bottom - parseFloat(style.paddingBottom)];
      const at = finger[side];
      reach.start = Math.max(reach.start, at);
      reach.end = Math.min(reach.end, at);
      const [near, far] = [at - end + ZONE, start + ZONE - at];
      const by = near > 0 && at - reach.end > TOWARDS ? Math.min(near / ZONE, 1) : far > 0 && reach.start - at > TOWARDS ? -Math.min(far / ZONE, 1) : 0;
      if (!by) return;
      const name = side === 'x' ? 'scrollLeft' : 'scrollTop';
      const was = scroller[name];
      scroller[name] += by * most;
      scrolled[side] += scroller[name] - was;
      follow();
    };
    let frame = requestAnimationFrame(scroll);

    const over = (keeps: boolean) => {
      isLifted = false;
      finish.current = null;
      cancelAnimationFrame(frame);
      holds.current = false;
      const to = among[target];
      const put = () => {
        other.current.onFollow?.(null);
        if (!keeps) return;
        if (place) place.take();
        else if (to !== id && !lifted.isLeaving) moved.current(id, to, true);
      };
      // Its page may be going away, which draws nothing more.
      keeps && item.isConnected ? flushSync(put) : put();
      for (const value of [held, ...ways.flatMap(({ x, y }) => [x, y])]) {
        value.stop();
      }
      for (const node of nodes) node.style.translate = '';
      item.style.removeProperty('--held');
      item.removeAttribute('data-held');
    };
    isLifted = true;
    finish.current = over;
    tell();
    return {
      follow,
      /** `back`: the finger was taken away. */
      land: (back: boolean) => {
        if (isOver()) return;
        cancelAnimationFrame(frame);
        holds.current = false;
        if (back) {
          target = index;
          lifted.isLeaving = false;
          Object.assign(finger, from);
          tell();
        } else place = other.current.elsewhere?.(lifted);
        const { x, y } = place?.middle ?? finger;
        const lands = nodes.map((_, at) => {
          const way = place && at === index ? { x: ways[at].x.get() + x - finger.x, y: ways[at].y.get() + y - finger.y } : wayOf(arrangement, slots, index, target, at);
          return go(at, way, at === index ? 'lands' : 'makesRoom');
        });
        const rests: Promise<unknown>[] = [Promise.all([animateTo(held, 0, spring('lands')), ...lands])];
        if (place) rests.push(new Promise((done) => setTimeout(done, LANDS_MS)));
        void Promise.race(rests).then(() => isOver() || over(true));
      },
    };
  };

  const onPointerDown = (id: string, event: ReactPointerEvent) => {
    if (event.button !== 0 || isLifted || !isOn(event)) return;
    const { pointerId, clientX, clientY } = event;
    const finger = { x: clientX, y: clientY };
    let lifted: ReturnType<typeof lift> | undefined;
    const timer = setTimeout(() => {
      // Another finger has one, or this one has gone.
      if (isLifted || !shown.current.includes(id)) return stop();
      take(pointerId);
      holds.current = true;
      lifted = lift(id, { ...finger }, finger);
    }, hold);
    const stop = track(pointerId, {
      move: (e) => {
        [finger.x, finger.y] = [e.clientX, e.clientY];
        if (lifted) lifted.follow();
        else if (Math.hypot(e.clientX - clientX, e.clientY - clientY) > UIKIT_SLOP) stop();
      },
      end: (e) => {
        clearTimeout(timer);
        if (e?.type === 'pointerup') {
          [finger.x, finger.y] = [e.clientX, e.clientY];
          lifted?.follow();
        }
        lifted?.land(e?.type !== 'pointerup');
      },
    });
  };

  const onKeyDown = (id: string, event: KeyboardEvent) => {
    const by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key];
    if (!by || !isOn(event)) return;
    finish.current?.(true);
    const to = other.current.alone ? undefined : shown.current[shown.current.indexOf(id) + by];
    if (!to) return;
    event.preventDefault();
    moved.current(id, to, false);
  };

  return {
    area,
    item: (id: string) => ({ 'data-item': id }),
    handle: (id: string) => ({ 'data-handle': '', onPointerDown: (event: ReactPointerEvent) => onPointerDown(id, event), onKeyDown: (event: KeyboardEvent) => onKeyDown(id, event) }),
    /** For a button that changes the items while one is on its way. */
    finish: () => finish.current?.(true),
  };
}
