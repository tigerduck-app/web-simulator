/*
 * The drop of glass that iOS lifts a segmented control's thumb into, measured from the app at 60 frames a second:
 * a tap from one half to the other, 185 pt, twelve times. The side that goes first went the same way each time; the
 * other side and the height differed, and these are the middle.
 */
const FRAME = 1 / 60;

/** How far the side that goes first has come, of its way. */
const LEAD = [0, 0.045, 0.128, 0.234, 0.35, 0.462, 0.567, 0.661, 0.744, 0.814, 0.872, 0.918, 0.955, 0.984, 1.006, 1.015, 1.019, 1.019, 1.019, 1.017, 1.016, 1.015, 1.015, 1.011, 1.008, 1.007, 1.005, 1.004, 1.002, 1.002, 1.001, 1, 1, 1, 1, 1, 1, 1, 0.999, 0.999, 0.998, 0.998, 0.998, 0.998, 0.998, 0.999, 0.999, 0.999, 1, 1, 1, 1, 1, 1, 0.999, 0.999, 0.999, 0.999, 1];
/** And the side that follows it, which the glass stretches. */
const TRAIL = [0, 0.034, 0.097, 0.181, 0.276, 0.374, 0.464, 0.535, 0.593, 0.638, 0.67, 0.692, 0.706, 0.717, 0.733, 0.763, 0.799, 0.836, 0.883, 0.917, 0.945, 0.973, 1.001, 1.022, 1.036, 1.045, 1.056, 1.06, 1.064, 1.064, 1.063, 1.061, 1.057, 1.051, 1.047, 1.043, 1.039, 1.034, 1.028, 1.024, 1.02, 1.014, 1.01, 1.006, 1.002, 1, 0.998, 0.996, 0.995, 0.995, 0.995, 0.995, 0.995, 0.995, 0.995, 0.996, 0.997, 0.997, 1];
/** How far the drop reaches above and below the thumb, in points, going right and going left. */
const SWELL = [0, 0.65, 1.77, 2.8, 4.1, 5.5, 6.35, 6.65, 6.75, 6.7, 6.55, 6.3, 5.95, 5.6, 5.1, 4.35, 3.4, 2.55, 1.9, 1.5, 1.4, 1.45, 1.5, 1.52, 1.55, 1.57, 1.6, 1.6, 1.57, 1.54, 1.5, 1.46, 1.41, 1.36, 1.28, 1.2, 1.13, 1.06, 0.98, 0.9, 0.82, 0.74, 0.66, 0.58, 0.5, 0.44, 0.38, 0.33, 0.28, 0.24, 0.21, 0.18, 0.15, 0.13, 0.11, 0.09, 0.07, 0.04, 0];
const SWELL_LEFT = [0, 0.69, 1.65, 2.7, 3.85, 5.1, 5.85, 6.08, 6.1, 6.04, 5.92, 5.74, 5.54, 5.34, 5.12, 4.7, 4.05, 3.5, 2.95, 2.4, 2, 1.9, 1.9, 1.91, 1.92, 1.92, 1.92, 1.91, 1.9, 1.88, 1.8, 1.73, 1.66, 1.57, 1.48, 1.4, 1.3, 1.19, 1.07, 0.97, 0.86, 0.75, 0.64, 0.53, 0.44, 0.36, 0.3, 0.25, 0.22, 0.2, 0.18, 0.17, 0.15, 0.13, 0.12, 0.1, 0.08, 0.04, 0];
/** How much of the thumb's own colour is left. */
const FILL = [1, 0.74, 0.71, 0.66, 0.48, 0.3, 0.18, 0.1, 0.06, 0.02, 0, 0, 0, 0, 0, 0, 0.03, 0.12, 0.22, 0.3, 0.4, 0.48, 0.56, 0.64, 0.7, 0.72, 0.72, 0.72, 0.72, 0.73, 0.75, 0.78, 0.81, 0.85, 0.89, 0.92, 0.95, 0.97, 0.98, 1];

/** A tap on a tab: when the drop begins to settle, and every 60th of a second its sides, how far it reaches above and
 * below the tab in points, and how far the whole bar swells with it. */
