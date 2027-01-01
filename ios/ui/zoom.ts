import { prefersReducedMotion } from '../lib/springs';
import { symbolOf, type Morph } from './morph';

/** SwiftUI's spring of a popover out of a button on the page: response 0.3 and damping 0.8, as in a recording that closes one. */
const SPEED = (2 * Math.PI) / 0.3;
const DAMPED = 0.8;
const SWINGS = Math.sqrt(1 - DAMPED ** 2);
/** What is left of the way after so many seconds. */
const leftAfter = (time: number) => Math.exp(-DAMPED * SPEED * time) * (Math.cos(SWINGS * SPEED * time) + (DAMPED / SWINGS) * Math.sin(SWINGS * SPEED * time));
const STEP = 1 / 60;
/** By then no pixel moves any more. */
const STEPS = 27;
const within = (value: number) => Math.min(1, Math.max(0, value));

/** Grows a glass button into its popover and back, as `morph` pours one: what is in it is drawn larger with the glass, and the button's symbol and the popover's content fade into each other. */
export async function zoom({ shell, content, control, panel, radius, button }: Morph, way: 'open' | 'close', onControlBack?: () => void): Promise<void> {
  if (prefersReducedMotion()) return onControlBack?.();
  // Turned around on its way, it goes on from where it is.
  const moving = shell.getAnimations();
  const from = moving.length ? shell.getBoundingClientRect() : way === 'open' ? control : panel;
  const to = way === 'open' ? panel : control;
  moving.concat(content.getAnimations()).forEach((move) => move.cancel());
  if (moving.length && content.previousElementSibling !== shell) content.previousElementSibling!.remove();
  const options = { duration: STEPS * STEP * 1000, easing: 'linear', fill: 'both' as const };
  const steps = Array.from({ length: STEPS + 1 }, (_, i) => {
    const left = i === STEPS ? 0 : leftAfter(i * STEP);
    const at = (side: 'x' | 'y' | 'width' | 'height') => to[side] + (from[side] - to[side]) * left;
    const [width, height] = [at('width'), at('height')];
    /** From the button (0) to the popover (1). */
    const open = (width - control.width) / (panel.width - control.width);
    // Its corners go with its size until it is nearly the button, which is round.
    const corner = (radius * width) / panel.width;
    return { offset: i / STEPS, open, width, height, borderRadius: `${corner + (height / 2 - corner) * within((0.25 - open) / 0.12)}px`, x: at('x') + width / 2 - panel.x - panel.width / 2, y: at('y') + height / 2 - panel.y - panel.height / 2 };
  });
  shell.classList.add('menu-pouring');
  const moves = [
    // Its size and not a scale, which would thin the rim and the blur.
    shell.animate(steps.map(({ offset, width, height, borderRadius, x, y }) => ({
      offset, borderRadius, width: `${width}px`, height: `${height}px`, transform: `translate(${x + (panel.width - width) / 2}px, ${y + (panel.height - height) / 2}px)`,
    })), options),
    content.animate(steps.map(({ offset, open, width, height, x, y }) => ({
      offset, opacity: within((open - 0.2) / 0.7), filter: `blur(${8 * within(1 - open)}px)`, transform: `translate(${x}px, ${y}px) scale(${width / panel.width}, ${height / panel.height})`,
    })), options),
  ];
  const symbol = button && symbolOf(button, control);
  if (symbol) {
    content.before(symbol);
    moves.push(symbol.animate(steps.map(({ offset, open, width, x, y }) => ({
      offset, opacity: within((0.85 - open) / 0.6), filter: `blur(${2.5 * within(open)}px)`,
      transform: `translate(${x + (panel.width - control.width) / 2}px, ${y + (panel.height - control.height) / 2}px) scale(${width / control.width})`,
    })), options));
  }
  const ended = await Promise.all(moves.map((move) => move.finished.then(() => true, () => false)));
  symbol?.remove();
  // Opened again meanwhile, the button is under another popover.
  if (!ended.every(Boolean) || !shell.isConnected) return;
  if (way === 'close') return onControlBack?.();
  shell.classList.remove('menu-pouring');
  moves.forEach((move) => move.cancel());
}
