import { useRef, useState, type ButtonHTMLAttributes, type PointerEvent, type Ref } from 'react';
import { panClaims } from '../lib/gesture';

/** How far a finger may leave a control and still press it, as UIKit allows. */
const REACH = 70;

export type Press = 'fade' | 'glass' | 'row' | 'card' | 'none';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** How it answers a finger: SwiftUI's plain fade, interactive glass, a list row's grey, or not at all. */
  press?: Press;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * A button that follows a finger as iOS does: it answers at once, lets go when the finger leaves by
 * more than `REACH` or starts a scroll, and answers again when the finger comes back.
 */
export function Pressable({ press = 'fade', className, onPointerDown, ...props }: Props) {
  const [pressed, setPressed] = useState(false);
  const down = useRef(false);

  const follow = (event: PointerEvent<HTMLButtonElement>) => {
    onPointerDown?.(event);
    if (event.button !== 0 || props.disabled) return;
    const button = event.currentTarget;
    const id = event.pointerId;
    const near = (e: globalThis.PointerEvent) => {
      const box = button.getBoundingClientRect();
      return e.clientX > box.left - REACH && e.clientX < box.right + REACH && e.clientY > box.top - REACH && e.clientY < box.bottom + REACH;
    };
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerId === id) setPressed(near(e));
    };
    const end = (e?: globalThis.PointerEvent) => {
      if (e && e.pointerId !== id) return;
      down.current = false;
      setPressed(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', end);
      panClaims.removeEventListener('claim', claimed);
    };
    const claimed = () => end();
    const up = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== id) return;
      // The browser clicks only what the finger lifts on; iOS still presses a control it left by a little.
      const outside = !button.contains(document.elementFromPoint(e.clientX, e.clientY));
      const presses = near(e);
      end();
      if (outside && presses) button.click();
    };
    down.current = true;
    setPressed(true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', end);
    panClaims.addEventListener('claim', claimed);
  };

  return (
    <button
      type="button"
      {...props}
      className={className ? `press-${press} ${className}` : `press-${press}`}
      data-pressed={pressed ? '' : undefined}
      onPointerDown={follow}
    />
  );
}
