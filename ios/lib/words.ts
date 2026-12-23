const HAN = /\p{Script=Han}/u;
const OPENS = /[「『（《]$/u;
const CLOSES = /^[」』）》，。、；：？！…]/u;
const FULL_WIDTH = /[\p{Script=Han}「」『』（）《》，。、；：？！]/u;

/** SwiftUI leaves no shorter last line. */
const LAST_LINE = 5;

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null;

/** The parts of a Chinese text between which iOS may break a line: it keeps words whole, and brackets and marks with theirs. */
export function words(text: string): string[] {
  if (!segmenter || !HAN.test(text)) return [text];
  const parts: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    const last = parts.at(-1);
    const breaks = last !== undefined && !OPENS.test(last) && !CLOSES.test(segment)
      && (FULL_WIDTH.test(last.slice(-1)) || FULL_WIDTH.test(segment[0])) && !/\s/.test(last.slice(-1) + segment[0]);
    if (last === undefined || breaks) parts.push(segment);
    else parts[parts.length - 1] += segment;
  }
  while (parts.length > 1 && parts[parts.length - 1].length < LAST_LINE) parts.push(parts.splice(-2).join(''));
  return parts;
}
