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
  /** One for a panel of each of the heights below. */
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
const HEIGHTS = [62, 125, 328];
/** A control of a bar is larger than this, and its menu falls least. */
const BAR = 40;
const OPENING: Way = {
  panels: [{ across: [0.197, 0.3237, 0.455, 0.5791, 0.6871, 0.778, 0.8528, 0.9109, 0.9542, 0.9937, 1.0157, 1.0206, 1.0253, 1.0277, 1.028, 1.0259, 1.0227, 1.0188, 1.0149, 1.0113, 1.0085, 1.0057, 1.004, 1.0024, 1.0014, 1.0006, 1, 0.9998, 0.9995, 0.9994, 0.9995, 0.9997, 0.9998, 1],
    wide: [0.0164, 0.2012, 0.3509, 0.4874, 0.6042, 0.7004, 0.7754, 0.8311, 0.8699, 0.9024, 0.9215, 0.9288, 0.9403, 0.9598, 0.9773, 0.9905, 0.9985, 1.0042, 1.0075, 1.0061, 1.0043, 1.0028, 1.0013, 0.9999, 0.9991, 0.9985, 0.9979, 0.9979, 0.9983, 0.9985, 0.9987, 0.9988, 0.999, 1],
    square: [0.883, 0.734, 0.6, 0.47, 0.352, 0.251, 0.171, 0.111, 0.065, 0.024, -0.002, -0.009, -0.015, -0.017, -0.019, -0.019, -0.017, -0.016, -0.013, -0.012, -0.009, -0.006, -0.004, -0.003, -0.002, -0.001, -0.001, -0.001, 0, 0, -0.001, -0.001, -0.001, 0],
    down: [10.1, 11.03, 16.75, 20.95, 22.81, 22.54, 20.74, 17.95, 14.87, 9.94, 6.21, 4.96, 3.52, 1.92, 0.74, -0.09, -0.56, -0.82, -0.98, -0.86, -0.81, -0.72, -0.58, -0.56, -0.38, -0.29, -0.21, -0.17, -0.17, -0.17, -0.17, -0.17, -0.17, 0] }, { across: [0.197, 0.3035, 0.4399, 0.5647, 0.6743, 0.768, 0.844, 0.9035, 0.9548, 1.0008, 1.0079, 1.0162, 1.0252, 1.0277, 1.0279, 1.0249, 1.022, 1.0188, 1.0156, 1.0118, 1.009, 1.0061, 1.0038, 1.0024, 1.0011, 0.9997, 0.9987, 0.9986, 0.9986, 0.9986, 0.9986, 0.9986, 0.9986, 1],
    wide: [0.0164, 0.1973, 0.3464, 0.4868, 0.6099, 0.713, 0.7968, 0.8624, 0.9184, 0.9677, 0.9785, 0.993, 1.0127, 1.0191, 1.0222, 1.0215, 1.0198, 1.0178, 1.015, 1.013, 1.0099, 1.0067, 1.0042, 1.0026, 1.0012, 0.9997, 0.9985, 0.9985, 0.9985, 0.9985, 0.9985, 0.9985, 0.9985, 1],
    square: [0.924, 0.738, 0.618, 0.488, 0.366, 0.269, 0.191, 0.127, 0.072, 0.025, 0.015, 0.001, -0.013, -0.018, -0.022, -0.023, -0.019, -0.017, -0.015, -0.014, -0.01, -0.007, -0.004, -0.003, -0.003, -0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0.001, 0],
    down: [6.63, 10.29, 16.07, 21.63, 26.66, 30.51, 33.8, 36.33, 37.78, 36.69, 33.3, 28.69, 23.49, 18.41, 13.9, 10.06, 6.82, 4.19, 2.23, 0.86, -0.21, -0.74, -0.66, -0.6, -0.9, -0.92, -0.92, -0.85, -0.64, -0.42, -0.27, -0.27, -0.27, 0] }, { across: [0.1483, 0.2897, 0.4235, 0.5474, 0.6593, 0.7554, 0.834, 0.8965, 0.9442, 0.9778, 1.0004, 1.0157, 1.024, 1.0272, 1.0283, 1.0259, 1.0234, 1.019, 1.0157, 1.0119, 1.0088, 1.006, 1.004, 1.0028, 1.0015, 1.0006, 1, 1, 1, 1, 1, 1, 1, 1],
    wide: [0.0234, 0.182, 0.34, 0.4872, 0.6146, 0.7231, 0.8108, 0.8796, 0.9323, 0.9702, 0.9973, 1.0138, 1.0234, 1.027, 1.0283, 1.0286, 1.0258, 1.0219, 1.0182, 1.0141, 1.0106, 1.0075, 1.0054, 1.004, 1.0016, 1.0007, 1, 1, 1, 1, 1, 1, 1, 1],
    square: [0.789, 0.543, 0.508, 0.48, 0.379, 0.289, 0.203, 0.139, 0.083, 0.043, 0.025, -0.002, -0.024, -0.025, -0.024, -0.015, -0.02, -0.022, -0.015, -0.01, -0.008, -0.004, -0.003, 0, -0.002, -0.001, 0.001, 0.002, 0.003, 0.004, 0.002, 0, 0.001, 0],
    down: [8.75, 15.43, 27.64, 40.48, 51.19, 59.86, 66.54, 71.64, 74.85, 76.29, 71.74, 63.5, 54.94, 44.28, 34.34, 25.62, 17.84, 11.97, 7.31, 3.71, 1.19, -0.31, -1.39, -2, -2.35, -2.22, -1.99, -1.76, -1.47, -1.16, -0.91, -0.72, -0.55, 0] }],
  bar: { across: [0.2588, 0.3213, 0.453, 0.5776, 0.6857, 0.7778, 0.8525, 0.9109, 0.9542, 0.9859, 1.0069, 1.0197, 1.0269, 1.0291, 1.0294, 1.0274, 1.024, 1.0195, 1.0161, 1.0122, 1.0092, 1.0068, 1.0048, 1.0032, 1.0018, 1.0015, 1.0005, 1.0002, 1.0002, 1.0002, 1.0002, 1.0002, 1.0002, 1],
    wide: [0.0243, 0.2039, 0.3465, 0.4868, 0.6097, 0.712, 0.7947, 0.8592, 0.907, 0.9394, 0.9632, 0.982, 1.0036, 1.0197, 1.0245, 1.0264, 1.0238, 1.0214, 1.0177, 1.0133, 1.01, 1.0074, 1.0051, 1.0034, 1.0017, 1.0014, 1.0003, 1, 1, 1, 1, 1, 1, 1],
    square: [1.104, 0.73, 0.602, 0.469, 0.354, 0.259, 0.18, 0.117, 0.072, 0.04, 0.017, 0, -0.014, -0.022, -0.025, -0.025, -0.023, -0.019, -0.016, -0.012, -0.009, -0.007, -0.005, -0.003, -0.001, -0.001, -0.001, -0.001, -0.001, -0.001, -0.001, -0.001, -0.001, 0],
    down: [6.24, 11.6, 16.75, 20.65, 22.21, 21.97, 20.12, 17.22, 14.07, 10.86, 7.86, 5.29, 3.24, 1.68, 0.58, -0.26, -0.63, -0.91, -0.95, -0.95, -0.84, -0.7, -0.59, -0.46, -0.36, -0.28, -0.19, -0.16, -0.16, -0.16, -0.16, -0.16, -0.16, 0] },
  look: [
    [-0.007, 10, 0, 1, 0.9, 0.16, 2, 0.26],
    [0.026, 10, 0.3, 1, 0.55, 0.16, 2, 0.23],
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
  panels: [{ across: [0, 0.0454, 0.1083, 0.1858, 0.3151, 0.4087, 0.4965, 0.551, 0.6024, 0.6618, 0.7277, 0.7862, 0.8392, 0.8865, 0.9274, 0.9609, 0.9848, 0.9933, 0.9969, 1.0002, 1.0015, 1.0022, 1.0029, 1.0035, 1.0042, 1.0041, 1.004, 1.0038, 1.0035, 1.0033, 1.0031, 1.0029, 1.0028, 1],
    wide: [1, 0.9239, 0.8339, 0.7438, 0.6024, 0.5066, 0.4181, 0.3659, 0.3164, 0.2553, 0.1897, 0.134, 0.0898, 0.0565, 0.0297, 0.0064, -0.0082, -0.0078, -0.0044, -0.003, -0.0014, -0.0006, 0.0001, 0.0008, 0.0015, 0.0015, 0.0013, 0.0011, 0.0008, 0.0006, 0.0003, 0.0001, 0, 0],
    square: [0, 0.053, 0.125, 0.21, 0.352, 0.449, 0.537, 0.586, 0.634, 0.69, 0.75, 0.817, 0.885, 0.945, 0.987, 1.028, 1.029, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    down: [0, 11.69, 19.35, 23.17, 24.98, 22.52, 19.72, 17.1, 14.93, 12.33, 9.14, 6.39, 3.51, 1.01, -1.02, -2.63, -3.72, -4.18, -3.41, -2.77, -2.23, -1.67, -1.29, -0.95, -0.64, -0.41, -0.24, -0.13, -0.05, 0.01, 0.05, 0.12, 0.19, 0] }, { across: [0, 0.0338, 0.0921, 0.1682, 0.2549, 0.3517, 0.4361, 0.5205, 0.5993, 0.6718, 0.7353, 0.7908, 0.8449, 0.8923, 0.9322, 0.9651, 0.9872, 0.9942, 0.9965, 0.9993, 1.0013, 1.0028, 1.0028, 1.0028, 1.0032, 1.0037, 1.004, 1.0035, 1.003, 1.0028, 1.0027, 1.0023, 1.0019, 1],
    wide: [1, 0.9632, 0.895, 0.8063, 0.7073, 0.6012, 0.5098, 0.4185, 0.335, 0.2593, 0.1917, 0.1348, 0.0911, 0.0562, 0.0298, 0.008, -0.0066, -0.0073, -0.0037, -0.0022, -0.0005, 0, 0, 0, 0.0004, 0.001, 0.0013, 0.0008, 0.0003, 0, 0, 0, 0, 0],
    square: [0, 0.031, 0.094, 0.176, 0.272, 0.37, 0.456, 0.536, 0.608, 0.673, 0.747, 0.84, 0.914, 0.963, 1.007, 1.026, 1.061, 0.978, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    down: [0, 9.6, 18.67, 23.7, 24.91, 23.77, 21.19, 17.8, 14.2, 10.72, 7.71, 4.85, 2.4, 0.86, -0.56, -1.77, -2.38, -2.75, -2.48, -1.79, -1.42, -1.11, -0.85, -0.6, -0.4, -0.26, -0.13, -0.04, 0.03, 0.03, 0.04, 0.05, 0.07, 0] }, { across: [0, 0.036, 0.0965, 0.1747, 0.2615, 0.3524, 0.4411, 0.5254, 0.6023, 0.673, 0.7367, 0.7919, 0.8513, 0.9008, 0.9419, 0.9745, 0.9915, 0.9943, 0.9973, 0.9999, 1.0015, 1.0029, 1.0028, 1.0042, 1.0042, 1.0042, 1.0042, 1.0035, 1.0028, 1.0026, 1.0023, 1.002, 1.0017, 1],
    wide: [1, 0.9593, 0.8918, 0.8068, 0.7097, 0.609, 0.5096, 0.4161, 0.3316, 0.2507, 0.1807, 0.12, 0.0794, 0.0468, 0.0203, -0.003, -0.0093, -0.0062, -0.003, -0.0023, -0.0015, 0.0001, 0, 0.0015, 0.0016, 0.0016, 0.0016, 0.0008, 0, -0.0003, -0.0006, -0.0009, -0.0012, 0],
    square: [0, 0.037, 0.094, 0.168, 0.23, 0.32, 0.397, 0.491, 0.525, 0.071, -0.392, -0.616, -0.616, -0.508, -0.397, -0.319, 0.169, 0.78, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    down: [0, 20.52, 37.93, 46.5, 47.27, 43.82, 37.83, 30.72, 23.8, 10.66, 1.14, -3.43, -4.38, -4.59, -4.18, -3.83, -4.55, -6.31, -6.46, -5.21, -4.01, -3.16, -2.41, -1.63, -1.06, -0.73, -0.4, -0.16, 0.07, 0.14, 0.19, 0.25, 0.31, 0] }],
  look: [
    [0.006, 0, 1, 0, 1, 0, 2, 0],
    [0.031, 3, 0.8, 0.2, 1, 0.024, 2, 0],
    [0.081, 8, 0, 0.5, 0.8, 0.06, 2, 0],
    [0.131, 8, 0, 0.6, 0.3, 0.072, 2, 0],
    [0.156, 8, 0, 0.8, 0.15, 0.096, 2, 0],
    [0.181, 8, 0, 1, 0.12, 0.12, 2, 0],
    [0.206, 8, 0, 1, 0.35, 0.12, 2, 0],
    [0.231, 8, 0, 1, 0.9, 0.12, 2, 0],
    [0.256, 8, 0, 1, 1, 0.12, 2, 0],
  ],
};
/** The control shows again while the panel is still coming back to it. */
const CONTROL_BACK_MS = 196;
/** And its symbol shows through the glass from now until then, in seconds. */
const CLEARS = [0.25, 0.35];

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
  /** A glass button that the panel comes back to: the two are one drop, and the button swings with it. */
  button?: Element | null;
}

/** Plays the pour and resolves when it is over; at once when nothing should move. */
export async function morph({ shell, content, control, panel, radius, button }: Morph, way: 'open' | 'close', onControlBack?: () => void): Promise<void> {
  if (prefersReducedMotion()) return onControlBack?.();
  const [from, to] = way === 'open' ? [control, panel] : [panel, control];
  const { panels, bar, look } = way === 'open' ? OPENING : CLOSING;
  const duration = (panels[0].across.length - 1) * STEP;
  const at = (a: number, b: number, share: number) => a + (b - a) * share;
  const next = panel.height < HEIGHTS[1] ? 1 : 2;
  const [low, tall] = [panels[next - 1], panels[next]];
  const higher = Math.min(1, Math.max(0, (panel.height - HEIGHTS[next - 1]) / (HEIGHTS[next] - HEIGHTS[next - 1])));
  const pour = (what: keyof Pour, i: number) => (bar && control.height > BAR ? bar[what][i] : at(low[what][i], tall[what][i], higher));
  const [middleX, middleY] = [panel.x + panel.width / 2, panel.y + panel.height / 2];
  const tip = [control.y + control.height / 2 > middleY, control.x + control.width / 2 > middleX];
  /** A panel above its control rises out of it as others fall. */
  const falls = tip[0] ? -1 : 1;
  const shapes = tall.across.map((_, i) => {
    const [, blur, opacity, round, point, egg, full, clear] = lookAt(look, i * STEP);
    const width = Math.max(1, at(control.width, panel.width, pour('wide', i)));
    const height = Math.max(1, width * at(panel.height / panel.width, 1, pour('square', i)));
    const x = at(from.x + from.width / 2, to.x + to.width / 2, pour('across', i)) - middleX;
    const y = at(from.y + from.height / 2, to.y + to.height / 2, pour('across', i)) + falls * pour('down', i) - middleY;
    const cornerWide = Math.min(at(radius, width / 2, round), width / 2);
    const cornerHigh = Math.min(at(radius, height / 2, round), height / 2);
    // Clockwise from the top left: an egg, and a drop while the control still holds a corner of it.
    const kept = CORNERS.map(([bottom, right]) => (bottom === tip[0] && right === tip[1] ? point : 1));
    const upper = 1 + egg;
    const corners = (a: number, b: number) => `${kept.map((share) => `${share * cornerWide * a}px`).join(' ')} / ${kept.map((share, i) => `${share * cornerHigh * (CORNERS[i][0] ? 2 - upper : upper) * b}px`).join(' ')}`;
    return { offset: (i * STEP) / duration, width, height, x, y, corners, cornerShape: `superellipse(${Math.log2(full)})`, blur, opacity, clear };
  });
  const options = { duration: duration * 1000, easing: 'linear', fill: 'both' as const };
  let swing: Animation | undefined;
  shell.classList.add('menu-pouring');
  const moves = [
    shell.animate(
      shapes.map(({ offset, width, height, x, y, corners, cornerShape }) => ({
        offset,
        transform: `translate(${x}px, ${y}px) scale(${width / panel.width}, ${height / panel.height})`,
        borderRadius: corners(panel.width / width, panel.height / height),
        cornerShape,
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
          clipPath: `inset(${top}px ${panel.width - width - left}px ${panel.height - height - top}px ${left}px round ${corners(1, 1)})`,
        };
      }),
      options
    ),
  ];
  if (way === 'open') moves.push(shell.querySelector('.menu-blur')!.animate(shapes.map(({ offset, clear }) => ({ offset, opacity: 1 - clear })), { ...options, pseudoElement: '::before' }));
  else {
    setTimeout(() => onControlBack?.(), CONTROL_BACK_MS);
    // An opacity on the glass itself would leave its blur nothing to blur in Chromium.
    const fades = [0, CLEARS[0], CLEARS[1], duration].map((time, i) => ({ offset: time / duration, '--seen': i < 2 ? 1 : 0 }));
    moves.push(shell.animate(fades, options));
    // The side of the panel that is nearest to where the menu came from is the button's own.
    const swings = shapes.map(({ offset, height, y }) => ({ offset, translate: `0 ${panel.y + panel.height / 2 + y - control.y - control.height / 2 - (falls * (height - control.height)) / 2}px` }));
    if (button) moves.push(swing = button.animate(swings, options));
  }
  await Promise.all(moves.map((move) => move.finished.catch(() => {})));
  if (way === 'close') return swing?.cancel();
  shell.classList.remove('menu-pouring');
  moves.forEach((move) => move.cancel());
}
