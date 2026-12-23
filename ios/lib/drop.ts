/*
 * The drop of glass that iOS lifts a segmented control's thumb into, measured from the app at 60 frames a second:
 * a tap from one half to the other, 185 pt, both ways averaged.
 */
const FRAME = 1 / 60;

/** How far the side that goes first has come, of its way. */
const LEAD = [0, 0.05, 0.13, 0.224, 0.326, 0.43, 0.532, 0.628, 0.715, 0.793, 0.859, 0.914, 0.957, 0.99, 1.014, 1.018, 1.018, 1.017, 1.015, 1.012, 1.01, 1.009, 1.009, 1.009, 1.008, 1.007, 1.006, 1.005, 1.004, 1.003, 1.002, 1.001, 1.001, 1, 1];
/** And the side that follows it, which the glass stretches. */
const TRAIL = [0, 0.013, 0.079, 0.162, 0.254, 0.347, 0.435, 0.514, 0.582, 0.639, 0.685, 0.721, 0.748, 0.769, 0.786, 0.8, 0.815, 0.831, 0.848, 0.869, 0.891, 0.915, 0.94, 0.964, 0.986, 1.006, 1.023, 1.036, 1.046, 1.053, 1.056, 1.057, 1.056, 1.053, 1.049, 1.044, 1.039, 1.033, 1.026, 1.02, 1.015, 1.01, 1.005, 1.001, 0.998, 0.997, 0.997, 0.997, 0.998, 0.999, 1];
/** How far the drop reaches above and below the thumb, in points. */
const SWELL = [0, 0.4, 1.6, 3.2, 4.4, 5.2, 5.8, 6.3, 6.8, 7.2, 7.4, 7.3, 7, 6.2, 5.3, 4.4, 3.4, 2.3, 1.2, 0.5, 0.2, 0.1, 0.2, 0.4, 0.6, 0.8, 0.9, 1, 1, 1, 1, 1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.4, 0.3, 0.2, 0.2, 0.1, 0.1, 0];
/** How much of the thumb's own colour is left. */
const FILL = [1, 0.74, 0.71, 0.66, 0.48, 0.3, 0.18, 0.1, 0.06, 0.02, 0, 0, 0, 0, 0, 0, 0.03, 0.12, 0.22, 0.3, 0.4, 0.48, 0.56, 0.64, 0.7, 0.72, 0.72, 0.72, 0.72, 0.73, 0.75, 0.78, 0.81, 0.85, 0.89, 0.92, 0.95, 0.97, 0.98, 1];

function at(curve: number[], seconds: number): number {
  const place = Math.max(0, seconds / FRAME);
  const i = Math.floor(place);
  if (i >= curve.length - 1) return curve[curve.length - 1];
  return curve[i] + (curve[i + 1] - curve[i]) * (place - i);
}

/** A drop stays up this long at least, and as long as the finger does. */
export const UP = 0.2;
export const END = 0.84;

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
export function settling(from: Sides, to: Sides, seconds: number): Sides {
  const left = (1 - at(TRAIL, seconds)) / (1 - at(TRAIL, UP));
  return { left: to.left + (from.left - to.left) * left, right: to.right + (from.right - to.right) * left };
}

export const look = (seconds: number) => ({ swell: at(SWELL, seconds), fill: at(FILL, seconds) });
