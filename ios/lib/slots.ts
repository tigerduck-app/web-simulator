/** How the items lie. The cells of a grid must be of one size. */
export type Arrangement = 'row' | 'column' | 'grid';
export interface Slot { left: number; top: number; width: number; height: number }
export interface Way { x: number; y: number }

/** A held item goes past the ends of its row by this much at most. */
const SLACK = 8;

/** Where a box starts, and how long it is, along a row or a column. */
const along = (arrangement: Arrangement, { left, top, width, height }: Slot) => (arrangement === 'row' ? [left, width] : [top, height]);

/** How far the held item of a row goes along it. */
export function withinRow(slots: Slot[], index: number, x: number): number {
  const [own, first, last] = [slots[index], slots[0], slots.at(-1)!];
  return Math.min(Math.max(x, first.left - own.left - SLACK), last.left + last.width - own.left - own.width + SLACK);
}

/** Which slot it takes: in a grid the nearest, in a line the farthest whose near edge its middle has passed. */
export function targetOf(arrangement: Arrangement, slots: Slot[], index: number, offset: Way): number {
  const own = slots[index];
  if (arrangement === 'grid') {
    const far = slots.map(({ left, top }) => Math.hypot(left - own.left - offset.x, top - own.top - offset.y));
    return far.indexOf(Math.min(...far));
  }
  const [start, length] = along(arrangement, own);
  const middle = start + length / 2 + (arrangement === 'row' ? offset.x : offset.y);
  const after = slots.findLastIndex((slot, place) => place > index && middle > along(arrangement, slot)[0]);
  if (after >= 0) return after;
  const before = slots.findIndex((slot, place) => place < index && middle < along(arrangement, slot)[0] + along(arrangement, slot)[1]);
  return before >= 0 ? before : index;
}

/** How far the item at `place` makes room for the held one, or that one goes to its new slot. */
export function wayOf(arrangement: Arrangement, slots: Slot[], index: number, target: number, place: number): Way {
  const own = slots[place];
  const back = place > index;
  if (place !== index && (back ? place > target : place < target)) return { x: 0, y: 0 };
  if (arrangement === 'grid') {
    const to = slots[place === index ? target : back ? place - 1 : place + 1];
    return { x: to.left - own.left, y: to.top - own.top };
  }
  const [start, length] = along(arrangement, slots[index]);
  let way: number;
  if (place === index) {
    const [to, its] = along(arrangement, slots[target]);
    way = target > index ? to + its - start - length : to - start;
  } else {
    const [[first, its], [second]] = [along(arrangement, slots[0]), along(arrangement, slots[1])];
    way = (length + second - first - its) * (back ? -1 : 1);
  }
  return arrangement === 'row' ? { x: way, y: 0 } : { x: 0, y: way };
}

/** Puts one id where another stands, as the app's list does with what is dragged over it. */
export function onto<T>(list: T[], from: T, to: T): T[] {
  const place = list.indexOf(to);
  const rest = list.filter((one) => one !== from);
  rest.splice(place, 0, from);
  return rest;
}
