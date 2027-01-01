import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { JSAnimation } from 'motion/react';
import { clubOccurrences, useClubSubscriptions, type ClubOccurrence } from '../../lib/clubs';
import { isClassDay } from '../../lib/academicCalendar';
import { moveBelow } from '../../lib/fold';
import { usePan } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { useLatest } from '../../lib/latest';
import { BOUNCY, CALM, DEFAULT, useListMotion } from '../../lib/listMotion';
import { useNumericText } from '../../lib/numericText';
import { changedRoom, isAssessment, meetingsAround, tint, type Meeting } from '../../lib/schedule';
import { prefersReducedMotion, spring } from '../../lib/springs';
import { useSettings } from '../../lib/settings';
import { DAY_MS, dayWeekday, hhmm, spokenDay, startOfTaipeiDay, timeRange } from '../../lib/time';
import { timeFor, timelineAnchors, timelineLanes, timelineMarks, xFor } from '../../lib/timeline';
import { EmptyState } from '../../ui/EmptyState';
import { Icon, sf } from '../../ui/Icon';
import { HEADLINE, setLine } from '../../ui/Lines';
import { useJoined } from '../../ui/list';
import { useShows } from '../../ui/NavStack';
import { Pressable } from '../../ui/Pressable';
import { HolidayClasses } from '../calendar/holidayClasses';
import { useOwnCourses } from '../classtable/tables';
import { CourseName } from '../course/CourseName';

/** A class, or an activity of a subscribed club: the app's TimeSliderItem. */
export type TimeItem = Meeting | ClubOccurrence;
const isClub = (item: TimeItem): item is ClubOccurrence => 'clubId' in item;
const isCancelled = (item: TimeItem) => !isClub(item) && item.cancelled;
const nameOf = (item: TimeItem) => (isClub(item) ? `club-${item.id}` : item.id);

const WIDTH = 370;
/** How far an arrow key moves the time. */
const STEP = 15 * 60_000;
/** The track reaches this many days each way, and is laid anew around the time it shows once that is so far off. */
const DAYS = 28;
const LAYS_AGAIN = 21 * DAY_MS;
/** How high the classes stand on the track, together where they overlap. */
const HIGH = 20;
const DOUBLE_TAP_MS = 350;
const SHRINKS_AFTER_MS = 1000;

function around(items: TimeItem[], at: number): { items: TimeItem[]; dim: boolean } {
  const current = items.filter((item) => item.start <= at && at < item.end);
  if (current.length) return { items: current, dim: false };
  const previous = items.filter((item) => item.end <= at).at(-1);
  const next = items.find((item) => item.start > at);
  return { items: [previous, next].filter((item) => item !== undefined), dim: true };
}

