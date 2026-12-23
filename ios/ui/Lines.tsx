import { Fragment, type ReactNode } from 'react';
import { words } from '../lib/words';
import './lines.css';

const set = (part: string): ReactNode => part.split(/([「」])/u).map((piece, i) => (
  piece === '「' || piece === '」' ? <span key={i} className={piece === '「' ? 'bracket-opens' : 'bracket-closes'}>{piece}</span> : piece
));

const kept = new Map<string, ReactNode>();

/** A text for a `.lines` element, set as iOS sets Chinese: lines break between words, and corner brackets stand closer. */
export function setText(text: string): ReactNode {
  if (!/\p{Script=Han}/u.test(text)) return text;
  if (!kept.has(text)) kept.set(text, <span className="words">{words(text).map((part, i) => <Fragment key={i}>{i ? <wbr /> : null}{set(part)}</Fragment>)}</span>);
  return kept.get(text);
}

/** A paragraph that can wrap. */
export const Lines = ({ children, className }: { children: string; className?: string }) => <p className={className ? `lines ${className}` : 'lines'}>{setText(children)}</p>;
