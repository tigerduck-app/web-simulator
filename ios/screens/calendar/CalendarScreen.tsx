import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMotionValue } from 'motion/react';
import { calendarEvents, type CalendarEvent } from '../../lib/academicCalendar';
import { assignments } from '../../lib/assignments';
import { k, useLocale, type Locale } from '../../lib/i18n';
import { animateFrom, spring } from '../../lib/springs';
import { DAY_MS, hhmm, startOfTaipeiDay, taipei, useNow } from '../../lib/time';
import { EmptyState } from '../../ui/EmptyState';
import { Icon, sf } from '../../ui/Icon';
import { Motion } from '../../ui/Motion';
import { useNav } from '../../ui/NavStack';
import { Page, refreshed } from '../../ui/Page';
import { Toggle, useJoined } from '../../ui/list';
import { Pressable } from '../../ui/Pressable';
import { AssignmentPage } from '../course/AssignmentPage';
import { HolidayClasses } from './holidayClasses';
import { MonthPager, type PagerHandle } from './MonthPager';
import './calendar.css';

const WEEKDAYS = [
  k('weekday_sun_short'), k('weekday_mon_short'), k('weekday_tue_short'), k('weekday_wed_short'), k('weekday_thu_short'), k('weekday_fri_short'), k('weekday_sat_short'),
];
const SOURCES: Record<CalendarEvent['source'], { color: string; label?: string }> = {
  moodle: { color: '#007aff' },
  school: { color: '#ff9500', label: k('calendar_source_school') },
  exam: { color: '#ff3b30', label: k('calendar_source_exam') },
  holiday: { color: 'var(--green)', label: k('calendar_source_holiday') },
  semester: { color: 'var(--indigo)', label: k('calendar_source_semester') },
};
/** The dots of a day come in this order, the other sources after them. */
const DOTS = ['moodle', 'school', 'exam'];
const orderOf = (source: string) => (DOTS.indexOf(source) + 99) % 99;

const ROW = 48;
const monthOf = (ms: number) => { const { year, month } = taipei(ms); return year * 12 + month - 1; };
const dayAt = (month: number, day: number) => Date.UTC(Math.floor(month / 12), month % 12, day) - 8 * 3600_000;
const weeksOf = (month: number) => Math.ceil((taipei(dayAt(month, 1)).weekday % 7 + daysIn(month)) / 7);
const daysIn = (month: number) => Math.round((dayAt(month + 1, 1) - dayAt(month, 1)) / DAY_MS);

const formats = new Map<string, Intl.DateTimeFormat>();
function format(ms: number, locale: Locale, options: Intl.DateTimeFormatOptions): string {
  const key = locale + JSON.stringify(options);
  let made = formats.get(key);
  if (!made) formats.set(key, made = new Intl.DateTimeFormat(locale === 'zh' ? 'zh-Hant-TW' : 'en-US', { ...options, timeZone: 'Asia/Taipei' }));
  return made.format(ms);
}

export default function CalendarScreen({ embedded }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const now = useNow();
  const today = startOfTaipeiDay(now);
  const [selected, setSelected] = useState(today);
  const [start] = useState(() => monthOf(now));
  const [month, setMonth] = useState(start);
  const [weeks, setWeeks] = useState(() => weeksOf(start));
  const pager = useRef<PagerHandle>(null);

  const events = useMemo(() => calendarEvents(locale, t), [locale, t]);
  const byDay = useMemo(() => {
    const days = new Map<number, CalendarEvent[]>();
    for (const event of events) {
      const day = startOfTaipeiDay(event.date);
      days.set(day, [...(days.get(day) ?? []), event]);
    }
    return days;
  }, [events]);

  const title = format(dayAt(month, 1), locale, { year: 'numeric', month: 'long' });
  const yearEnd = title.indexOf('年') + 1;

  // What is under the grid slides to its new place when a month has more weeks or fewer.
  const shift = useMotionValue(0);
  const shown = useRef(weeks);
  useLayoutEffect(() => {
    if (shown.current === weeks) return;
    animateFrom(shift, (shown.current - weeks) * ROW, spring('smooth'));
    shown.current = weeks;
  }, [shift, weeks]);

  return (
    <Page
      title={t('feature_calendar')}
      hidesBack={embedded}
      onRefresh={refreshed}
      trailing={
        <Pressable
          press="glass"
          className="glass calendar-today caption semibold"
          onClick={() => {
            setSelected(today);
            pager.current!.go(monthOf(now));
          }}
        >
          <i />
          <span>{t('calendar_today')}</span>
        </Pressable>
      }
    >
      <div className="calendar">
        <div className="calendar-head">
          <Pressable className="calendar-turn" aria-label={t('a11y_calendar_nav_prev')} onClick={() => pager.current!.step(-1)}><Icon name={sf('chevron.left')} size={17} /></Pressable>
          <span className="headline">{title.slice(0, yearEnd)}<MonthDay after={yearEnd > 0} text={title.slice(yearEnd)} /></span>
          <Pressable className="calendar-turn" aria-label={t('a11y_calendar_nav_next')} onClick={() => pager.current!.step(1)}><Icon name={sf('chevron.right')} size={17} /></Pressable>
        </div>
        <div className="calendar-week">
          {WEEKDAYS.map((key) => <span key={key} className="caption">{t(key)}</span>)}
        </div>
        <MonthPager
          ref={pager}
          start={start}
          height={weeks * ROW - 8}
          onPage={setMonth}
          onVisible={(first, last) => setWeeks(Math.max(...Array.from({ length: last - first + 1 }, (_, i) => weeksOf(first + i))))}
        >
          {(page) => <Month month={page} today={today} selected={selected} byDay={byDay} onSelect={setSelected} />}
        </MonthPager>
        <Motion className="calendar-below" live={{ y: shift }}>
          <hr />
          <DayEvents day={selected} today={today} events={(byDay.get(selected) ?? []).toSorted((a, b) => a.date - b.date)} />
        </Motion>
      </div>
    </Page>
  );
}

