import { useEffect, useMemo, useRef, useState } from 'react';
import { useMotionValue } from 'motion/react';
import { animateTo, spring } from '../lib/springs';
import { Icon, type Symbol } from './Icon';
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
/** How far above or below the bar a finger may lift and still choose. */
const REACH = 44;
const HOLD_MS = 500;

let ruler: CanvasRenderingContext2D | null | undefined;
function labelWidth(label: string): number {
  ruler ??= document.createElement('canvas').getContext('2d');
  if (!ruler) return 0;
  ruler.font = '500 10px -apple-system, BlinkMacSystemFont, "Inter Variable", sans-serif';
  return ruler.measureText(label).width;
}

/** Each tab's left edge and width. Equal cells, unless a label needs more: then the others share the rest and all overlap further. */
function layout(labels: string[]): { left: number; width: number }[] {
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

/**
 * iOS's floating tab bar. A finger lifts the selection into a lens that follows it along the bar;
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
  const [lifted, setLifted] = useState(false);
  const holding = useRef<number>(0);
  const byPointer = useRef(false);

  useEffect(() => {
    if (lifted) return;
    void animateTo(x, places[index].left, spring('smooth'));
    void animateTo(width, places[index].width, spring('smooth'));
  }, [index, lifted, places, x, width]);

  const nearest = (clientX: number) => {
    const at = clientX - bar.current!.getBoundingClientRect().left - INSET;
    const away = places.map((place) => Math.abs(at - place.left - place.width / 2));
    const i = away.indexOf(Math.min(...away));
    return { i, at: Math.min(SPAN - places[i].width, Math.max(0, at - places[i].width / 2)) };
  };

  return (
    <div
      ref={bar}
      className="tabbar glass"
      role="tablist"
      aria-label={label}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        const id = event.pointerId;
        const start = event.clientX;
        const first = nearest(start);
        byPointer.current = true;
        setLifted(true);
        void animateTo(x, places[first.i].left, spring('smooth'));
        void animateTo(width, places[first.i].width, spring('smooth'));
        const button = event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[first.i];
        let dragging = false;
        const stop = () => {
          clearTimeout(holding.current);
          setLifted(false);
          removeEventListener('pointermove', move);
          removeEventListener('pointerup', end);
          removeEventListener('pointercancel', end);
          setTimeout(() => (byPointer.current = false), 250);
        };
        const move = (e: PointerEvent) => {
          if (e.pointerId !== id || (!dragging && Math.abs(e.clientX - start) < 8)) return;
          dragging = true;
          clearTimeout(holding.current);
          x.stop();
          x.set(nearest(e.clientX).at);
        };
        const end = (e: PointerEvent) => {
          if (e.pointerId !== id) return;
          stop();
          const box = bar.current?.getBoundingClientRect();
          if (e.type === 'pointerup' && box && e.clientY > box.top - REACH && e.clientY < box.bottom + REACH) onSelect(tabs[nearest(e.clientX).i].id);
        };
        holding.current = window.setTimeout(() => {
          if (onHold?.(tabs[first.i].id, button)) stop();
        }, HOLD_MS);
        addEventListener('pointermove', move);
        addEventListener('pointerup', end);
        addEventListener('pointercancel', end);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        onSelect(tabs[next].id);
        event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next].focus();
      }}
    >
      <div className="tabbar-tint"><Motion live={{ x, width }} /></div>
      <Motion className={lifted ? 'tabbar-pill tabbar-pill-lifted' : 'tabbar-pill'} live={{ x, width }} />
      {tabs.map((tab, i) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={i === index}
          tabIndex={i === index ? 0 : -1}
          className="tabbar-tab"
          style={{ left: INSET + places[i].left, width: places[i].width }}
          // A finger chose when it lifted; the click serves the keyboard and assistive technology.
          onClick={() => !byPointer.current && onSelect(tab.id)}
        >
          {/* What a held tab's menu grows from: iOS lifts nothing of the bar. */}
          <i className="tabbar-edge" />
          <span className="tabbar-icon"><Icon name={tab.icon} size={18} /></span>
          <span className="tabbar-label">{tab.label}</span>
        </button>
      ))}
    </div>
  );
}
