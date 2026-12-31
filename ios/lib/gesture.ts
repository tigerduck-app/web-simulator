import { createContext, createElement, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { useLatest } from './latest';

export type Axis = 'x' | 'y';

export interface PanInfo {
  dx: number;
  dy: number;
  /** Pixels per second over the last few samples. */
  vx: number;
  vy: number;
  startX: number;
  startY: number;
  pointerType: string;
  /** What the pointer went down on. */
  target: EventTarget | null;
}

export interface PanHandlers {
  axis: Axis;
  /** How far the finger goes before the drag starts. */
  slop?: number;
  /** Asked once the pointer has moved along `axis`; false hands the drag to the next candidate. */
  canStart?: (info: PanInfo) => boolean;
  onStart?: (info: PanInfo) => void;
  onMove: (info: PanInfo) => void;
  onEnd: (info: PanInfo, cancelled: boolean) => void;
  /** Pointer types this pan answers; every type by default. */
  pointerTypes?: readonly string[];
}

interface Sample {
  x: number;
  y: number;
  t: number;
}

interface Tracked {
  candidates: PanHandlers[];
  samples: Sample[];
  pointerType: string;
  target: EventTarget | null;
  owner: PanHandlers | null;
  unclaimed: boolean;
}

const SLOP_PX = 6;
/** UIKit's own drags and scrolls start after this many points, and never make them up. */
export const UIKIT_SLOP = 10;
/** A drag's way without what it took to start. */
export const past = (way: number) => Math.sign(way) * Math.max(0, Math.abs(way) - UIKIT_SLOP);

/** Tells whoever waits on a press (a long press) that a drag has taken a pointer: `claim`. */
export const panClaims = new EventTarget();
const VELOCITY_WINDOW_MS = 90;
/** One phone's pointers: the pans each went down in, and until when a click is dropped. */
interface Gestures {
  tracked: Map<number, Tracked>;
  swallowClickUntil: number;
  /** When what the dropped click ends began to be let go; a finger that comes down later clicks. */
  swallowedAt: number;
  downAt: number;
  /** The mouse whose button is down. */
  mouse: number | null;
}

/** `now`: when the finger lifts, for one that stood still before it has no speed left. */
function info(entry: Tracked, now?: number): PanInfo {
  const first = entry.samples[0];
  const last = entry.samples[entry.samples.length - 1];
  const recent = entry.samples.filter((s) => (now ?? last.t) - s.t <= VELOCITY_WINDOW_MS);
  const from = recent[0] ?? last;
  const dt = Math.max(1, last.t - from.t);
  return {
    dx: last.x - first.x,
    dy: last.y - first.y,
    vx: ((last.x - from.x) / dt) * 1000,
    vy: ((last.y - from.y) / dt) * 1000,
    startX: first.x,
    startY: first.y,
    pointerType: entry.pointerType,
    target: entry.target,
  };
}

function onMove({ tracked }: Gestures, event: PointerEvent) {
  const entry = tracked.get(event.pointerId);
  if (!entry || entry.unclaimed) return;
  entry.samples.push({ x: event.clientX, y: event.clientY, t: event.timeStamp });
  if (entry.samples.length > 24) entry.samples.splice(1, entry.samples.length - 24);
  const now = info(entry);
  if (!entry.owner) {
    const far = Math.hypot(now.dx, now.dy);
    if (far < SLOP_PX) return;
    const axis: Axis = Math.abs(now.dx) > Math.abs(now.dy) ? 'x' : 'y';
    // A pan follows one pointer at a time: a second finger on the same row or sheet does not take it too.
    const busy = new Set([...tracked.values()].map((other) => other.owner));
    const next = entry.candidates.find((c) => c.axis === axis && !busy.has(c) && (c.canStart?.(now) ?? true));
    if (!next) {
      entry.unclaimed = true;
      return;
    }
    if (far < (next.slop ?? SLOP_PX)) return;
    entry.owner = next;
    entry.owner.onStart?.(now);
    panClaims.dispatchEvent(new Event('claim'));
  }
  if (event.cancelable) event.preventDefault();
  entry.owner.onMove(now);
}

function onEnd(gestures: Gestures, event: PointerEvent) {
  const entry = gestures.tracked.get(event.pointerId);
  if (!entry) return;
  gestures.tracked.delete(event.pointerId);
  if (!entry.owner) return;
  // The click that follows a drag must not also tap whatever is under the pointer.
  gestures.swallowClickUntil = event.timeStamp + 400;
  gestures.swallowedAt = event.timeStamp;
  entry.owner.onEnd(info(entry, event.timeStamp), event.type === 'pointercancel');
}

function onClick(gestures: Gestures, event: MouseEvent) {
  // Only a pointer's click has a count; one from the keyboard or `click()`, as of a row slid to, is meant.
  if (event.detail === 0) return;
  // On a Mac, control and a click are the second button.
  if (!event.ctrlKey && (event.timeStamp > gestures.swallowClickUntil || gestures.downAt > gestures.swallowedAt)) return;
  gestures.swallowClickUntil = 0;
  event.preventDefault();
  event.stopPropagation();
}

const GestureContext = createContext<Gestures | null>(null);

/** A mouse goes on past the phone's edge, where a finger has nothing left to touch: it is kept at the edge. */
function keepInside(event: PointerEvent) {
  if (!event.isTrusted || !event.target || (event.type === 'pointermove' && !event.buttons)) return;
  const { left, top, right, bottom } = document.getElementById('app')!.getBoundingClientRect();
  const clientX = Math.min(right, Math.max(left, event.clientX));
  const clientY = Math.min(bottom, Math.max(top, event.clientY));
  if (clientX === event.clientX && clientY === event.clientY) return;
  event.stopImmediatePropagation();
  const { type, bubbles, cancelable, pointerId, pointerType, isPrimary, button, buttons } = event;
  event.target.dispatchEvent(new PointerEvent(type, { bubbles, cancelable, composed: true, pointerId, pointerType, isPrimary, button, buttons, clientX, clientY }));
}

/** Tracks the pointers of the phone inside it, which follow a drag to its edges. */
export function GestureScope({ children }: { children: ReactNode }) {
  const [gestures] = useState<Gestures>(() => ({ tracked: new Map(), swallowClickUntil: 0, swallowedAt: 0, downAt: 0, mouse: null }));
  useLayoutEffect(() => {
    const over = new AbortController();
    const { signal } = over;
    const first = { capture: true, signal };
    const move = (event: PointerEvent) => onMove(gestures, event);
    const down = (event: PointerEvent) => {
      gestures.downAt = event.timeStamp;
      if (event.pointerType === 'mouse') gestures.mouse = event.pointerId;
    };
    const up = () => void (gestures.mouse = null);
    // A button let go over the site around the phone may be told to nobody here.
    const lost = (event: PointerEvent) => {
      if (gestures.mouse !== event.pointerId || event.buttons) return;
      up();
      const { pointerId, pointerType, clientX, clientY } = event;
      (event.target ?? window).dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, composed: true, pointerId, pointerType, clientX, clientY }));
    };
    const end = (event: PointerEvent) => onEnd(gestures, event);
    const click = (event: MouseEvent) => onClick(gestures, event);
    window.addEventListener('pointermove', keepInside, first);
    window.addEventListener('pointerup', keepInside, first);
    window.addEventListener('pointerdown', down, first);
    window.addEventListener('pointermove', lost, first);
    window.addEventListener('pointerup', up, first);
    window.addEventListener('pointermove', move, { passive: false, signal });
    window.addEventListener('pointerup', end, { signal });
    window.addEventListener('pointercancel', end, { signal });
    window.addEventListener('click', click, first);
    // The browser's own menu has no place on a phone.
    window.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    return () => over.abort();
  }, [gestures]);
  return createElement(GestureContext.Provider, { value: gestures }, children);
}

