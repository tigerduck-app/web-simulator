import { Fragment, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cut } from '../lib/fit';
import { lineBreaks, rulerOf } from '../lib/lineBreaks';
import { asides, isWide, lookAt, MARK, WIDER_IN_TITLE, type Look } from '../lib/marks';
import breaks from '../lines.json';
import './lines.css';

const HAN_RUN = /([，。、：；？！]|(?:(?![，。、：；？！])[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef])+)/u;
/** For a title: iOS sets Chinese of 20 pt and more in another cut of PingFang, which `.han` in theme.css comes to, and its marks as large as the text. */
// WebKit sets a letter apart from Chinese in the next element only where the letter has one too.
export const han = (text: string): ReactNode => text.split(HAN_RUN).map((part, i) => (part ? <span key={i} className={i % 2 ? (MARK.test(part) ? 'han-mark' : 'han') : undefined}>{part}</span> : null));

const PLAIN_TEXT: Look = { weight: 400, title: false };
export const HEADLINE: Look = { weight: 600, title: false };
export const TITLE: Look = { weight: 700, title: true };

/** One line with its marks as far apart as iOS sets them, and in a title as `han`. `after`: what stands in the same line behind it. */
export function setLine(line: string, look: Look = PLAIN_TEXT, after = ''): ReactNode {
  // The space a line ends with takes no room.
  const all = (line + after).trimEnd();
  const drawn = (part: string) => (look.title ? han(part) : part);
  const pieces: ReactNode[] = [];
  let from = 0;
  for (let i = 0; i < Math.min(line.length, all.length); i += 1) {
    const [left, more] = asides(all, i, look);
    // As large as the text, a title's mark is as wide as iOS's.
    const right = look.title && MARK.test(line[i]!) ? more - WIDER_IN_TITLE : more;
    if (!left && !right) continue;
    if (i > from) pieces.push(<Fragment key={-i}>{drawn(line.slice(from, i))}</Fragment>);
    // WebKit takes a negative margin at the end off a box's own width only from an inline block.
    const display = right < 0 && i === all.length - 1 ? 'inline-block' : undefined;
    pieces.push(<span key={i} style={{ marginLeft: toEm(left), marginRight: toEm(right), display }}>{drawn(line[i]!)}</span>);
    from = i + 1;
  }
  return from ? [...pieces, <Fragment key="end">{drawn(line.slice(from))}</Fragment>] : drawn(line);
}

/** The lines of a text that begin at these letters, the last one cut before `end`. */
export const drawn = (text: string, starts: number[], end?: number, look?: Look): ReactNode[] => [0, ...starts].map((start, i) => {
  if (i < starts.length || end === undefined) return setLine(text.slice(start, starts[i]), look);
  // The dots are of the font of the letter whose place they take, PingFang's as wide as a character, and close up to none before them.
  return <Fragment key="cut">{setLine(text.slice(start, end).trimEnd(), look, '…')}<span className={isWide(text[end]) ? 'dots dots-wide' : 'dots'}>…</span></Fragment>;
});

const toEm = (aside: number) => (aside ? `${aside.toFixed(3)}em` : undefined);

/** What iOS answered, by text and then by language, size, weight and the width it has: where its lines after the first begin (`npm run texts`). */
const BREAKS: Record<string, Record<string, number[]>> = breaks;

/** SwiftUI cares for words only in a text style: a Markdown view's texts are of a plain size, and UIKit breaks as that does.
    `npm run texts` asks for one where the size is no style's, so for this much more, in as much more room. */
const PLAIN = 1.02;

/** SF's medium and semibold stand at 510 and 590, which iOS calls 500 and 600. */
export const styleOf = (fontWeight: string) => Math.round(Number(fontWeight) / 100) * 100;

function measured(node: Element) {
  let box = node;
  while (getComputedStyle(box).display === 'inline' && box.parentElement) box = box.parentElement;
  const { fontSize, fontWeight, fontFamily } = getComputedStyle(node);
  const { width: whole, boxSizing, paddingLeft, paddingRight } = getComputedStyle(box);
  const room = parseFloat(whole) - (boxSizing === 'border-box' ? parseFloat(paddingLeft) + parseFloat(paddingRight) : 0);
  const lang = document.documentElement.lang.slice(0, 2);
  const drawn = parseFloat(fontSize);
  const styled = lang !== 'zh' || !node.closest('.moodle-text, .menu:not(.dialog)');
  const [size, width] = styled ? [drawn, room] : [drawn * PLAIN, Math.floor(room * PLAIN * 3) / 3];
  return { lang, drawn, size: Math.round(size * 100) / 100, weight: styleOf(fontWeight), hugs: Math.abs(room - (node as HTMLElement).offsetWidth) < 1, room: Math.round(width * 100) / 100 || 0, inside: room, styled, scale: box.getBoundingClientRect().width / parseFloat(whole), fontWeight, fontFamily };
}

/** What `setLine` needs to know of a text's place. */
export function lookOf(node: Element): Look {
  const { fontSize, fontWeight } = getComputedStyle(node);
  return lookAt(parseFloat(fontSize), styleOf(fontWeight));
}

