import { cloneElement, Fragment, isValidElement, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import advances from './advances.json';

/** The app's type scale (TigerDuckTypography), with the weights it changes in places. The sizes are in theme.css. */
export type TextStyle = keyof typeof advances.letters;

/** Whether a text holds Chinese, and so has the height of its font. */
export const hasHan = (words: string) => HAN.test(words);
/** Letters proper, without the marks between them. */
const IDEOGRAPHS = /[\u3400-\u9fff]/;
const HAN = /[⺀-鿿豈-﫿＀-￯]/;

/** Where a long English word may break. Android knows by itself; a browser may not have the words. */
export const SOFT_HYPHEN = '\u00ad';

export const isElement = (node: ReactNode): node is ReactElement<{ children?: ReactNode }> => isValidElement<{ children?: ReactNode }>(node) && node.props.children !== undefined;
export const wordsIn = (node: ReactNode): string => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(wordsIn).join('') : isElement(node) ? wordsIn(node.props.children) : '');

/** How much closer two letters stand than their widths say, in shares of the letters' size, in each weight. The table has the first whole, and of the others what is not the same. */
const [MAIN, KERNS] = ['600', new Map(Object.entries(advances.kern as Record<string, Record<string, Record<string, string>>>).map(([weight, kern]) => [weight, new Map(Object.entries(kern).flatMap(([first, rows]) =>
  Object.entries(rows).flatMap(([units, seconds]) => [...seconds].map((second) => [first + second, Number(units) / 2048] as const))))]))];
const kernOf = (style: TextStyle, pair: string) => KERNS.get(String(advances.weight[style]))?.get(pair) ?? KERNS.get(MAIN)!.get(pair);

/** Chinese marks with an empty half: after those that close, and before those that open. Where another mark stands beside that half, Android leaves it out (the font's `chws`). */
const [CLOSES, OPENS, DOTS] = ['」』）】〉》〕', '「『（【〈《〔', '，。、：；！？・'];
const isTight = (letter: string, next: string) => (CLOSES.includes(letter) ? (CLOSES + OPENS + '，。、').includes(next) : (OPENS + DOTS).includes(letter) && OPENS.includes(next));

/** How much closer than their widths say the next letter stands, in shares of the letters' size. */
const closer = (style: TextStyle, letter: string, next: string | undefined) => (next === undefined ? 0 : kernOf(style, letter + next) ?? (isTight(letter, next) ? -0.5 : 0));

/** How much larger than their places the letters of an odd size are drawn: Android rounds only where the next one goes. */
const LARGER: Partial<Record<TextStyle, number>> = { 'cell-name': 12.3 / 12 };

/** The style of the bold words in a text of another one. */
const BOLD: Partial<Record<TextStyle, TextStyle>> = { 'body-large': 'body-large-bold', 'body-medium': 'body-medium-bold' };
export const styleIn = (node: ReactElement, style: TextStyle) => (node.type === 'b' ? BOLD[style] ?? style : style);

const GRID = 64;

/**
 * Android draws an app's letters on whole pixels: each is a whole number of them wide, and what stands between two adds up before
 * it is rounded, on through the bold words and the links among them, which only stand no closer to what is beside them. A browser places them anywhere. So each letter gets the space
 * after it that puts the next one where Android has it.
 */
function fitted(of: TextStyle, children: ReactNode): { nodes: ReactNode; /** How many pixels wide they are. */ wide: number } {
  const words = wordsIn(children);
  const all = [...words];
  const [hasHans, hasIdeographs] = [HAN.test(words), IDEOGRAPHS.test(words)];
  let [at, before, sum, wanted, stands, whole] = [0, 0, 0, 0, 0, 0];

  const lettersOf = (style: TextStyle, count: number, isLast: boolean): ReactNode => {
    const runs: { space: number; letters: string; natural: number; isHan: boolean }[] = [];
    for (const end = at + count; at < end; at += 1) {
      const letter = all[at];
      const joins = joinedAt(style, all, at);
      // The dots of a menu's sign come from another font in Android where no Chinese is around them, and are narrower.
      const wide = widthOf(style, letter) * (letter === '⋯' && !hasHans ? 0.75 : 1);
      // One that only says where a word may break takes no room.
      sum += letter === SOFT_HYPHEN ? 0 : joins ?? advances.apart[style] + closer(style, letter, at + 1 < end ? all[at + 1] : undefined) * advances.high[style];
      const after = isLast && at === end - 1 ? Math.floor(sum + 0.001) : Math.round(sum);
      const natural = letter === '⋯' ? advances.high[style] : wide * (LARGER[style] ?? 1);
      const space = after - before + Math.round(wide) - natural;
      whole += after - before + Math.round(wide);
      before = after;
      const [run, isHan] = [runs.at(-1), HAN.test(letter)];
      if (run && (letter === SOFT_HYPHEN || (run.space === space && run.isHan === isHan))) {
        run.letters += letter;
        run.natural += natural;
      } else runs.push({ space, letters: letter, natural, isHan });
    }
    return runs.map(({ space, letters, natural, isHan }, i) => {
      // What makes up for the look of Chinese letters is not for the Latin ones among them.
      const className = hasHans && !isHan ? 'latin' : undefined;
      // Beside Chinese letters, which are few and wide, the plain spaces come nearest.
      if (hasIdeographs) return <span key={i} className={className} style={{ letterSpacing: `${(space / 3).toFixed(3)}px` }}>{letters}</span>;
      const letterCount = [...letters].filter((letter) => letter !== SOFT_HYPHEN).length;
      wanted += natural + space * letterCount;
      // Chrome cuts each run down to a 64th of a point, by more or less as it comes. Each now loses one 64th, which is nearest to the app.
      const wide = Math.floor((wanted / 3 - stands) * GRID) / GRID;
      stands += wide;
      return <span key={i} className={className} style={{ letterSpacing: `${((wide - natural / 3 - 0.003) / Math.max(1, letterCount)).toFixed(4)}px` }}>{letters}</span>;
    });
  };
  const set = (node: ReactNode, style: TextStyle, isLast: boolean): ReactNode => {
    if (typeof node === 'string') return lettersOf(style, [...node].length, isLast);
    if (Array.isArray(node)) {
      // Only what nothing or code comes after ends a count.
      const isEnd = (i: number) => {
        const next = node.slice(i + 1).find((one) => wordsIn(one));
        return next === undefined ? isLast : isElement(next) && next.type === 'code';
      };
      return node.map((part, i) => <Fragment key={i}>{set(part, style, isEnd(i))}</Fragment>);
    }
    if (!isElement(node)) return node;
    if (node.type !== 'code') return cloneElement(node, undefined, set(node.props.children, styleIn(node, style), isLast));
    // Code has letters of its own, and after it the count begins anew.
    at += [...wordsIn(node)].length;
    [before, sum, wanted, stands] = [0, 0, 0, 0];
    return node;
  };
  const nodes = set(children, of, true);
  return { nodes, wide: whole };
}

