import { useMemo, useState, type ReactNode } from 'react';
import { holidayName, holidaysOn, isInSession } from '../../lib/academicCalendar';
import { demo, text, type DemoCourse } from '../../lib/demo';
import { k, useLocale, type Locale, type Translate } from '../../lib/i18n';
import { meetingsOn, PERIODS, roomFor } from '../../lib/schedule';
import { DAY_MS, minutesOf, startOfTaipeiDay, taipei, useNow } from '../../lib/time';
import { Icon, StackedIcon, sf, type Symbol } from '../../ui/Icon';
import { useJoined } from '../../ui/list';
import { useOverlays } from '../../ui/overlays';
import { setText } from '../../ui/Lines';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SideScroll } from '../../ui/SideScroll';
import { useOwnCourses } from '../classtable/tables';
import { PickedBuilding } from './picked';
import { buildingShown, buildingsOf, floorLabel, floorsOf, freeUntil, moveBetween, nearby, placeOf, suggest, type Building, type Move, type Room, type Slot, type Stop, type Suggestion } from './rooms';
import { RoomSheet } from './RoomSheet';
import './emptyclassrooms.css';

const DAYS = 14;

const NAMES: Record<string, string> = {
  TR: k('empty_classroom_building_tr'), IB: k('empty_classroom_building_ib'), EE: k('empty_classroom_building_ee'),
  T4: k('empty_classroom_building_t4'), E1: k('empty_classroom_building_e1'),
};

/** Why a day has no rooms to show, by the name it goes by; null on a day with classes. */
function dayOff(day: number, locale: Locale, t: Translate): string | null {
  const { weekday } = taipei(day);
  if (weekday === 6 || weekday === 7) return t('empty_classroom_no_data');
  const [holiday] = holidaysOn(day);
  if (holiday) return holidayName(holiday, locale);
  return isInSession(day) ? null : t('empty_classroom_no_data');
}

const nextClassDay = (after: number, last: number, isOff: (day: number) => boolean) => {
  for (let day = after + DAY_MS; day <= last; day += DAY_MS) if (!isOff(day)) return day;
  return null;
};

/** The demo account's rooms on a weekday, as DemoClassrooms.usage reads their patterns. */
function roomsOn(day: number, locale: Locale): Room[] {
  const { rooms = {}, classes = [] } = demo.emptyClassroom ?? {};
  const weekday = String(taipei(day).weekday);
  return Object.entries(rooms).flatMap(([room, week]) => {
    const marks = week[weekday] ?? week['*'];
    if (marks === undefined) return [];
    const slots = PERIODS.map((_, period): Slot => {
      const mark = marks[period] ?? '.';
      const taught = classes[Number(mark) - 1];
      return mark === 'b' ? 'booked' : taught ? { name: text(taught.name, locale), teacher: text(taught.teacher, locale) } : 'free';
    });
    return [{ room, slots }];
  }).sort((a, b) => (a.room < b.room ? -1 : 1));
}

/** The student's own classes of a day, one stop for each room of a class. */
function stopsOn(courses: DemoCourse[], day: number, locale: Locale): Stop[] {
  return meetingsOn(courses, day, locale).flatMap((meeting) => {
    const stops: Stop[] = [];
    for (const period of meeting.periods) {
      const index = PERIODS.findIndex(({ id }) => id === period);
      const moved = meeting.changes.find((change) => change.kind === 'room' && (!change.periods || change.periods.includes(period)))?.room;
      const room = moved ?? roomFor(meeting.course, meeting.weekday, period);
      const last = stops.at(-1);
      if (last?.room === room) last.last = index;
      else stops.push({ room, first: index, last: index });
    }
    return stops;
  });
}

const weekdayText = (day: number, locale: Locale) =>
  new Intl.DateTimeFormat(locale === 'zh' ? 'zh-Hant-TW' : 'en-US', { month: 'numeric', day: 'numeric', weekday: locale === 'zh' ? 'narrow' : 'short', timeZone: 'Asia/Taipei' }).format(day);
export const timesOf = (from: number, to = from) => `${PERIODS[from].start}–${PERIODS[to].end}`;

