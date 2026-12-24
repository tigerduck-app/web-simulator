import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { useMotionValue } from 'motion/react';
import { BAR_SWELLS, FIRST_VISIT, LEARNS, rises, TAB_HELD, TAB_SETTLES, TAB_WIDER, tabBetween, tabEnd, tabHeld, tabLetsGo, tabLook, VISIT, VISIT_RIGHT, type Sides } from '../lib/drop';
import { secondButton } from '../lib/gesture';
import { animateTo, prefersReducedMotion, spring } from '../lib/springs';
import { Icon, iconSize, type Symbol } from './Icon';
import { Motion } from './Motion';
import './tabbar.css';

export interface Tab<T extends string> {
  id: T;
  label: string;
  icon: Symbol;
}

const INSET = 4;
/** What the tabs share: the bar without its insets. */
const SPAN = 352;
const TALL = 54;
/** How far above or below the bar a finger may lift and still choose. */
const REACH = 44;
/** The drop's ways are this much longer than the tabs', as it moves in the swollen bar, or than the finger's that drags it, and end just inside the screen. */
const SPREADS = 0.037;
const DRAG_SPREADS = 0.046;
const PAST = 22.4;
/** How long the drop takes to the width of the next tab. */
const WIDENS_MS = 160;
/** Over a tab wider than the others a dragged drop is wider still, by this share, and lower by this share of it all. */
const WIDER_STILL = 0.37;
const LOWER = 0.25;
/** The glass goes after the finger that drags it by this much. */
const LAGS_MS = 75;
const SLOP = 8;
/** A finger that is down for longer is no tap, and the drop then takes as long to turn to that curve. */
const TURNS = 0.1;
const HOLD_MS = 500;

let ruler: CanvasRenderingContext2D | null | undefined;
function labelWidth(label: string, weight = 500): number {
  ruler ??= document.createElement('canvas').getContext('2d');
  if (!ruler) return 0;
  ruler.font = `${weight} 10px -apple-system, BlinkMacSystemFont, "Inter Variable", sans-serif`;
  return ruler.measureText(label).width;
}

interface Place { left: number; width: number }

/** Each tab's left edge and width. Equal cells, unless a label needs more: then the others share the rest and all overlap further. */
function layout(labels: string[]): Place[] {
  const needs = labels.map((label) => labelWidth(label) + 23.87);
  const wide = needs.some((need) => need > (SPAN - 8.25) / labels.length);
  const overlap = wide ? 20 : 8.25;
  const equal = (SPAN - overlap) / labels.length;
  const long = needs.filter((need) => wide && need > equal);
  const rest = (SPAN - overlap - long.reduce((sum, need) => sum + need, 0)) / Math.max(1, labels.length - long.length);
  let left = 0;
  return needs.map((need) => {
    const cell = wide && need > equal ? need : rest;
    const place = { left, width: cell + overlap };
    left += cell;
    return place;
  });
}

const ICON = 18;
/** In pixels, UIKit's width of a symbol where it is not our picture's, and how far right of its middle the picture lies. */
const COUNTS: Record<string, [width: number, right: number]> = { 'house.fill': [100, -0.05], 'calendar.day.timeline.left': [103, 0.1], 'envelope.fill': [101, -0.08], 'books.vertical.fill': [100, 0.3] };
/** So many pixels further left the app draws them all. */
const BEFORE = 0.2;

/** UIKit centers a tab's icon and label on whole pixels of the tab, whose own edge may lie between two of the screen. */
function placed({ left, width }: Place, { icon, label }: Tab<string>, chosen: boolean): CSSProperties {
  const start = Math.floor((INSET + left) * 3) / 3;
  const edge = INSET + left - start;
  const within = (counts: number, more = 0) => `${edge + (Math.round((width * 3 - counts) / 2) + more) / 3}px`;
  const [wide, high] = iconSize(icon, ICON);
  const [counts, right] = COUNTS[icon.split('@')[0]] ?? [Math.round(wide * 3), 0];
  const text = labelWidth(label, chosen ? 600 : 500);
  return {
    left: start,
    width,
    '--icon-x': within(counts, (counts - wide * 3) / 2 + right - BEFORE),
    '--icon-y': `${Math.floor((32 - high) * 1.5 + 0.01) / 3}px`,
    // UIKit's Latin letters are a trace wider than the browser's: More takes a pixel more than its 74.95.
    '--label-x': within(Math.ceil(text * 3 + (/^[\x20-\x7e]+$/.test(label) ? 0.06 : -0.01))),
  } as CSSProperties;
}

