/**
 * Where iOS begins the lines of a text, for one it was never asked about (ios/lines.json holds those it was). Found from its
 * answers to 1500 texts at eight settings: 97 of 100 come out the same, also of texts that were not among them; of names in the narrow
 * cells of the class table 99.
 *
 * A Chinese text of a SwiftUI text style is set as a whole: what its lines leave empty is least when squared, a last line shorter than a
 * fifth of the room and 1.3 letters counts as if it left the rest empty, and the last break splits no word. UIKit and a plain size
 * fill line after line, and so does English; there a text of two lines leaves no word alone on the second.
 */
import { APART, asides, HAN, isApart, isChineseApp, isHan, isWide, lookAt } from './marks.ts';

const OPENS = /[「『（《【〈([{“‘]/;
const CLOSES = /[」』）》】〉…·%)\]}.,!?:;”’，。、：；？！]/;
const WORDY = /[\w./@'’-]/;

/** A Chinese character's width in em, up to each size. */
const WIDTHS: [size: number, width: number][] = [[11, 0.9942], [12, 0.9932], [16, 0.9922], [19.99, 0.9912], [20, 0.9577], [21, 0.9549], [28, 0.9521], [31, 0.9492], [Infinity, 0.9474]];
/** Latin or a figure. */
const LETTER = /^(?!\p{Script=Han})[\p{L}\d]/u;
/** How far a letter stands from the Chinese before it, in em: `text-autospace`, which theme.css has for Chinese only. */
const gapBefore = (line: string, i: number) => (isChineseApp() && isHan(line[i - 1]) && LETTER.test(line[i]!) ? APART : 0);
export const hanWidth = (size: number) => WIDTHS.find(([to]) => size <= to)![1];

export interface Setting {
  /** The room of a line, in points. */
  room: number;
  size: number;
  weight: number;
  /** Whether it is SwiftUI's, of a text style. */
  styled: boolean;
  /** As in `Look`. */
  plain?: boolean;
  /** The width of letters and figures, in points. */
  measure: (text: string) => number;
}

/** Tells how wide a line is that holds the letters from one to another, in points. A space at its end counts for nothing; `behind` is what else stands in it. */
export function rulerOf(text: string, { size, weight, plain, measure }: Setting): (from: number, to: number, behind?: string) => number {
  const look = lookAt(size, weight, plain);
  const apart = isChineseApp() ? APART : 0;
  const before = (line: string, i: number) => size * (asides(line, i, look)[0] + gapBefore(line, i));
  const after = (line: string, i: number) => size * (asides(line, i, look)[1] + (isHan(line[i + 1]) && LETTER.test(line[i]!) ? apart : 0));
  // On one endless line: with which letter the run of each letter begins, and where; and where each letter ends.
  const runs: [first: number, left: number][] = [];
  const rights: number[] = [];
  const rightOf = (i: number) => (rights[i] ??= runs[i]![1] + (isWide(text[i]) ? hanWidth(size) * size : measure(text.slice(runs[i]![0], i + 1))));
  const isAlone = (letter?: string) => isWide(letter) || isApart(letter);
  for (let i = 0, at = 0; i < text.length;) {
    const first = i;
    at += before(text, first);
    do runs.push([first, at]); while (++i < text.length && !isAlone(text[first]) && !isAlone(text[i]));
    at = rightOf(i - 1) + after(text, i - 1);
  }
  return (from, to, behind = '') => {
    const line = text.slice(from, to).trimEnd();
    if (!line) return 0;
    const [first, left] = runs[from]!;
    return before(line, 0) + rightOf(from + line.length - 1) - (first === from ? left : rightOf(from - 1)) + after(line + behind, line.length - 1);
  };
}

const segmenterOf = (granularity: 'word' | 'grapheme') => (typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-Hant', { granularity }) : null);
const [WORDS, LETTERS] = [segmenterOf('word'), segmenterOf('grapheme')];
const startsOf = (segmenter: Intl.Segmenter | null, text: string): number[] => (segmenter ? [...segmenter.segment(text)].map(({ index }) => index) : [...text].map((_, i) => i));

/** Where each letter begins. */
export const letterStarts = (text: string): number[] => startsOf(LETTERS, text);

/** Where the words of a Chinese text begin. A word of four characters is two words for iOS, as in 線性代數. */
const wordStarts = (text: string): number[] => {
  const starts = startsOf(WORDS, text);
  return starts.flatMap((start, i) => ((starts[i + 1] ?? text.length) - start === 4 && isHan(text[start]) ? [start, start + 2] : [start]));
};

/** Between which letters a line may break at all. An emoji of several parts is one letter. */
export function placesOf(text: string, letters = letterStarts(text)): number[] {
  const places: number[] = [];
  const isChinese = HAN.test(text);
  for (const i of letters) {
    if (!i) continue;
    const [last, next] = [text[i - 1]!, text[i]!];
    if (/\s/.test(next)) continue;
    if (/\s/.test(last) || (/[-–—]/.test(last) && /\w/.test(text[i - 2] ?? '') && /\p{L}/u.test(next))) places.push(i);
    else if (/[/?]/.test(last) && (text[i - 2] === '/' || /[a-z]/i.test(text[i - 2] ?? '')) && /[a-z]/i.test(next)) places.push(i);
    else if (isChinese && !CLOSES.test(next) && !OPENS.test(last) && !(WORDY.test(last) && WORDY.test(next))) places.push(i);
  }
  return places;
}

/** The places, and in a word that is wider than the room those where it fills line after line. */
function withLongWords(places: number[], letters: number[], width: (from: number, to: number) => number, room: number, length: number): number[] {
  return [0, ...places].flatMap((from, i) => {
    const to = places[i] ?? length;
    const starts = from ? [from] : [];
    if (width(from, to) <= room) return starts;
    let [line, last] = [from, from];
    for (const letter of [...letters.filter((at) => at > from && at < to), to]) {
      if (last > line && width(line, letter) > room) starts.push((line = last));
      last = letter;
    }
    return starts;
  });
}

export function lineBreaks(text: string, setting: Setting): number[] {
  const { room, size, styled } = setting;
  // Each paragraph on its own.
  if (text.includes('\n')) {
    let from = 0;
    return text.split('\n').flatMap((paragraph) => {
      const starts = [...(from ? [from] : []), ...lineBreaks(paragraph, setting).map((at) => at + from)];
      from += paragraph.length + 1;
      return starts;
    });
  }
  const width = rulerOf(text, setting);
  if (!(room > 0) || width(0, text.length) <= room) return [];
  const letters = letterStarts(text);
  const places = withLongWords(placesOf(text, letters), letters, width, room, text.length);
  const isChinese = HAN.test(text);
  const words = new Set(isChinese ? wordStarts(text) : places);
  if (isChinese && styled) return balanced(text.length, places, words, width, room, size);

  const starts: number[] = [];
  // As iOS fills a line, its first letter still stands apart from the Chinese it is taken from.
  const look = lookAt(size, setting.weight, setting.plain);
  const filled = (from: number, to: number) => width(from, to) + (from ? size * Math.max(0, asides(text, from, look)[0] + gapBefore(text, from)) : 0);
  let [line, last] = [0, 0];
  for (const place of [...places, text.length]) {
    if (last > line && filled(line, place) > room) starts.push((line = last));
    last = place;
  }
  if (starts.length !== 1) return starts;
  const at = starts[0]!;
  const before = places.findLast((place) => place < at && words.has(place));
  if (!before || width(before, text.length) > room) return starts;
  const rest = text.slice(at);
  // The last word goes down whole; where a mark follows it, the word before it goes along.
  const alone = width(before, text.length) <= 1.8 * width(0, before) && (isChinese ? !places.some((place) => place > at && words.has(place)) && (!words.has(at) || CLOSES.test(rest.at(-1)!))
    : rest.length <= 10 && /^[\p{L}\d][^\s–—-]*$/u.test(rest));
  return alone ? [before] : starts;
}

/** The breaks that leave the least empty. */
function balanced(length: number, places: number[], words: Set<number>, width: (from: number, to: number) => number, room: number, size: number): number[] {
  const all = [0, ...places, length];
  const costs = [0];
  const from = [0];
  const least = 0.2 * room + 1.3 * size;
  for (let end = 1; end < all.length; end += 1) {
    const isLast = end === all.length - 1;
    costs[end] = Infinity;
    for (let start = end - 1; start >= 0; start -= 1) {
      const wide = width(all[start]!, all[end]!);
      if (wide > room && start < end - 1) break;
      const splits = isLast && start > 0 && !words.has(all[start]!);
      const cost = costs[start]! + Math.max(0, (isLast ? least : room) - wide) ** 2 + (splits ? (4 * size) ** 2 : 0);
      if (cost < costs[end]!) [costs[end], from[end]] = [cost, start];
    }
  }
  const starts: number[] = [];
  for (let end = from.at(-1)!; end > 0; end = from[end]!) starts.unshift(all[end]!);
  return starts;
}