function useGestures(): Gestures {
  const gestures = useContext(GestureContext);
  if (!gestures) throw new Error('usePan needs a GestureScope above it');
  return gestures;
}

interface Track {
  move?: (event: PointerEvent) => void;
  /** Heard once, with the event if the pointer lifted or was cancelled, without one if something else let go of it. */
  end: (event?: PointerEvent) => void;
  /** Lets go as soon as a drag, a scroll or a long press takes a pointer. */
  yields?: boolean;
}

/** Follows one pointer wherever it goes until it lifts, or the element goes. What it returns lets go of the pointer sooner. */
export function useTrack() {
  const gone = useRef<AbortController>(undefined);
  useEffect(() => () => gone.current?.abort(), []);
  return (pointerId: number, { move, end, yields }: Track) => {
    const over = new AbortController();
    const { signal } = over;
    const finish = (event?: PointerEvent) => {
      if (signal.aborted) return;
      over.abort();
      end(event);
    };
    const stop = () => finish();
    const its = (then: (event: PointerEvent) => void) => (event: PointerEvent) => event.pointerId === pointerId && then(event);
    if (move) addEventListener('pointermove', its(move), { signal });
    addEventListener('pointerup', its(finish), { signal });
    addEventListener('pointercancel', its(finish), { signal });
    if (yields) panClaims.addEventListener('claim', stop, { signal });
    (gone.current ??= new AbortController()).signal.addEventListener('abort', stop, { signal });
    return stop;
  };
}

