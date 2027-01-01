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

/** A tap on a tab: `up` is when the finger's effect ends and the drop begins to settle, `greys` when the glass begins to turn into the
 * grey of the chosen tab, and the lists are every 60th of a second its sides, how far it reaches above and below the tab in points, and
 * how far the whole bar swells with it. */
interface Tap { up: number; greys: number; lead: number[]; trail: number[]; swell: number[]; bar: number[] }
/*
 * The tab bar's drop, which shows what lies under it in the accent colour. It flattens as it stretches. Measured from
 * the first tab to the third and back. The app builds a tab's page on the first visit, and learns only after that that
 * the finger is gone, so the drop goes on longer, by up to 70 ms more or less than here. The middle of 10 first visits and of 16 later ones.
 */
export const FIRST_VISIT: Tap = {
  up: 0.37,
  greys: 0.465,
  lead: [0, 0.006, 0.049, 0.159, 0.273, 0.382, 0.505, 0.633, 0.753, 0.856, 0.945, 1.02, 1.083, 1.136, 1.18, 1.215, 1.242, 1.263, 1.279, 1.289, 1.296, 1.302, 1.306, 1.306, 1.301, 1.29, 1.272, 1.25, 1.225, 1.199, 1.175, 1.151, 1.123, 1.098, 1.081, 1.068, 1.055, 1.044, 1.036, 1.027, 1.021, 1.017, 1.013, 1.009, 1.005, 1.003, 1.001, 0.999, 0.998, 0.996, 0.996, 0.995, 0.994, 0.994, 0.994, 0.994, 0.994, 0.995, 0.995, 0.995, 0.995, 0.996, 0.996, 0.996, 0.997, 0.997, 1],
  trail: [0, 0.004, 0.034, 0.107, 0.187, 0.268, 0.358, 0.454, 0.544, 0.623, 0.692, 0.749, 0.797, 0.837, 0.871, 0.897, 0.917, 0.932, 0.944, 0.952, 0.958, 0.962, 0.964, 0.965, 0.965, 0.964, 0.962, 0.959, 0.956, 0.954, 0.955, 0.96, 0.967, 0.974, 0.98, 0.985, 0.989, 0.991, 0.993, 0.994, 0.995, 0.995, 0.996, 0.997, 0.998, 0.998, 0.998, 0.998, 0.998, 0.998, 0.999, 1, 1.001, 1.001, 1, 1, 1, 1, 1, 1.001, 1.001, 1.001, 1, 1.001, 1.001, 1.001, 1],
  swell: [0, 0.07, 0.56, 1.3, 1.91, 2.22, 2.34, 2.21, 1.93, 1.46, 0.93, 0.31, -0.34, -0.91, -1.35, -1.78, -2.26, -2.68, -3.02, -3.23, -3.44, -3.61, -3.77, -3.82, -3.8, -3.38, -2.68, -1.78, -0.86, 0.19, 0.88, 1.04, 0.86, 0.63, 0.3, -0.09, -0.29, -0.45, -0.57, -0.57, -0.42, -0.32, -0.32, -0.33, -0.25, -0.11, 0.01, 0.12, 0.26, 0.35, 0.35, 0.35, 0.35, 0.35, 0.35, 0.35, 0.35, 0.35, 0.35, 0.35, 0.33, 0.31, 0.29, 0.23, 0.16, 0.13, 0],
  bar: [0, 0, 0.029, 0.188, 0.342, 0.469, 0.601, 0.725, 0.827, 0.901, 0.953, 0.986, 1.003, 1.009, 1.005, 0.994, 0.981, 0.971, 0.962, 0.952, 0.943, 0.94, 0.934, 0.906, 0.833, 0.719, 0.584, 0.449, 0.306, 0.176, 0.084, 0.046, 0.021, -0.02, -0.065, -0.088, -0.088, -0.083, -0.074, -0.063, -0.05, -0.042, -0.029, -0.013, 0, 0.001, 0, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0],
};
export const VISIT: Tap = {
  up: 0.2,
  greys: 0.27,
  lead: [0, 0.006, 0.052, 0.168, 0.296, 0.42, 0.542, 0.664, 0.781, 0.886, 0.979, 1.06, 1.125, 1.164, 1.177, 1.177, 1.177, 1.175, 1.16, 1.135, 1.109, 1.088, 1.07, 1.054, 1.04, 1.029, 1.021, 1.015, 1.009, 1.005, 1.002, 1, 0.998, 0.997, 0.996, 0.995, 0.995, 0.995, 0.994, 0.994, 0.994, 0.995, 0.995, 0.996, 0.996, 0.996, 0.997, 0.998, 0.998, 0.998, 0.999, 0.999, 0.999, 0.999, 1],
  trail: [0, 0.004, 0.035, 0.114, 0.206, 0.295, 0.385, 0.478, 0.568, 0.649, 0.72, 0.784, 0.836, 0.869, 0.886, 0.898, 0.905, 0.909, 0.913, 0.922, 0.934, 0.944, 0.953, 0.96, 0.967, 0.974, 0.979, 0.985, 0.989, 0.991, 0.994, 0.996, 0.998, 0.999, 0.999, 0.999, 1, 1.001, 1.001, 1.002, 1.002, 1.002, 1.002, 1.002, 1.002, 1.001, 1.001, 1, 1, 1, 1, 1, 1, 1, 1],
  swell: [0, 0.03, 0.45, 1.25, 1.9, 2.21, 2.32, 2.15, 1.81, 1.29, 0.71, 0.08, -0.5, -1.02, -1.4, -1.77, -2.13, -2.64, -3.25, -3.75, -3.91, -3.78, -3.52, -3.11, -2.61, -2.12, -1.71, -1.32, -0.97, -0.63, -0.32, -0.1, 0.09, 0.24, 0.39, 0.49, 0.6, 0.64, 0.61, 0.56, 0.46, 0.38, 0.35, 0.35, 0.34, 0.31, 0.22, 0.12, 0.05, 0.03, 0.02, 0.01, 0.01, 0.01, 0],
  bar: [0, 0, 0.042, 0.195, 0.356, 0.496, 0.626, 0.742, 0.838, 0.912, 0.963, 0.989, 0.98, 0.909, 0.785, 0.635, 0.491, 0.363, 0.251, 0.154, 0.082, 0.033, -0.016, -0.062, -0.088, -0.094, -0.09, -0.082, -0.069, -0.056, -0.042, -0.032, -0.018, -0.005, 0.002, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};
/** Going right it flattens less. */
export const VISIT_RIGHT: Tap = {
  ...VISIT,
  swell: [0, 0.1, 0.86, 1.64, 2.19, 2.41, 2.5, 2.29, 1.96, 1.47, 0.91, 0.31, -0.26, -0.64, -0.73, -0.53, -0.49, -0.67, -1.12, -1.67, -2.13, -2.21, -2.07, -1.7, -1.27, -0.87, -0.57, -0.24, 0.05, 0.26, 0.33, 0.41, 0.54, 0.67, 0.71, 0.69, 0.68, 0.63, 0.57, 0.53, 0.48, 0.4, 0.34, 0.31, 0.31, 0.25, 0.15, 0.07, 0.08, 0.08, 0.05, 0.03, 0.02, 0.02, 0],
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
export function between(from: Sides, to: Sides, seconds: number, lead = LEAD, trail = TRAIL): Sides {
  const right = to.left + to.right >= from.left + from.right;
  return {
    left: from.left + (to.left - from.left) * at(right ? trail : lead, seconds),
    right: from.right + (to.right - from.right) * at(right ? lead : trail, seconds),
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
export const tabBetween = (from: Sides, to: Sides, seconds: number, tap?: Tap) => between(from, to, seconds, tap?.lead ?? HELD_LEAD, tap?.trail ?? HELD_TRAIL);
export const tabEnd = (tap: Tap) => (tap.lead.length - 1) * FRAME;
/** How far the glass has turned into the grey, so long after it began to. */
const greyed = (seconds: number) => Math.min(1, seconds / 0.195);
export const tabLook = (tap: Tap, seconds: number) => ({
  height: 2 * at(tap.swell, seconds),
  bar: at(tap.bar, seconds),
  fill: seconds < tap.greys ? Math.max(0, 1 - seconds / 0.13) : greyed(seconds - tap.greys),
});
export const tabHeld = (seconds: number) => ({ height: at(HELD_HEIGHT, seconds), bar: at(HELD_BAR, seconds), fill: Math.max(0, 1 - seconds / 0.13) });
/** `seconds` after it began to settle, where it turns grey at once. */
export const tabLetsGo = (seconds: number) => ({ wider: at(WIDTH_LEFT, seconds), higher: at(HIGH_LEFT, seconds), away: at(MIDDLE_LEFT, seconds), bar: at(BAR_LEFT, seconds), fill: greyed(seconds) });
/** A drop that rises where it is, before the finger drags it. */
export const rises = (seconds: number) => 1 - (1 + 26 * seconds) * Math.exp(-26 * seconds);