export default function EmptyClassroomsScreen({ embedded }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const { menu, sheet } = useOverlays();
  const now = useNow();
  const today = startOfTaipeiDay(now);
  const { hour, minute } = taipei(now);
  const ended = PERIODS.filter(({ end }) => minutesOf(end) <= hour * 60 + minute).length;
  const upcoming = ended < PERIODS.length ? ended : null;
  const isOff = (at: number) => dayOff(at, locale, t) !== null;
  const lastDay = today + (DAYS - 1) * DAY_MS;

  // It opens on the period that is on or comes next, or on the next day with classes.
  const [at, setAt] = useState(() => {
    if (!isOff(today) && upcoming !== null) return { day: today, period: upcoming };
    const next = nextClassDay(today, lastDay, isOff);
    return next === null ? { day: today, period: upcoming ?? 0 } : { day: next, period: 0 };
  });
  const day = Math.max(at.day, today);
  const { period } = at;
  const over = day === today ? ended : 0;
  const current = day === today ? upcoming : null;
  const label = (which: number) => {
    const date = weekdayText(which, locale);
    return which === today ? `${t('calendar_today')} ${date}` : which === today + DAY_MS ? `${t('widget_tomorrow')} ${date}` : date;
  };

  const [picked, setPicked] = PickedBuilding.useValue();
  const off = dayOff(day, locale, t);
  const rooms = useMemo(() => roomsOn(day, locale), [day, locale]);
  const courses = useOwnCourses();
  const classes = useMemo(() => stopsOn(courses, day, locale), [courses, day, locale]);
  const suggestion = suggest(rooms, period, classes);
  const buildings = buildingsOf(rooms, period);
  const shown = buildingShown(buildings, picked, suggestion ? placeOf(suggestion.rooms[0].room.room)?.building : undefined);
  const nameOf = (code: string) => (NAMES[code] ? t(NAMES[code]) : demo.emptyClassroom?.buildings?.[code] ?? code);
  const next = off === null ? null : nextClassDay(day, lastDay, isOff);

  const openRoom = (room: Room) => {
    const place = placeOf(room.room);
    sheet(
      <RoomSheet room={room} place={place ? `${nameOf(place.building)} ${floorLabel(place.level)}` : room.room} day={weekdayText(day, locale)} period={period} ended={over} current={current} />,
      { detents: ['medium', 'large'] }
    );
  };
  const row = (room: Room) => <RoomRow key={room.room} room={room} period={period} ended={over} onOpen={() => openRoom(room)} />;

  return (
    <Page title={t('feature_empty_classroom')} hidesBack={embedded} onRefresh={refreshed}>
      <div className="rooms">
        <div className="rooms-time">
          <Pressable
            press="glass"
            className="rooms-day glass"
            aria-haspopup="menu"
            onClick={(event) => menu(event.currentTarget, [{
              items: Array.from({ length: DAYS }, (_, i) => today + i * DAY_MS).map((which) => ({
                label: label(which), checked: which === day, onSelect: () => setAt((now) => ({ ...now, day: which })),
              })),
            }])}
          >
            <span className="subheadline semibold">{setText(label(day))}</span>
            <Icon name={sf('chevron.down', 'bold')} size={12} />
          </Pressable>
          <span className="rooms-hours subheadline semibold digits">{timesOf(period)}</span>
        </div>
        <div className="rooms-periods">
          {/* The app asks for the current period at the left edge as the page comes, but iOS leaves the row where it is. */}
          <SideScroll at={period} starts="nearest" follows="nearest">
            {PERIODS.map(({ id, start }, index) => (
              <Pressable
                key={id}
                className="chip period"
                aria-pressed={index === period}
                aria-label={t('a11y_empty_classroom_period', id)}
                data-ended={index < over ? '' : undefined}
                data-current={index === current ? '' : undefined}
                onClick={() => setAt({ day, period: index })}
              >
                <span className="headline">{id}</span>
                <span className="caption-2 semibold digits">{start}</span>
              </Pressable>
            ))}
          </SideScroll>
        </div>
        {off !== null ? (
          <StateCard icon={sf('calendar')} title={off}>
            {next === null ? null : (
              <Pressable className="rooms-next-day subheadline semibold" onClick={() => setAt((was) => ({ ...was, day: next }))}>
                <span>{setText(weekdayText(next, locale))}</span><Icon name={sf('chevron.right', 'bold')} size={13} />
              </Pressable>
            )}
          </StateCard>
        ) : (
          <>
            {suggestion ? <Best suggestion={suggestion} period={period} onOpen={openRoom} row={row} /> : null}
            {shown ? (
              <section className="rooms-building">
                <h2 className="title-2 bold lines">{nameOf(shown.code)}</h2>
                <SideScroll at={buildings.indexOf(shown)}>
                  {buildings.map((building) => <BuildingChip key={building.code} building={building} name={nameOf(building.code)} on={building === shown} onPick={() => setPicked(building.code)} />)}
                </SideScroll>
                {shown.free.length ? floorsOf(shown).map(({ level, rooms: free }) => (
                  <div key={level} className="rooms-floor">
                    <h3 className="footnote bold">{floorLabel(level)}</h3>
                    <div className="card">{free.map(row)}</div>
                  </div>
                )) : (
                  <StateCard icon={sf('building.2')} title={t('empty_classroom_no_free_rooms')}>
                    <div className="rooms-ways">
                      {nearby(buildings, shown.code).map((building) => <BuildingChip key={building.code} building={building} name={nameOf(building.code)} onPick={() => setPicked(building.code)} />)}
                      {period + 1 < PERIODS.length ? (
                        <Pressable className="rooms-next" aria-label={t('a11y_empty_classroom_next_period')} onClick={() => setAt({ day, period: period + 1 })}><Icon name={sf('chevron.right', 'bold')} size={17} /></Pressable>
                      ) : null}
                    </div>
                  </StateCard>
                )}
              </section>
            ) : null}
          </>
        )}
      </div>
    </Page>
  );
}

