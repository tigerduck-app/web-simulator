/** A menu keeps so far from the screen's top and foot. */
const MARGIN = 48;
/** What the system's own bars take of a screen: a menu reckons with what they leave. */
const BARS = 48;

/** Where Material puts a menu for what it opens from, and the corner it grows out of (DropdownMenuPositionProvider). */
export function placeMenu(from: { left: number; top: number; right: number; bottom: number }, size: { width: number; height: number }, screen: { width: number; height: number }) {
  const least = ([low, high]: [number, number], wanted: number[]) => wanted.find((at) => at >= low && at <= high) ?? Math.max(low, Math.min(high, wanted.at(-1)!));
  const left = least([0, screen.width - size.width], [from.left, from.right - size.width]);
  const [highest, lowest] = [MARGIN, screen.height - BARS - MARGIN - size.height];
  const nearer = from.top + from.bottom < screen.height ? highest : lowest;
  // One taller than the screen has room for stands in its middle.
  const top = highest > lowest ? (screen.height - size.height) / 2 : least([highest, lowest], [from.bottom, from.top - size.height, from.top - size.height / 2, nearer]);
  const share = (low: number, high: number, start: number, length: number) =>
    start >= high ? 0 : start + length <= low ? 1 : ((Math.max(low, start) + Math.min(high, start + length)) / 2 - start) / length;
  return { left, top, origin: [share(from.left, from.right, left, size.width), share(from.top, from.bottom, top, size.height)] as const };
}