/** A letter's own width in pixels of the reference device. A Chinese one, and what the table lacks, is taken for as wide as it is high. */
function widthOf(style: TextStyle, letter: string): number {
  if (letter === SOFT_HYPHEN) return 0;
  const mark = advances.marks.indexOf(letter);
  return (advances.letters[style][mark < 0 ? letter.charCodeAt(0) - 32 : LETTERS + mark] ?? advances.high[style] * 100) / 100;
}
/** So many letters stand before the marks in the table. */
const LETTERS = 95;

/**
 * How much closer than their widths say the next letter stands after one that Android draws as one letter with it, as the two of `fi`:
 * all that the whole one is narrower, after its first, and nothing after the others but its last. It joins none that stand three hundredths of their size apart, or more.
 */
function joinedAt(style: TextStyle, all: readonly string[], i: number): number | undefined {
  if (advances.apart[style] >= 0.03 * advances.high[style] || !'fil'.includes(all[i])) return undefined;
  const has = (at: number) => at >= 0 && Object.keys(advances.joined[style]).find((one) => all.slice(at, at + one.length).join('') === one);
  if (all[i] === 'f' && all[i - 1] !== 'f') {
    const whole = has(i) as keyof (typeof advances.joined)[TextStyle] | undefined;
    if (whole) return advances.joined[style][whole] - [...whole].reduce((sum, letter) => sum + Math.round(widthOf(style, letter)), 0);
  }
  return all[i] === 'f' && all[i - 1] === 'f' && has(i - 1) ? 0 : undefined;
}

/** How wide words are on one line, in our points. */
export const spanOf = (style: TextStyle, words: string) => [...words].reduce((sum, letter) => sum + Math.round(widthOf(style, letter)) + advances.apart[style], 0) / 3;

/** How wide a line is with its letters as close as they stand on it, but for the space after the last. `styleOf` tells the style of its nth letter. */
export function lineSpan(styleOf: (at: number) => TextStyle, line: string): number {
  const letters = [...line.trimEnd()];
  const wide = letters.reduce((sum, letter, i) => sum + Math.round(widthOf(styleOf(i), letter)) + advances.apart[styleOf(i)] + closer(styleOf(i), letter, letters[i + 1]) * advances.high[styleOf(i)], 0);
  return (wide - advances.apart[styleOf(letters.length - 1)]) / 3;
}

/** 1 for a text an odd number of pixels wide, which Android sets half a pixel to the left of the middle. */
const oddOf = (style: TextStyle, words: string) => ([...words].reduce((sum, letter) => sum + Math.round(widthOf(style, letter)), 0) + Math.floor([...words].length * advances.apart[style] + 0.001)) % 2;

/** How many pixels wider Android takes a text for than its letters stand: it rounds up what is between them, and leaves out how much closer some are. */
const restOf = (of: TextStyle, words: string, wide: number) => Math.max(0, Math.ceil(spanOf(of, words) * 3 - 0.001) - wide);

/** One text in one of the app's styles. A line that holds Chinese has the height of the Chinese font, as Android gives it. */
export function Text({ of, className = '', label, hidden, children }: { of: TextStyle; className?: string; label?: string; hidden?: boolean; children: ReactNode }) {
  const words = wordsIn(children);
  const { nodes, wide } = fitted(of, children);
  return (
    <span className={`text ${of} ${HAN.test(words) ? 'han ' : ''}${className}`} style={{ '--odd': oddOf(of, words), '--rest': restOf(of, words, wide) } as CSSProperties} aria-label={label} aria-hidden={hidden || undefined}>
      <span>{nodes}</span>
    </span>
  );
}
