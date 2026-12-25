import { dayOf, MINUTE_MS } from './time.ts';

/** What the track needs to know of a block (TimeSliderItem). */
interface Block {
  start: number;
  end: number;
}

export const POINTS_PER_MINUTE = 0.9;
const LOG_MINUTES = 30;
const [LEAST_GAP, MOST_GAP, NIGHT] = [20, 80, 40];

function gap(minutes: number) {
  if (minutes <= 0) return LEAST_GAP;
  const compressed = Math.log(1 + minutes / LOG_MINUTES) * POINTS_PER_MINUTE * LOG_MINUTES;
  return Math.min(Math.max(Math.min(minutes * POINTS_PER_MINUTE, compressed), LEAST_GAP), MOST_GAP);
}

type Anchor = [time: number, x: number];

/** Where times lie on the track, whose gaps between classes are pressed together (TimeSliderViewModel.rebuildAnchors). */
export function anchorsOf(items: readonly Block[]): Anchor[] {
  if (!items.length) return [];
  let x = 0;
  const anchors: Anchor[] = [[items[0].start - 60 * MINUTE_MS, 0]];
  x += gap(60);
  items.forEach((item, i) => {
    anchors.push([item.start, x]);
    x += ((item.end - item.start) / MINUTE_MS) * POINTS_PER_MINUTE;
    anchors.push([item.end, x]);
    const next = items[i + 1];
    if (next && next.start > item.end) x += dayOf(item.start) !== dayOf(next.start) ? NIGHT : gap((next.start - item.end) / MINUTE_MS);
  });
  anchors.push([items.at(-1)!.end + 60 * MINUTE_MS, x + gap(60)]);
  return anchors;
}

function between(anchors: readonly Anchor[], value: number, from: 0 | 1, perPoint: number): number {
  const to = (1 - from) as 0 | 1;
  const [first, last] = [anchors[0], anchors.at(-1)!];
  if (value <= first[from]) return first[to] - (first[from] - value) * perPoint;
  if (value >= last[from]) return last[to] + (value - last[from]) * perPoint;
  const i = anchors.findIndex((anchor) => value <= anchor[from]);
  const [a, b] = [anchors[i - 1], anchors[i]];
  return b[from] === a[from] ? a[to] : a[to] + ((value - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
}

export const xOf = (anchors: readonly Anchor[], time: number) => between(anchors, time, 0, POINTS_PER_MINUTE / MINUTE_MS);
export const timeAt = (anchors: readonly Anchor[], x: number) => between(anchors, x, 1, MINUTE_MS / POINTS_PER_MINUTE);

export interface Shown<T extends Block> {
  item: T;
  /** It is beside the time picked and not on it. */
  muted: boolean;
}

/** The cards for a moment: what is on, or else the last one before it and the next one after it. */
export function shownAt<T extends Block>(items: readonly T[], time: number): Shown<T>[] {
  const on = items.filter(({ start, end }) => start <= time && time < end);
  if (on.length) return on.map((item) => ({ item, muted: false }));
  return [items.findLast(({ end }) => end <= time), items.find(({ start }) => start > time)].filter((item) => item !== undefined).map((item) => ({ item, muted: true }));
}
