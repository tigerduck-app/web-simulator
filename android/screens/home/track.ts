import { MINUTE_MS } from '../../lib/time';
import { POINTS_PER_MINUTE, xOf } from '../../lib/scale';
import type { Item } from '../../lib/timeline';

type Anchors = Parameters<typeof xOf>[0];
/** A pixel of the reference device: the app draws the thumb, its dot, the marks and the corners in those and not in points. */
const PX = 1 / 3;
const HEIGHT = 36;
const BLOCK = 18;
const LEAST = 28;
const MARK_MS = 15 * MINUTE_MS;

/** Draws the time machine's track around the time picked (FluidTrack). */
export function drawTrack(canvas: HTMLCanvasElement, items: readonly Item[], anchors: Anchors, time: number, isDark: boolean): void {
  const width = canvas.clientWidth;
  if (!width) return;
  const scale = Math.max(2, devicePixelRatio);
  canvas.width = Math.round(width * scale);
  canvas.height = HEIGHT * scale;
  const paint = canvas.getContext('2d')!;
  paint.scale(scale, scale);
  const middle = width / 2;
  const picked = xOf(anchors, time);
  const x = (at: number) => middle + xOf(anchors, at) - picked;

  for (const { start, end, color } of items) {
    const [left, right] = [x(start), x(end)];
    const wide = Math.max(LEAST, right - left);
    const from = (left + right) / 2 - wide / 2;
    if (from + wide < 0 || from > width) continue;
    const isOn = start <= time && time < end;
    paint.globalAlpha = Math.min(1, (isOn ? 0.5 : 0.3) * (isDark ? 2.3 : 1));
    paint.fillStyle = color;
    paint.beginPath();
    paint.roundRect(from, (HEIGHT - BLOCK) / 2, wide, BLOCK, 4 * PX);
    paint.fill();
  }

  paint.fillStyle = '#fff';
  const around = (width / POINTS_PER_MINUTE) * MINUTE_MS;
  for (let at = Math.trunc((time - around) / MARK_MS) * MARK_MS; at <= time + around; at += MARK_MS) {
    const mark = x(at);
    if (mark < -4 || mark > width + 4) continue;
    const isHour = at % (4 * MARK_MS) === 0;
    paint.globalAlpha = isHour ? 0.15 : 0.1;
    paint.beginPath();
    if (isHour) paint.rect(mark - PX / 2, (HEIGHT - 14) / 2, PX, 14);
    else paint.arc(mark, HEIGHT / 2, 1.5 * PX, 0, 7);
    paint.fill();
  }

  paint.globalAlpha = 0.7;
  paint.beginPath();
  paint.roundRect(middle - PX, (HEIGHT - 28) / 2, 2 * PX, 28, PX);
  paint.fill();
  paint.globalAlpha = 1;
  paint.fillStyle = items.find(({ start, end }) => start <= time && time < end)?.color ?? '#fff';
  paint.beginPath();
  paint.arc(middle, HEIGHT / 2, 4 * PX, 0, 7);
  paint.fill();
}
