import { useLayoutEffect, useRef, type RefObject } from 'react';
import { prefersReducedMotion } from './springs';

/** SwiftUI's spring(response:dampingFraction:) as an easing for the Web Animations API. */
function springEasing(response: number, damping: number): { duration: number; easing: string } {
  const [omega, seconds] = [(2 * Math.PI) / response, response * 1.8];
  const wave = omega * Math.sqrt(1 - damping * damping);
  const at = (t: number) => 1 - Math.exp(-damping * omega * t) * (Math.cos(wave * t) + ((damping * omega) / wave) * Math.sin(wave * t));
  return { duration: seconds * 1000, easing: `linear(${Array.from({ length: 41 }, (_, i) => (i === 40 ? 1 : at((seconds * i) / 40)).toFixed(4)).join(', ')})` };
}
/** The app's smoothSpring. */
export const SMOOTH = springEasing(0.35, 0.8);
/** SwiftUI's snappy(duration: 0.28). */
export const SNAPPY = springEasing(0.28, 0.85);
/** SwiftUI's `.snappy`, half a second long. */
export const SNAPPY_LONG = springEasing(0.5, 0.85);
/** SwiftUI's bouncy(duration: 0.6). */
export const BOUNCY = springEasing(0.6, 0.7);
/** SwiftUI's smooth(duration: 0.35), which does not swing. */
export const CALM = springEasing(0.35, 0.999);
/** SwiftUI's `Animation.default`. */
export const DEFAULT = springEasing(0.505, 0.999);
/** The system's own in a list: a row that a hard action takes away closes up, and others make room for one that comes back. */
export const CLOSES_UP = springEasing(0.268, 0.999);
export const COMES_BACK = springEasing(0.295, 0.999);
/** The button of such an action goes away in its place under a row that stays. */
export const SHRINKS = springEasing(0.37, 0.999);

interface Place {
  element: HTMLElement;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Animates what SwiftUI does by itself when a list changes: every element of `box` with the attribute `name`, which must be
 * positioned, slides from its last place to its new one, a new one fades in and a gone one fades out where it was.
 * The rows of a `List` have their own spring for all of that, and a gone one lies behind the others.
 * What it returns keeps the next change still, for one that a finger has made already.
 */
export function useListMotion(box: RefObject<HTMLElement | null>, order: string, name = 'data-item', list?: typeof SNAPPY) {
  const places = useRef<Map<string, Place> | null>(null);
  const last = useRef(order);
  const still = useRef(false);
  useLayoutEffect(() => {
    const parent = box.current;
    const before = places.current;
    if (!parent) return void (places.current = null);
    const now = new Map<string, Place>();
    const origin = parent.getBoundingClientRect();
    for (const element of parent.querySelectorAll<HTMLElement>(`[${name}]`)) {
      if (element.dataset.ghost !== undefined) continue;
      let [x, y] = [0, 0];
      for (let at: HTMLElement | null = element; at && at !== parent; at = at.offsetParent as HTMLElement | null) [x, y] = [x + at.offsetLeft, y + at.offsetTop];
      now.set(element.getAttribute(name)!, { element, x, y, width: element.offsetWidth, height: element.offsetHeight });
    }
    places.current = now;
    const changed = last.current !== order && !still.current;
    last.current = order;
    still.current = false;
    if (!before || !changed || prefersReducedMotion() || !origin.width) return;
    const moved = (id: string) => {
      const [old, place] = [before.get(id), now.get(id)];
      return old && place ? [old.x - place.x, old.y - place.y] : [0, 0];
    };
    for (const [id, place] of now) {
      const old = before.get(id);
      // One within another goes along with that already.
      const outer = place.element.parentElement!.closest(`[${name}]`);
      const [outerX, outerY] = outer && parent.contains(outer) ? moved(outer.getAttribute(name)!) : [0, 0];
      const [x, y] = [moved(id)[0] - outerX, moved(id)[1] - outerY];
      if (!old) place.element.animate([{ opacity: 0 }, { opacity: 1 }], list ?? { duration: 350, easing: 'ease-out' });
      else if (x || y) {
        place.element.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { ...(list ?? SMOOTH), composite: 'add' });
      }
    }
    for (const [id, old] of before) {
      if (now.has(id)) continue;
      const ghost = old.element;
      ghost.dataset.ghost = '';
      ghost.inert = true;
      ghost.setAttribute('aria-hidden', 'true');
      Object.assign(ghost.style, { position: 'absolute', left: `${old.x}px`, top: `${old.y}px`, width: `${old.width}px`, height: `${old.height}px`, margin: '0' });
      if (list) parent.prepend(ghost);
      else parent.append(ghost);
      ghost.animate([{ opacity: 1 }, { opacity: 0 }], { ...(list ?? { duration: 300, easing: 'ease-out' }), fill: 'forwards' }).finished.finally(() => ghost.remove());
    }
  });
  return () => void (still.current = true);
}