/** Home's time machine: the class at a moment, and a track to drag through the days around it. */
export function TimeSlider({ now, onOpen }: { now: number; onOpen: (item: TimeItem) => void }) {
  const { t, locale } = useLocale();
  const { settings } = useSettings();
  const clubs = useClubSubscriptions();
  const courses = useOwnCourses();
  const [attended] = HolidayClasses.useValue();
  const [picked, setPicked] = useState<number | null>(null);
  const selected = picked ?? now;
  const laid = useRef(startOfTaipeiDay(now));
  if (Math.abs(selected - laid.current) >= LAYS_AGAIN) laid.current = startOfTaipeiDay(selected);
  const center = laid.current;
  const items = useMemo<TimeItem[]>(
    () => [
      ...meetingsAround(courses, center, locale, DAYS).filter(({ start }) => isClassDay(startOfTaipeiDay(start), attended)),
      ...clubOccurrences(clubs.ids, now, locale, clubs).filter((club) => !club.ignored),
    ].sort((a, b) => a.start - b.start),
    [now, center, locale, clubs, courses, attended]
  );
  const anchors = useMemo(() => timelineAnchors(items), [items]);
  const marks = useMemo(() => timelineMarks(anchors, DAYS), [anchors]);
  const lanes = useMemo(() => timelineLanes(items), [items]);
  const track = useRef<HTMLDivElement>(null);
  const live = useLatest({ anchors, selected });
  const gone = useRef(0);
  const tapped = useRef(0);
  /** How far the classes still are from their places on the way back to now. */
  const [drift, setDrift] = useState(0);
  const returning = useRef<{ stop: () => void } | null>(null);

  usePan(track, {
    axis: 'x',
    onStart: () => {
      returning.current?.stop();
      setDrift(0);
      gone.current = 0;
    },
    onMove: ({ dx }) => {
      const { anchors, selected } = live.current;
      const by = dx - gone.current;
      gone.current = dx;
      live.current.selected = timeFor(anchors, xFor(anchors, selected) + (settings.invertSlider ? by : -by), selected);
      setPicked(live.current.selected);
    },
    onEnd: () => {},
  });

  const returnToNow = () => {
    if (picked === null) return;
    setPicked(null);
    if (prefersReducedMotion()) return;
    returning.current?.stop();
    returning.current = new JSAnimation({ keyframes: [xFor(anchors, now) - xFor(anchors, picked) + drift, 0], ...spring('returnToNow'), onUpdate: setDrift });
  };

  const shown = around(items, selected);
  const row = useRef<HTMLDivElement>(null);
  // A card never moves: with another number of them or in another place it is a new one, which fades in over the old, as in the app.
  const keys = shown.items.map((item, order) => [shown.dim, shown.items.length, order, nameOf(item)].join());
  useListMotion(row, keys.join(), 'data-card', CALM);
  // The app's EqualHeightHStack: the cards keep the height of the highest there was for a second after lower ones took their place.
  const shows = useShows();
  const lower = useRef({ height: 0, timer: 0 });
  useLayoutEffect(() => {
    const box = row.current;
    if (!box) return;
    const kept = parseFloat(box.style.minHeight || '0');
    box.style.minHeight = '';
    const height = parseFloat(getComputedStyle(box).height) || 0;
    const shrinks = shows && kept > height + 0.02 && document.documentElement.dataset.instant === undefined;
    // An invisible page measures nothing.
    if (shows) box.style.minHeight = `${shrinks ? kept : height}px`;
    if (shrinks && lower.current.timer && lower.current.height === height) return;
    clearTimeout(lower.current.timer);
    const shrink = () => {
      lower.current.timer = 0;
      box.style.minHeight = `${height}px`;
      if (!prefersReducedMotion()) moveBelow(box, kept - height, 0, DEFAULT);
    };
    lower.current = { height, timer: shrinks ? window.setTimeout(shrink, SHRINKS_AFTER_MS) : 0 };
  }, [shows, keys.join(), locale]);
  useEffect(() => () => clearTimeout(lower.current.timer), []);
  const place = (time: number) => WIDTH / 2 + xFor(anchors, time) - xFor(anchors, selected);
  const shift = WIDTH / 2 - xFor(anchors, selected);
  const ticks = marks.filter(({ x }) => x + shift > -10 && x + shift < WIDTH + 10);
  const today = startOfTaipeiDay(selected) === startOfTaipeiDay(now);
  const flat = settings.visualPreset === 'iosInspired';
  const label = today ? hhmm(selected) : `${dayWeekday(selected, locale)} ${hhmm(selected)}`;
  const time = useRef<HTMLDivElement>(null);
  // Only the way back to now is a change with an animation: neither a drag nor a new minute is.
  const wasPicked = useRef(false);
  useNumericText(time, label, picked === null && wasPicked.current ? BOUNCY : null);
  useLayoutEffect(() => void (wasPicked.current = picked !== null), [picked]);

  return (
    <section className="slider">
      <div className="slider-head">
        <h2 className="headline">{t('home_time_slider_title')}</h2>
        <Pressable press="glass" className="slider-now glass caption semibold" inert={picked === null} onClick={returnToNow}>{t('home_time_slider_now')}</Pressable>
      </div>
      {items.length === 0 ? (
        <EmptyState icon={sf('book.closed')} title={t('home_time_slider_no_courses')} compact />
      ) : (
        <>
          <div ref={row} className="slider-cards">
            {shown.items.map((item, order) => <TimeCard key={keys[order]} id={keys[order]} item={item} now={now} dim={shown.dim} onOpen={() => onOpen(item)} />)}
          </div>
          <div ref={time} className="slider-time caption semibold" aria-hidden="true"><div data-numeric="">{label}</div></div>
          <div
            ref={track}
            className="slider-track glass"
            role="slider"
            tabIndex={0}
            aria-label={t('home_time_slider_title')}
            aria-valuemin={anchors[0]?.t}
            aria-valuemax={anchors.at(-1)?.t}
            aria-valuenow={selected}
            aria-valuetext={today ? label : `${spokenDay(selected, locale)} ${hhmm(selected)}`}
            onClick={({ timeStamp }) => {
              if (timeStamp - tapped.current < DOUBLE_TAP_MS) returnToNow();
              tapped.current = timeStamp;
            }}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
              event.preventDefault();
              setPicked(selected + (event.key === 'ArrowRight' ? STEP : -STEP));
            }}
          >
            <div className="slider-clip">
              {ticks.map((tick) => (
                <i key={tick.t} className={tick.long ? 'slider-hour' : 'slider-quarter'} style={{ left: tick.x + shift }} />
              ))}
              {items.map((item, i) => {
                const left = place(item.start) + drift;
                const width = Math.max(28, place(item.end) + drift - left);
                if (left > WIDTH + 50 || left + width < -50) return null;
                const active = item.start <= selected && selected < item.end;
                const { lane, count } = lanes[i];
                const height = HIGH / count;
                return (
                  <i
                    key={nameOf(item)}
                    className="slider-item"
                    data-lane={count === 1 ? undefined : lane === 0 ? 'first' : lane === count - 1 ? 'last' : 'inner'}
                    style={{ left, width, height, marginTop: lane * height, background: tint(item.color, isCancelled(item) ? 0.06 : flat ? (active ? 0.22 : 0.1) : active ? 0.5 : 0.3) }}
                  >
                    {isCancelled(item) ? <Dashes width={width} height={height} color={tint(item.color, 0.6)} /> : null}
                  </i>
                );
              })}
            </div>
            <i className="slider-hand" />
            <i className="slider-knob" style={shown.dim || flat ? undefined : { color: shown.items.find((item) => !isCancelled(item))?.color }} />
          </div>
        </>
      )}
    </section>
  );
}

