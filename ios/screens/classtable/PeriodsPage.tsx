import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { DemoCourse } from '../../lib/demo';
import { useClaimPointers } from '../../lib/gesture';
import { k, useLocale } from '../../lib/i18n';
import { PERIODS } from '../../lib/schedule';
import { useNav } from '../../ui/NavStack';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { BackButton, BarButton } from '../../ui/bar';
import './classtable.css';

const DAYS = [
  [k('weekday_mon_short'), k('weekday_mon_caption')], [k('weekday_tue_short'), k('weekday_tue_caption')], [k('weekday_wed_short'), k('weekday_wed_caption')],
  [k('weekday_thu_short'), k('weekday_thu_caption')], [k('weekday_fri_short'), k('weekday_fri_caption')], [k('weekday_sat_short'), k('weekday_sat_caption')],
] as const;

const slotOf = (day: number, period: string) => `${day}-${period}`;
export const busySlots = (courses: DemoCourse[]): ReadonlySet<string> =>
  new Set(courses.flatMap(({ schedule = {} }) => Object.entries(schedule).flatMap(([day, periods]) => periods.map((period) => slotOf(+day, period)))));

/** The app's CoursePeriodsPage: a drag over the cells picks or clears them, as its first cell says. */
export function PeriodsPage({ start, busy, onChange }: { start: ReadonlySet<string>; busy: ReadonlySet<string>; onChange: (periods: ReadonlySet<string>) => void }) {
  const { t } = useLocale();
  const { pop } = useNav();
  const claim = useClaimPointers();
  // The grid needs the whole sheet.
  const resize = useSheet()?.resize;
  useEffect(() => {
    resize?.(['large']);
    return () => resize?.(['medium', 'large']);
  }, [resize]);
  const [picked, setPicked] = useState(start);
  const now = useRef(picked);
  const grid = useRef<HTMLDivElement>(null);
  const change = (next: ReadonlySet<string>) => {
    now.current = next;
    setPicked(next);
    onChange(next);
  };
  const toggle = (slot: string, on: boolean) => {
    if (now.current.has(slot) === on) return;
    const next = new Set(now.current);
    if (on) next.add(slot);
    else next.delete(slot);
    change(next);
  };

  return (
    <Page title={t('course_search_periods')} heading="center" leading={<BackButton label={t('course_search_filters')} onClick={pop} />} className="periods" trailing={<BarButton label={t('course_search_clear_periods')} disabled={!picked.size} onClick={() => change(new Set())} />}>
      <div
        ref={grid}
        className="period-grid caption semibold secondary"
        data-no-sheet-drag
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const { pointerId } = event;
          // The finger is the grid's: once this press has reached everyone, no swipe goes back with it.
          setTimeout(claim);
          let selects: boolean | null = null;
          let last = { x: event.clientX, y: event.clientY };
          // A fast finger's points lie several cells apart, so each step takes in all between.
          const to = (x: number, y: number) => {
            const steps = Math.max(1, Math.ceil(Math.hypot(x - last.x, y - last.y) / 8));
            for (let i = 1; i <= steps; i++) {
              const cell = document.elementFromPoint(last.x + ((x - last.x) * i) / steps, last.y + ((y - last.y) * i) / steps)?.closest<HTMLElement>('[data-slot]');
              if (!cell || !grid.current?.contains(cell)) continue;
              const slot = cell.dataset.slot!;
              selects ??= !now.current.has(slot);
              toggle(slot, selects);
            }
            last = { x, y };
          };
          const move = (e: PointerEvent) => e.pointerId === pointerId && to(e.clientX, e.clientY);
          const end = (e: PointerEvent) => {
            if (e.pointerId !== pointerId) return;
            removeEventListener('pointermove', move);
            removeEventListener('pointerup', end);
            removeEventListener('pointercancel', end);
          };
          addEventListener('pointermove', move);
          addEventListener('pointerup', end);
          addEventListener('pointercancel', end);
          to(event.clientX, event.clientY);
        }}
      >
        <svg className="period-cells" aria-hidden="true">
          {PERIODS.map(({ id }, row) => DAYS.map((_, column) => {
            const slot = slotOf(column + 1, id);
            const on = picked.has(slot);
            return (
              <g key={slot} data-busy={busy.has(slot) ? '' : undefined} data-on={on ? '' : undefined} style={{ '--row': row, '--column': column } as CSSProperties}>
                <rect />
                {on ? <path d="M-2.89 .44 -.79 3.04 2.76 -2.61" /> : null}
              </g>
            );
          }))}
        </svg>
        <span aria-hidden="true" />
        {DAYS.map(([short], index) => <span key={index} aria-hidden="true">{t(short)}</span>)}
        {PERIODS.map(({ id }) => [
          <span key={id} aria-hidden="true">{id}</span>,
          ...DAYS.map(([, caption], index) => {
            const slot = slotOf(index + 1, id);
            const on = picked.has(slot);
            return (
              <button
                key={slot} type="button" data-slot={slot} data-busy={busy.has(slot) ? '' : undefined}
                aria-label={`${t(caption)} ${id}`} aria-pressed={on} aria-description={busy.has(slot) ? t('a11y_course_search_period_busy') : undefined}
                // A finger's touch has already changed it.
                onClick={(event) => event.detail === 0 && toggle(slot, !on)}
              />
            );
          }),
        ])}
      </div>
      <Pressable
        className="free-periods bordered"
        onClick={() => change(new Set(DAYS.flatMap((_, index) => PERIODS.map(({ id }) => slotOf(index + 1, id))).filter((slot) => !busy.has(slot))))}
      >
        {t('course_search_select_free_periods')}
      </Pressable>
    </Page>
  );
}