/**
 * iOS's floating tab bar. A finger lifts the selection into a drop of glass that follows it along the bar;
 * the tab under it when it lifts is chosen. A long press on a tab with quick actions opens them.
 */
export function TabBar<T extends string>({ tabs, selected, onSelect, onHold, label }: {
  tabs: Tab<T>[];
  selected: T;
  onSelect: (id: T) => void;
  /** Returns true when the tab has quick actions and shows them. */
  onHold?: (id: T, button: HTMLElement) => boolean;
  label: string;
}) {
  const labels = tabs.map((tab) => tab.label).join('\n');
  const places = useMemo(() => layout(labels.split('\n')), [labels]);
  const index = Math.max(0, tabs.findIndex((tab) => tab.id === selected));
  const x = useMotionValue(places[index].left);
  const width = useMotionValue(places[index].width);
  const bar = useRef<HTMLDivElement>(null);
  const drop = useRef<HTMLDivElement>(null);
  const seen = useRef<HTMLDivElement>(null);
  const time = useMotionValue(0);
  /** The width of the tab under a dragged drop. */
  const wide = useMotionValue(0);
  const sides = useRef<Sides>(null);
  /** While the drop is up, and until it has settled. */
  const [wet, setWet] = useState(false);
  const byPointer = useRef(false);
  const visited = useRef(new Set<T>());
  useEffect(() => void visited.current.add(selected), [selected]);
  const stop = useRef<() => void>(undefined);
  // A frame between the end of the page and that of its effects would draw the drop into nothing.
  useLayoutEffect(() => () => stop.current?.(), []);

  useEffect(() => {
    if (wet) return;
    void animateTo(x, places[index].left, spring('smooth'));
    void animateTo(width, places[index].width, spring('smooth'));
  }, [index, wet, places, x, width]);

  const placeOf = (i: number): Sides => ({ left: places[i].left, right: places[i].left + places[i].width });

  /** What two tabs share belongs to the right one, which lies on top, for a finger that holds. */
  const holdAt = (at: number) => tabs.findLastIndex(({ id }, i) =>
    at >= places[i].left && at < places[i].left + places[i].width && onHold?.(id, bar.current!.querySelectorAll<HTMLElement>('[role="tab"]')[i])) >= 0;

  const press = (event: ReactPointerEvent) => {
    if (event.button !== 0 || event.ctrlKey) return;
    stop.current?.();
    const node = bar.current!;
    const id = event.pointerId;
    const { left: edge, top, bottom, width: drawn } = node.getBoundingClientRect();
    const zoom = drawn / node.offsetWidth;
    const inBar = (clientX: number) => (clientX - edge) / zoom - INSET;
    /** What two tabs share belongs to the left one, for a tap and for a finger that dragged. */
    const tabAt = (at: number) => places.findIndex((place, i) => i === places.length - 1 || at < place.left + place.width);
    /** A dragged drop takes the width of the next tab from the middle of what the two share. */
    const widthAt = (at: number) => places.find((place, i) => i === places.length - 1 || at < (place.left + place.width + places[i + 1].left) / 2)!.width;
    const start = inBar(event.clientX);
    const first = tabAt(start);
    const still = prefersReducedMotion();
    let to = first;
    const tapTo = (i: number) => (!visited.current.has(tabs[i].id) ? FIRST_VISIT : i > index ? VISIT_RIGHT : VISIT);
    let tap = tapTo(first);
    const from = sides.current ?? placeOf(index);
    /** How far the finger has dragged the drop, once it does. */
    let dragged: number | null = null;
    /** Where the finger itself is, which the drop has yet to reach, once it drags. */
    let finger: number | null = null;
    let gone = false;
    /** What the finger let go of at its place, and when it lifted from a drop still on its way. */
    let letGo: (Sides & { higher: number; swollen: number }) | null = null;
    let lifted: number | null = null;
    let settling = false;
    let higher = 0;
    let swells = 0;
    /** How much of the way is a tap's, the rest being a finger's that stays, and when that was last drawn. */
    let tapped = first === index ? 0 : 1;
    let drawnAt = 0;
    const narrowest = Math.min(...places.map((place) => place.width));
    let widest = places[first].width;
    byPointer.current = true;

    const middleOf = ({ left, right }: Sides) => (left + right) / 2;
    /** Under the finger: where it was put down, and on with it. */
    const underFinger = (seconds: number): Sides => {
      const home = middleOf(placeOf(first));
      const risen = first === index ? rises(seconds) : 1;
      const half = (wide.get() + TAB_WIDER * risen) / 2;
      const spread = (first === index ? home : SPAN / 2 + (home - SPAN / 2) * (1 + SPREADS)) + (dragged ?? 0) * (1 + DRAG_SPREADS);
      const middle = Math.min(SPAN + PAST - half, Math.max(half - PAST, spread));
      const rest = { left: middle - half, right: middle + half };
      return first === index ? rest : tabBetween({ left: from.left + (dragged ?? 0), right: from.right + (dragged ?? 0) }, rest, seconds);
    };
    const draw = (seconds: number) => {
      const target = placeOf(to);
      let now: Sides;
      let { height, bar: swollen, fill } = tabLook(tap, seconds);
      let shift = 0;
      if (letGo) {
        const left = tabLetsGo(seconds - tap.up);
        now = { left: target.left + (letGo.left - target.left) * left.drop, right: target.right + (letGo.right - target.right) * left.drop };
        height = letGo.higher * left.drop;
        swollen = letGo.swollen * left.bar;
      } else {
        now = underFinger(seconds);
        const held = tabHeld(seconds);
        if (first === index) held.height = TAB_WIDER * rises(seconds);
        if (dragged !== null) held.height -= LOWER * (wide.get() - narrowest);
        const goal = first === index || dragged !== null || (seconds > TURNS && (lifted === null || lifted > VISIT.up)) ? 0 : 1;
        const most = Math.max(0, seconds - drawnAt) / TURNS;
        tapped += Math.min(most, Math.max(-most, goal - tapped));
        drawnAt = seconds;
        const mix = (a: number, b: number) => a + (b - a) * tapped;
        const goes = tabBetween(from, target, seconds, tap);
        now = { left: Math.max(-PAST, mix(now.left, goes.left)), right: Math.min(SPAN + PAST, mix(now.right, goes.right)) };
        [height, swollen, fill] = [mix(held.height, height), mix(held.bar, swollen), mix(held.fill, fill)];
        shift = 2.2 * Math.tanh((dragged ?? 0) / 150);
      }
      sides.current = now;
      higher = height;
      swells = swollen;
      const scale = 1 + BAR_SWELLS * swollen;
      node.style.transform = scale === 1 && !shift ? '' : `translateX(${shift}px) scale(${scale})`;
      // The curves are the screen's, and the drop is drawn in the bar.
      const inside = (place: number) => (place - SPAN / 2) / scale + SPAN / 2;
      const [left, right] = [inside(now.left), inside(now.right)];
      const high = (TALL + higher) / scale;
      x.set(left);
      width.set(right - left);
      const over = INSET + (TALL - high) / 2;
      const { style } = drop.current!;
      style.transform = `translate(${left + INSET}px, ${over}px)`;
      style.width = `${right - left}px`;
      style.height = `${high}px`;
      node.style.setProperty('--fill', `${fill}`);
      node.style.setProperty('--lit', `${letGo || seconds >= tap.up ? Math.min(1, Math.max(0, swollen)) : Math.min(1, seconds / 0.08)}`);
      node.style.setProperty('--at', `${(left + right) / 2 + INSET}px`);
      node.style.setProperty('--nearer', `${1 + 0.145 * (1 - fill)}`);
      seen.current!.style.clipPath = `inset(${over}px ${SPAN + 2 * INSET - right - INSET}px ${over}px ${left + INSET}px round ${high / 2}px)`;
    };
    const settle = () => {
      if (settling) return;
      settling = true;
      if (finger !== null || first === index || lifted! > VISIT.up) {
        letGo = { ...sides.current!, higher, swollen: swells };
        time.jump(tap.up);
      }
      const end = letGo ? tap.up + TAB_SETTLES : tabEnd(tap);
      void animateTo(time, end, { duration: (end - tap.up) * 1000, ease: 'linear', onComplete: () => {
        stop.current?.();
        sides.current = null;
        node.style.transform = '';
        setWet(false);
      } });
    };
    /** The finger is gone: a drop still on its way comes first. */
    const leave = () => {
      if (still) return;
      lifted = time.get();
      const until = lifted > VISIT.up ? lifted + (tap === FIRST_VISIT ? LEARNS : 0) : tap.up;
      if (lifted >= until) settle();
      else void animateTo(time, until, { duration: (until - lifted) * 1000, ease: 'linear', onComplete: settle });
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const by = inBar(e.clientX) - start;
      if (finger !== null || Math.abs(by) >= SLOP) {
        finger = by;
        clearTimeout(holding);
      }
      if (!still) setTimeout(() => !gone && finger !== null && follow(by), LAGS_MS);
    };
    const follow = (by: number) => {
      dragged = by;
      const tab = widthAt(middleOf(placeOf(first)) + by);
      const over = tab + (tab - narrowest) * WIDER_STILL;
      if (over !== widest) {
        void animateTo(wide, over, { duration: WIDENS_MS, ease: over > widest ? 'easeOut' : 'easeInOut' });
        widest = over;
      }
      if (!time.isAnimating()) draw(time.get());
    };
    const lift = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      off();
      setTimeout(() => (byPointer.current = false), 250);
      const near = e.type === 'pointerup' && e.clientY > top - REACH && e.clientY < bottom + REACH;
      to = near ? tabAt(inBar(e.clientX)) : index;
      tap = tapTo(to);
      if (near) onSelect(tabs[to].id);
      leave();
    };
    const off = () => {
      gone = true;
      clearTimeout(holding);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', lift);
      removeEventListener('pointercancel', lift);
    };
    const holding = window.setTimeout(() => {
      if (!holdAt(start)) return;
      off();
      to = index;
      // The finger is still down, and the click that its lift makes chooses no tab.
      const lifted = () => {
        ended.abort();
        setTimeout(() => (byPointer.current = false), 250);
      };
      const ended = new AbortController();
      for (const end of ['pointerup', 'pointercancel']) addEventListener(end, lifted, { signal: ended.signal });
      leave();
    }, HOLD_MS);
    addEventListener('pointermove', move);
    addEventListener('pointerup', lift);
    addEventListener('pointercancel', lift);
    const unsubscribes = [time.on('change', draw), wide.on('change', () => !settling && draw(time.get()))];
    stop.current = () => {
      off();
      unsubscribes.forEach((unsubscribe) => unsubscribe());
      time.stop();
      wide.stop();
      stop.current = undefined;
    };
    if (still) return;
    // First, for a new width draws the drop too, and not at the time the last one ended.
    time.jump(0);
    wide.jump(widest);
    draw(0);
    setWet(true);
    void animateTo(time, TAB_HELD, { duration: TAB_HELD * 1000, ease: 'linear' });
  };

  /** What a tab shows, once as the bar's and once as the drop shows it. */
  const face = (tab: Tab<T>) => (
    <>
      <span className="tabbar-icon"><Icon name={tab.icon} size={ICON} /></span>
      <span className="tabbar-label">{tab.label}</span>
    </>
  );

  return (
    <div
      ref={bar}
      className={wet ? 'tabbar tabbar-wet glass' : 'tabbar glass'}
      role="tablist"
      aria-label={label}
      onContextMenu={(event) => {
        const { left, width } = event.currentTarget.getBoundingClientRect();
        if (secondButton(event)) holdAt((event.clientX - left) / (width / event.currentTarget.offsetWidth) - INSET);
      }}
      onPointerDown={press}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        onSelect(tabs[next].id);
        event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next].focus();
      }}
    >
      <div className="tabbar-tint"><Motion live={{ x, width }} /></div>
      <Motion className="tabbar-pill" data-glass-pill live={{ x, width }} />
      {/* The selected tab takes light from the glass under it, but none of its colour. */}
      {['tabbar-grey', 'tabbar-dim'].map((name) => <div key={name} className={`tabbar-tab ${name}`} aria-hidden="true" style={placed(places[index], tabs[index], true)}>{face(tabs[index])}</div>)}
      {tabs.map((tab, i) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={i === index}
          tabIndex={i === index ? 0 : -1}
          className="tabbar-tab"
          style={placed(places[i], tab, i === index)}
          // A finger chose when it lifted; the click serves the keyboard and assistive technology.
          onClick={() => !byPointer.current && onSelect(tab.id)}
        >
          {/* What a held tab's menu grows from: iOS lifts nothing of the bar. */}
          <i className="tabbar-edge" />
          {face(tab)}
        </button>
      ))}
      <div ref={seen} className="tabbar-seen" aria-hidden="true">
        {wet ? tabs.map((tab, i) => <div key={tab.id} className="tabbar-tab" style={placed(places[i], tab, false)}>{face(tab)}</div>) : null}
      </div>
      <div ref={drop} className="tabbar-drop" />
    </div>
  );
}