// In the page, for its language: WebKit's brackets are narrower in Chinese.
const pen = document.head.appendChild(document.createElement('canvas')).getContext('2d')!;
/** Tells how wide letters are in a font, at any size. */
export const widthsOf = (fontWeight: string, fontFamily: string) => (text: string, size: number): number => {
  pen.font = `${fontWeight} ${size}px ${fontFamily}`;
  return pen.measureText(text).width;
};

/** Where iOS begins the lines of a text after the first, with the room it has in `node`; nothing where the browser may decide. */
export function breaksOf(text: string, node: HTMLElement): number[] | undefined {
  // A text of one line is cut where its room ends.
  if (node.closest('.one-line')) return;
  const { lang, drawn, size, weight, hugs, room, styled, fontWeight, fontFamily } = measured(node);
  const isOneLine = node.offsetHeight < 1.9 * drawn && node.offsetWidth < room + 1 && !text.includes('\n');
  // A box as wide as its one line has room for it, whichever of iOS and the browser sets it a hair wider.
  if (isOneLine && hugs) return;
  const font = `${lang} ${size} ${weight} `;
  // `npm run texts` reads these, and asks iOS.
  Object.assign(node.dataset, { text, setting: font + room });
  const answer = Object.entries(BREAKS[text] ?? {}).find(([setting]) => setting.startsWith(font) && Math.abs(Number(setting.slice(font.length)) - room) < 1);
  if (answer) return answer[1];
  if (!node.offsetHeight || isOneLine) return;
  const measure = widthsOf(fontWeight, fontFamily);
  const starts = lineBreaks(text, { room, size, weight, styled, measure: (part) => measure(part, size) });
  return starts.length ? starts : undefined;
}

function Words({ text, lines, onCut }: { text: string; lines?: number; onCut?: (cut: boolean) => void }) {
  const node = useRef<HTMLSpanElement>(null);
  const [look, setLook] = useState<Look>(PLAIN_TEXT);
  const [at, setAt] = useState<number[]>();
  const [end, setEnd] = useState<number>();
  const [rest, setRest] = useState<CSSProperties>();
  useLayoutEffect(() => {
    const { weight, title } = lookOf(node.current!);
    // Its marks move with it, and with them how wide the text is.
    if (weight !== look.weight || title !== look.title) return setLook({ weight, title });
    const starts = breaksOf(text, node.current!);
    const limit = lines ?? (Number(getComputedStyle(node.current!.parentElement!).webkitLineClamp) || Infinity);
    const isCut = starts !== undefined && starts.length >= limit;
    setAt(isCut ? starts.slice(0, limit - 1) : starts);
    const { drawn: size, inside, styled, scale, fontWeight, fontFamily } = measured(node.current!);
    const measure = widthsOf(fontWeight, fontFamily);
    const setting = { room: inside, size, weight, styled, measure: (part: string) => measure(part, size) };
    // iOS makes a text as wide as whole pixels, and what stands beside it begins there. One that it draws wider than it measures reaches
    // over the end of its place, also in the middle of a line.
    const isCentred = getComputedStyle(node.current!).textAlign === 'center' && node.current!.offsetHeight < 1.9 * size;
    const toPixels = (length: number) => Math.ceil(length * 3 - 0.05) / 3;
    const wide = node.current!.getBoundingClientRect().width / scale;
    const short = isCentred ? Math.min(0, toPixels(rulerOf(text, setting)(0, text.length)) - wide) : toPixels(inside) - inside;
    // Its box lies on a whole pixel, too: where the middle is half a pixel off, iOS takes the next.
    const next = isCentred && Math.round((inside - toPixels(wide + short)) * 3) % 2 ? 1 / 3 : 0;
    if (!starts && (next || Math.abs(short) > 1 / 64)) setRest({ marginLeft: next, marginRight: short, textWrap: isCentred ? 'nowrap' : undefined });
    if (isCut) setEnd(cut(text, limit > 1 ? starts[limit - 2]! : 0, setting)[0]);
    onCut?.(isCut);
  }, [text, look]);
  return (
    <span ref={node} className={at ? 'words words-set' : 'words'} style={rest}>
      {useMemo(() => drawn(text, at ?? [], end, look).map((line, i) => <Fragment key={i}>{i && text[at![i - 1]! - 1] !== '\n' ? <br /> : null}{line}</Fragment>), [text, at, end, look])}
    </span>
  );
}

/**
 * A text for a `.lines` element, set as iOS sets it: lines break where iOS breaks them, and marks stand as close.
 * `lines`: how many it has at most, where the style does not say it.
 */
export const setText = (text: string, lines?: number, onCut?: (cut: boolean) => void): ReactNode => <Words key={text} text={text} lines={lines} onCut={onCut} />;

type LinesProps = { children: string; className?: string; style?: CSSProperties };

/** A paragraph that can wrap. */
export const Lines = ({ children, className, style }: LinesProps) => <p className={className ? `lines ${className}` : 'lines'} style={style}>{setText(children)}</p>;

/** The same inside a button or another text. */
export const LinesSpan = ({ children, className, style }: LinesProps) => <span className={className ? `lines ${className}` : 'lines'} style={style}>{setText(children)}</span>;