function Month({ month, today, selected, byDay, onSelect }: {
  month: number;
  today: number;
  selected: number;
  byDay: Map<number, CalendarEvent[]>;
  onSelect: (day: number) => void;
}) {
  const { t, locale } = useLocale();
  return (
    <div className="calendar-month">
      {Array.from({ length: daysIn(month) }, (_, i) => {
        const day = dayAt(month, i + 1);
        const events = byDay.get(day) ?? [];
        const sources = [...new Set(events.map((event) => event.source))].sort((a, b) => orderOf(a) - orderOf(b)).slice(0, 3);
        return (
          <div key={day} className="calendar-cell" style={i === 0 ? { gridColumnStart: taipei(day).weekday % 7 + 1 } : undefined}>
            <Pressable
              className="calendar-day body"
              aria-label={t('a11y_calendar_day', format(day, locale, { dateStyle: 'full' }).replace('日 ', '日'), events.length)}
              aria-pressed={day === selected}
              data-today={day === today ? '' : undefined}
              onClick={() => onSelect(day)}
            >
              {i + 1}
              {sources.length ? <span className="calendar-dots">{sources.map((source) => <i key={source} style={{ background: SOURCES[source].color }} />)}</span> : null}
            </Pressable>
          </div>
        );
      })}
    </div>
  );
}

/** iOS sets the numbers of a Chinese month and day 0.6 pt from it, and only other numbers an eighth of an em. */
function MonthDay({ text, after }: { text: string; after?: boolean }) {
  return <span className="calendar-date" data-after={after ? '' : undefined}>{text.split(/(\d+)/).map((part, i) => (i % 2 ? <span key={i}>{part}</span> : part))}</span>;
}

function DayEvents({ day, today, events }: { day: number; today: number; events: CalendarEvent[] }) {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const nav = useNav();
  const all = useMemo(() => assignments(locale), [locale]);
  return (
    <div className="calendar-events">
      <h2 className="headline"><MonthDay text={format(day, locale, { month: 'short', day: 'numeric' })} />{day === today ? <span className="calendar-suffix">{t('calendar_date_today_suffix')}</span> : null}</h2>
      {events.length ? events.map((event) => {
        const assignment = event.source === 'moodle' ? all.find((item) => item.id === event.id && item.moodle) : undefined;
        return assignment ? (
          <Pressable key={event.id} press="card" className="calendar-event card" aria-label={joined(event.allDay ? undefined : hhmm(event.date), event.title, 'Moodle')} onClick={() => nav.push(<AssignmentPage assignment={assignment} />)}>
            <EventRow event={event} opens />
          </Pressable>
        ) : <div key={event.id} className="calendar-event card"><EventRow event={event} /></div>;
      }) : (
        <EmptyState icon={sf('calendar.badge.checkmark')} title={t('calendar_no_events_today')} height={120} />
      )}
    </div>
  );
}

function EventRow({ event, opens }: { event: CalendarEvent; opens?: boolean }) {
  const { t } = useLocale();
  const [classes, setClasses] = HolidayClasses.useValue();
  const { color, label } = SOURCES[event.source];
  return (
    <>
      <i className="calendar-dot" style={{ background: color }} />
      {event.allDay ? null : <span className="calendar-time">{hhmm(event.date)}</span>}
      <span className="calendar-title lines">{event.title}</span>
      {event.holiday === undefined ? <span className="caption" style={{ color }}>{label ? t(label) : 'Moodle'}</span> : (
        <>
          <span className="caption calendar-classes one-line">{t('calendar_holiday_notify_title')}</span>
          <Toggle
            label={t('calendar_holiday_notify_title')}
            on={classes.has(event.holiday)}
            onChange={(on) => setClasses((now) => new Set(on ? [...now, event.holiday!] : [...now].filter((id) => id !== event.holiday)))}
          />
        </>
      )}
      {opens ? <Icon className="calendar-more" name={sf('chevron.right')} size={12} /> : null}
    </>
  );
}
