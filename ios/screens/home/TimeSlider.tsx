import { useMemo, useRef, useState } from 'react';
import { JSAnimation } from 'motion/react';
import { clubOccurrences, useClubSubscriptions, type ClubOccurrence } from '../../lib/clubs';
import { usePan } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { changedRoom, isAssessment, meetingsAround, tint, type Meeting } from '../../lib/schedule';
import { prefersReducedMotion, spring } from '../../lib/springs';
import { useSettings } from '../../lib/settings';
import { dayWeekday, hhmm, monthDay, startOfTaipeiDay, taipei } from '../../lib/time';
import { POINTS_PER_MINUTE, timeFor, timelineAnchors, xFor } from '../../lib/timeline';
import { Icon, sf } from '../../ui/Icon';
import { Pressable } from '../../ui/Pressable';
import { useOwnCourses } from '../classtable/tables';
import { CourseName } from '../course/CourseName';

/** A class, or an activity of a subscribed club: the app's TimeSliderItem. */
export type TimeItem = Meeting | ClubOccurrence;
const isClub = (item: TimeItem): item is ClubOccurrence => 'clubId' in item;

const WIDTH = 370;
const QUARTER = 15 * 60_000;

function around(items: TimeItem[], at: number): { items: TimeItem[]; dim: boolean } {
  const current = items.filter((item) => item.start <= at && at < item.end);
  if (current.length) return { items: current, dim: false };
  const previous = items.filter((item) => item.end <= at).at(-1);
  const next = items.find((item) => item.start > at);
  return { items: [previous, next].filter((item) => item !== undefined), dim: true };
}

/** What the app compares to see whether its cards changed: of a class only which one it is, not its name, room or color. */
const cardsOf = ({ items, dim }: { items: TimeItem[]; dim: boolean }) => JSON.stringify([dim, items.map((item) => (isClub(item) ? item : item.id))]);