/** Returns what makes every press, scroll and pan let go of the fingers now down, for a long press that has taken them. */
export function useClaimPointers(): () => void {
  const { tracked } = useGestures();
  return useCallback(() => {
    panClaims.dispatchEvent(new Event('claim'));
    tracked.forEach((entry) => {
      entry.candidates = [];
      entry.unclaimed = true;
    });
  }, [tracked]);
}

/** As `useClaimPointers`, for a press that has done its work: its finger taps nothing as it lifts. */
export function useTakePointers(): (pointerId: number) => void {
  const claim = useClaimPointers();
  const swallow = useSwallowNextClick();
  return useCallback((pointerId) => {
    claim();
    const lifted = new AbortController();
    for (const type of ['pointerup', 'pointercancel'] as const) {
      addEventListener(type, (event) => {
        if (event.pointerId !== pointerId) return;
        lifted.abort();
        if (type === 'pointerup') swallow(event);
      }, { capture: true, signal: lifted.signal });
    }
  }, [claim, swallow]);
}

/** A mouse's second button does at once what a finger does by staying, as in iPhone Mirroring. */
export const secondButton = (event: ReactMouseEvent) => (event.nativeEvent as PointerEvent).pointerType !== 'touch';

/** Calls `held` when a finger has stayed on the element for `ms`; the press, a scroll and the click then let go of it. */
export function useHold(ms: number, held: (element: HTMLElement) => void) {
  const take = useTakePointers();
  const track = useTrack();
  const onContextMenu = (event: ReactMouseEvent<HTMLElement>) => {
    if (secondButton(event)) held(event.currentTarget);
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0 || event.ctrlKey) return;
    const { pointerId, clientX, clientY, currentTarget: element } = event;
    const timer = setTimeout(() => {
      stop();
      take(pointerId);
      held(element);
    }, ms);
    const stop = track(pointerId, {
      move: (e) => Math.hypot(e.clientX - clientX, e.clientY - clientY) > UIKIT_SLOP && stop(),
      end: () => clearTimeout(timer),
    });
  };
  return { onPointerDown, onContextMenu };
}

/** Drops the click that ends the tap `event` starts, as a tap that only closes something. */
export function useSwallowNextClick(): (event: Event) => void {
  const gestures = useGestures();
  return useCallback((event) => {
    gestures.swallowClickUntil = event.timeStamp + 1000;
    gestures.swallowedAt = event.timeStamp;
  }, [gestures]);
}

/**
 * Offers a drag on `ref` to `handlers`. Every pan the pointer went down in is a candidate; the
 * first one on the axis the pointer moves along that accepts it takes the whole drag. Candidates
 * registered with `capture` go first (outermost first), then the rest, innermost first.
 */
export function usePan(
  ref: RefObject<HTMLElement | null>,
  handlers: PanHandlers,
  options: { capture?: boolean; enabled?: boolean } = {}
): void {
  const latest = useLatest(handlers);
  const { capture = false, enabled = true } = options;
  const { tracked } = useGestures();

  // Before the page is painted, for a finger may come down on the first frame.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !enabled) return;
    const proxy: PanHandlers = {
      get axis() {
        return latest.current.axis;
      },
      get slop() {
        return latest.current.slop;
      },
      canStart: (i) => latest.current.canStart?.(i) ?? true,
      onStart: (i) => latest.current.onStart?.(i),
      onMove: (i) => latest.current.onMove(i),
      onEnd: (i, c) => latest.current.onEnd(i, c),
    };
    const down = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const types = latest.current.pointerTypes;
      if (types && !types.includes(event.pointerType)) return;
      let entry = tracked.get(event.pointerId);
      if (!entry || entry.owner || entry.samples[0].t !== event.timeStamp) {
        entry = {
          candidates: [],
          samples: [{ x: event.clientX, y: event.clientY, t: event.timeStamp }],
          pointerType: event.pointerType,
          target: event.target,
          owner: null,
          unclaimed: false,
        };
        tracked.set(event.pointerId, entry);
      }
      entry.candidates.push(proxy);
    };
    element.addEventListener('pointerdown', down, { capture });
    return () => {
      element.removeEventListener('pointerdown', down, { capture });
      // Gone (a sheet closed under a drag) or turned off: the pointers it was offered forget it, and
      // one it was following moves nothing more until it lifts.
      tracked.forEach((entry) => {
        entry.candidates = entry.candidates.filter((c) => c !== proxy);
        if (entry.owner === proxy) {
          entry.owner = null;
          entry.unclaimed = true;
        }
      });
    };
  }, [ref, capture, enabled, tracked]);
}

/** Screen pixels per phone point: the device is drawn at 402 points wide and scaled to fit. */
export function phoneScale(element: HTMLElement): number {
  return element.offsetWidth ? element.getBoundingClientRect().width / element.offsetWidth : 1;
}
