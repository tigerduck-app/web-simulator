/**
 * A browser gives each Chinese mark the room of a character; iOS sets them closer, and further from narrow marks. This is by how
 * much, in em, measured in iOS for each kind of neighbour. The same numbers draw a text (ui/Lines) and find its lines (lineBreaks).
 */
export interface Look {
  weight: number;
  /** Of 20 points or more, for which iOS has another cut of its font. */
  title: boolean;
}

/** The English app gives each mark its full room and sets no Chinese apart. */
const isChineseApp = () => typeof document === 'undefined' || document.documentElement.lang.startsWith('zh');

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
/** A title's cut has narrower brackets, and leaves less empty beside anything but Chinese. */
const TITLE = 0.228;
const TITLE_LESS = 0.25;
/** A full empty side, beside a mark or a space. */
const MEETS = 0.487;
/** What a mark gives up before a closing bracket and before another mark. */
const BEFORE_CLOSE: Record<string, number> = { '，': 0.216, '？': 0.067, '！': 0.067 };
const BEFORE_MARK: Record<string, number> = { '？': 0.433, '！': 0.433 };
/** Between Chinese and these after it or before it, as between it and a letter, and between a letter and these wide ones. */
const APART = 0.125;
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
/** Whether a letter has the room of a Chinese character in a browser. */
export const isWide = (letter = ''): boolean => isHan(letter) || MARK.test(letter) || letter in BRACKETS;

/** What iOS adds on the left and on the right of the letter at `i` in a line. */
export function asides(line: string, i: number, { weight, title }: Look): [left: number, right: number] {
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
  const own = BRACKETS[letter]![weight < 500 ? 0 : weight < 650 ? 1 : 2] + (title ? TITLE : 0);
  const gone = isHan(beside) ? own
    : beside !== undefined && (MARK.test(beside) || /[\s()]/.test(beside)) ? MEETS - (title ? 0.017 : 0)
    : beside !== undefined && (opens ? OPENS : CLOSES).includes(beside) ? own + 0.145
    // The start or the end of the line, a bracket that faces the other way, or a letter.
    : own + (beside === undefined ? (ANGLES.includes(letter) ? 0.5 : 0.333) : beside in BRACKETS ? 0.3 : 0.1) - (title ? TITLE_LESS : 0);
  return opens ? [-gone, 0] : [0, -gone];
}

/** All that iOS adds in a line. */
export const asidesOf = (line: string, look: Look): number => line.split('').reduce((sum, _, i) => sum + asides(line, i, look)[0] + asides(line, i, look)[1], 0);