/** Home's time machine: the class at a moment, and a track to drag through the days around it. */
export function TimeSlider({ now, opened, onOpen }: { now: number; opened: number; onOpen: (item: TimeItem) => void }) {
  const { t, locale } = useLocale();
  const { settings } = useSettings();
  const clubs = useClubSubscriptions();
  const courses = useOwnCourses();
  const items = useMemo<TimeItem[]>(
    () => [...meetingsAround(courses, now, locale), ...clubOccurrences(clubs.ids, now, locale, clubs).filter((club) => !club.ignored)].sort((a, b) => a.start - b.start),
    [now, locale, clubs, courses]
  );
  const anchors = useMemo(() => timelineAnchors(items), [items]);
  const [picked, setPicked] = useState<number | null>(null);
  const selected = picked ?? now;
  const track = useRef<HTMLDivElement>(null);
  const from = useRef(0);
  const returning = useRef<{ stop: () => void } | null>(null);

  usePan(track, {
    axis: 'x',
    onStart: () => {
      returning.current?.stop();
      from.current = xFor(anchors, selected);
    },
    onMove: (info) => setPicked(timeFor(anchors, from.current - (settings.invertSlider ? -info.dx : info.dx), selected)),
    onEnd: () => {},
  });

  const returnToNow = () => {
    if (prefersReducedMotion()) return setPicked(null);
    const start = selected;
    returning.current = new JSAnimation({
      keyframes: [0, 1],
      ...spring('returnToNow'),
      onUpdate: (p: number) => setPicked(start + (Date.now() - start) * p),
      onComplete: () => setPicked(null),
    });
  };

  const shown = around(items, selected);
  // So a course renamed or recolored elsewhere keeps its old card until other classes show, the minute changes or Home opens a page.
  const drawnFor = [cardsOf(shown), now, opened, locale].join();
  const cards = useRef({ drawnFor, items: shown.items });
  if (cards.current.drawnFor !== drawnFor) cards.current = { drawnFor, items: shown.items };
  const place = (time: number) => WIDTH / 2 + xFor(anchors, time) - xFor(anchors, selected);
  const reach = (WIDTH / POINTS_PER_MINUTE) * 60_000;
  const ticks: { time: number; x: number }[] = [];
  for (let time = Math.floor((selected - reach) / QUARTER) * QUARTER; time <= selected + reach; time += QUARTER) {
    const x = place(time);
    if (x > -10 && x < WIDTH + 10) ticks.push({ time, x });
  }
  const today = startOfTaipeiDay(selected) === startOfTaipeiDay(now);
  const label = today ? hhmm(selected) : `${dayWeekday(selected, locale)} ${hhmm(selected)}`;

  return (
    <section className="slider">
      <div className="slider-head">
        <h2 className="headline">{t('home_time_slider_title')}</h2>
        {picked !== null ? (
          <Pressable press="glass" className="slider-now glass caption semibold" onClick={returnToNow}>{t('home_time_slider_now')}</Pressable>
        ) : null}
      </div>
      {items.length === 0 ? (
        <div className="slider-empty subheadline">
          <Icon name={sf('checkmark.circle')} size={28} />
          {t('home_time_slider_no_courses')}
        </div>
      ) : (
        <>
          <div className="slider-cards">
            {cards.current.items.map((item, order) => <TimeCard key={isClub(item) ? `club-${item.id}` : item.id} item={item} now={now} dim={shown.dim} onOpen={() => onOpen(shown.items[order])} />)}
          </div>
          <div className="slider-time caption semibold" aria-hidden="true">{label}</div>
          <div
            ref={track}
            className="slider-track glass"
            role="slider"
            tabIndex={0}
            aria-label={t('home_time_slider_title')}
            aria-valuemin={anchors[0]?.t}
            aria-valuemax={anchors.at(-1)?.t}
            aria-valuenow={selected}
            aria-valuetext={label}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
              event.preventDefault();
              setPicked(selected + (event.key === 'ArrowRight' ? QUARTER : -QUARTER));
            }}
          >
            <div className="slider-clip">
              {ticks.map((tick) => (
                <i key={tick.time} className={taipei(tick.time).minute === 0 ? 'slider-hour' : 'slider-quarter'} style={{ left: tick.x }} />
              ))}
              {items.map((item) => {
                const left = place(item.start);
                const width = Math.max(28, place(item.end) - left);
                if (left > WIDTH + 50 || left + width < -50) return null;
                const active = item.start <= selected && selected < item.end;
                return <i key={isClub(item) ? `club-${item.id}` : item.id} className="slider-item" style={{ left, width, background: tint(item.color, active ? 0.5 : 0.3) }} />;
              })}
            </div>
            <i className="slider-hand" />
            <i className="slider-knob" style={shown.dim ? undefined : { background: shown.items[0].color }} />
          </div>
        </>
      )}
    </section>
  );
}

function TimeCard({ item, now, dim, onOpen }: { item: TimeItem; now: number; dim: boolean; onOpen: () => void }) {
  const { t, locale } = useLocale();
  const otherDay = startOfTaipeiDay(item.start) !== startOfTaipeiDay(now);
  const date = otherDay ? dayWeekday(item.start, locale) : '';
  const moved = isClub(item) ? null : changedRoom(item.changes, t);
  const places = isClub(item) ? [item.name ? item.clubName : '', item.location] : [moved ?? item.room, item.instructor];
  const title = isClub(item) ? item.name || item.clubName : item.title;
  const spoken = [t('a11y_time_range', hhmm(item.start), hhmm(item.end)), date, title, places.filter(Boolean).join(' · ')].filter(Boolean).join(locale === 'zh' ? '、' : ', ');
  return (
    <Pressable press="card" className="slider-card" aria-label={spoken} data-dim={dim ? '' : undefined} style={{ ['--course' as string]: item.color }} onClick={onOpen}>
      <span className="slider-card-top caption">
        <b>{hhmm(item.start)}–{hhmm(item.end)}</b>
        {otherDay ? <small>{monthDay(item.start)} {date.split(' ')[1]}</small> : null}
      </span>
      <span className="headline one-line">{isClub(item) ? title : <CourseName name={title} assessment={isAssessment(item.changes)} />}</span>
      <span className="slider-card-place caption one-line">
        {moved ? <b className="changed-room"><Icon name={sf('arrow.left.arrow.right', 'semibold')} size={12} />{moved}</b> : places[0]}
        {places[0] && places[1] ? ' · ' : ''}
        {places[1]}
      </span>
    </Pressable>
  );
}
