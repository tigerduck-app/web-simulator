import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useMotionValue } from 'motion/react';
import { panClaims, useForgetPointers, useSwallowNextClick } from '../lib/gesture';
import { animateTo, prefersReducedMotion, spring } from '../lib/springs';
import { SCROLL_WAITS_MS } from './Pressable';
import { useOverlays, type MenuSection } from './overlays';

const HOLD_MS = 880;
const SLOP = 10;
const GROWS_MS = 567;
/** How large the child gets under the finger.
    shortcut: seen on a row of 370 pt, measure a small card before one looks wrong. */
const HELD = 1.0386;
/** It gets the first 56.5% of that in the first 45% of the time. */
const grows = (time: number) => (time < 0.45 ? (time * 0.565) / 0.45 : 0.565 + ((time - 0.45) * 0.435) / 0.55);

/**
 * SwiftUI's `contextMenu`: held, the child grows a little, then lifts off the dimmed page with its menu
 * beside it. The lifted copy is the child's own element, so its styles must not
 * depend on what is around it.
 */
export function ContextMenu({ sections, className, style, children }: { sections: () => MenuSection[]; className?: string; style?: CSSProperties; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const { contextMenu } = useOverlays();
  const swallow = useSwallowNextClick();
  const forget = useForgetPointers();
  const size = useMotionValue(1);
  useEffect(() => size.on('change', (now) => {
    const child = box.current?.firstElementChild as HTMLElement | null;
    if (child) child.style.scale = now === 1 ? '' : `${now}`;
  }), [size]);

  const open = (target: EventTarget) => {
    const child = box.current?.firstElementChild;
    const list = sections();
    if (child && list.length) contextMenu(child as HTMLElement, list, (target as Element).closest('button'));
  };

  return (
    <div
      ref={box}
      className={className}
      style={style}
      onContextMenu={(event) => {
        event.preventDefault();
        // A mouse's second button or the menu key. A finger's long press comes from the timer.
        if ((event.nativeEvent as PointerEvent).pointerType !== 'touch') open(event.target);
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        const { pointerId, clientX, clientY, target } = event;
        const end = () => {
          clearTimeout(timer);
          clearTimeout(grow);
          if (size.get() !== 1) void animateTo(size, 1, spring('lift'));
          removeEventListener('pointermove', move);
          removeEventListener('pointerup', up);
          removeEventListener('pointercancel', up);
          panClaims.removeEventListener('claim', end);
        };
        const move = (e: PointerEvent) => e.pointerId === pointerId && Math.hypot(e.clientX - clientX, e.clientY - clientY) > SLOP && end();
        const up = (e: PointerEvent) => e.pointerId === pointerId && end();
        const grow = setTimeout(() => prefersReducedMotion() || void animateTo(size, HELD, { duration: GROWS_MS, ease: grows }), SCROLL_WAITS_MS);
        const timer = setTimeout(() => {
          end();
          // The press, the page's scroll and a row's swipe all let go of this finger.
          panClaims.dispatchEvent(new Event('claim'));
          forget();
          addEventListener('pointerup', swallow, { capture: true, once: true });
          open(target);
        }, HOLD_MS);
        addEventListener('pointermove', move);
        addEventListener('pointerup', up);
        addEventListener('pointercancel', up);
        panClaims.addEventListener('claim', end);
      }}
    >
      {children}
    </div>
  );
}
