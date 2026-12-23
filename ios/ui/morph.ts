import { prefersReducedMotion } from '../lib/springs';

/**
 * How iOS 27 pours a control into the panel it opens and back, read frame by frame from a recording of
 * the app's Home menu: seconds, then how far the centre has gone across and down and the size has grown
 * wide and high, each from the start (0) to the end (1), then the content's blur in points and opacity, how round the glass is, from the panel's corners (0) to a drop (1),
 * and how much of that the corner nearest to the control keeps, which the drop is drawn out to.
 */
const OPENING = [
  [0, 0, 0, 0.02, 0.016, 10, 0, 1, 1],
  [0.017, 0.01, 0.02, 0.01, 0.01, 10, 0, 1, 0.9],
  [0.05, 0.314, 0.44, 0.206, 0.206, 10, 0.3, 1, 0.45],
  [0.083, 0.56, 0.871, 0.514, 0.47, 8, 0.6, 1, 0.6],
  [0.117, 0.763, 1.214, 0.748, 0.7, 6, 0.8, 1, 0.85],
  [0.15, 0.907, 1.437, 0.893, 0.868, 5, 0.9, 1, 0.95],
  [0.183, 0.987, 1.504, 0.977, 0.934, 3.5, 1, 1, 1],
  [0.217, 1.013, 1.444, 1.023, 0.985, 2, 1, 0.95, 1],
  [0.25, 1.025, 1.31, 1.028, 1.015, 0.5, 1, 0.8, 1],
  [0.283, 1.017, 1.184, 1.028, 1.022, 0, 1, 0.45, 1],
  [0.317, 1.01, 1.08, 1.014, 1.011, 0, 1, 0.2, 1],
  [0.35, 1, 1.016, 1.005, 1.004, 0, 1, 0.05, 1],
  [0.383, 1, 0.99, 1, 1, 0, 1, 0, 1],
  [0.45, 1, 1, 1, 1, 0, 1, 0, 1],
];
const CLOSING = [
  [0, 0, 0, 0, 0, 0, 1, 0, 1],
  [0.025, 0.16, -0.19, 0.18, 0.19, 3, 0.8, 0.2, 1],
  [0.075, 0.43, 0.114, 0.467, 0.49, 8, 0, 0.5, 0.8],
  [0.125, 0.6, 0.39, 0.654, 0.647, 8, 0, 0.6, 0.3],
  [0.15, 0.67, 0.54, 0.72, 0.706, 8, 0, 0.8, 0.15],
  [0.175, 0.737, 0.61, 0.79, 0.8, 8, 0, 1, 0.12],
  [0.2, 0.84, 0.76, 0.906, 0.897, 8, 0, 1, 0.35],
  [0.225, 0.92, 0.94, 0.98, 0.926, 8, 0, 1, 0.9],
  [0.25, 0.975, 1, 1.01, 1, 8, 0, 1, 1],
  [0.275, 0.99, 1.045, 1, 1, 8, 0, 1, 1],
  [0.32, 1, 1, 1, 1, 8, 0, 1, 1],
];
/** The control shows again while the panel is still coming back to it. */
const CONTROL_BACK_MS = 190;

/** How much further down than the middle a drop is widest. */
const EGG = 0.12;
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
}

/** Plays the pour and resolves when it is over; at once when nothing should move. */
export async function morph({ shell, content, control, panel, radius }: Morph, way: 'open' | 'close', onControlBack?: () => void): Promise<void> {
  if (prefersReducedMotion()) return onControlBack?.();
  const [from, to] = way === 'open' ? [control, panel] : [panel, control];
  const frames = way === 'open' ? OPENING : CLOSING;
  const duration = frames[frames.length - 1][0];
  const at = (a: number, b: number, share: number) => a + (b - a) * share;
  const [middleX, middleY] = [panel.x + panel.width / 2, panel.y + panel.height / 2];
  const tip = [control.y + control.height / 2 > middleY, control.x + control.width / 2 > middleX];
  const shapes = frames.map(([time, across, down, wide, high, blur, opacity, round, point]) => {
    const width = Math.max(1, at(from.width, to.width, wide));
    const height = Math.max(1, at(from.height, to.height, high));
    const x = at(from.x + from.width / 2, to.x + to.width / 2, across) - middleX;
    const y = at(from.y + from.height / 2, to.y + to.height / 2, down) - middleY;
    const cornerWide = Math.min(at(radius, width / 2, round), width / 2);
    const cornerHigh = Math.min(at(radius, height / 2, round), height / 2);
    // Clockwise from the top left: an egg, and a drop while the control still holds a corner of it.
    const kept = CORNERS.map(([bottom, right]) => (bottom === tip[0] && right === tip[1] ? point : 1));
    const upper = 1 + EGG * round;
    const corners = (a: number, b: number) => `${kept.map((share) => `${share * cornerWide * a}px`).join(' ')} / ${kept.map((share, i) => `${share * cornerHigh * (CORNERS[i][0] ? 2 - upper : upper) * b}px`).join(' ')}`;
    return { offset: time / duration, width, height, x, y, corners, blur, opacity };
  });
  const options = { duration: duration * 1000, easing: 'linear', fill: 'both' as const };
  shell.classList.add('menu-pouring');
  const moves = [
    shell.animate(
      shapes.map(({ offset, width, height, x, y, corners }) => ({
        offset,
        transform: `translate(${x}px, ${y}px) scale(${width / panel.width}, ${height / panel.height})`,
        borderRadius: corners(panel.width / width, panel.height / height),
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
  const back = way === 'close' ? setTimeout(() => onControlBack?.(), CONTROL_BACK_MS) : undefined;
  await Promise.all(moves.map((move) => move.finished.catch(() => {})));
  clearTimeout(back);
  if (way === 'open') {
    shell.classList.remove('menu-pouring');
    moves.forEach((move) => move.cancel());
  }
  else onControlBack?.();
}
