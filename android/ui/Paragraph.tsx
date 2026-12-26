import { useLayoutEffect, useRef, useState } from 'react';
import { filled, lettersIn, linesOf } from './lines';
import { hasHan, Text, type TextStyle } from './Text';

/** Keeps a hyphen and the number after it on one line, where Android breaks none and a browser may. */
const JOINER = '\u2060';

/** A text of several lines, each set by itself: Android rounds where letters go anew on every line. One of more than `most` ends in an ellipsis. */
export function Paragraph({ of, className = '', most = Infinity, onCut, children: words }: { of: TextStyle; className?: string; most?: number; /** Hears whether there is more than that. */ onCut?: (isCut: boolean) => void; children: string }) {
  const probe = useRef<HTMLSpanElement>(null);
  const key = `${words}|${most}`;
  const [set, setSet] = useState<{ key: string; lines: string[] }>();
  const lines = set?.key === key ? set.lines : undefined;
  useLayoutEffect(() => {
    if (lines) return;
    const found = filled(of, linesOf(probe.current!).map((line) => line.replaceAll(JOINER, '')), probe.current!.offsetWidth);
    onCut?.(found.length > most);
    const shown = found.length > most ? `${words.slice(0, lettersIn(of, found, most, probe.current!.offsetWidth)).trimEnd()}…` : '';
    setSet({ key, lines: shown ? [...found.slice(0, most - 1), shown.slice(found.slice(0, most - 1).join('').length)] : found });
  }, [key, lines]);
  const han = hasHan(words) ? 'han' : '';
  return (
    <span className={`text paragraph ${of} ${han} ${className}`} aria-label={words}>
      {lines
        ? lines.map((line, i) => <span key={i} className="paragraph-line" aria-hidden="true"><Text of={of} className={han}>{line.trimEnd()}</Text></span>)
        : <span ref={probe} className="paragraph-probe" style={{ letterSpacing: 'calc(var(--apart, 0) * 1px / 3)' }}>{words.replace(/-(?=\d)/g, `-${JOINER}`)}</span>}
    </span>
  );
}
