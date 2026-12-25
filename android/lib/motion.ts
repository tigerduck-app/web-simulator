/** Counts what still moves outside CSS, for whoever waits until the screen is still. */
export function busy(step: 1 | -1) {
  const page = window as { __busy?: number };
  page.__busy = (page.__busy ?? 0) + step;
}

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
/** Also true while the simulator is placed on a screen at once, for a host or a shot. */
export const isInstant = () => reduced.matches || document.documentElement.dataset.instant !== undefined;

/** Compose's springs, as the app names them: a damping ratio and a stiffness. */
export const SPRINGS = {
  /** `spring()`, which the app gives a swiped row that goes back. */
  plain: { damping: 1, stiffness: 1500 },
  /** Material's motion scheme, the standard one: what moves a little, and what only fades. */
  fastSpatial: { damping: 0.9, stiffness: 1400 },
  fastEffects: { damping: 1, stiffness: 3800 },
} as const;
export type Spring = (typeof SPRINGS)[keyof typeof SPRINGS];

/** How far a spring still is from its end after `seconds`, from 1 to 0, let go at rest. */
export function springLeft({ damping, stiffness }: Spring, seconds: number): number {
  const speed = Math.sqrt(stiffness);
  if (damping >= 1) return Math.exp(-speed * seconds) * (1 + speed * seconds);
  const swing = speed * Math.sqrt(1 - damping ** 2);
  return Math.exp(-damping * speed * seconds) * (Math.cos(swing * seconds) + ((damping * speed) / swing) * Math.sin(swing * seconds));
}

/** Seconds until a spring rests, to a thousandth of its way. */
function restOf(spring: Spring): number {
  let seconds = 0;
  for (let t = 0; t < 2; t += 1 / 120) if (Math.abs(springLeft(spring, t)) > 0.001) seconds = t;
  return seconds + 1 / 60;
}

/** A spring as an easing for CSS and the Web Animations API, which the browser can run beside the page's own work. */
export function springTiming(spring: Spring): { duration: number; easing: string } {
  const seconds = restOf(spring);
  const points = Array.from({ length: 41 }, (_, i) => +(1 - (i === 40 ? 0 : springLeft(spring, (seconds * i) / 40))).toFixed(4));
  return { duration: seconds * 1000, easing: `linear(${points.join()})` };
}

/** Lets a value run from one place to another, on a spring or in so many `ms`, and tells each frame where it is. Returns what stops it there. */
export function run(from: number, to: number, at: (value: number) => void, { spring, ms = 0, isLinear, onEnd }: { spring?: Spring; ms?: number; isLinear?: boolean; onEnd?: () => void }): () => void {
  if (isInstant()) {
    at(to);
    onEnd?.();
    return () => {};
  }
  const lasts = spring ? restOf(spring) * 1000 : ms;
  const began = performance.now();
  let frame = 0;
  busy(1);
  const stop = () => {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    busy(-1);
  };
  const step = (now: number) => {
    const gone = Math.max(0, now - began);
    if (gone >= lasts) {
      at(to);
      stop();
      onEnd?.();
      return;
    }
    at(spring ? to + (from - to) * springLeft(spring, gone / 1000) : from + (to - from) * (isLinear ? gone / lasts : fastOutSlowIn(gone / lasts)));
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return stop;
}

/** Compose's default easing, cubic-bezier(0.4, 0, 0.2, 1). */
export function fastOutSlowIn(share: number): number {
  let [low, high] = [0, 1];
  for (let i = 0; i < 16; i += 1) {
    const t = (low + high) / 2;
    if (3 * (1 - t) ** 2 * t * 0.4 + 3 * (1 - t) * t ** 2 * 0.2 + t ** 3 < share) low = t;
    else high = t;
  }
  const t = (low + high) / 2;
  return 3 * (1 - t) * t ** 2 + t ** 3;
}
