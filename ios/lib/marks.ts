/**
 * A browser gives each Chinese mark the room of a character; iOS sets them closer, and further from narrow marks. This is by how
 * much, in em, measured in iOS for each kind of neighbour. The same numbers draw a text (ui/Lines) and find its lines (lineBreaks).
 */
export interface Look {
  weight: number;
  /** Of 20 points or more, for which iOS has another cut of its font. */
  title: boolean;
  /** Of `.system(size:)`, not of a text style. */
  plain?: boolean;
}
export const lookAt = (size: number, weight: number, plain = false): Look => ({ weight, title: size >= 20, plain });

/** The English app gives each mark its full room and sets no Chinese apart. */
export const isChineseApp = () => typeof document === 'undefined' || document.documentElement.lang.startsWith('zh');

export const HAN = /\p{Script=Han}/u;
export const MARK = /[，。、：；？！]/;
/** What each bracket gives up of its empty side beside Chinese, at the weights 400, 600 and 700. */
const BRACKETS: Record<string, [regular: number, semibold: number, bold: number]> = {
  '「': [0.13, 0.122, 0.117], '『': [0.097, 0.092, 0.088], '（': [0.179, 0.155, 0.138], '《': [0.025, 0.003, 0.003], '【': [0.139, 0.128, 0.122], '〈': [0.13, 0.115, 0.11],
  '」': [0.149, 0.14, 0.134], '』': [0.116, 0.111, 0.106], '）': [0.196, 0.172, 0.156], '》': [0.029, 0.006, 0.006], '】': [0.158, 0.147, 0.14], '〉': [0.148, 0.132, 0.127],
};
const OPENS = '「『（《【〈';
const CLOSES = '」』）》】〉';
/** Those whose stroke stands in the middle of the half that is left. */
const ANGLES = '《》〈〉';
/** How much wider than its characters a title's marks are. */
export const WIDER_IN_TITLE = 0.03;
/** A title's brackets give up less, and in a title's text style much more beside Chinese. */
const TITLE_LESS = 0.022;
const STYLED_MORE = 0.25;
/** What the second of two that face the same way gives up more, also in a title and in its text style. */
const SECOND = [0.145, 0.187, 0.337];
/** A full empty side, beside a mark or a space. */
const MEETS = 0.487;
/** What a mark gives up before a closing bracket and before another mark. */
const BEFORE_CLOSE: Record<string, number> = { '，': 0.216, '？': 0.067, '！': 0.067 };
const BEFORE_MARK: Record<string, number> = { '？': 0.433, '！': 0.433 };
/** Between Chinese and these after it or before it, as between it and a letter, and between a letter and these wide ones. */
export const APART = 0.125;
const APART_AFTER = /[(@%/+·{}|~×→]/;
const APART_BEFORE = /[)@%/+·{}|~×→]/;
const APART_FROM_LETTERS = /[／～％＋]/;
/** Narrow ones that close up to a mark after them, and that a mark before them keeps off. */
const CLOSE_UP = /[()\]…“”]/;
const KEPT_OFF = /[\s()[\]“”]/;
const NARROW = /[()@%/+·{}|~×→／～％＋\]…“”]/;
const NONE: [number, number] = [0, 0];

/** Latin or a figure. */
const LETTER = /[\p{Script=Latin}\d]/u;
export const isHan = (letter = ''): boolean => HAN.test(letter);
/** Whether a letter may stand apart from a letter or figure on either side. */
export const isApart = (letter = ''): boolean => APART_FROM_LETTERS.test(letter);
/** Whether a letter has the room of a Chinese character in a browser. */
export const isWide = (letter = ''): boolean => isHan(letter) || MARK.test(letter) || letter in BRACKETS;

/** What iOS adds on the left and on the right of the letter at `i` in a line. */
export function asides(line: string, i: number, { weight, title, plain }: Look): [left: number, right: number] {
  const [last, letter, next] = [line[i - 1], line[i]!, line[i + 1] === '\n' ? undefined : line[i + 1]];
  if (!(MARK.test(letter) || letter in BRACKETS || NARROW.test(letter)) || !isChineseApp()) return NONE;
  if (MARK.test(letter)) {
    const less = next === undefined ? 0.25 : KEPT_OFF.test(next) ? -0.25 : CLOSES.includes(next) ? BEFORE_CLOSE[letter] ?? 0.164 : MARK.test(next) ? BEFORE_MARK[letter] ?? 0.366 : 0;
    return [0, (title ? WIDER_IN_TITLE : 0.014) - less];
  }
  if (!(letter in BRACKETS)) {
    if (APART_FROM_LETTERS.test(letter)) return [LETTER.test(last ?? '') ? APART : 0, LETTER.test(next ?? '') ? APART : 0];
    const right = isHan(next) && APART_BEFORE.test(letter) ? APART : next !== undefined && MARK.test(next) && CLOSE_UP.test(letter) ? -0.25 : 0;
    return [isHan(last) && APART_AFTER.test(letter) ? APART : 0, right];
  }
  const opens = OPENS.includes(letter);
  const beside = opens ? last : next;
  const own = BRACKETS[letter]![weight < 500 ? 0 : weight < 650 ? 1 : 2] - (title ? TITLE_LESS : 0);
  const gone = isHan(beside) ? own + (title && !plain ? STYLED_MORE : 0)
    : beside !== undefined && (MARK.test(beside) || /[\s()]/.test(beside)) ? MEETS - (title ? 0.017 : 0)
    : beside !== undefined && (opens ? OPENS : CLOSES).includes(beside) ? own + SECOND[title ? plain ? 1 : 2 : 0]!
    // The start or the end of the line, a bracket that faces the other way, or a letter.
    : own + (beside === undefined ? (ANGLES.includes(letter) ? 0.5 : 0.333) : beside in BRACKETS ? 0.3 : 0.1);
  return opens ? [-gone, 0] : [0, -gone];
}

