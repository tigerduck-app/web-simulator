import { JSAnimation, type MotionValue, type Transition } from 'motion/react';

/** `kick`: starts at this share of the way per second, as some of UIKit's do. */
type Spring = Transition & { kick?: number };

/**
 * SwiftUI's `spring(response:dampingFraction:)` for a unit mass: stiffness (2π/response)²,
 * damping 4π·dampingFraction/response.
 */
function swiftSpring(response: number, dampingFraction: number): Spring {
  return {
    type: 'spring',
    stiffness: (2 * Math.PI / response) ** 2,
    damping: (4 * Math.PI * dampingFraction) / response,
    mass: 1,
  };
}

/**
 * Every animation the phone runs, so they can be tuned together. Each is the TigerDuck iOS app's
 * own where it sets one (swift/TigerDuck, read-only reference) and iOS 26's system timing where
 * the app leaves it to UIKit; the comments say which. Those of UIKit are fitted to recordings of the app
 * (fidelity/motion.mjs), which they follow to a fraction of a point.
 */
export const SPRINGS = {
  /** The app's `Animation.smoothSpring` (UI/Theme/Animation+Spring.swift): spring(response: 0.35, dampingFraction: 0.8). */
  smooth: swiftSpring(0.35, 0.8),
  /** The app's `Animation.quickSpring`: spring(response: 0.25, dampingFraction: 0.7). */
  quick: swiftSpring(0.25, 0.7),
  /**
   * A marked, ignored or archived assignment leaving the list: the app's
   * `.snappy(duration: 0.28, extraBounce: 0)` (HomeViewModel, UpcomingAssignmentsView), a spring of
   * response 0.28 with SwiftUI's snappy bounce of 0.15.
   */
  listChange: swiftSpring(0.28, 0.85),
  /** SwiftUI's `.snappy`: a spring of half a second with a bounce of 0.15. */
  snappy: swiftSpring(0.5, 0.85),
  /** The calendar's month turn: the app's `Animation.pageTurn`, `.smooth(duration: 0.4)` (no bounce). */
  pageTurn: swiftSpring(0.4, 1),
  /** The browser's bars as they shrink: the app's `.smooth(duration: 0.35)` (TigerDuckBrowserView). */
  bars: swiftSpring(0.35, 1),
  /** The time machine's return to now: the app's `.bouncy(duration: 0.6)` (TimeSliderViewModel.returnToNow), bounce 0.3. */
  returnToNow: swiftSpring(0.6, 0.7),
  /** UINavigationController's push and pop. */
  navigation: { ...swiftSpring(0.3, 1), kick: 8.77 },
  /** A released swipe back finishes or returns, carrying the finger's speed. */
  swipeBack: swiftSpring(0.3, 0.85),
  /** UISheetPresentationController presenting, dismissing and changing detent. */
  sheet: swiftSpring(0.344, 1),
  /** A swipe row settling open or closed. */
  swipe: swiftSpring(0.505, 1),
  /** A pulled list row that makes up for its way behind a finger that rests. */
  swipeFollows: swiftSpring(0.03, 1),
  /** The first of a row's buttons that takes the room of the others. */
  swipeTakes: swiftSpring(0.13, 1),
  /** A held element comes off the page, and back (UIContextMenuInteraction). */
  lift: { ...swiftSpring(0.3, 0.8), kick: 7 },
  lower: swiftSpring(0.37, 0.8),
  /** It becomes the page over its menu, and the page it again. */
  peek: swiftSpring(0.298, 0.81),
  /** The page goes dim under it. */
  dim: swiftSpring(0.29, 0.86),
  /** Its menu comes out of it, and goes back. */
  menuOut: swiftSpring(0.3, 0.78),
  menuBack: swiftSpring(0.224, 1),
  /** The button of a swiped row as it appears. */
  swipeButton: swiftSpring(0.55, 0.7),
  /** A page that UIKit scrolls by itself, `setContentOffset(_:animated:)`. In milliseconds, which `JSAnimation` counts in. */
  settle: { type: 'keyframes', duration: 305, ease: [0.37, 0, 0.63, 1] },
  /** A card that opens over the one beside it: iOS moves it with its own timing, though the app names a spring. */
  card: { type: 'keyframes', duration: 470, ease: [0.25, 0.1, 0.25, 1] },
  /** That one, as it fades under it. */
  covered: { type: 'keyframes', duration: 278, ease: [0.25, 0.1, 0.25, 1] },
  /** A page whose own `scrollsToTop` answers a tap on the time. */
  toTop: { ...swiftSpring(0.5, 1.057), kick: 10.4 },
  /** A pulled list springing back after release (UIScrollView's bounce). */
  rubber: { ...swiftSpring(0.589, 1), kick: 8.86 },
} satisfies Record<string, Spring>;

