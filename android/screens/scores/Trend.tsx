import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { follow } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { isInstant } from '../../lib/motion';
import { Segments } from '../../ui/Segments';
import { spanOf, Text, type TextStyle } from '../../ui/Text';
import { monotone, rangeOf, type Scope, type Term } from './scores';

/** The chart is as wide as its card leaves it, and what its axis takes of that. */
const [WIDTH, HEIGHT, AXIS, EDGE] = [348, 160, 28, 8];
const TICKS = 4;
const THIRD = (WIDTH - 8) / 3;

/** How the GPA went (RankingsTrendCard). A finger on the chart picks the term that is told below it. */
export function Trend({ terms }: { terms: readonly Term[] }) {
  const { t } = useLocale();
  const [scope, setScope] = useState<Scope>('semester');
  const [picked, setPicked] = useState<number>();
  const at = picked ?? terms.length - 1;
  const { term, [scope]: rank } = terms[at];
  const values = terms.map((one) => one[scope].gpa);
  const [low, high] = rangeOf(values);
  const spots = values.map((value, i) => ({ x: AXIS + ((WIDTH - AXIS) * i) / (terms.length - 1), y: HEIGHT - EDGE - ((value - low) / (high - low)) * (HEIGHT - 2 * EDGE) }));
  const drop = useRef(() => {});
  useEffect(() => () => drop.current(), []);
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button || !event.isPrimary) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const pick = ({ clientX }: { clientX: number }) => {
      const share = (((clientX - left) / width) * WIDTH - AXIS) / (WIDTH - AXIS);
      setPicked(Math.round(Math.min(1, Math.max(0, share)) * (terms.length - 1)));
    };
    pick(event);
    drop.current();
    drop.current = follow(event.pointerId, event.currentTarget, { onMove: pick, onEnd: () => {} });
  };
  const title = scope === 'cumulative' ? t('score_gpa_cumulative_to', term) : picked === undefined ? t('score_gpa_latest') : t('score_gpa_term_label', term);
  return (
    <div className="box trend">
      <div className="trend-head">
        <Text of="title-small">{t('score_gpa_trend_title')}</Text>
        <Segments all={[['semester', t('score_scope_semester')], ['cumulative', t('score_scope_cumulative')]]} chosen={scope} onChoose={(scope) => { setScope(scope); setPicked(undefined); }} />
      </div>
      <div className="trend-chart" role="group" aria-label={t('a11y_rankings_trend_chart')} onPointerDown={onPointerDown}>
        {Array.from({ length: TICKS }, (_, i) => {
          const y = HEIGHT - EDGE - (i / (TICKS - 1)) * (HEIGHT - 2 * EDGE);
          return <span key={i} className="trend-tick" style={{ top: y }}><Text of="label-small">{(low + (i / (TICKS - 1)) * (high - low)).toFixed(1)}</Text></span>;
        })}
        <svg width={WIDTH} height={HEIGHT} aria-hidden="true">
          <path d={monotone(spots)} className="trend-line" />
          {spots.map(({ x, y }, i) => <circle key={i} cx={x} cy={y} r={i === at ? 7 : 3.5} />)}
          <line x1={spots[at].x} x2={spots[at].x} y1={EDGE} y2={HEIGHT - EDGE} className="trend-rule" />
          <circle cx={spots[at].x} cy={spots[at].y} r={3} className="trend-hole" />
        </svg>
        {terms.map((one, i) => <button key={one.term} type="button" className="trend-term" aria-pressed={i === at} aria-label={t('a11y_rankings_trend_point', one.term, one[scope].gpa.toFixed(2))} style={{ left: spots[i].x - 24 }} onClick={() => setPicked(i)} />)}
      </div>
      <div className="trend-told">
        {([[title, rank.gpa.toFixed(2)], [t('score_rank_class'), String(rank.classRank)], [t('score_rank_department'), String(rank.deptRank)]] as const).map(([label, value], i) => (
          <div key={i}><Rolling of="body-medium" words={label} /><Rolling of="headline-small" words={value} /></div>
        ))}
      </div>
    </div>
  );
}

/** Letters that roll over to the next ones, each in its place (RollingText). */
function Rolling({ of, words }: { of: TextStyle; words: string }) {
  // One that would begin past the end of its third of the card has no room there.
  let taken = 0;
  const shown = [...words].filter((letter) => (taken += spanOf(of, letter)) - spanOf(of, letter) < THIRD);
  return <span className="rolling" role="text" aria-label={words}>{shown.map((letter, i) => <Letter key={i} of={of} letter={letter} />)}</span>;
}

const ROLL_MS = 320;
function Letter({ of, letter }: { of: TextStyle; letter: string }) {
  const [was, setWas] = useState<{ letter: string; next: string }>({ letter: '', next: letter });
  if (was.next !== letter) setWas({ letter: was.next, next: letter });
  const now = useRef<HTMLSpanElement>(null);
  const old = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!was.letter) return;
    const forget = () => setWas((all) => (all.next === letter ? { letter: '', next: letter } : all));
    if (isInstant()) return forget();
    // A number that falls comes from above, and all else from below.
    const way = Number(letter) < Number(was.letter) ? -1 : 1;
    const timing = { duration: ROLL_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' } as const;
    now.current!.animate([{ transform: `translateY(${way * 100}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], timing);
    const goes = old.current!.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(${-way * 100}%)`, opacity: 0 }], timing);
    goes.finished.then(forget, () => {});
  }, [letter]);
  return (
    <span className="rolling-letter" aria-hidden="true">
      <span ref={now}><Text of={of}>{letter === ' ' ? ' ' : letter}</Text></span>
      {was.letter ? <span ref={old} className="rolling-old"><Text of={of}>{was.letter}</Text></span> : null}
    </span>
  );
}
