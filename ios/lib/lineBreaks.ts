/**
 * Where iOS begins the lines of a text, for one it was never asked about (ios/lines.json holds those it was). Found from its
 * answers to 1500 texts at eight settings: 97 of 100 come out the same, also of texts that were not among them.
 *
 * A Chinese text of a SwiftUI text style is set as a whole: what its lines leave empty is least when squared, a last line shorter than a
 * fifth of the room and 1.3 letters counts as if it left the rest empty, and the last break splits no word. UIKit and a plain size
 * fill line after line, and so does English; there a text of two lines leaves no word alone on the second.
 */
import { asides, HAN, isHan, isWide, type Look } from './marks.ts';

const OPENS = /[「『（《【〈([{“‘]/;
const CLOSES = /[」』）》】〉…·%)\]}.,!?:;”’，。、：；？！]/;
const WORDY = /[\w./@'’-]/;

/** A Chinese character's width at each size of iOS's text styles, in em. */
const WIDTHS: [size: number, width: number][] = [[11, 0.9942], [12, 0.9932], [13, 0.9922], [17, 0.9912], [20, 0.9577], [22, 0.9521], [34, 0.9474]];
/** What `text-autospace` puts between Chinese and a letter or a figure. */
const APART = 0.125;

export interface Setting {
  /** The room of a line, in points. */
  room: number;
  size: number;
  weight: number;
  /** Whether it is SwiftUI's, of a text style. */
  styled: boolean;
  /** The width of letters and figures, in points. */
  measure: (text: string) => number;
}

/** Where each letter ends on one endless line, in em. */
function endsOf(text: string, look: Look, { size, measure }: Setting): number[] {
  const [, han] = WIDTHS.findLast(([from]) => size >= from) ?? WIDTHS[0]!;
  const ends: number[] = [];
  let at = 0;
  for (let i = 0; i < text.length;) {
    const start = i;
    if (isWide(text[i])) i += 1;
    else while (i < text.length && !isWide(text[i])) i += 1;
    const run = text.slice(start, i);
    at += asides(text, start, look)[0] + (isHan(text[start - 1]) && /[\p{L}\d]/u.test(run[0]!) && !isHan(run) ? APART : 0);
    for (let n = 1; n < run.length; n += 1) ends.push(at + measure(run.slice(0, n)) / size);
    at += (isWide(run) ? han : measure(run) / size) + asides(text, i - 1, look)[1] + (isHan(text[i]) && /[\p{L}\d]/u.test(run.at(-1)!) && !isHan(run) ? APART : 0);
    ends.push(at);
  }
  return ends;
}

const segmenterOf = (granularity: 'word' | 'grapheme') => (typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-Hant', { granularity }) : null);
const [WORDS, LETTERS] = [segmenterOf('word'), segmenterOf('grapheme')];
const startsOf = (segmenter: Intl.Segmenter | null, text: string): number[] => (segmenter ? [...segmenter.segment(text)].map(({ index }) => index) : [...text].map((_, i) => i));

/** Where the words of a Chinese text begin. */
export const wordStarts = (text: string): number[] => startsOf(WORDS, text);

/** Between which letters a line may break at all. An emoji of several parts is one letter. */
function placesOf(text: string, letters: number[]): number[] {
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
  const { room, size, weight, styled } = setting;
  // Each paragraph on its own.
  if (text.includes('\n')) {
    let from = 0;
    return text.split('\n').flatMap((paragraph) => {
      const starts = [...(from ? [from] : []), ...lineBreaks(paragraph, setting).map((at) => at + from)];
      from += paragraph.length + 1;
      return starts;
    });
  }
  const look = { weight, title: size > 19 };
  const ends = endsOf(text, look, setting);
  const width = (from: number, to: number) => {
    let last = to;
    while (last > from && /\s/.test(text[last - 1]!)) last -= 1;
    if (last === from) return 0;
    // A mark has less room at the start or the end of a line than within it.
    const start = isWide(text[from]) ? asides(text.slice(from, from + 2), 0, look)[0] - asides(text, from, look)[0] : 0;
    const end = isWide(text[last - 1]) ? asides(text.slice(from, last), last - 1 - from, look)[1] - asides(text, last - 1, look)[1] : 0;
    return (ends[last - 1]! - (from ? ends[from - 1]! : 0) + start + end) * size;
  };
  if (!(room > 0) || width(0, text.length) <= room) return [];
  const letters = startsOf(LETTERS, text);
  const places = withLongWords(placesOf(text, letters), letters, width, room, text.length);
  const isChinese = HAN.test(text);
  const words = new Set(isChinese ? wordStarts(text) : places);
  if (isChinese && styled) return balanced(text.length, places, words, width, room, size);

  const starts: number[] = [];
  let [line, last] = [0, 0];
  for (const place of [...places, text.length]) {
    if (last > line && width(line, place) > room) starts.push((line = last));
    last = place;
  }
  if (starts.length !== 1) return starts;
  const at = starts[0]!;
  const before = places.findLast((place) => place < at && words.has(place));
  if (!before || width(before, text.length) > room) return starts;
  const rest = text.slice(at);
  // The last word goes down whole; where a mark follows it, the word before it goes along.
  const alone = isChinese ? !places.some((place) => place > at && words.has(place)) && (!words.has(at) || CLOSES.test(rest.at(-1)!))
    : rest.length <= 10 && /^[\p{L}\d][^\s–—-]*$/u.test(rest) && width(before, text.length) <= 1.5 * width(0, before);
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
