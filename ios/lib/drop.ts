/*
 * The drop of glass that iOS lifts a segmented control's thumb into, measured from the app at 60 frames a second:
 * a tap from one half to the other, 185 pt, twelve times. The side that goes first went the same way each time; the
 * other side and the height differed, and these are the middle.
 */
const FRAME = 1 / 60;

/** How far the side that goes first has come, of its way. */
const LEAD = [0, 0.045, 0.128, 0.234, 0.35, 0.462, 0.567, 0.661, 0.744, 0.814, 0.872, 0.918, 0.955, 0.984, 1.006, 1.015, 1.019, 1.019, 1.019, 1.017, 1.016, 1.015, 1.015, 1.011, 1.008, 1.007, 1.005, 1.004, 1.002, 1.002, 1.001, 1, 1, 1, 1, 1, 1, 1, 0.999, 0.999, 0.998, 0.998, 0.998, 0.998, 0.998, 0.999, 0.999, 0.999, 1, 1, 1, 1, 1, 1, 0.999, 0.999, 0.999, 0.999, 1];
/** And the side that follows it, which the glass stretches. */
const TRAIL = [0, 0.034, 0.097, 0.181, 0.276, 0.374, 0.464, 0.535, 0.593, 0.638, 0.67, 0.692, 0.706, 0.717, 0.733, 0.763, 0.799, 0.843, 0.883, 0.917, 0.949, 0.976, 1.001, 1.022, 1.036, 1.045, 1.056, 1.06, 1.064, 1.064, 1.063, 1.061, 1.057, 1.051, 1.047, 1.043, 1.039, 1.034, 1.028, 1.024, 1.02, 1.014, 1.01, 1.006, 1.002, 1, 0.998, 0.996, 0.995, 0.995, 0.995, 0.995, 0.995, 0.995, 0.995, 0.996, 0.997, 0.997, 1];
/** How far the drop reaches above and below the thumb, in points, going right and going left. */
const SWELL = [0, 0.65, 1.77, 2.8, 4.1, 5.5, 6.35, 6.65, 6.75, 6.7, 6.55, 6.3, 5.95, 5.6, 5.1, 4.35, 3.4, 2.55, 1.9, 1.5, 1.4, 1.45, 1.5, 1.52, 1.55, 1.57, 1.6, 1.6, 1.57, 1.54, 1.5, 1.46, 1.41, 1.36, 1.28, 1.2, 1.13, 1.06, 0.98, 0.9, 0.82, 0.74, 0.66, 0.58, 0.5, 0.44, 0.38, 0.33, 0.28, 0.24, 0.21, 0.18, 0.15, 0.13, 0.11, 0.09, 0.07, 0.04, 0];
const SWELL_LEFT = [0, 0.69, 1.65, 2.7, 3.85, 5.1, 5.85, 6.08, 6.1, 6.04, 5.92, 5.74, 5.54, 5.34, 5.12, 4.7, 4.05, 3.5, 2.95, 2.4, 2, 1.9, 1.9, 1.91, 1.92, 1.92, 1.92, 1.91, 1.9, 1.88, 1.8, 1.73, 1.66, 1.57, 1.48, 1.4, 1.3, 1.19, 1.07, 0.97, 0.86, 0.75, 0.64, 0.53, 0.44, 0.36, 0.3, 0.25, 0.22, 0.2, 0.18, 0.17, 0.15, 0.13, 0.12, 0.1, 0.08, 0.04, 0];
/** How much of the thumb's own colour is left. */
const FILL = [1, 0.74, 0.71, 0.66, 0.48, 0.3, 0.18, 0.1, 0.06, 0.02, 0, 0, 0, 0, 0, 0, 0.03, 0.12, 0.22, 0.3, 0.4, 0.48, 0.56, 0.64, 0.7, 0.72, 0.72, 0.72, 0.72, 0.73, 0.75, 0.78, 0.81, 0.85, 0.89, 0.92, 0.95, 0.97, 0.98, 1];

/*
 * The tab bar's drop, which shows what lies under it in the accent colour: a tap from the first tab to the third,
 * every 40 ms. It flattens as it stretches, and the whole bar swells with it.
 */