/** The outline of a cancelled class, whose dashes begin at the middle of its right side as in the app. */
const Dashes = ({ width, height, color }: { width: number; height: number; color: string }) => (
  <svg width={width} height={height} fill="none" stroke={color} strokeDasharray="3 2">
    <path d={`M${width - 0.5} ${height / 2}V${height - 4}a3.5 3.5 0 0 1-3.5 3.5H4a3.5 3.5 0 0 1-3.5-3.5V4a3.5 3.5 0 0 1 3.5-3.5H${width - 4}a3.5 3.5 0 0 1 3.5 3.5Z`} />
  </svg>
);

function TimeCard({ id, item, now, dim, onOpen }: { id: string; item: TimeItem; now: number; dim: boolean; onOpen: () => void }) {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const otherDay = startOfTaipeiDay(item.start) !== startOfTaipeiDay(now);
  const [day, weekday] = otherDay ? dayWeekday(item.start, locale).split(/(?= )/) : [];
  const cancelled = isCancelled(item);
  const anew = !isClub(item) && !cancelled && (item.startsAnew || item.endsAnew);
  const moved = isClub(item) || cancelled ? null : changedRoom(item.changes, t);
  const places = isClub(item) ? [item.name ? item.clubName : '', item.location] : cancelled ? [t('course_card_cancelled')] : [moved ?? item.room, item.instructor];
  const title = isClub(item) ? item.name || item.clubName : item.title;
  const spoken = joined(t('a11y_time_range', hhmm(item.start), hhmm(item.end)), otherDay && spokenDay(item.start, locale), title, `${moved ? ' ' : ''}${places.filter(Boolean).join(' · ')}`);
  const top = useRef<HTMLSpanElement>(null);
  // Where the weekday finds no room beside the time, the date goes without it.
  useLayoutEffect(() => {
    const line = top.current!;
    line.removeAttribute('data-short');
    line.toggleAttribute('data-short', line.scrollWidth > line.clientWidth);
  }, [item.start, item.end, day, weekday]);
  return (
    <Pressable press="card" data-card={id} data-cancelled={cancelled ? '' : undefined} className="slider-card" aria-label={spoken} data-dim={dim ? '' : undefined} style={{ ['--course' as string]: item.color }} onClick={onOpen}>
      <span ref={top} className="slider-card-top caption">
        <b className={anew ? 'changed-room' : undefined}>{anew ? <Icon name={sf('clock.fill')} size={11} /> : null}<span>{timeRange(hhmm(item.start), hhmm(item.end))}</span></b>
        {otherDay ? <small>{day}<span>{weekday}</span></small> : null}
      </span>
      <span className="headline one-line">{isClub(item) ? setLine(title, HEADLINE) : <CourseName name={title} assessment={isAssessment(item.changes)} />}</span>
      <span className="slider-card-place caption one-line">
        {moved ? <b className="changed-room"><Icon name={sf('arrow.left.arrow.right')} size={12} />{` ${moved}`}</b> : null}
        <span className="one-line">{moved ? '' : places[0]}{places[0] && places[1] ? ' · ' : ''}{places[1]}</span>
      </span>
    </Pressable>
  );
}
