/**
 * How SwiftUI sets a text that has only so much room: `lineLimit`, `minimumScaleFactor` and the frame around it. It leaves the
 * work to NSStringDrawing, and this is what that answered for some 6000 names, rooms and sizes: 99 of 100 come out the same.
 * `Text.LayoutKey` tells other sizes, for a text that is asked for its layout is set by another engine.
 */
import { hanWidth, letterStarts, lineBreaks, placesOf, rulerOf, type Setting } from './lineBreaks.ts';
import { isWide, lookAt, type Look } from './marks.ts';

/** How far SF, and with it a line of Chinese, reaches over and under the line it stands on, for its size. */
export const [UP, DOWN] = [0.9521484375, 0.2412109375];

export interface Limits extends Omit<Setting, 'measure'> {
  lines: number;
  /** The room for all lines, in points. */
  height?: number;
  /** The share of its size that a text may shrink to. */
  least?: number;
  measure: (text: string, size: number) => number;
}

export interface Fit {
  size: number;
  look: Look;
  /** Where its lines after the first begin. */
  starts: number[];
  /** Before which letter the last line is cut, if it is. */
  end?: number;
  /** The width of its frame, in points. The lines stand in the middle of it, and a space that ends one hangs over. */
  width: number;
}

/** Before which letter the line that begins at `start` is cut, and how wide it is with its dots. These are of the font of the letter whose place they take. */
export function cut(text: string, start: number, setting: Setting): [end: number, width: number] {
  const { size, measure, room } = setting;
  const line = text.slice(start).split('\n', 1)[0]!;
  const width = rulerOf(line, setting);
  const wide = (end: number) => width(0, end, '…') + (isWide(line[end]) ? hanWidth(size) * size : measure('…'));
  // Nothing is tried far behind the room.
  const places = [...letterStarts(line), line.length];
  const behind = places.findIndex((at) => width(0, at) > room);
  const end = places.slice(0, behind < 0 ? undefined : behind).findLast((at) => !at || wide(at) + measure(/\s*$/.exec(line.slice(0, at))![0]) <= room) ?? 0;
  return [start + end, wide(end)];
}

export function fit(text: string, { lines, height = Infinity, least = 1, measure, ...rest }: Limits): Fit {
  const places = new Set(placesOf(text));
  const at = (share: number) => {
    const size = share === 1 ? rest.size : Math.round(rest.size * share * 4) / 4;
    const setting: Setting = { ...rest, size, measure: (part) => measure(part, size) };
    return { size, setting, starts: lineBreaks(text, setting), most: Math.min(lines, Math.floor(height / ((UP + DOWN) * size))) };
  };
  // A word that is broken does not fit, however many lines there are, nor does a single letter that is too wide.
  const fits = ({ starts, most, setting }: ReturnType<typeof at>) => starts.length < most && rulerOf(text, setting)(0, starts[0] ?? text.length) <= rest.room && starts.every((start) => places.has(start) || text[start - 1] === '\n');
  let set = at(1);
  if (least < 1 && !fits(set)) {
    let found: typeof set | undefined;
    // It halves the way between the two until they are a hundredth apart, and stays with the least where nothing fits.
    for (let [scale, over] = [least, 1]; over - scale > 0.01;) {
      const middle = (scale + over) / 2;
      const tried = at(middle);
      if (fits(tried)) [scale, found] = [middle, tried];
      else over = middle;
    }
    set = found ?? at(least);
  }
  const { size, setting, most } = set;
  const starts = set.starts.slice(0, Math.max(0, most - 1));
  const width = rulerOf(text, setting);
  const widths = [0, ...starts].map((start, i) => width(start, starts[i] ?? text.length));
  let end: number | undefined;
  if (starts.length < set.starts.length) [end, widths[starts.length]] = cut(text, starts.at(-1) ?? 0, setting);
  const right = Math.max(...widths.map((wide, i) => wide / 2 + (/\s/.test(text[starts[i]! - 1] ?? '') ? setting.measure(' ') : 0)));
  return { size, look: lookAt(size, rest.weight, rest.plain), starts, end, width: Math.min(rest.room, Math.max(...widths) / 2 + right) };
}
