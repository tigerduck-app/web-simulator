import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { track } from '../lib/gesture';

const KEYS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
/** From its end a slider's first and last place lie so far, and so far from its middle its thumb leaves the track free. */
const [EDGE, FREE] = [10, 8];

/** Material's slider, with a dot at each of its `count` places. `onChange` hears of each it comes to, and `onDone` where it was left once the finger lifts. */
export function Slider({ label, value, count, told, isOff, onChange, onDone }: { label: string; value: number; count: number; told: string; isOff?: boolean; onChange: (value: number) => void; onDone?: (value: number) => void }) {
  const [isHeld, setHeld] = useState(false);
  const latest = useRef({ value, onChange, onDone });
  latest.current = { value, onChange, onDone };
  const isGone = useRef(false);
  useEffect(() => {
    isGone.current = false;
    return () => void (isGone.current = true);
  }, []);
  const last = count - 1;
  const goTo = (to: number) => {
    const next = Math.min(last, Math.max(0, to));
    if (next !== latest.current.value) latest.current.onChange(next);
    latest.current.value = next;
  };
  const press = (event: PointerEvent<HTMLElement>) => {
    if (isOff || event.button || !event.isPrimary) return;
    // React has the event forget its element once the press has been told.
    const element = event.currentTarget;
    const { left, width } = element.getBoundingClientRect();
    const long = element.offsetWidth;
    const at = (x: number) => goTo(Math.round((((x - left) * (long / width) - EDGE) / (long - 2 * EDGE)) * last));
    const from = event.clientX;
    let isDrag = false;
    const lift = ({ pointerId, clientX, clientY, type }: globalThis.PointerEvent) => {
      if (pointerId !== event.pointerId) return;
      over.abort();
      if (isGone.current) return;
      // A tap goes where it is. A finger that scrolls the page is taken away before it lifts.
      if (!isDrag && type === 'pointerup' && Math.hypot(clientX - from, clientY - event.clientY) <= 8 && !element.closest('[inert]')) {
        at(clientX);
        latest.current.onDone?.(latest.current.value);
      }
    };
    const over = new AbortController();
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, lift, { signal: over.signal });
    const { pointerId, clientX, clientY, timeStamp } = event;
    track({ pointerId, clientX, clientY, timeStamp, currentTarget: element }, {
      onStart: () => {
        isDrag = true;
        setHeld(true);
      },
      onMove: (dx) => at(from + dx),
      onEnd: () => {
        setHeld(false);
        latest.current.onDone?.(latest.current.value);
      },
    });
  };
  const share = last ? value / last : 0;
  // On the first and the last place the thumb goes on past the dot, to the very end.
  const x = value === 0 ? '2px' : value === last ? 'calc(100% - 2px)' : `calc(${EDGE}px + (100% - ${2 * EDGE}px) * ${share})`;
  return (
    <div
      className="slider" role="slider" tabIndex={isOff ? -1 : 0} aria-label={label} aria-disabled={isOff || undefined} aria-valuemin={0} aria-valuemax={last} aria-valuenow={value} aria-valuetext={told} data-held={isHeld ? '' : undefined}
      onPointerDown={press}
      onKeyDown={(event: KeyboardEvent) => {
        const way = KEYS[event.key];
        if (!way || isOff) return;
        event.preventDefault();
        goTo(latest.current.value + way);
        latest.current.onDone?.(latest.current.value);
      }}
    >
      <i className="slider-on" style={{ width: `max(0px, calc(${x} - ${FREE + 2}px))` }} />
      <i className="slider-off" style={{ left: `calc(${x} + ${FREE}px)` }} />
      {Array.from({ length: count }, (_, i) => (i === value ? null : <b key={i} className={i < value ? 'on' : ''} style={{ left: `calc(${EDGE}px + (100% - ${2 * EDGE}px) * ${i / last})` }} />))}
      <i className="slider-thumb" style={{ left: x }} />
    </div>
  );
}
