import { startOfTaipeiDay } from './time.ts';

/** The time machine's track: class time at a fixed scale, the gaps between classes compressed. */
const POINTS_PER_MINUTE = 0.9;
const REFERENCE_MINUTES = 30;
const MIN_GAP = 20;
const MAX_GAP = 80;
const DAY_GAP = 40;
const HOUR_MS = 3600_000;

interface Anchor {
  t: number;
  x: number;
}

function gapWidth(minutes: number): number {
  if (minutes <= 0) return MIN_GAP;
  const linear = minutes * POINTS_PER_MINUTE;
  const compressed = Math.log(1 + minutes / REFERENCE_MINUTES) * POINTS_PER_MINUTE * REFERENCE_MINUTES;
  return Math.min(Math.max(Math.min(linear, compressed), MIN_GAP), MAX_GAP);
}

/** The app's OverlapLanes: which lane of how many each item takes, in the order of `items`, beside the others it overlaps. */
export function timelineLanes(items: { start: number; end: number }[]): { lane: number; count: number }[] {
  const lanes = items.map(() => ({ lane: 0, count: 1 }));
  let [group, ends, until]: [number[], number[], number] = [[], [], -Infinity];
  for (const index of items.map((_, i) => i).sort((a, b) => items[a].start - items[b].start)) {
    const { start, end } = items[index];
    if (start >= until) [group, ends] = [[], []];
    until = Math.max(until, end);
    group.push(index);
    const free = ends.findIndex((over) => over <= start);
    const lane = free < 0 ? ends.length : free;
    ends[lane] = end;
    lanes[index].lane = lane;
    for (const other of group) lanes[other].count = ends.length;
  }
  return lanes;
}

export function timelineAnchors(items: { start: number; end: number }[]): Anchor[] {
  const busy: { start: number; end: number }[] = [];
  for (const item of [...items].sort((a, b) => a.start - b.start)) {
    const last = busy[busy.length - 1];
    if (last && item.start <= last.end) last.end = Math.max(last.end, item.end);
    else busy.push({ ...item });
  }
  if (!busy.length) return [];
  const anchors: Anchor[] = [{ t: busy[0].start - HOUR_MS, x: 0 }];
  let x = gapWidth(60);
  busy.forEach((span, i) => {
    anchors.push({ t: span.start, x });
    x += ((span.end - span.start) / 60_000) * POINTS_PER_MINUTE;
    anchors.push({ t: span.end, x });
    const next = busy[i + 1];
    if (!next) return;
    const crossesDay = startOfTaipeiDay(span.start) !== startOfTaipeiDay(next.start);
    x += crossesDay ? DAY_GAP : gapWidth((next.start - span.end) / 60_000);
  });
  x += gapWidth(60);
  anchors.push({ t: busy[busy.length - 1].end + HOUR_MS, x });
  return anchors;
}

const MARKS_APART = 10;
const DAY = 1440;
/** How many minutes apart marks may be, and which of them are long: the closest that leaves them room is taken. */
const SCALES = [[15, 60], [30, 120], [60, 240], [120, 480], [240, DAY], [480, DAY], ...[1, 2, 4, 7, 14, 28].map((days) => [days * DAY, days * DAY])];

export interface Mark {
  t: number;
  x: number;
  long: boolean;
}

function marksBetween(from: Anchor, to: Anchor): Mark[] {
  const minutes = (to.t - from.t) / 60_000;
  if (minutes <= 0) return [];
  const scale = (to.x - from.x) / minutes;
  const index = SCALES.findIndex(([every]) => every * scale >= MARKS_APART);
  if (index < 0) return [];
  const [every, long] = SCALES[index];
  const midnight = startOfTaipeiDay(from.t);
  const offset = (from.t - midnight) / 60_000;
  // Where time is compressed, a mark leaves room for the one at the next class.
  const end = offset + minutes - (index ? MARKS_APART / scale : 0);
  const found: Mark[] = [];
  for (let minute = Math.ceil(offset / every) * every; minute < end; minute += every) found.push({ t: midnight + minute * 60_000, x: from.x + (minute - offset) * scale, long: minute % long === 0 });
  return found;
}

/** The marks along the track, and for `days` past its ends. */
export function timelineMarks(anchors: Anchor[], days: number): Mark[] {
  if (!anchors.length) return [];
  const [first, last] = [anchors[0], anchors[anchors.length - 1]];
  const beyond = days * DAY;
  const all = [
    { t: first.t - beyond * 60_000, x: first.x - beyond * POINTS_PER_MINUTE },
    ...anchors,
    { t: last.t + beyond * 60_000, x: last.x + beyond * POINTS_PER_MINUTE },
  ];
  const marks: Mark[] = [];
  for (let i = 1; i < all.length; i++) {
    const before = marks.length ? marks[marks.length - 1].x : -Infinity;
    const next = marksBetween(all[i - 1], all[i]);
    const from = next.findIndex(({ x }) => x - before >= MARKS_APART);
    if (from >= 0) marks.push(...next.slice(from));
  }
  return marks;
}

function interpolate(anchors: Anchor[], value: number, from: 't' | 'x', to: 't' | 'x', perUnit: number): number {
  const first = anchors[0];
  const last = anchors[anchors.length - 1];
  if (value <= first[from]) return first[to] - (first[from] - value) * perUnit;
  if (value >= last[from]) return last[to] + (value - last[from]) * perUnit;
  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (value >= a[from] && value <= b[from]) {
      const span = b[from] - a[from];
      return span > 0 ? a[to] + ((value - a[from]) / span) * (b[to] - a[to]) : a[to];
    }
  }
  return 0;
}

export function xFor(anchors: Anchor[], t: number): number {
  return anchors.length < 2 ? 0 : interpolate(anchors, t, 't', 'x', POINTS_PER_MINUTE / 60_000);
}

export function timeFor(anchors: Anchor[], x: number, fallback: number): number {
  return anchors.length < 2 ? fallback : interpolate(anchors, x, 'x', 't', 60_000 / POINTS_PER_MINUTE);
}
