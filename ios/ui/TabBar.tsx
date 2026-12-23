import { useEffect, useRef, useState } from 'react';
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

const WIDTH = 77;
const INSET = 4;
const BAR = 360;
/** How far above or below the bar a finger may lift and still choose. */
const REACH = 44;
const HOLD_MS = 500;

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
  const step = tabs.length > 1 ? (BAR - INSET * 2 - WIDTH) / (tabs.length - 1) : 0;
  const index = Math.max(0, tabs.findIndex((tab) => tab.id === selected));
  const x = useMotionValue(index * step);
  const bar = useRef<HTMLDivElement>(null);
  const [lifted, setLifted] = useState(false);
  const holding = useRef<number>(0);
  const byPointer = useRef(false);

  useEffect(() => {
    if (!lifted) void animateTo(x, index * step, spring('smooth'));
  }, [index, lifted, step, x]);

  const nearest = (clientX: number) => {
    const at = clientX - bar.current!.getBoundingClientRect().left - INSET - WIDTH / 2;
    return { at: Math.min((tabs.length - 1) * step, Math.max(0, at)), tab: tabs[Math.min(tabs.length - 1, Math.max(0, Math.round(at / step)))] };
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
        void animateTo(x, tabs.indexOf(first.tab) * step, spring('smooth'));
        const button = event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[tabs.indexOf(first.tab)];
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
          if (e.type === 'pointerup' && box && e.clientY > box.top - REACH && e.clientY < box.bottom + REACH) onSelect(nearest(e.clientX).tab.id);
        };
        holding.current = window.setTimeout(() => {
          if (onHold?.(first.tab.id, button)) stop();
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
      <Motion className={lifted ? 'tabbar-pill tabbar-pill-lifted' : 'tabbar-pill'} live={{ x }} />
      {tabs.map((tab, i) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={i === index}
          tabIndex={i === index ? 0 : -1}
          className="tabbar-tab"
          style={{ left: INSET + i * step }}
          // A finger chose when it lifted; the click serves the keyboard and assistive technology.
          onClick={() => !byPointer.current && onSelect(tab.id)}
        >
          <span className="tabbar-icon"><Icon name={tab.icon} size={23.4} /></span>
          <span className="tabbar-label">{tab.label}</span>
        </button>
      ))}
    </div>
  );
}