export type SpringName = keyof typeof SPRINGS;

const reducedQuery =
  typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : undefined;

/** Also true while the simulator is placed on a screen at once, for a host or a shot. */
export function prefersReducedMotion(): boolean {
  return (reducedQuery?.matches ?? false) || document.documentElement.dataset.instant !== undefined;
}

/** Counts what still moves outside CSS, for whoever waits until the screen is still. */
export function busy(step: 1 | -1) {
  const page = window as { __busy?: number };
  page.__busy = (page.__busy ?? 0) + step;
}

/** The named spring, or an instant change when the visitor asks for reduced motion. */
export function spring(name: SpringName): Spring {
  return prefersReducedMotion() ? { duration: 0 } : SPRINGS[name];
}

/** iOS's rubber band: the farther past the edge, the less the content follows. */
export function rubberBand(distance: number, dimension: number, constant = 0.55): number {
  const sign = Math.sign(distance);
  const d = Math.abs(distance);
  return sign * (1 - 1 / ((d * constant) / dimension + 1)) * dimension;
}

/** How far past the edge a finger is that has pulled the content by this much. */
export const unband = (pulled: number, dimension: number, constant = 0.55) => (pulled * dimension) / (constant * (dimension - Math.abs(pulled)));

type Options = Spring & { velocity?: number; onComplete?: () => void };
/** Of the way and of the speed: iOS lets a spring rest when no pixel would move any more. */
const REST = 0.0005;

/**
 * Runs one value animation on a motion value. Motion's own `animate` also handles elements and
 * sequences, which the phone never uses and which triple the library's share of the bundle.
 * Without a `velocity` it carries on only the speed of an animation it interrupts: a value
 * just moved with `set`, as a pushed page placed off screen, would report that jump as speed.
 */
export function animateTo(value: MotionValue<number>, to: number, options: Options): Promise<void> {
  const way = to - value.get();
  // Read before `start`, which stops the running animation first.
  const { onComplete, kick = 0, velocity = value.isAnimating() ? value.getVelocity() : kick * way, ...transition } = options;
  const far = Math.abs(way) + Math.abs(velocity) / 10 || 1;
  if (transition.duration === 0 || (!way && !velocity)) {
    value.stop();
    value.set(to);
    onComplete?.();
    return Promise.resolve();
  }
  busy(1);
  const run = value.start(
    (complete) =>
      new JSAnimation({
        keyframes: [value.get(), to],
        velocity,
        restDelta: far * REST,
        restSpeed: far * REST * 20,
        ...transition,
        motionValue: value,
        onUpdate: (latest: number) => value.set(latest),
        onComplete: () => {
          complete();
          onComplete?.();
        },
      } as ConstructorParameters<typeof JSAnimation<number>>[0])
  );
  // The promise of an animation that another one interrupts never settles.
  let counted = true;
  const rest = () => {
    if (counted) busy(-1);
    counted = false;
    off();
  };
  const off = value.on('animationCancel', rest);
  return run.finally(rest);
}

/** Lets what stands `by` off its place, for the layout has just moved it, spring there with the speed it had. */
export function animateFrom(value: MotionValue<number>, by: number, options: Options): void {
  const velocity = value.isAnimating() ? value.getVelocity() : 0;
  value.jump(value.get() + by);
  void animateTo(value, 0, { ...options, velocity });
}

/** A fling that slows to a stop as UIScrollView's, bouncing back inside `min`..`max` on the spring of a pulled list. */
export function decay(value: MotionValue<number>, options: { velocity: number; min: number; max: number }): void {
  const { stiffness, damping } = SPRINGS.rubber;
  value.start(
    (complete) =>
      new JSAnimation({
        keyframes: [value.get()],
        power: 0.5,
        timeConstant: 500,
        bounceStiffness: stiffness,
        bounceDamping: damping,
        restDelta: 0.5,
        ...options,
        type: 'inertia',
        motionValue: value,
        onUpdate: (latest: number) => value.set(latest),
        onComplete: complete,
      } as ConstructorParameters<typeof JSAnimation<number>>[0])
  );
}
