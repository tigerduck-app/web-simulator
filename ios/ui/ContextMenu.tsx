import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useMotionValue } from 'motion/react';
import { panClaims, secondButton, useTakePointers } from '../lib/gesture';
import { animateTo, prefersReducedMotion, spring } from '../lib/springs';
import { SCROLL_WAITS_MS } from './Pressable';
import { useOverlays, type MenuSection, type Peek } from './overlays';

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
 * depend on what is around it. `part`: a selector of what in the child lifts instead of all of it.
 * `peek`: the page that comes in its place.
 */
export function ContextMenu({ sections, peek, part, className, style, children }: { sections: () => MenuSection[]; peek?: () => Peek; part?: string; className?: string; style?: CSSProperties; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const { contextMenu } = useOverlays();
  const take = useTakePointers();
  const letGo = useRef<() => void>(undefined);
  useEffect(() => () => letGo.current?.(), []);
  const size = useMotionValue(1);
  const held = () => (part ? box.current?.querySelector<HTMLElement>(part) : (box.current?.firstElementChild as HTMLElement | null | undefined));
  useEffect(() => size.on('change', (now) => {
    const child = held();
    if (child) child.style.scale = now === 1 ? '' : `${now}`;
  }), [size, part]);

  const open = () => {
    const child = held();
    const list = sections();
    if (child && list.length) contextMenu(child, list, peek?.());
  };

  return (
    <div
      ref={box}
      className={className}
      style={style}
      // Or the menu key. A finger's long press comes from the timer.
      onContextMenu={(event) => secondButton(event) && open()}
      onPointerDown={(event) => {
        if (event.button !== 0 || event.ctrlKey) return;
        const { pointerId, clientX, clientY } = event;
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
          take(pointerId);
          open();
        }, HOLD_MS);
        addEventListener('pointermove', move);
        addEventListener('pointerup', up);
        addEventListener('pointercancel', up);
        panClaims.addEventListener('claim', end);
        letGo.current = end;
      }}
    >
      {children}
    </div>
  );
}
