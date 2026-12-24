import { prefersReducedMotion } from '../lib/springs';

interface Pour {
  /** How far the centre has gone across. */
  across: number[];
  /** How wide the glass is, from the control (0) to the panel (1). */
  wide: number[];
  /** How near it is to being as high as wide (1), from the panel's own shape (0). */
  square: number[];
  /** How much further down its centre is than it is across, in points: it falls out of the control and swings back. */
  down: number[];
}
/** Opening, the first of each is the glass that has just left the control, which stays as it is until then. */
interface Way {
  /** One for a panel of each of these heights. */
  heights: number[];
  panels: Pour[];
  bar?: Pour;
  /** Seconds, then the content's blur in points and opacity, how round the glass is, from the panel's corners (0) to a
   * drop (1), how much of that the corner nearest to the control keeps, which the drop is drawn out to, how much further
   * down than the middle it is widest, how full its corners are (2 is an ellipse's), and how clear the glass still is. */
  look: number[][];
}

/*
 * How iOS 27 pours a control into the panel it opens and back, every 60th of a second: the middle of 20 recordings that
 * open menus and 11 that close them. A low panel falls less than a tall one.
 * shortcut: a height between two of these is mixed from both, and none was recorded.
 */
const STEP = 1 / 60;
/** A control of a bar is larger than this, and its menu falls least. */
const BAR = 40;
const OPENING: Way = {
  heights: [62, 125, 328, 377],
  panels: [{ across: [0.197, 0.3242, 0.4486, 0.5766, 0.6818, 0.7769, 0.849, 0.9099, 0.9513, 0.987, 1.0272, 1.0206, 1.0246, 1.0291, 1.0263, 1.0278, 1.0201, 1.0225, 1.0146, 1.0109, 1.0079, 1.0068, 1.002, 1.0038, 1.0017, 1.001, 1.0005, 0.9998, 1.0002, 0.9998, 1.0001, 0.9999, 1, 1],
    wide: [0.0164, 0.2018, 0.347, 0.4847, 0.5983, 0.6988, 0.7704, 0.8314, 0.8673, 0.9005, 0.9366, 0.9288, 0.9395, 0.9631, 0.9747, 0.9949, 0.9953, 1.0063, 1.0079, 1.0074, 1.0036, 1.0044, 0.9991, 1.0011, 0.9988, 0.998, 0.9974, 0.9967, 0.9971, 0.9967, 0.997, 0.9968, 0.9969, 1],
    square: [0.883, 0.732, 0.607, 0.485, 0.399, 0.301, 0.217, 0.14, 0.082, 0.023, -0.018, -0.023, -0.032, -0.037, -0.04, -0.037, -0.029, -0.025, -0.02, -0.016, -0.013, -0.01, -0.006, -0.005, -0.002, 0, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0],
    down: [10.1, 11.02, 16.8, 20.4, 20.6, 19.6, 17.85, 15.7, 13.52, 10.12, 7.12, 6.25, 5.01, 3.65, 2.75, 1.52, 0.7, 0.09, -0.23, -0.29, -0.33, -0.38, -0.33, -0.42, -0.38, -0.39, -0.34, -0.33, -0.33, -0.33, -0.33, -0.33, -0.33, 0] }, { across: [0.197, 0.3035, 0.4399, 0.5647, 0.6724, 0.768, 0.844, 0.9035, 0.9554, 1.0009, 1.0079, 1.0172, 1.0267, 1.0289, 1.0279, 1.0252, 1.0221, 1.0192, 1.0159, 1.0131, 1.0102, 1.0073, 1.0052, 1.0038, 1.0025, 1.0011, 1.0001, 1, 1, 1, 1, 1, 1, 1],
    wide: [0.0164, 0.1973, 0.3464, 0.4868, 0.612, 0.713, 0.7968, 0.8624, 0.9178, 0.9675, 0.9775, 0.9919, 1.0077, 1.0163, 1.0183, 1.0186, 1.0181, 1.0167, 1.0144, 1.0113, 1.0082, 1.005, 1.0026, 1.0011, 0.9997, 0.9981, 0.997, 0.9969, 0.9969, 0.9969, 0.9969, 0.9969, 0.9969, 1],
    square: [0.924, 0.734, 0.627, 0.508, 0.41, 0.313, 0.227, 0.158, 0.098, 0.037, 0.017, -0.023, -0.045, -0.057, -0.056, -0.05, -0.046, -0.042, -0.035, -0.026, -0.018, -0.014, -0.008, -0.003, -0.002, 0.001, 0.003, 0.003, 0.003, 0.002, 0.003, 0.003, 0.003, 0],
    down: [6.63, 10.78, 15.83, 21.26, 24.91, 28.94, 32.1, 34.86, 36.54, 37.4, 37.12, 35.05, 30.65, 25.53, 20.53, 15.73, 11.54, 8.05, 5.12, 2.94, 1.4, 0.34, -0.36, -0.65, -0.92, -0.94, -0.9, -0.81, -0.67, -0.48, -0.37, -0.34, -0.32, 0] }, { across: [0.1477, 0.2884, 0.4221, 0.5482, 0.6645, 0.7635, 0.8381, 0.8993, 0.944, 0.9778, 1.0012, 1.0151, 1.0232, 1.0273, 1.0288, 1.0271, 1.0228, 1.0202, 1.014, 1.0116, 1.0084, 1.0058, 1.0026, 1.0007, 0.9998, 1, 0.9981, 0.9988, 0.9986, 0.9987, 0.9986, 0.9986, 0.9986, 1],
    wide: [0.0227, 0.1805, 0.3413, 0.4856, 0.6133, 0.7159, 0.807, 0.8783, 0.9317, 0.97, 0.997, 1.013, 1.0224, 1.0264, 1.0283, 1.0273, 1.0237, 1.0228, 1.0173, 1.0158, 1.0123, 1.0094, 1.0059, 1.0038, 1.0027, 1.0031, 1.0008, 1.0017, 1.0014, 1.0015, 1.0015, 1.0015, 1.0015, 1],
    square: [0.74, 0.404, 0.498, 0.44, 0.342, 0.255, 0.169, 0.127, 0.074, 0.029, -0.001, -0.035, -0.053, -0.065, -0.045, -0.036, -0.038, -0.027, -0.03, -0.012, -0.008, -0.007, -0.005, -0.002, 0, 0.004, 0, 0.006, 0.007, 0.008, 0.005, 0.004, 0.005, 0],
    down: [9.07, 15.42, 28.16, 41.04, 51.24, 58.93, 66.56, 71.25, 75.78, 76.79, 72.6, 63.65, 53.68, 43.34, 32.74, 23.9, 16.8, 10.99, 6.69, 3.33, 0.88, -0.53, -1.43, -2.07, -2.06, -2.01, -1.56, -1.4, -1.15, -0.9, -0.6, -0.4, -0.25, 0] }, { across: [0.1494, 0.2865, 0.4225, 0.5484, 0.6599, 0.7553, 0.8343, 0.8959, 0.9441, 0.9784, 1.0008, 1.0166, 1.0251, 1.028, 1.0288, 1.0271, 1.0241, 1.021, 1.0169, 1.0139, 1.0098, 1.0076, 1.0055, 1.0043, 1.0027, 1.0025, 1.0025, 1.0025, 1.0025, 1.0025, 1.0025, 1.0023, 1.0032, 1],
    wide: [0.0222, 0.1814, 0.3399, 0.4852, 0.6152, 0.723, 0.8111, 0.8811, 0.9345, 0.9721, 0.9979, 1.015, 1.0246, 1.028, 1.0278, 1.0273, 1.0236, 1.0206, 1.016, 1.0128, 1.0082, 1.0057, 1.0034, 1.0024, 1.0002, 1.0001, 1, 1, 1, 1, 1, 1.0001, 0.9992, 1],
    square: [0.776, 0.615, 0.582, 0.496, 0.389, 0.281, 0.194, 0.132, 0.071, 0.027, 0.006, -0.005, -0.036, -0.044, -0.043, -0.041, -0.038, -0.033, -0.028, -0.021, -0.019, -0.014, -0.012, -0.008, -0.006, 0, 0.002, 0.002, 0.003, 0.004, 0.002, -0.001, -0.001, 0],
    down: [8.57, 17.17, 29.98, 42, 52.37, 60.63, 67.02, 72.26, 76.02, 77.9, 76.39, 67.84, 59.34, 48.97, 38.39, 29.23, 21.04, 14.52, 9.34, 5.24, 2.53, 0.35, -1.05, -1.81, -2.06, -2.31, -2.33, -2.17, -1.88, -1.57, -1.32, -0.97, -1.07, 0] }],
  bar: { across: [0.2588, 0.3213, 0.453, 0.5776, 0.6857, 0.7778, 0.8525, 0.9109, 0.9542, 0.9859, 1.0069, 1.0197, 1.0269, 1.0291, 1.0294, 1.0274, 1.024, 1.0195, 1.0161, 1.0122, 1.0092, 1.0068, 1.0048, 1.0032, 1.0018, 1.0015, 1.0005, 1.0002, 1.0002, 1.0002, 1.0002, 1.0002, 1.0002, 1],
    wide: [0.0243, 0.2039, 0.3465, 0.4868, 0.6097, 0.712, 0.7947, 0.8592, 0.907, 0.9394, 0.9632, 0.982, 1.0036, 1.0197, 1.0245, 1.0264, 1.0238, 1.0214, 1.0177, 1.0133, 1.01, 1.0074, 1.0051, 1.0034, 1.0017, 1.0014, 1.0003, 1, 1, 1, 1, 1, 1, 1],
    square: [1.104, 0.73, 0.602, 0.469, 0.354, 0.259, 0.18, 0.117, 0.072, 0.04, 0.017, 0, -0.014, -0.022, -0.025, -0.025, -0.023, -0.019, -0.016, -0.012, -0.009, -0.007, -0.005, -0.003, -0.001, -0.001, -0.001, -0.001, -0.001, -0.001, -0.001, -0.001, -0.001, 0],
    down: [6.24, 11.6, 16.75, 20.65, 22.21, 21.97, 20.12, 17.22, 14.07, 10.86, 7.86, 5.29, 3.24, 1.68, 0.58, -0.26, -0.63, -0.91, -0.95, -0.95, -0.84, -0.7, -0.59, -0.46, -0.36, -0.28, -0.19, -0.16, -0.16, -0.16, -0.16, -0.16, -0.16, 0] },
  look: [
    [-0.007, 10, 0, 1, 0.9, 0.16, 2, 0.35],
    [0.026, 10, 0.3, 1, 0.55, 0.16, 2, 0.33],
    [0.059, 8, 0.6, 1, 0.7, 0.14, 2, 0.16],
    [0.093, 6, 0.8, 1, 0.85, 0.12, 2.1, 0.07],
    [0.126, 5, 0.9, 1, 0.92, 0.09, 2.3, 0.04],
    [0.159, 3.5, 1, 1, 0.95, 0.05, 2.3, 0.015],
    [0.193, 2, 1, 0.92, 0.95, 0.05, 2.05, 0],
    [0.226, 0.5, 1, 0.8, 1, 0.02, 2, 0],
    [0.259, 0, 1, 0.45, 1, 0.02, 2, 0],
    [0.293, 0, 1, 0.2, 1, 0, 2, 0],
    [0.326, 0, 1, 0.05, 1, 0, 2, 0],
    [0.359, 0, 1, 0, 1, 0, 2, 0],
  ],
};
const CLOSING: Way = {
  heights: [62, 125, 328],
  panels: [{ across: [0, 0.0454, 0.096, 0.1933, 0.3151, 0.4087, 0.4977, 0.5512, 0.603, 0.6634, 0.7304, 0.7886, 0.8392, 0.8865, 0.9274, 0.9609, 0.9878, 0.9958, 0.9969, 1.0002, 1.0015, 1.0022, 1.0029, 1.0035, 1.0042, 1.0041, 1.004, 1.0038, 1.0035, 1.0033, 1.0031, 1.0029, 1.0028, 1],
    wide: [1, 0.9239, 0.8467, 0.7346, 0.6024, 0.5066, 0.4194, 0.3661, 0.3171, 0.2571, 0.1927, 0.1366, 0.0898, 0.0565, 0.0297, 0.0064, -0.0115, -0.0106, -0.0044, -0.003, -0.0014, -0.0006, 0.0001, 0.0008, 0.0015, 0.0015, 0.0013, 0.0011, 0.0008, 0.0006, 0.0003, 0.0001, 0, 0],
    square: [0, 0.042, 0.119, 0.238, 0.339, 0.438, 0.539, 0.586, 0.645, 0.675, 0.743, 0.811, 0.888, 0.934, 0.977, 1.03, 1.067, 1.004, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    down: [0, 10.56, 19.26, 24.86, 24.16, 21.92, 19.53, 17.07, 14.66, 11.49, 8.09, 5.56, 2.87, 0.82, -1.19, -2.6, -3.58, -4.41, -3.54, -2.96, -2.29, -1.67, -1.29, -0.95, -0.64, -0.4, -0.24, -0.13, -0.01, 0.01, 0.05, 0.12, 0.19, 0] }, { across: [0, 0.0338, 0.094, 0.171, 0.2575, 0.3517, 0.4361, 0.5205, 0.5993, 0.6718, 0.7351, 0.7903, 0.8449, 0.8923, 0.9322, 0.9651, 0.9872, 0.9967, 0.9965, 0.9993, 1.0013, 1.0028, 1.0028, 1.0028, 1.0032, 1.0037, 1.004, 1.0035, 1.003, 1.0028, 1.0027, 1.0023, 1.0019, 1],
    wide: [1, 0.9632, 0.8922, 0.8032, 0.7044, 0.6012, 0.5098, 0.4185, 0.335, 0.2593, 0.1915, 0.1343, 0.0911, 0.0562, 0.0298, 0.008, -0.0066, -0.0101, -0.0037, -0.0022, -0.0005, 0, 0, 0, 0.0004, 0.001, 0.0013, 0.0008, 0.0003, 0, 0, 0, 0, 0],
    square: [0, 0.031, 0.097, 0.18, 0.271, 0.363, 0.456, 0.536, 0.608, 0.673, 0.748, 0.843, 0.914, 0.975, 1.015, 1.031, 1.061, 1.013, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    down: [0, 9.6, 18.75, 23.76, 24.79, 23.49, 21.18, 17.8, 14.2, 10.72, 7.7, 4.83, 2.4, 0.71, -0.65, -1.82, -2.38, -2.65, -2.48, -1.94, -1.42, -1.11, -0.88, -0.6, -0.4, -0.26, -0.13, -0.04, 0.03, 0.03, 0.04, 0.05, 0.07, 0] }, { across: [0, 0.032, 0.0909, 0.1679, 0.2543, 0.3445, 0.433, 0.5193, 0.5991, 0.6691, 0.7334, 0.7893, 0.8476, 0.8983, 0.9416, 0.9759, 1.0026, 0.9943, 0.9973, 0.9999, 1.0015, 1.0029, 1.0028, 1.0042, 1.0042, 1.0042, 1.0042, 1.0035, 1.0028, 1.0026, 1.0023, 1.002, 1.0017, 1],
    wide: [1, 0.9638, 0.898, 0.8142, 0.7175, 0.6176, 0.5186, 0.4228, 0.3351, 0.255, 0.1843, 0.1229, 0.0835, 0.0496, 0.0206, -0.0045, -0.0215, -0.0062, -0.003, -0.0023, -0.0015, 0.0001, 0, 0.0015, 0.0016, 0.0016, 0.0016, 0.0008, 0, -0.0003, -0.0006, -0.0009, -0.0012, 0],
    square: [0, 0.05, 0.154, 0.194, 0.254, 0.33, 0.42, 0.453, 0.383, 0.004, -0.347, -0.579, -0.542, -0.465, -0.377, -0.369, -0.21, 0.746, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    down: [0, 20.08, 38.91, 46.1, 46.6, 42.97, 37.09, 29.72, 20.83, 8.87, 0.71, -3.69, -4.87, -4.82, -4.3, -3.6, -2.8, -6.12, -6.69, -5.46, -4.24, -3.24, -2.57, -1.6, -0.93, -0.32, -0.4, -0.16, 0.06, 0.14, 0.3, 0.23, 0.31, 0] }],
  look: [
    [0.006, 0, 1, 0, 1, 0, 2, 0],
    [0.031, 3, 0.8, 0.2, 1, 0.024, 2, 0.17],
    [0.05, 4.9, 0.5, 0.31, 0.92, 0.038, 2, 0.31],
    [0.081, 8, 0, 0.5, 0.8, 0.06, 2, 0.21],
    [0.131, 8, 0, 0.6, 0.3, 0.072, 2, 0.07],
    [0.156, 8, 0, 0.8, 0.15, 0.096, 2, 0.04],
    [0.181, 8, 0, 1, 0.12, 0.12, 2, 0.02],
    [0.206, 8, 0, 1, 0.35, 0.12, 2, 0],
    [0.231, 8, 0, 1, 0.9, 0.12, 2, 0],
    [0.256, 8, 0, 1, 1, 0.12, 2, 0],
  ],
};
/** The control shows again while the panel is still coming back to it. */
const CONTROL_BACK_MS = 196;
/** And its symbol shows through the glass from now until then, in seconds. */
const CLEARS = [0.25, 0.35];
/** A glass button instead grows out of the drop again, on a neck. Seconds, how large it is, how much of its width the
 * drop still has beside it and how many points it hangs aside, how far the two flow together in points, and the blur and
 * opacity of the button's symbol. */
const BUDDING = [
  [0.133, 0, 1, 0, 30, 3, 0],
  [0.15, 0.15, 1, 0, 30, 3, 0.35],
  [0.17, 0.48, 1, 0, 30, 1, 0.5],
  [0.195, 0.65, 1, 0, 26, 0.6, 0.65],
  [0.217, 0.87, 0.9, 2.4, 20, 0, 0.8],
  [0.25, 0.955, 0.75, 5, 12, 0, 1],
  [0.283, 0.99, 0.5, 2, 5, 0, 1],
  [0.3, 1, 0.3, 0, 0, 0, 1],
];
/** From then on it is the button, which goes on swinging by itself. */
const WHOLE = 18;
/** One without. */
const ALONE = [0, 0, 1, 0, 0, 0, 0];
/** How much higher than wide the drop on the neck is. */
const HANGS = 1.08;
/** How many points the button's far side is short of its place, every 60th of a second: it goes beyond it, and back. */
const SHORT = [32, 32, 32, 32, 32, 32, 32, 32, 29, 25, 18, 13, 8.4, 6.1, 4.4, 3.1, 2, 1.1, 0.5, 0, -0.1, -0.2, -0.4, -0.5, -0.6, -0.6, -0.4, 0];

/** The row at a time, between those above. */
function lookAt(rows: number[][], seconds: number): number[] {
  const next = rows.findIndex(([time]) => time >= seconds);
  if (next < 1) return rows[next && rows.length - 1];
  const [a, b] = [rows[next - 1], rows[next]];
  return a.map((value, i) => value + ((b[i] - value) * (seconds - a[0])) / (b[0] - a[0]));
}

/** Whether a corner is at the bottom and on the right, clockwise from the top left. */
const CORNERS = [[false, false], [false, true], [true, true], [true, false]];

interface Morph {
  /** The panel's glass and its content, both lying where the panel ends up. */
  shell: HTMLElement;
  content: HTMLElement;
  /** The control's box and the panel's, in the same coordinates. */
  control: DOMRect;
  panel: DOMRect;
  radius: number;
  /** A glass button that the panel comes back to: the two are one drop. */
  button?: Element | null;
}

/** Plays the pour and resolves when it is over; at once when nothing should move. */
export async function morph({ shell, content, control, panel, radius, button }: Morph, way: 'open' | 'close', onControlBack?: () => void): Promise<void> {
  if (prefersReducedMotion()) return onControlBack?.();
  // Closed while it still opens, it goes back from where it is.
  const opening = shell.getAnimations();
  const large = opening.length ? shell.getBoundingClientRect() : panel;
  opening.concat(content.getAnimations()).forEach((move) => move.cancel());
  const [from, to] = way === 'open' ? [control, panel] : [large, control];
  const { heights, panels, bar, look } = way === 'open' ? OPENING : CLOSING;
  /** Only ios/glass can draw two as one. */
  const grows = way === 'close' && shell.hasAttribute('data-glass-drawn') ? button : null;
  const last = grows ? WHOLE : panels[0].across.length - 1;
  const duration = last * STEP;
  const at = (a: number, b: number, share: number) => a + (b - a) * share;
  const above = heights.findIndex((height) => height >= panel.height);
  const next = above < 0 ? heights.length - 1 : Math.max(1, above);
  const [low, tall] = [panels[next - 1], panels[next]];
  const higher = Math.min(1, Math.max(0, (panel.height - heights[next - 1]) / (heights[next] - heights[next - 1])));
  const pour = (what: keyof Pour, i: number) => (bar && control.height > BAR ? bar[what][i] : at(low[what][i], tall[what][i], higher));
  const [middleX, middleY] = [panel.x + panel.width / 2, panel.y + panel.height / 2];
  const tip = [control.y + control.height / 2 > middleY, control.x + control.width / 2 > middleX];
  /** A panel above its control rises out of it as others fall. */
  const falls = tip[0] ? -1 : 1;
  const steps = tall.across.map((_, i) => {
    const [, blur, opacity, round, point, egg, full, clear] = lookAt(look, i * STEP);
    const [, grown, keeps, aside, meld, soft, seen] = grows ? lookAt(BUDDING, i * STEP) : ALONE;
    let width = Math.max(1, at(control.width, large.width, pour('wide', i)));
    let height = Math.max(1, width * at(large.height / large.width, 1, pour('square', i)));
    let x = at(from.x + from.width / 2, to.x + to.width / 2, pour('across', i)) - middleX;
    let y = at(from.y + from.height / 2, to.y + to.height / 2, pour('across', i)) + falls * pour('down', i) - middleY;
    /** Where the button's end of it is. */
    const near = y - (falls * height) / 2;
    const short = (tip[1] ? -1 : 1) * (SHORT[i] ?? 0);
    let bud = { '--bud': 0, '--bud-x': 0, '--bud-y': 0, '--meld': 0 };
    if (grown) {
      // What was recorded is the two together: the drop hangs from the button's end of it.
      const radius = (grown * control.height) / 2;
      const budY = near + falls * radius;
      const high = height;
      width *= keeps;
      height = Math.min(high, HANGS * width);
      x += tip[1] ? -aside : aside;
      y += (falls * (high - height)) / 2;
      const budX = control.x + control.width / 2 - middleX + short + ((tip[1] ? 1 : -1) * control.width * (1 - grown)) / 2;
      bud = { '--bud': radius, '--bud-x': budX - x + width / 2, '--bud-y': budY - y + height / 2, '--meld': meld };
    }
    const cornerWide = Math.min(at(radius, width / 2, round), width / 2);
    const cornerHigh = Math.min(at(radius, height / 2, round), height / 2);
    // Clockwise from the top left: an egg, and a drop while the control still holds a corner of it.
    const kept = CORNERS.map(([bottom, right]) => (bottom === tip[0] && right === tip[1] ? at(point, 1, Math.min(1, 2 * grown)) : 1));
    const upper = 1 + egg;
    const corners = `${kept.map((share) => `${share * cornerWide}px`).join(' ')} / ${kept.map((share, i) => `${share * cornerHigh * (CORNERS[i][0] ? 2 - upper : upper)}px`).join(' ')}`;
    return { offset: (i * STEP) / duration, width, height, x, y, corners, cornerShape: `superellipse(${Math.log2(full)})`, blur, opacity, clear, bud, soft, seen, near, short };
  });
  const shapes = steps.slice(0, last + 1);
  const [tailX, tail] = ['--tail-x', '--tail'].map((name) => Number(shell.style.getPropertyValue(name)));
  const options = { duration: duration * 1000, easing: 'linear', fill: 'both' as const };
  shell.classList.add('menu-pouring');
  const moves = [
    shell.animate(
      // Its size and not a scale, which would thin the rim and the blur.
      shapes.map(({ offset, width, height, x, y, corners, cornerShape, clear, bud }) => ({
        offset,
        width: `${width}px`,
        height: `${height}px`,
        transform: `translate(${x + (panel.width - width) / 2}px, ${y + (panel.height - height) / 2}px)`,
        borderRadius: corners,
        cornerShape,
        '--glass-clear': clear,
        ...bud,
        // It comes out of the panel once that is almost as wide as it gets.
        '--tail-x': tailX - x - (panel.width - width) / 2,
        '--tail': tail * Math.min(1, Math.max(0, (width / panel.width - 0.6) / 0.4)),
      })),
      options
    ),
    content.animate(
      shapes.map(({ offset, width, height, x, y, corners, blur, opacity }) => {
        // The text goes half the way with the panel, and the panel's outline cuts it.
        const slide = y / 2;
        const top = (panel.height - height) / 2 + y - slide;
        const left = (panel.width - width) / 2 + x;
        return {
          offset,
          opacity,
          filter: `blur(${blur}px)`,
          transform: `translateY(${slide}px)`,
          clipPath: `inset(${top}px ${panel.width - width - left}px ${panel.height - height - top}px ${left}px round ${corners})`,
        };
      }),
      options
    ),
  ];
  if (grows) {
    const symbol = symbolOf(grows, control);
    shell.append(symbol);
    const edge = control.y + (falls < 0 ? control.height : 0) - middleY;
    grows.animate(steps.map(({ near, short }) => ({ translate: `${short}px ${near - edge}px` })), { duration: (steps.length - 1) * STEP * 1000 });
    moves.push(symbol.animate(shapes.map(({ offset, bud, soft, seen }) => ({ offset, opacity: seen, filter: `blur(${soft}px)`, transform: `translate(${bud['--bud-x'] - control.width / 2}px, ${bud['--bud-y'] - control.height / 2}px)` })), options));
  } else if (way === 'close') {
    setTimeout(() => onControlBack?.(), CONTROL_BACK_MS);
    // An opacity on the glass itself would leave its blur nothing to blur in Chromium.
    const fades = [0, CLEARS[0], CLEARS[1], duration].map((time, i) => ({ offset: time / duration, '--seen': i < 2 ? 1 : 0 }));
    moves.push(shell.animate(fades, options));
  }
  const ended = await Promise.all(moves.map((move) => move.finished.then(() => true, () => false)));
  if (way === 'close' || !ended.every(Boolean)) return;
  shell.classList.remove('menu-pouring');
  moves.forEach((move) => move.cancel());
}

/** What a glass button shows, to lie on the glass that comes back to it. */
function symbolOf(button: Element, { width, height }: DOMRect): HTMLElement {
  const symbol = document.createElement('div');
  symbol.setAttribute('aria-hidden', 'true');
  symbol.append(...[...button.childNodes].filter((node) => !(node instanceof HTMLCanvasElement)).map((node) => node.cloneNode(true)));
  const { color, font } = getComputedStyle(button);
  Object.assign(symbol.style, { position: 'absolute', top: '0', left: '0', width: `${width}px`, height: `${height}px`, display: 'grid', placeContent: 'center', color, font });
  return symbol;
}
