import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { useFinger } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { isInstant, run, SPRINGS } from '../../lib/motion';
import { dayOf, midnightOf } from '../../lib/time';
import { icon, Icon } from '../../ui/Icon';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { daysOf, dotsOf, monthOf, SOURCES, type CalendarEvent } from './events';

/** A finger faster than this, in months a second, turns to the next one; a slower one to the nearest. */
const FLING = 400 / 380;
/** From how long before it lifts its speed is taken. */
const SPEED_MS = 80;

export interface Turns {
  /** Turns to the month of a day: the next one slides in, a farther one is there at once. */
  show: (day: number) => void;
}

/** The month grid with its arrows and weekdays (CalendarMonthPager.kt). Only the grid turns, under a finger or an arrow. */
export function Month({ today, picked, events, onPick, ref }: { today: number; picked: number; events: readonly CalendarEvent[]; onPick: (day: number) => void; ref: Ref<Turns> }) {
  const { t } = useLocale();
  /** The month in the middle, which the title follows. */
  const [center, setCenter] = useState(() => monthOf(today));
  const pages = useRef<HTMLDivElement>(null);
  /** Where the grid stands between months, and which one it goes to. */
  const at = useRef(center);
  const target = useRef(center);
  const drawn = useRef(center);
  drawn.current = center;
  const stop = useRef(() => {});
  useEffect(() => () => stop.current(), []);
  const draw = () => {
    const strip = pages.current!;
    strip.style.transform = at.current === drawn.current ? '' : `translateX(${-(at.current - drawn.current) * 100}%)`;
    // As tall as the tallest month that shows.
    const seen = [...strip.children].filter((_, i) => Math.abs(drawn.current + i - 1 - at.current) < 1) as HTMLElement[];
    strip.style.height = `${Math.max(...seen.map(({ offsetHeight }) => offsetHeight))}px`;
  };
  useLayoutEffect(draw, [center]);
  const moveTo = (to: number) => {
    at.current = to;
    draw();
    if (Math.round(to) !== drawn.current) setCenter(Math.round(to));
  };
  const turn = (to: number) => {
    const isNextDoor = Math.abs(to - target.current) <= 1;
    target.current = to;
    stop.current();
    if (!isNextDoor || isInstant()) return moveTo(to);
    stop.current = run(at.current, to, moveTo, { spring: SPRINGS.plain });
  };
  useImperativeHandle(ref, () => ({ show: (day) => turn(monthOf(day)) }));

  const moves = useRef<[time: number, at: number][]>([]);
  const { spent, handlers } = useFinger({
    drag: {
      onStart: () => {
        stop.current();
        // Caught on its way, it goes on from the month it is at.
        target.current = Math.round(at.current);
        moves.current = [];
      },
      onMove: (dx) => {
        moveTo(Math.max(target.current - 1, Math.min(target.current + 1, at.current - dx / pages.current!.offsetWidth)));
        moves.current.push([performance.now(), at.current]);
      },
      onEnd: (isCancelled) => {
        const now = performance.now();
        const recent = moves.current.filter(([time]) => now - time < SPEED_MS);
        const speed = isCancelled || recent.length < 2 ? 0 : (at.current - recent[0][1]) / Math.max(1, now - recent[0][0]) * 1000;
        turn(Math.abs(speed) > FLING ? (speed > 0 ? Math.ceil(at.current) : Math.floor(at.current)) : Math.round(at.current));
      },
    },
  });
  const weekdays = [t('weekday_mon_short'), t('weekday_tue_short'), t('weekday_wed_short'), t('weekday_thu_short'), t('weekday_fri_short'), t('weekday_sat_short'), t('weekday_sun_short')];
  return (
    <section className="month">
      <div className="month-bar">
        <Pressable className="icon-button plain" aria-label={t('calendar_previous_month')} onClick={() => turn(target.current - 1)}><Icon name={icon('ChevronLeft')} /></Pressable>
        <Text of="title-medium">{t('calendar_month_year', Math.floor(center / 12), (center % 12) + 1)}</Text>
        <Pressable className="icon-button plain" aria-label={t('calendar_next_month')} onClick={() => turn(target.current + 1)}><Icon name={icon('ChevronRight')} /></Pressable>
      </div>
      <div className="month-weekdays faint">{weekdays.map((day, i) => <Text key={i} of="label-medium">{day}</Text>)}</div>
      <div className="month-window" {...handlers}>
        <div ref={pages} className="month-strip">
          {[-1, 0, 1].map((off) => <Grid key={center + off} month={center + off} isAside={off !== 0} today={today} picked={picked} events={events} onPick={(day) => spent.current || onPick(day)} style={{ left: `${off * 100}%` }} />)}
        </div>
      </div>
    </section>
  );
}

function Grid({ month, isAside, today, picked, events, onPick, style }: { month: number; isAside: boolean; today: number; picked: number; events: readonly CalendarEvent[]; onPick: (day: number) => void; style: React.CSSProperties }) {
  const { t, locale } = useLocale();
  const { blank, days } = daysOf(month);
  const say = new Intl.DateTimeFormat(locale === 'zh' ? 'zh-TW' : 'en-US', { dateStyle: 'full', timeZone: 'Asia/Taipei' });
  return (
    <div className="month-grid" style={style} inert={isAside}>
      {days.map((day, i) => {
        const own = events.filter(({ at }) => dayOf(at) === day);
        return (
          <Pressable
            key={day} className={`day ${day === today ? 'today' : ''} ${i + 7 < days.length ? '' : 'last'}`} style={i ? undefined : { gridColumnStart: blank + 1 }} aria-current={day === picked ? 'date' : undefined}
            aria-label={t('a11y_calendar_day', say.format(midnightOf(day)), own.length)} onClick={() => onPick(day)}
          >
            <span className="day-face">
              <Text of={day === today || day === picked ? 'body-medium-bold' : 'body-medium-regular'}>{String(i + 1)}</Text>
              {own.length ? <span className="day-dots">{dotsOf(own).map((source) => <i key={source} style={{ '--dot': SOURCES[source].color } as React.CSSProperties} />)}</span> : null}
            </span>
          </Pressable>
        );
      })}
    </div>
  );
}
