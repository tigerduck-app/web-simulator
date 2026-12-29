import { useRef, useState, type PointerEvent } from 'react';
import { usePan } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { useNumericText } from '../../lib/numericText';
import { setText } from '../../ui/Lines';
import { monotone, ticks } from './chart';
import { shortTerm, termName, type TermScores } from './scores';

/** The plot inside the chart's 346 by 160 points; the marks' numbers stand on its left. */
const PLOT = { left: 21, width: 325, height: 142 };
/** The lines between the terms go on down beside their names. */
const COLUMN = 158;

export function GPAChart({ terms, scope }: { terms: TermScores[]; scope: 'semester' | 'cumulative' }) {
  const { t } = useLocale();
  const [picked, setPicked] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  useNumericText(summary, `${picked} ${scope}`);
  const values = terms.map((term) => term[scope].gpa ?? 0);
  const low = Math.max(0, Math.min(...values) - 0.3);
  const high = Math.min(4.3, Math.max(...values) + 0.3);
  const band = PLOT.width / terms.length;
  const yOf = (value: number) => ((high - value) / (high - low)) * PLOT.height;
  const spots = terms.map((_, i) => ({ x: PLOT.left + band * (i + 0.5), y: yOf(values[i]) }));
  const at = Math.max(0, picked === null ? terms.length - 1 : terms.findIndex((term) => term.key === picked));
  const shown = terms[at];

  const pick = (clientX: number) => {
    const share = (clientX - box.current!.getBoundingClientRect().left - PLOT.left) / PLOT.width;
    setPicked(terms[Math.round(Math.min(1, Math.max(0, share)) * (terms.length - 1))].key);
  };
  // A finger on the chart picks a term wherever it goes: neither the page nor the way back takes it.
  const follow = { onMove: () => {}, onEnd: () => {} };
  usePan(box, { axis: 'x', ...follow });
  usePan(box, { axis: 'y', ...follow });
  const held = (event: PointerEvent<HTMLDivElement>) => {
    if (event.type === 'pointerdown') event.currentTarget.setPointerCapture(event.pointerId);
    if (event.buttons & 1) pick(event.clientX);
  };

  const gpa = values[at].toFixed(2);
  return (
    <>
      <div
        ref={box}
        className="gpa-chart"
        role="slider"
        tabIndex={0}
        aria-label={t('a11y_rankings_trend_chart')}
        aria-valuemin={1}
        aria-valuemax={terms.length}
        aria-valuenow={at + 1}
        aria-valuetext={t('a11y_rankings_trend_point', termName(shown.term, t), gpa)}
        onPointerDown={held}
        onPointerMove={held}
        onKeyDown={(event) => {
          const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
          if (!by || !terms[at + by]) return;
          event.preventDefault();
          setPicked(terms[at + by].key);
        }}
      >
        <svg width="346" height="160" aria-hidden="true">
          {ticks(low, high).map((value) => (
            <g key={value}>
              <line x1={PLOT.left} x2={PLOT.left + PLOT.width} y1={yOf(value)} y2={yOf(value)} className="gpa-grid" />
              <text x="0.6" y={yOf(value) + 3.54}>{value.toFixed(1)}</text>
            </g>
          ))}
          {spots.map(({ x }, i) => (
            <g key={terms[i].key}>
              <line x1={x - band / 2} x2={x - band / 2} y2={COLUMN} className="gpa-grid gpa-term" />
              <text x={x} y="156.2" textAnchor="middle">{terms[i].key}</text>
            </g>
          ))}
          <line x1={PLOT.left + PLOT.width} x2={PLOT.left + PLOT.width} y2={COLUMN} className="gpa-grid gpa-term" />
          <path d={monotone(spots)} className="gpa-line" />
          {spots.map(({ x, y }, i) => <circle key={terms[i].key} cx={x} cy={y} r={terms[i].key === picked ? 7 : 4.5} className="gpa-spot" />)}
          <line x1={spots[at].x} x2={spots[at].x} y2={PLOT.height} className="gpa-rule" />
          <circle cx={spots[at].x} cy={spots[at].y} r="4.37" className="gpa-picked" />
        </svg>
      </div>
      <div ref={summary} className="gpa-summary">
        <Cell title={picked === null ? t('score_gpa_latest') : t('score_gpa_term_label', shortTerm(shown.term, t))} value={gpa} />
        <Cell title={t('score_rank_class')} value={shown[scope].classRank ?? '—'} />
        <Cell title={t('score_ranking_dept_label')} value={shown[scope].deptRank ?? '—'} />
      </div>
    </>
  );
}

function Cell({ title, value }: { title: string; value: string | number }) {
  return (
    <div className="gpa-cell">
      <span className="caption-2" data-numeric="">{setText(title)}</span>
      <span className="headline digits" data-numeric="">{value}</span>
    </div>
  );
}
