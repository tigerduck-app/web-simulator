import { Fragment, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { words } from '../lib/words';
import './lines.css';

const BRACKETS: Record<string, string> = { '「': 'bracket-opens', '」': 'bracket-closes', '【': 'lens-opens', '】': 'lens-closes', '（': 'round-opens', '）': 'round-ends' };
const MARKS = /([「」【】]|(?<=[\d\s])（)/u;
const MARKS_AT_END = /([「」【】]|(?<=[\d\s])（|[。？！）]$)/u;

/** `after`: the figure or space before the part, if there is one. */
const set = (part: string, after: string, ends: boolean): ReactNode => (after + part).split(ends ? MARKS_AT_END : MARKS).map((piece, i, all) => {
  // Only to see what the part follows.
  const text = i ? piece : piece.slice(after.length);
  const next = all.slice(i + 1).join('')[0];
  const look = i % 2 === 0 ? undefined : text === '」' && next === '？' ? 'bracket-meets' : BRACKETS[text] ?? 'mark-ends';
  return look ? <span key={i} className={look}>{text}</span> : text;
});

const kept = new Map<string, ReactNode>();

/**
 * A text for a `.lines` element, set as iOS sets Chinese: lines break between words, and corner brackets stand closer.
 * `shortest`: what the last line has at least, which is less in UIKit's menus and alerts.
 */
export function setText(text: string, shortest?: number): ReactNode {
  if (!/\p{Script=Han}/u.test(text)) {
    const [, start, before, last] = text.match(/^(.*\s)(\S+\s)(\S+)$/su) ?? [];
    return last ? <>{start}{before}<span className="last-word">{last}</span></> : text;
  }
  const key = `${shortest} ${text}`;
  if (!kept.has(key)) kept.set(key, <span className="words">{words(text, shortest).map((part, i, all) => <Fragment key={i}>{i ? <wbr /> : null}{set(part, all[i - 1]?.match(/[\d\s]$/)?.[0] ?? '', i === all.length - 1)}</Fragment>)}</span>);
  return kept.get(key);
}

/** iOS leaves no word alone on the last line that fills less of it than this. */
const LONELY = 0.25;

/** For the element of a `setText`: in the English app keeps the last two words of a text together if the last is short. */
export function useWrap<T extends HTMLElement>(text: unknown) {
  const node = useRef<T>(null);
  useLayoutEffect(() => {
    const last = node.current?.querySelector<HTMLElement>('.last-word');
    if (!last || document.documentElement.lang !== 'en') return;
    const before = last.previousSibling as Text;
    // Not `white-space: nowrap`, before which WebKit does not break either.
    before.data = before.data.trimEnd() + (last.offsetWidth < LONELY * node.current!.clientWidth ? '\u00a0' : ' ');
  }, [text]);
  return node;
}

type LinesProps = { children: string; className?: string; style?: CSSProperties };

/** A paragraph that can wrap. */
export const Lines = ({ children, className, style }: LinesProps) => <p ref={useWrap<HTMLParagraphElement>(children)} className={className ? `lines ${className}` : 'lines'} style={style}>{setText(children)}</p>;

/** The same inside a button or another text. */
export const LinesSpan = ({ children, className, style }: LinesProps) => <span ref={useWrap<HTMLSpanElement>(children)} className={className ? `lines ${className}` : 'lines'} style={style}>{setText(children)}</span>;
