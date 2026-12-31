import { Fragment, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { words } from '../lib/words';
import breaks from '../lines.json';
import './lines.css';

const BRACKETS: Record<string, string> = { '「': 'bracket-opens', '」': 'bracket-closes', '【': 'lens-opens', '】': 'lens-closes', '（': 'round-opens', '）': 'round-ends', '(': 'paren-after-han', '《': 'title-after-colon', '》': 'title-closes', '：': 'mark-within', '、': 'mark-within' };
const MARKS = /([「」【】》]|）(?=[，。、：；])|(?:^|(?<=：))《|(?<=[\d\s\p{L}])（|(?<=\p{Script=Han})\(|(?<=.)[：、])/u;
const MARKS_AT_END = /([「」【】》]|）(?=[，。、：；])|(?:^|(?<=：))《|(?<=[\d\s\p{L}])（|(?<=\p{Script=Han})\(|(?<=.)[：、]|[，。？！）]$)/u;

/** Its list comma is a part of its own, almost as large as the text. */
const HAN_RUN = /(、|[\u2e80-\u3000\u3002-\u9fff\uf900-\ufaff\uff00-\uffef]+)/u;
/** For a title: iOS sets Chinese of 20 pt and more in another cut of PingFang, which `.han` in theme.css comes to. */
export const han = (text: string): ReactNode => text.split(HAN_RUN).map((part, i) => (i % 2 ? <span key={i} className={part === '、' ? 'han-comma' : 'han'}>{part}</span> : part));

/** `after`: the letter, figure, colon or space before the part, if there is one. `big`: in a title. */
const set = (part: string, after: string, ends: boolean, big?: boolean): ReactNode => (after + part).split(ends ? MARKS_AT_END : MARKS).map((piece, i, all) => {
  // Only to see what the part follows.
  const text = i ? piece : piece.slice(after.length);
  const next = all.slice(i + 1).join('')[0];
  const last = all.slice(0, i).join('').at(-1) ?? '';
  const look = i % 2 === 0 ? undefined : text === '」' && next === '？' ? 'bracket-meets' : text === '「' && !last ? 'bracket-starts' : text === '《' && !last ? 'title-starts' : '》）'.includes(text) && '，。、：；'.includes(next ?? ' ') ? 'mark-meets' : text === '（' && /\p{L}/u.test(last) ? (/\p{Script=Han}/u.test(last) ? 'round-after-han' : 'round-after-latin') : BRACKETS[text] ?? 'mark-ends';
  const drawn = big ? <Fragment key={i}>{han(text)}</Fragment> : text;
  return look ? <span key={i} className={look}>{drawn}</span> : drawn;
});

/** The words of one line, as `setText` sets them. */
export const setLine = (text: string, ends = false): ReactNode => set(text, '', ends);

/** What iOS answered, by text and then by `settingOf`: where its lines after the first begin (`npm run lines`). */
const BREAKS: Record<string, Record<string, number[]>> = breaks;

/** SwiftUI cares for words only in a text style, and a Markdown view's texts are of a plain size. `npm run lines` asks
    for one where the size is no style's, so for this much more, in as much more room. */
const PLAIN = 1.02;

/** How a text is set: language, size, weight and the width it has. */
export function settingOf(node: Element): string {
  let box = node;
  while (getComputedStyle(box).display === 'inline' && box.parentElement) box = box.parentElement;
  const { fontSize, fontWeight } = getComputedStyle(node);
  const { width: whole, boxSizing, paddingLeft, paddingRight } = getComputedStyle(box);
  const room = parseFloat(whole) - (boxSizing === 'border-box' ? parseFloat(paddingLeft) + parseFloat(paddingRight) : 0);
  const lang = document.documentElement.lang.slice(0, 2);
  const plain = lang === 'zh' && node.closest('.moodle-text') !== null;
  const [size, width] = plain ? [parseFloat(fontSize) * PLAIN, Math.floor(room * PLAIN * 3) / 3] : [parseFloat(fontSize), room];
  return `${lang} ${Math.round(size * 100) / 100} ${fontWeight} ${Math.round(width * 100) / 100 || 0}`;
}

/** Where iOS begins the lines of a text after the first, with the room it has in `node`. */
export function breaksOf(text: string, node: Element): number[] | undefined {
  const known = BREAKS[text];
  // A text of one line is cut where its room ends.
  if (!known || node.closest('.one-line')) return;
  const cut = (setting: string) => [setting.slice(0, setting.lastIndexOf(' ')), Number(setting.slice(setting.lastIndexOf(' ')))] as const;
  const [font, width] = cut(settingOf(node));
  return Object.entries(known).find(([setting]) => cut(setting)[0] === font && Math.abs(cut(setting)[1] - width) < 1)?.[1];
}

/** Chinese beside a letter or a figure: the space `text-autospace` puts there does not reach over a `<wbr>`. */
const APART = /^(\p{Script=Han}[\p{Script=Latin}\d]|[\p{Script=Latin}\d]\p{Script=Han})$/u;

const partsOf = (text: string, shortest?: number, big?: boolean, whole?: boolean): ReactNode => {
  if (/\p{Script=Han}/u.test(text)) return words(text, shortest).map((part, i, all) => <Fragment key={i}>{i && APART.test(all[i - 1].slice(-1) + part[0]) ? <span className="apart" /> : null}{i ? <wbr /> : null}{set(part, all[i - 1]?.match(/[\d\s\p{L}：]$/u)?.[0] ?? '', i === all.length - 1, big)}</Fragment>);
  const [, start, before, last] = text.match(/^(.*[\s-])([^\s-]+[\s-])([^\s-]+)$/su) ?? [];
  return last && !whole ? <>{start}{before}<span className="last-word">{last}</span></> : text;
};

function Words({ text, shortest, big, whole }: { text: string; shortest?: number; big?: boolean; whole?: boolean }) {
  const node = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<number[]>();
  const [limit, setLimit] = useState(Infinity);
  useLayoutEffect(() => {
    setAt(breaksOf(text, node.current!));
    setLimit(Number(getComputedStyle(node.current!.parentElement!).webkitLineClamp) || Infinity);
  }, [text]);
  return (
    <span ref={node} className="words" data-text={text}>
      {useMemo(() => at
        ? [0, ...at].slice(0, limit).map((start, i) => {
            // The last line that may show is filled to its end, however the rest would break.
            if (i === limit - 1 && at.length > i) return <span key={i} className="one-line">{set(text.slice(start), '', true, big)}</span>;
            return <Fragment key={i}>{i ? <br /> : null}{set(text.slice(start, at[i]).replace(/\n$/, ''), '', true, big)}</Fragment>;
          })
        : partsOf(text, shortest, big, whole), [text, shortest, big, whole, at, limit])}
    </span>
  );
}

/**
 * A text for a `.lines` element, set as iOS sets it: lines break where iOS breaks them, or between words where that is
 * not known, and corner brackets stand closer.
 * `shortest`: what the last line has at least, which is less in UIKit's menus and alerts. `big`: a title of 20 pt or more.
 * `whole`: not cut before the last word for `useWrap`, over which letters do not close up.
 */
export const setText = (text: string, shortest?: number, big?: boolean, whole?: boolean): ReactNode => <Words text={text} shortest={shortest} big={big} whole={whole} />;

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