const TAB_FRAME = 0.04;
const TAB_LEAD = [0, 0.11, 0.36, 0.62, 0.92, 1.08, 1.18, 1.25, 1.285, 1.3, 1.29, 1.255, 1.19, 1.135, 1.08, 1.05, 1.03, 1.015, 1.005, 1];
const TAB_TRAIL = [0, 0.08, 0.25, 0.44, 0.67, 0.79, 0.865, 0.92, 0.948, 0.958, 0.957, 0.951, 0.955, 0.965, 0.983, 0.993, 0.998, 1];
const TAB_HEIGHT = [0, 3.6, 4, 3.7, 0.9, -1.5, -4.1, -6, -7.3, -8, -7, -4.4, 0.9, 0.3, -3, -4, -2.5, -1, 0];
const BAR = [0, 0.1, 0.42, 0.72, 0.94, 1, 1, 0.97, 0.95, 0.92, 0.8, 0.56, 0.22, -0.02, -0.1, -0.1, -0.05, 0];
/** Under a finger that stays, the drop comes faster, and rises above its height before it rests: sides as shares of their way, and points. */
const HELD_LEAD = [0, 0.245, 0.518, 0.757, 0.888, 0.963, 0.999, 1.012, 1.014, 1.013, 1.009, 1.005, 1.002, 1.002, 1, 1, 1, 1, 1, 1.001, 1.002, 1.002, 1.002, 1];
const HELD_TRAIL = [0, 0.215, 0.454, 0.687, 0.845, 0.931, 0.966, 0.986, 1.007, 1.025, 1.044, 1.05, 1.054, 1.052, 1.045, 1.038, 1.03, 1.022, 1.016, 1.011, 1.007, 1.003, 1.002, 1];
const HELD_HEIGHT = [0, 2.4, 4.1, 5.7, 9.9, 11.9, 11.4, 12.4, 16.5, 21.6, 25.4, 28.2, 29.7, 29.7, 29, 28.1, 26.5, 24.9, 23.3, 22, 20.9, 20.5, 20.1, 19.8];
/** What is left of a dragged drop's size after it is let go. */
const TAB_LETS_GO = [1, 0.6, 0.27, 0.06, -0.05, -0.07, -0.04, 0];
export const TAB_UP = 0.36;
export const TAB_END = 0.76;
/** A drop under a finger has come to rest. */
export const TAB_HELD = 0.92;
/** What a still drop is wider and higher than its tab, and the bar larger than itself. */
export const TAB_WIDER = 19.8;
export const BAR_SWELLS = 0.042;

function at(curve: number[], seconds: number, frame = FRAME): number {
  const place = Math.max(0, seconds / frame);
  const i = Math.floor(place);
  if (i >= curve.length - 1) return curve[curve.length - 1];
  return curve[i] + (curve[i + 1] - curve[i]) * (place - i);
}

/** A drop stays up this long at least, and as long as the finger does. */
export const UP = 0.2;
export const END = 0.967;

export interface Sides { left: number; right: number }

/** The drop on its way between two places, `seconds` after the touch. */
export function between(from: Sides, to: Sides, seconds: number): Sides {
  const right = to.left + to.right >= from.left + from.right;
  return {
    left: from.left + (to.left - from.left) * at(right ? TRAIL : LEAD, seconds),
    right: from.right + (to.right - from.right) * at(right ? LEAD : TRAIL, seconds),
  };
}

/** The drop back in a thumb's place, from wherever it was when the finger let go. */
export function settled(from: Sides, to: Sides, seconds: number): Sides {
  const left = (1 - at(TRAIL, seconds)) / (1 - at(TRAIL, UP));
  return { left: to.left + (from.left - to.left) * left, right: to.right + (from.right - to.right) * left };
}

export const look = (seconds: number, left: boolean) => ({ swell: at(left ? SWELL_LEFT : SWELL, seconds), fill: at(FILL, seconds) });

export function tabBetween(from: Sides, to: Sides, seconds: number, held = false): Sides {
  const [first, second] = held ? [HELD_LEAD, HELD_TRAIL] : [TAB_LEAD, TAB_TRAIL];
  const right = to.left + to.right >= from.left + from.right;
  return {
    left: from.left + (to.left - from.left) * at(right ? second : first, seconds, TAB_FRAME),
    right: from.right + (to.right - from.right) * at(right ? first : second, seconds, TAB_FRAME),
  };
}
export const tabLook = (seconds: number) => ({
  height: at(TAB_HEIGHT, seconds, TAB_FRAME),
  bar: at(BAR, seconds, TAB_FRAME),
  fill: seconds < TAB_UP ? Math.max(0, 1 - seconds / 0.13) : Math.min(1, Math.max(0, (seconds - TAB_UP - 0.09) / 0.1)),
});
export const tabHeld = (seconds: number) => ({ height: at(HELD_HEIGHT, seconds, TAB_FRAME), bar: seconds < 0.2 ? at(BAR, seconds, TAB_FRAME) : 1, fill: Math.max(0, 1 - seconds / 0.13) });
export const tabLetsGo = (seconds: number) => at(TAB_LETS_GO, seconds - TAB_UP, TAB_FRAME);
/** A drop that rises where it is, before the finger drags it. */
export const rises = (seconds: number) => 1 - (1 + 21 * seconds) * Math.exp(-21 * seconds);
