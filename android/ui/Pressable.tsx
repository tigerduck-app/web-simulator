import { useRef, type ButtonHTMLAttributes, type PointerEvent, type ReactNode, type Ref } from 'react';
import { isInstant } from '../lib/motion';

const FADE_MS = 150;
const GROW_MS = 450;
/** A finger that goes farther drags or scrolls, and presses no more. */
const SLOP = 8;

/**
 * A button with Android's ripple: a circle grows from the finger in the text's own color, faint, and fades once it lifts or goes
 * away. The element clips it, so its corners are the ripple's.
 */
export function Pressable({ children, className = '', onPointerDown, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode; ref?: Ref<HTMLButtonElement> }) {
  const layer = useRef<HTMLSpanElement>(null);
  const press = ({ clientX, clientY, button, ctrlKey, pointerId }: PointerEvent<HTMLButtonElement>) => {
    const room = layer.current;
    if (!room || isInstant() || button || ctrlKey) return;
    const box = room.getBoundingClientRect();
    const drop = document.createElement('i');
    const size = Math.hypot(box.width, box.height) * 2;
    Object.assign(drop.style, { width: `${size}px`, height: `${size}px`, left: `${clientX - box.left - size / 2}px`, top: `${clientY - box.top - size / 2}px` });
    room.append(drop);
    drop.animate([{ transform: 'scale(0.1)' }, { transform: 'scale(1)' }], { duration: GROW_MS, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    const over = new AbortController();
    const lift = (event: globalThis.PointerEvent) => {
      // A button let go over the site around the phone is told to nobody here.
      if (event.pointerId !== pointerId || (event.type === 'pointermove' && event.buttons && Math.hypot(event.clientX - clientX, event.clientY - clientY) <= SLOP)) return;
      over.abort();
      drop.animate({ opacity: 0 }, { duration: FADE_MS, delay: FADE_MS / 2, fill: 'forwards' }).finished.then(() => drop.remove(), () => {});
    };
    // A menu may open over the button before the finger lifts.
    for (const type of ['pointermove', 'pointerup', 'pointercancel'] as const) addEventListener(type, lift, { signal: over.signal });
  };
  return (
    <button type="button" {...props} className={`press ${className}`} onPointerDown={(event) => { press(event); onPointerDown?.(event); }}>
      {children}
      <span ref={layer} className="ripple" aria-hidden="true" />
    </button>
  );
}