/** `up` is when the finger's effect ends, `greys` when the glass begins to turn into the grey of the chosen tab. */
interface Tap { up: number; greys: number; lead: number[]; trail: number[]; swell: number[]; bar: number[] }
/*
 * The tab bar's drop, which shows what lies under it in the accent colour. It flattens as it stretches. Measured from
 * the first tab to the third and back. The app builds a tab's page on the first visit, and learns only after that that
 * the finger is gone, so the drop goes on longer, in some recordings by more than here. The middle of 4 first visits and of 11 later ones.
 */
export const FIRST_VISIT: Tap = {
  up: 0.36,
  greys: 0.335,
  lead: [0, 0.014, 0.068, 0.165, 0.284, 0.416, 0.546, 0.665, 0.781, 0.882, 0.971, 1.046, 1.103, 1.152, 1.193, 1.222, 1.247, 1.256, 1.254, 1.245, 1.23, 1.209, 1.181, 1.153, 1.125, 1.101, 1.081, 1.064, 1.051, 1.039, 1.031, 1.024, 1.019, 1.014, 1.01, 1.005, 1.003, 1.001, 1.001, 0.998, 0.996, 0.995, 0.995, 0.995, 0.994, 0.994, 0.994, 0.994, 0.994, 0.995, 0.995, 0.995, 0.996, 0.996, 0.997, 0.997, 0.997, 0.998, 0.998, 0.999, 1],
  trail: [0, 0.008, 0.045, 0.11, 0.196, 0.291, 0.385, 0.476, 0.563, 0.638, 0.707, 0.763, 0.807, 0.847, 0.877, 0.897, 0.918, 0.933, 0.94, 0.946, 0.949, 0.952, 0.958, 0.967, 0.973, 0.981, 0.988, 0.991, 0.993, 0.995, 0.997, 0.997, 0.998, 0.998, 0.998, 0.999, 0.999, 0.999, 0.999, 1, 0.999, 1, 1, 1, 1, 1, 1, 1, 1.001, 1.001, 1.001, 1.001, 1.001, 1.001, 1.001, 1.001, 1.001, 1.001, 1.001, 1.001, 1],
  swell: [0, 0.15, 0.7, 1.36, 1.9, 2.34, 2.49, 2.27, 1.81, 1.33, 0.77, 0.19, -0.41, -1.07, -1.66, -2.08, -2.28, -2.19, -1.95, -1.37, -0.59, -0.08, 0.05, 0.04, 0.02, -0.18, -0.33, -0.43, -0.46, -0.66, -0.71, -0.73, -0.71, -0.55, -0.51, -0.42, -0.14, -0.03, -0.02, 0.07, 0.2, 0.29, 0.34, 0.34, 0.34, 0.34, 0.33, 0.33, 0.33, 0.33, 0.33, 0.32, 0.31, 0.3, 0.28, 0.26, 0.25, 0.24, 0.23, 0.21, 0],
  bar: [0, -0.001, 0.09, 0.228, 0.356, 0.516, 0.646, 0.765, 0.857, 0.908, 0.95, 0.978, 0.99, 0.992, 0.99, 0.964, 0.926, 0.868, 0.703, 0.559, 0.429, 0.283, 0.172, 0.118, 0.098, 0.006, -0.055, -0.087, -0.092, -0.095, -0.091, -0.081, -0.074, -0.053, -0.04, -0.036, -0.008, -0.007, -0.004, -0.004, -0.004, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};
export const VISIT: Tap = {
  up: 0.2,
  greys: 0.25,
  lead: [0, 0.006, 0.041, 0.129, 0.2525, 0.394, 0.51, 0.641, 0.758, 0.868, 0.97, 1.038, 1.085, 1.116, 1.135, 1.14, 1.138, 1.126, 1.111, 1.094, 1.076, 1.061, 1.045, 1.032, 1.02, 1.018, 1.012, 1.009, 1.006, 1.003, 1.002, 1.001, 0.999, 0.999, 0.998, 0.998, 0.998, 0.998, 0.998, 0.998, 0.999, 0.999, 0.999, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  trail: [0, 0.004, 0.03, 0.099, 0.192, 0.302, 0.372, 0.467, 0.56, 0.643, 0.719, 0.776, 0.824, 0.859, 0.883, 0.893, 0.9, 0.906, 0.915, 0.929, 0.942, 0.957, 0.97, 0.978, 0.986, 0.997, 1.003, 1.008, 1.012, 1.016, 1.018, 1.019, 1.019, 1.017, 1.016, 1.015, 1.014, 1.012, 1.011, 1.009, 1.008, 1.006, 1.005, 1.004, 1.003, 1.003, 1.002, 1.002, 1.001, 1.001, 1.001, 1, 1],
  swell: [0, 0.09, 0.51, 1.39, 2.24, 2.83, 3.04, 2.96, 2.56, 2.06, 1.56, 1.25, 1.06, 1.23, 1.43, 1.53, 1.41, 0.97, 0.49, -0.05, -0.33, -0.45, -0.41, -0.34, -0.22, 0.08, 0.51, 0.86, 1.17, 1.04, 1.05, 1.23, 1.33, 1.33, 1.29, 1.23, 1.09, 0.93, 0.88, 0.8, 0.66, 0.58, 0.48, 0.38, 0.31, 0.25, 0.21, 0.17, 0.16, 0.15, 0.08, 0.05, 0],
  bar: [0, 0, 0.001, 0.155, 0.312, 0.477, 0.598, 0.704, 0.804, 0.868, 0.907, 0.862, 0.771, 0.642, 0.488, 0.379, 0.233, 0.142, 0.093, 0.061, -0.011, -0.067, -0.072, -0.077, -0.077, -0.079, -0.066, -0.056, -0.049, -0.036, -0.021, -0.004, -0.003, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};
/** Going right it swings out less. */
export const VISIT_RIGHT: Tap = {
  up: 0.2,
  greys: 0.25,
  lead: [0, 0.005, 0.058, 0.153, 0.27, 0.401, 0.531, 0.651, 0.763, 0.868, 0.946, 1.012, 1.057, 1.086, 1.108, 1.118, 1.12, 1.12, 1.11, 1.092, 1.076, 1.063, 1.051, 1.04, 1.031, 1.024, 1.018, 1.013, 1.009, 1.005, 1.002, 1, 1, 0.999, 0.998, 0.998, 0.998, 0.998, 0.998, 0.998, 0.998, 0.998, 0.998, 0.999, 0.999, 0.999, 0.999, 1, 1, 1, 1, 1, 1],
  trail: [0, 0.004, 0.044, 0.107, 0.191, 0.287, 0.379, 0.471, 0.557, 0.634, 0.703, 0.757, 0.802, 0.838, 0.865, 0.88, 0.887, 0.898, 0.91, 0.923, 0.936, 0.949, 0.961, 0.971, 0.982, 0.99, 0.999, 1.008, 1.012, 1.017, 1.023, 1.024, 1.025, 1.024, 1.023, 1.022, 1.021, 1.02, 1.018, 1.016, 1.014, 1.013, 1.011, 1.008, 1.005, 1.004, 1.003, 1.002, 1.002, 1.002, 1.001, 1.001, 1],
  swell: [0, 0.02, 0.83, 1.64, 1.95, 2.62, 3.23, 2.92, 2.53, 2.1, 1.52, 1.41, 1.22, 1.33, 1.35, 1.44, 1.45, 1.29, 0.79, 0.13, -0.32, -0.47, -0.6, -0.7, -0.63, -0.34, 0.09, 0.67, 1.02, 1.32, 1.47, 1.67, 1.68, 1.68, 1.68, 1.66, 1.63, 1.56, 1.48, 1.33, 1.18, 1.01, 0.84, 0.6, 0.57, 0.44, 0.27, 0.23, 0.21, 0.17, 0.06, 0.02, 0],
  bar: [0, 0, 0.001, 0.17, 0.324, 0.48, 0.617, 0.723, 0.822, 0.857, 0.815, 0.732, 0.609, 0.513, 0.375, 0.292, 0.173, 0.118, 0.046, 0.03, -0.011, -0.074, -0.076, -0.077, -0.075, -0.071, -0.056, -0.048, -0.036, -0.027, -0.004, -0.001, -0.001, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};
/** Under a finger that stays, the drop rises above its height before it rests: the middle of 4 recordings, sides as shares of their way, and points. */
const HELD_LEAD = [0, 0.013, 0.039, 0.108, 0.221, 0.333, 0.444, 0.553, 0.65, 0.723, 0.787, 0.842, 0.891, 0.928, 0.954, 0.973, 0.987, 0.996, 1.002, 1.006, 1.009, 1.01, 1.01, 1.009, 1.008, 1.006, 1.005, 1.004, 1.003, 1.002, 1.001, 1, 1, 1, 1, 0.999, 0.999, 0.999, 0.999, 0.999, 0.999, 0.999, 0.999, 1, 1, 1, 1, 1, 1.001, 1.001, 1.001, 1.001, 1.001, 1.001, 1.001, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
const HELD_TRAIL = [0, 0.013, 0.034, 0.092, 0.183, 0.272, 0.376, 0.473, 0.585, 0.671, 0.745, 0.807, 0.869, 0.913, 0.94, 0.957, 0.969, 0.978, 0.986, 0.993, 1.001, 1.009, 1.018, 1.028, 1.036, 1.042, 1.047, 1.051, 1.053, 1.055, 1.056, 1.055, 1.054, 1.052, 1.049, 1.047, 1.044, 1.041, 1.038, 1.035, 1.032, 1.028, 1.025, 1.021, 1.018, 1.015, 1.013, 1.011, 1.009, 1.008, 1.006, 1.005, 1.004, 1.003, 1.003, 1.002, 1.002, 1.001, 1.001, 1.001, 1, 1, 1, 1, 1, 1, 1];
const HELD_HEIGHT = [0, 0.4, 1.1, 2.3, 3.5, 4.4, 4.9, 5.2, 6, 7.2, 9.4, 11.9, 14, 15.2, 15, 14.5, 14, 13.7, 14.1, 14.9, 16.1, 17.8, 19.8, 22, 24, 25.6, 26.9, 28, 29, 30, 30.5, 30.9, 30.9, 30.8, 30.5, 30.1, 29.7, 29.3, 28.7, 28.1, 27.4, 26.6, 25.9, 25.2, 24.5, 23.9, 23.2, 22.6, 22.4, 21.8, 21.2, 21, 20.9, 20.8, 20.8, 20.9, 20.9, 20.8, 20.8, 20.8, 20.8, 20.7, 20.7, 20.6, 19.6, 20.1, 20.2];
/** The bar meanwhile: it swells at once, and rests a little smaller. */
const HELD_BAR = [0, 0.008, 0.03, 0.141, 0.293, 0.429, 0.561, 0.677, 0.784, 0.872, 0.937, 0.981, 1.005, 1.011, 1.008, 1, 0.989, 0.977, 0.964, 0.954, 0.945, 0.937, 0.936, 0.936, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.937, 0.936, 0.936, 0.936, 0.936, 0.936, 0.936, 0.936, 0.936, 0.937, 0.937, 0.936, 0.936, 0.936, 0.936];
/**
 * What is left of a held drop after it is let go, in the bar's own points: of what it is wider and higher, and, going
 * back more slowly, of how far its middle is from the tab's; and of the bar's size. From eight recordings.
 */
const WIDTH_LEFT = [1, 0.846, 0.717, 0.605, 0.509, 0.372, 0.27, 0.209, 0.17, 0.144, 0.122, 0.1, 0.077, 0.055, 0.035, 0.018, 0.008, 0.005, 0.005, 0.003, 0];
const HIGH_LEFT = [1, 0.945, 0.815, 0.67, 0.505, 0.395, 0.3, 0.205, 0.135, 0.08, 0.048, 0.022, 0, -0.018, -0.025, -0.02, -0.013, -0.008, -0.005, 0];
const MIDDLE_LEFT = [1, 0.97, 0.906, 0.811, 0.694, 0.574, 0.49, 0.438, 0.399, 0.367, 0.338, 0.308, 0.277, 0.244, 0.21, 0.175, 0.142, 0.113, 0.086, 0.06, 0.04, 0.02, 0.01, 0.003, 0];
const BAR_LEFT = [1, 0.97, 0.865, 0.75, 0.595, 0.45, 0.33, 0.2, 0.12, 0.055, 0.028, -0.012, -0.05, -0.09, -0.098, -0.095, -0.091, -0.082, -0.06, -0.045, -0.034, -0.01, 0];
/** The app builds a tab's page on the first visit, and learns only after that, in seconds, that the finger is gone. */
export const LEARNS = 0.22;
/** And how long that takes. */
export const TAB_SETTLES = 0.42;
/** A drop under a finger has come to rest. */
export const TAB_HELD = 1.1;
/** What a still drop is wider than its tab in the bar and higher on the screen, and the bar larger than itself. */
export const TAB_WIDER = 17;
export const TAB_HIGHER = 19.6;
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

/*
 * The thumb under the finger that drags it, from two recordings of one way: the drop rises, and the side that comes
 * last falls behind by some points, every other 60th of a second. The longer it is, the less high.
 * shortcut: that side does not know how fast the finger goes, as only one pace was recorded.
 */
const RISES = [0, 0.055, 0.21, 0.35, 0.48, 0.59, 0.7, 0.77, 0.825, 0.85, 0.86, 0.94, 1];
const FALLS_BEHIND = [0, 2.4, 7.6, 10.6, 14.6, 17.1, 20.9, 22.6, 22.5, 21.2, 19.7, 18.5, 17.6, 16.8, 16, 15, 14, 13, 12, 11, 9.8, 9, 7.7, 6.2, 4.7, 3, 1.3, 0.4, 0.2, 0.8, 1.9, 3.2, 4.3, 6.4, 7.6, 8.9];
export const BEHIND_FOR = (FALLS_BEHIND.length - 1) * 2 * FRAME;
/** What is left, once the finger is gone, of how far the drop reaches past the thumb, of the way it still has, and of its height. */
const REACH_LEFT = [1, 0.93, 0.83, 0.625, 0.43, 0.33, 0.244, 0.19, 0.16, 0.13, 0.025, 0.006, 0, -0.01, -0.02, -0.02, -0.012, 0];
const WAY_LEFT = [1, 1, 0.97, 0.91, 0.77, 0.68, 0.61, 0.54, 0.47, 0.386, 0.33, 0.285, 0.215, 0.177, 0.15, 0.127, 0.1, 0.076, 0.05, 0.03, 0.02, 0.01, 0];
const HEIGHT_LEFT = [1, 0.91, 0.82, 0.65, 0.52, 0.37, 0.22, 0.18, 0.145, 0.11, 0.055, 0.04, 0.025, 0.02, 0.012, 0.005, 0];

/** Under a finger: how far the drop reaches past the thumb on each side, how far one falls behind, how far both have yet to catch up, and how far it reaches above and below. */
export function dragged(seconds: number, setOff: number) {
  const rises = at(RISES, seconds);
  const behind = at(FALLS_BEHIND, setOff, 2 * FRAME);
  return { reach: 8.1 * rises, behind, short: 6.4 * (1 - rises), swell: rises * (10.12 - 0.112 * behind - 0.00075 * behind ** 2) };
}

/** `seconds` after the finger let go. */
export const dropLetsGo = (seconds: number) => ({ reach: at(REACH_LEFT, seconds), way: at(WAY_LEFT, seconds), height: at(HEIGHT_LEFT, seconds) });

export const look = (seconds: number, left: boolean) => ({ swell: at(left ? SWELL_LEFT : SWELL, seconds), fill: at(FILL, seconds) });

/** Without a tap it is under a finger that stays. */
export function tabBetween(from: Sides, to: Sides, seconds: number, tap?: Tap): Sides {
  const [first, second] = tap ? [tap.lead, tap.trail] : [HELD_LEAD, HELD_TRAIL];
  const right = to.left + to.right >= from.left + from.right;
  return {
    left: from.left + (to.left - from.left) * at(right ? second : first, seconds),
    right: from.right + (to.right - from.right) * at(right ? first : second, seconds),
  };
}
export const tabEnd = (tap: Tap) => (tap.lead.length - 1) * FRAME;
export const tabLook = (tap: Tap, seconds: number) => ({
  height: 2 * at(tap.swell, seconds),
  bar: at(tap.bar, seconds),
  fill: seconds < tap.greys ? Math.max(0, 1 - seconds / 0.13) : Math.min(1, (seconds - tap.greys) / 0.195),
});
export const tabHeld = (seconds: number) => ({ height: at(HELD_HEIGHT, seconds), bar: at(HELD_BAR, seconds), fill: Math.max(0, 1 - seconds / 0.13) });
/** `seconds` after it began to settle. */
export const tabLetsGo = (seconds: number) => ({ wider: at(WIDTH_LEFT, seconds), higher: at(HIGH_LEFT, seconds), away: at(MIDDLE_LEFT, seconds), bar: at(BAR_LEFT, seconds) });
/** A drop that rises where it is, before the finger drags it. */
export const rises = (seconds: number) => 1 - (1 + 26 * seconds) * Math.exp(-26 * seconds);
