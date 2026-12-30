import { cloneElement, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { filled, lettersIn, linesOf } from './lines';
import { hasHan, isElement, styleIn, Text, wordsIn, type TextStyle } from './Text';

/** Keeps a hyphen and the number after it on one line, where Android breaks none and a browser may. */
const JOINER = '\u2060';
const joined = (node: ReactNode): ReactNode =>
  typeof node === 'string' ? node.replace(/-(?=\d)/g, `-${JOINER}`) : Array.isArray(node) ? node.map(joined) : isElement(node) ? cloneElement(node, undefined, joined(node.props.children)) : node;

/** What of a node stands between two of its letters. */
function part(node: ReactNode, from: number, to: number): ReactNode {
  if (typeof node === 'string') return node.slice(Math.max(0, from), Math.max(0, to));
  if (Array.isArray(node)) {
    let start = 0;
    return node.map((one) => {
      const [first, length] = [start, wordsIn(one).length];
      start += length;
      return first < to && start > from ? part(one, from - first, to - first) : null;
    });
  }
  return isElement(node) ? cloneElement(node, undefined, part(node.props.children, from, to)) : node;
}

/** The style of each letter of a node. */
const stylesIn = (node: ReactNode, style: TextStyle): TextStyle[] =>
  typeof node === 'string' ? [...node].map(() => style) : Array.isArray(node) ? node.flatMap((one) => stylesIn(one, style)) : isElement(node) ? stylesIn(node.props.children, styleIn(node, style)) : [];

/**
 * A text of several lines, each set by itself: Android rounds where letters go anew on every line. One of more than `most` ends in an ellipsis.
 * It may hold links and bold words; `keepsSpaces` leaves the spaces of what somebody wrote as they are.
 */
export function Paragraph({ of, className = '', most = Infinity, keepsSpaces, onCut, children }: { of: TextStyle; className?: string; most?: number; keepsSpaces?: boolean; /** Hears whether there is more than that. */ onCut?: (isCut: boolean) => void; children: ReactNode }) {
  const probe = useRef<HTMLSpanElement>(null);
  const words = wordsIn(children);
  const isPlain = typeof children === 'string';
  const key = `${words}|${most}`;
  const [set, setSet] = useState<{ key: string; lines: string[] }>();
  const lines = set?.key === key ? set.lines : undefined;
  useLayoutEffect(() => {
    if (lines) return;
    const styles = stylesIn(children, of);
    const found = filled((at) => styles[at] ?? of, linesOf(probe.current!).map((line) => line.replaceAll(JOINER, '')), probe.current!.offsetWidth);
    onCut?.(found.length > most);
    const shown = found.length > most ? `${words.slice(0, lettersIn(of, found, most, probe.current!.offsetWidth))}…` : '';
    setSet({ key, lines: shown ? [...found.slice(0, most - 1), shown.slice(found.slice(0, most - 1).join('').length)] : found });
  }, [key, lines]);
  const han = hasHan(words) ? 'han' : '';
  // Android makes the first line as high as the letters in it. What somebody wrote may begin with one that holds no Chinese.
  const isLate = keepsSpaces && han && lines && !hasHan(lines[0]);
  let start = 0;
  return (
    <span className={`text paragraph ${of} ${han} ${keepsSpaces ? 'as-written' : ''} ${isLate ? 'late' : ''} ${className}`} aria-label={isPlain ? words : undefined}>
      {lines
        ? lines.map((line, i) => {
          const from = start;
          start += line.length;
          return <span key={i} className="paragraph-line" aria-hidden={isPlain || undefined}><Text of={of} className={han}>{isPlain ? line.trimEnd() : part(children, from, from + line.trimEnd().length)}</Text></span>;
        })
        : <span ref={probe} className="paragraph-probe" style={{ letterSpacing: 'calc(var(--apart, 0) * 1px / 3)' }}>{joined(children)}</span>}
    </span>
  );
}
