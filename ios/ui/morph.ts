import { prefersReducedMotion } from '../lib/springs';

/**
 * How iOS 27 pours a control into the panel it opens and back, read frame by frame from a recording of
 * the app's Home menu: seconds, then how far the centre has gone across and down and the size has grown
 * wide and high, each from the start (0) to the end (1), then the content's blur in points and opacity.
 */
const OPENING = [
  [0, 0, 0, 0, 0, 10, 0],
  [0.017, 0.01, 0.02, -0.01, -0.01, 10, 0],
  [0.05, 0.314, 0.44, 0.206, 0.206, 10, 0.3],
  [0.083, 0.56, 0.871, 0.514, 0.47, 8, 0.6],
  [0.117, 0.763, 1.214, 0.748, 0.7, 6, 0.8],
  [0.15, 0.907, 1.437, 0.893, 0.868, 5, 0.9],
  [0.183, 0.987, 1.504, 0.977, 0.934, 3.5, 1],
  [0.217, 1.013, 1.444, 1.023, 0.985, 2, 1],
  [0.25, 1.025, 1.31, 1.028, 1.015, 0.5, 1],
  [0.283, 1.017, 1.184, 1.028, 1.022, 0, 1],
  [0.317, 1.01, 1.08, 1.014, 1.011, 0, 1],
  [0.35, 1, 1.016, 1.005, 1.004, 0, 1],
  [0.383, 1, 0.99, 1, 1, 0, 1],
  [0.45, 1, 1, 1, 1, 0, 1],
];
const CLOSING = [
  [0, 0, 0, 0, 0, 0, 1],
  [0.025, 0.16, -0.19, 0.18, 0.19, 3, 0.8],
  [0.075, 0.43, 0.114, 0.467, 0.49, 8, 0],
  [0.125, 0.6, 0.39, 0.654, 0.647, 8, 0],
  [0.15, 0.67, 0.54, 0.72, 0.706, 8, 0],
  [0.175, 0.737, 0.61, 0.79, 0.8, 8, 0],
  [0.2, 0.84, 0.76, 0.906, 0.897, 8, 0],
  [0.225, 0.92, 0.94, 0.98, 0.926, 8, 0],
  [0.25, 0.975, 1, 1.01, 1, 8, 0],
  [0.275, 0.99, 1.045, 1, 1, 8, 0],
  [0.32, 1, 1, 1, 1, 8, 0],
];
/** The control shows again while the panel is still coming back to it. */
const CONTROL_BACK_MS = 190;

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
  const shapes = frames.map(([time, across, down, wide, high, blur, opacity]) => {
    const width = Math.max(1, at(from.width, to.width, wide));
    const height = Math.max(1, at(from.height, to.height, high));
    const x = at(from.x + from.width / 2, to.x + to.width / 2, across) - middleX;
    const y = at(from.y + from.height / 2, to.y + to.height / 2, down) - middleY;
    // Round while small, and never rounder than half of it.
    const grown = Math.min(1, width / panel.width);
    const corner = Math.min(width, height) / 2 * (1 - grown ** 3) + radius * grown ** 3;
    return { offset: time / duration, width, height, x, y, corner, blur, opacity };
  });
  const options = { duration: duration * 1000, easing: 'linear', fill: 'both' as const };
  const moves = [
    shell.animate(
      shapes.map(({ offset, width, height, x, y, corner }) => ({
        offset,
        transform: `translate(${x}px, ${y}px) scale(${width / panel.width}, ${height / panel.height})`,
        borderRadius: `${(corner * panel.width) / width}px / ${(corner * panel.height) / height}px`,
      })),
      options
    ),
    content.animate(
      shapes.map(({ offset, width, height, x, y, corner, blur, opacity }) => {
        // The text goes half the way with the panel, and the panel's outline cuts it.
        const slide = y / 2;
        const top = (panel.height - height) / 2 + y - slide;
        const left = (panel.width - width) / 2 + x;
        return {
          offset,
          opacity,
          filter: `blur(${blur}px)`,
          transform: `translateY(${slide}px)`,
          clipPath: `inset(${top}px ${panel.width - width - left}px ${panel.height - height - top}px ${left}px round ${corner}px)`,
        };
      }),
      options
    ),
  ];
  const back = way === 'close' ? setTimeout(() => onControlBack?.(), CONTROL_BACK_MS) : undefined;
  await Promise.all(moves.map((move) => move.finished.catch(() => {})));
  clearTimeout(back);
  if (way === 'open') moves.forEach((move) => move.cancel());
  else onControlBack?.();
}
