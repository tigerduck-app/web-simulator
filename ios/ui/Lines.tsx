import { Fragment, useLayoutEffect, useRef, type ReactNode } from 'react';
import { words } from '../lib/words';
import './lines.css';

const BRACKETS: Record<string, string> = { '「': 'bracket-opens', '」': 'bracket-closes', '【': 'lens-opens', '】': 'lens-closes' };
const set = (part: string, ends: boolean): ReactNode => part.split(ends ? /([「」【】]|[。？！]$)/u : /([「」【】])/u).map((piece, i, all) => {
  const next = all.slice(i + 1).join('')[0];
  const look = piece === '」' && next === '？' ? 'bracket-meets' : BRACKETS[piece] ?? (i % 2 ? 'mark-ends' : undefined);
  return look ? <span key={i} className={look}>{piece}</span> : piece;
});

const kept = new Map<string, ReactNode>();

/**
 * A text for a `.lines` element, set as iOS sets Chinese: lines break between words, and corner brackets stand closer.
 * `shortest`: what the last line has at least, which is less in UIKit's menus and alerts.
 */
export function setText(text: string, shortest?: number): ReactNode {
  if (!/\p{Script=Han}/u.test(text)) return text;
  const key = `${shortest} ${text}`;
  if (!kept.has(key)) kept.set(key, <span className="words">{words(text, shortest).map((part, i, all) => <Fragment key={i}>{i ? <wbr /> : null}{set(part, i === all.length - 1)}</Fragment>)}</span>);
  return kept.get(key);
}

/** For a text's element: iOS keeps the last two words together in two lines of English, and in more lets the last line fall as it does. */
export function useWrap<T extends HTMLElement>(text: unknown) {
  const node = useRef<T>(null);
  useLayoutEffect(() => {
    const element = node.current;
    if (element) element.toggleAttribute('data-many-lines', element.offsetHeight > 2.5 * parseFloat(getComputedStyle(element).lineHeight));
  }, [text]);
  return node;
}

/** A paragraph that can wrap. */
export const Lines = ({ children, className }: { children: string; className?: string }) => <p ref={useWrap<HTMLParagraphElement>(children)} className={className ? `lines ${className}` : 'lines'}>{setText(children)}</p>;
