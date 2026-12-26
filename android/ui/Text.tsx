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

const isElement = (node: ReactNode): node is ReactElement<{ children?: ReactNode }> => isValidElement<{ children?: ReactNode }>(node) && node.props.children !== undefined;
const wordsIn = (node: ReactNode): string => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(wordsIn).join('') : isElement(node) ? wordsIn(node.props.children) : '');

/** How much closer two letters stand than their widths say, in shares of the letters' size. */
const KERN = new Map(Object.entries(advances.kern as Record<string, Record<string, string>>).flatMap(([first, rows]) =>
  Object.entries(rows).flatMap(([units, seconds]) => [...seconds].map((second) => [first + second, Number(units) / 2048] as const))));

/** Chinese marks with an empty half: after those that close, and before those that open. Where another mark stands beside that half, Android leaves it out (the font's `chws`). */
const [CLOSES, OPENS, DOTS] = ['」』）】〉》〕', '「『（【〈《〔', '，。、：；！？・'];
const isTight = (letter: string, next: string) => (CLOSES.includes(letter) ? (CLOSES + OPENS + '，。、').includes(next) : (OPENS + DOTS).includes(letter) && OPENS.includes(next));

/** How much closer than their widths say the next letter stands, in shares of the letters' size. */
const closer = (letter: string, next: string | undefined) => (next === undefined ? 0 : KERN.get(letter + next) ?? (isTight(letter, next) ? -0.5 : 0));

/** How much larger than their places the letters of an odd size are drawn: Android rounds only where the next one goes. */
const LARGER: Partial<Record<TextStyle, number>> = { 'cell-name': 12.3 / 12 };

/**
 * Android draws an app's letters on whole pixels: each is a whole number of them wide, and what stands between two adds up before
 * it is rounded. A browser places them anywhere. So each letter gets the space after it that puts the next one where Android has it.
 */
function lettersOf(style: TextStyle, words: string): ReactNode {
  const all = [...words];
  const runs: { space: number; letters: string; natural: number }[] = [];
  let [before, sum] = [0, 0];
  all.forEach((letter, i) => {
    const joins = joinedAt(style, all, i);
    // The dots of a menu's sign come from another font in Android where no Chinese is around them, and are narrower.
    const wide = widthOf(style, letter) * (letter === '⋯' && !HAN.test(words) ? 0.75 : 1);
    // One that only says where a word may break takes no room.
    sum += letter === SOFT_HYPHEN ? 0 : joins ?? advances.apart[style] + closer(letter, all[i + 1]) * advances.high[style];
    const after = i === all.length - 1 ? Math.floor(sum + 0.001) : Math.round(sum);
    const natural = letter === '⋯' ? advances.high[style] : wide * (LARGER[style] ?? 1);
    const space = after - before + Math.round(wide) - natural;
    before = after;
    const run = runs.at(-1);
    if (run && (run.space === space || letter === SOFT_HYPHEN)) {
      run.letters += letter;
      run.natural += natural;
    } else runs.push({ space, letters: letter, natural });
  });
  // Beside Chinese letters, which are few and wide, the plain spaces come nearest.
  if (IDEOGRAPHS.test(words)) return runs.map(({ space, letters }, i) => <span key={i} style={{ letterSpacing: `${(space / 3).toFixed(3)}px` }}>{letters}</span>);
  let [wanted, stands] = [0, 0];
  return runs.map(({ space, letters, natural }, i) => {
    const count = [...letters].filter((letter) => letter !== SOFT_HYPHEN).length;
    wanted += natural + space * count;
    // Chrome cuts each run down to a 64th of a point, by more or less as it comes. Each now loses one 64th, which is nearest to the app.
    const wide = Math.floor((wanted / 3 - stands) * GRID) / GRID;
    stands += wide;
    return <span key={i} style={{ letterSpacing: `${((wide - natural / 3 - 0.003) / Math.max(1, count)).toFixed(4)}px` }}>{letters}</span>;
  });
}

const GRID = 64;

/** A letter's own width in pixels of the reference device. A Chinese one, and what the table lacks, is taken for as wide as it is high. */
const widthOf = (style: TextStyle, letter: string) => (letter === SOFT_HYPHEN ? 0 : letter === '…' ? advances.high[style] * 72.4 : advances.letters[style][letter.charCodeAt(0) - 32] ?? advances.high[style] * 100) / 100;

/**
 * How much closer than their widths say the next letter stands after one that Android draws as one letter with it, as the two of `fi`:
 * all that the whole one is narrower, after its first, and nothing after the others but its last. It joins none that stand far apart.
 */
function joinedAt(style: TextStyle, all: readonly string[], i: number): number | undefined {
  if (advances.apart[style] >= 1.5 || !'fil'.includes(all[i])) return undefined;
  const has = (at: number) => at >= 0 && Object.keys(advances.joined[style]).find((one) => all.slice(at, at + one.length).join('') === one);
  if (all[i] === 'f' && all[i - 1] !== 'f') {
    const whole = has(i) as keyof (typeof advances.joined)[TextStyle] | undefined;
    if (whole) return advances.joined[style][whole] - [...whole].reduce((sum, letter) => sum + Math.round(widthOf(style, letter)), 0);
  }
  return all[i] === 'f' && all[i - 1] === 'f' && has(i - 1) ? 0 : undefined;
}

/** How wide words are on one line, in our points. */
export const spanOf = (style: TextStyle, words: string) => [...words].reduce((sum, letter) => sum + Math.round(widthOf(style, letter)) + advances.apart[style], 0) / 3;

/** How wide a line is with its letters as close as they stand on it, but for the space after the last. */
export function lineSpan(style: TextStyle, line: string): number {
  const letters = [...line.trimEnd()];
  return (letters.reduce((sum, letter, i) => sum + Math.round(widthOf(style, letter)) + advances.apart[style] + closer(letter, letters[i + 1]) * advances.high[style], 0) - advances.apart[style]) / 3;
}

/** 1 for a text an odd number of pixels wide, which Android sets half a pixel to the left of the middle. */
const oddOf = (style: TextStyle, words: string) => ([...words].reduce((sum, letter) => sum + Math.round(widthOf(style, letter)), 0) + Math.floor([...words].length * advances.apart[style] + 0.001)) % 2;

/** One text in one of the app's styles. A line that holds Chinese has the height of the Chinese font, as Android gives it. */
export function Text({ of, className = '', label, hidden, children }: { of: TextStyle; className?: string; label?: string; hidden?: boolean; children: ReactNode }) {
  const fitted = (node: ReactNode): ReactNode =>
    typeof node === 'string' ? lettersOf(of, node) : Array.isArray(node) ? node.map((part, i) => <Fragment key={i}>{fitted(part)}</Fragment>) : isElement(node) ? node.type === 'code' ? node : cloneElement(node, undefined, fitted(node.props.children)) : node;
  const words = wordsIn(children);
  return (
    <span className={`text ${of} ${HAN.test(words) ? 'han ' : ''}${className}`} style={{ '--odd': oddOf(of, words) } as CSSProperties} aria-label={label} aria-hidden={hidden || undefined}>
      <span>{fitted(children)}</span>
    </span>
  );
}