const refreshed = () => new Promise<void>((resolve) => setTimeout(resolve, 600));

function StateCard({ icon, title, children }: { icon: Symbol; title: string; children?: ReactNode }) {
  return (
    <div className="card rooms-state">
      <StackedIcon name={icon} size={34} />
      <span className="headline lines">{title}</span>
      {children}
    </div>
  );
}

function BuildingChip({ building, name, on, onPick }: { building: Building; name: string; on?: boolean; onPick: () => void }) {
  const { t } = useLocale();
  const joined = useJoined();
  const count = building.free.length;
  return (
    <div role="group" aria-label={name}>
      <Pressable className="chip rooms-code" aria-label={joined(building.code, String(count))} aria-description={t('a11y_empty_classroom_free_count', count)} aria-pressed={on ?? false} onClick={onPick}>
        <span className="subheadline bold">{building.code}</span>
        <span className="rooms-count footnote bold digits" data-none={count ? undefined : ''}>{count}</span>
      </Pressable>
    </div>
  );
}

function RoomRow({ room, period, ended, onOpen }: { room: Room; period: number; ended: number; onOpen: () => void }) {
  const { t } = useLocale();
  const joined = useJoined();
  const until = PERIODS[freeUntil(room, period) ?? period].end;
  const runs: [number, number][] = [];
  for (let at = ended; at < PERIODS.length; at += 1) {
    const last = freeUntil(room, at);
    if (last === null) continue;
    runs.push([at, last]);
    at = last;
  }
  const share = (periods: number) => `${(periods / PERIODS.length) * 100}%`;
  return (
    <Pressable press="none" className="room-row" aria-label={joined(room.room, t('a11y_empty_classroom_free_span', PERIODS[period].start, until))} onClick={onOpen}>
      <span className="room-name headline digits">{room.room}</span>
      <span className="room-bar">
        <i className="room-track" />
        {runs.map(([from, to]) => <i key={from} data-now={from <= period && period <= to ? '' : undefined} style={{ left: share(from), width: share(to - from + 1) }} />)}
        <i className="room-needle" style={{ left: share(period) }} />
      </span>
      <span className="room-until footnote semibold digits">{until}</span>
    </Pressable>
  );
}

function Best({ suggestion, period, onOpen, row }: { suggestion: Suggestion; period: number; onOpen: (room: Room) => void; row: (room: Room) => ReactNode }) {
  const { previous, next, rooms: [best, ...others] } = suggestion;
  const { t } = useLocale();
  const joined = useJoined();
  const until = Math.max(period, next ? Math.min(best.freeUntil, next.first - 1) : best.freeUntil);
  const place = placeOf(best.room.room);
  const [into, onward] = [previous && moveBetween(placeOf(previous.room), place), next && moveBetween(place, placeOf(next.room))];
  const spoken = (move: Move | null | undefined) =>
    !move ? undefined : move.kind === 'same' ? t('a11y_empty_classroom_same_room') : move.kind === 'walk' ? t('a11y_empty_classroom_walk_minutes', move.minutes)
      : t(move.floors > 0 ? k('a11y_empty_classroom_floors_up') : k('a11y_empty_classroom_floors_down'), Math.abs(move.floors));
  const way = [previous?.room, spoken(into), spoken(onward), next?.room].filter(Boolean).join(', ');
  const label = joined(best.room.room, t('a11y_empty_classroom_free_span', PERIODS[period].start, PERIODS[until].end), way);
  return (
    <div className="rooms-best">
      <Pressable press="none" className="card best" aria-label={label} onClick={() => onOpen(best.room)}>
        <span className="best-top">
          <span className="large-title bold digits">{best.room.room}</span>
          <span className="best-free headline digits">{timesOf(period, until)}</span>
        </span>
        <span className="route">
          <span className="route-line">
            {previous ? <><i className="route-class" /><Leg move={into} /></> : null}
            <i className="route-room" />
            {next ? <><Leg move={onward} /><i className="route-class" /></> : null}
          </span>
          <span className="route-names footnote digits"><span>{previous?.room}</span><span>{next?.room}</span></span>
        </span>
      </Pressable>
      {others.length ? <div className="card">{others.map(({ room }) => row(room))}</div> : null}
    </div>
  );
}

function Leg({ move }: { move: Move | null | undefined }) {
  const { t } = useLocale();
  const track = <i className={move?.kind === 'walk' ? 'route-track route-walked' : 'route-track'} />;
  return (
    <span className="route-leg">
      {track}
      {move && move.kind !== 'same' ? (
        <>
          <span className="route-move footnote semibold digits">
            <Icon name={move.kind === 'walk' ? sf('figure.walk', 'semibold') : sf('figure.stairs', 'semibold')} size={11} />
            {move.kind === 'walk' ? t('empty_classroom_walk_minutes', move.minutes) : `${move.floors > 0 ? '↑' : '↓'}${Math.abs(move.floors)}`}
          </span>
          {track}
        </>
      ) : null}
    </span>
  );
}
