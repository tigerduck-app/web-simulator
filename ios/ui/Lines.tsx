import { Fragment, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { words } from '../lib/words';
import breaks from '../lines.json';
import './lines.css';

const BRACKETS: Record<string, string> = { '「': 'bracket-opens', '」': 'bracket-closes', '【': 'lens-opens', '】': 'lens-closes', '（': 'round-opens', '）': 'round-ends' };
const MARKS = /([「」【】]|(?<=[\d\s\p{L}])（)/u;
const MARKS_AT_END = /([「」【】]|(?<=[\d\s\p{L}])（|[，。？！）]$)/u;

/** Its list comma is a part of its own, almost as large as the text. */
const HAN_RUN = /(、|[\u2e80-\u3000\u3002-\u9fff\uf900-\ufaff\uff00-\uffef]+)/u;
/** For a title: iOS sets Chinese of 20 pt and more in another cut of PingFang, which `.han` in theme.css comes to. */
export const han = (text: string): ReactNode => text.split(HAN_RUN).map((part, i) => (i % 2 ? <span key={i} className={part === '、' ? 'han-comma' : 'han'}>{part}</span> : part));

/** `after`: the letter, figure or space before the part, if there is one. `big`: in a title. */
const set = (part: string, after: string, ends: boolean, big?: boolean): ReactNode => (after + part).split(ends ? MARKS_AT_END : MARKS).map((piece, i, all) => {
  // Only to see what the part follows.
  const text = i ? piece : piece.slice(after.length);
  const next = all.slice(i + 1).join('')[0];
  const last = all.slice(0, i).join('').at(-1) ?? '';
  const look = i % 2 === 0 ? undefined : text === '」' && next === '？' ? 'bracket-meets' : text === '「' && !last ? 'bracket-starts' : text === '（' && /\p{L}/u.test(last) ? (/\p{Script=Han}/u.test(last) ? 'round-after-han' : 'round-after-latin') : BRACKETS[text] ?? 'mark-ends';
  const drawn = big ? <Fragment key={i}>{han(text)}</Fragment> : text;
  return look ? <span key={i} className={look}>{drawn}</span> : drawn;
});

/** What iOS answered, by text and then by `settingOf`: where its lines after the first begin (`npm run lines`). */
const BREAKS: Record<string, Record<string, number[]>> = breaks;

/** How a text is set: language, size, weight and the width it has. */
export function settingOf(node: Element): string {
  let box = node;
  while (getComputedStyle(box).display === 'inline' && box.parentElement) box = box.parentElement;
  const { fontSize, fontWeight } = getComputedStyle(node);
  const { width, boxSizing, paddingLeft, paddingRight } = getComputedStyle(box);
  const room = parseFloat(width) - (boxSizing === 'border-box' ? parseFloat(paddingLeft) + parseFloat(paddingRight) : 0);
  return `${document.documentElement.lang.slice(0, 2)} ${parseFloat(fontSize)} ${fontWeight} ${Math.round(room * 100) / 100 || 0}`;
}

function breaksOf(text: string, node: Element): number[] | undefined {
  const known = BREAKS[text];
  // A text of one line is cut where its room ends.
  if (!known || node.closest('.one-line')) return;
  const cut = (setting: string) => [setting.slice(0, setting.lastIndexOf(' ')), Number(setting.slice(setting.lastIndexOf(' ')))] as const;
  const [font, width] = cut(settingOf(node));
  return Object.entries(known).find(([setting]) => cut(setting)[0] === font && Math.abs(cut(setting)[1] - width) < 1)?.[1];
}

/** Chinese beside a letter or a figure: the space `text-autospace` puts there does not reach over a `<wbr>`. */
const APART = /^(\p{Script=Han}[\p{Script=Latin}\d]|[\p{Script=Latin}\d]\p{Script=Han})$/u;

const partsOf = (text: string, shortest?: number, big?: boolean): ReactNode => {
  if (/\p{Script=Han}/u.test(text)) return words(text, shortest).map((part, i, all) => <Fragment key={i}>{i && APART.test(all[i - 1].slice(-1) + part[0]) ? <span className="apart" /> : null}{i ? <wbr /> : null}{set(part, all[i - 1]?.match(/[\d\s\p{L}]$/u)?.[0] ?? '', i === all.length - 1, big)}</Fragment>);
  const [, start, before, last] = text.match(/^(.*[\s-])([^\s-]+[\s-])([^\s-]+)$/su) ?? [];
  return last ? <>{start}{before}<span className="last-word">{last}</span></> : text;
};

function Words({ text, shortest, big }: { text: string; shortest?: number; big?: boolean }) {
  const node = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<number[]>();
  useLayoutEffect(() => setAt(breaksOf(text, node.current!)), [text]);
  return (
    <span ref={node} className="words" data-text={text}>
      {useMemo(() => at
        ? [0, ...at].map((start, i) => <Fragment key={i}>{i ? <br /> : null}{set(text.slice(start, at[i]).replace(/\n$/, ''), '', true, big)}</Fragment>)
        : partsOf(text, shortest, big), [text, shortest, big, at])}
    </span>
  );
}

/**
 * A text for a `.lines` element, set as iOS sets it: lines break where iOS breaks them, or between words where that is
 * not known, and corner brackets stand closer.
 * `shortest`: what the last line has at least, which is less in UIKit's menus and alerts. `big`: a title of 20 pt or more.
 */
export const setText = (text: string, shortest?: number, big?: boolean): ReactNode => <Words text={text} shortest={shortest} big={big} />;

/** iOS leaves no word alone on the last line that fills less of it than this. */
const LONELY = 0.25;

/** For the element of a `setText`: in the English app keeps the last two words of a text together if the last is short. `lonely`: how short. */
export function useWrap<T extends HTMLElement>(text: unknown, lonely = LONELY) {
  const node = useRef<T>(null);
  useLayoutEffect(() => {
    const last = node.current?.querySelector<HTMLElement>('.last-word');
    if (!last || document.documentElement.lang !== 'en') return;
    const before = last.previousSibling as Text;
    // Not `white-space: nowrap`, before which WebKit does not break either.
    const joins = last.offsetWidth < lonely * node.current!.clientWidth;
    before.data = before.data.replace(/[\s\u2060]$/u, '') + (/-\u2060?$/u.test(before.data) ? (joins ? '\u2060' : '') : joins ? '\u00a0' : ' ');
  }, [text, lonely]);
  return node;
}

const isTitle = (className = '') => /\b(large-title|title-[123])\b/.test(className);

type LinesProps = { children: string; className?: string; style?: CSSProperties };

/** A paragraph that can wrap. */
export const Lines = ({ children, className, style }: LinesProps) => <p ref={useWrap<HTMLParagraphElement>(children)} className={className ? `lines ${className}` : 'lines'} style={style}>{setText(children, undefined, isTitle(className))}</p>;

/** The same inside a button or another text. */
export const LinesSpan = ({ children, className, style }: LinesProps) => <span ref={useWrap<HTMLSpanElement>(children)} className={className ? `lines ${className}` : 'lines'} style={style}>{setText(children, undefined, isTitle(className))}</span>;
