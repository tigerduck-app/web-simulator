import { useEffect, useRef, type RefObject } from 'react';
import { useMotionValue } from 'motion/react';
import { UIKIT_SLOP, past, usePan, type Axis } from './gesture';
import { animateTo, decay, prefersReducedMotion, spring } from './springs';

/** Lets a mouse drag and throw what a finger scrolls natively. It comes to rest on every `pitch` points, if that is given. */
export function useMouseScroll(ref: RefObject<HTMLElement | null>, axis: Axis, pitch?: number) {
  const offset = useMotionValue(0);
  const from = useRef(0);
  const side = axis === 'x' ? 'scrollLeft' : 'scrollTop';
  const most = () => (axis === 'x' ? ref.current!.scrollWidth - ref.current!.clientWidth : ref.current!.scrollHeight - ref.current!.clientHeight);
  useEffect(() => offset.on('change', (at) => ref.current && (ref.current[side] = at)), [offset, ref, side]);
  usePan(ref, {
    axis,
    slop: UIKIT_SLOP,
    pointerTypes: ['mouse', 'pen'],
    // At its left end a drag to the right is the page's way back.
    canStart: ({ dx }) => most() > 0 && !(axis === 'x' && ref.current!.scrollLeft <= 0 && dx > 0),
    onStart: () => {
      offset.stop();
      from.current = ref.current![side];
      if (pitch) ref.current!.style.scrollSnapType = 'none';
    },
    onMove: (info) => void (ref.current![side] = from.current - past(axis === 'x' ? info.dx : info.dy)),
    onEnd: (info) => {
      const speed = -(axis === 'x' ? info.vx : info.vy);
      offset.jump(ref.current![side]);
      if (pitch) {
        const to = Math.round((offset.get() + speed * 0.2) / pitch) * pitch;
        void animateTo(offset, Math.min(most(), Math.max(0, to)), spring('smooth')).then(() => ref.current && (ref.current.style.scrollSnapType = ''));
      } else if (!prefersReducedMotion() && Math.abs(speed) >= 60) decay(offset, { velocity: speed, min: 0, max: most() });
    },
  });
}
