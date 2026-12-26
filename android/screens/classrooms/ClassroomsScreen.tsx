import './classrooms.css';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useLocale } from '../../lib/i18n';
import { isInstant } from '../../lib/motion';
import { ORDER, PERIODS } from '../../lib/periods';
import { usePrefs } from '../../lib/prefs';
import { dayOf, midnightOf, MINUTE_MS, minutesOf, useNow, weekdayOf } from '../../lib/time';
import { icon, Icon } from '../../ui/Icon';
import { Menu } from '../../ui/Menu';
import { TabPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { useTables } from '../classtable/state';
import { RoomDay } from './RoomDay';
import { buildingShown, buildingsOf, floorLabel, floorsOf, freeUntil, moveBetween, nearby, placeOf, suggest, type Building, type Move, type Room, type Suggestion } from './rooms';
import { dateText, startOf, timesOf, useJoined, useNames } from './texts';
import { roomsOn, stopsOn } from './usage';

/** So many days can be looked at, today first (EmptyClassroomSchedule). */
const DAYS = 14;
const LAST = ORDER.length - 1;
const isTaught = (day: number) => weekdayOf(day) <= 5;

/** The next day with classes, among those that can be picked. */
function nextDay(after: number, last: number): number | undefined {
  for (let day = after + 1; day <= last; day += 1) if (isTaught(day)) return day;
}

/** Empty classrooms (EmptyClassroomScreen.kt): the one that suits the gap between two classes best, and all of a building. */
export function ClassroomsScreen() {
  const { t, locale } = useLocale();
  const { own } = useTables();
  const { prefs, set } = usePrefs();
  const now = useNow(MINUTE_MS);
  const today = dayOf(now);
  const minute = Math.floor((now - midnightOf(today)) / MINUTE_MS);
  const over = ORDER.filter((id) => minutesOf(PERIODS[id][1]) <= minute).length;
  // It opens on the period that is on or comes next, or on the next day with classes.
  const [at, setAt] = useState(() => (isTaught(today) && over <= LAST ? { day: today, period: over } : { day: nextDay(today, today + DAYS - 1)!, period: 0 }));
  const day = Math.max(at.day, today);
  const { period } = at;
  const isToday = day === today;
  const ended = isToday ? over : 0;
  const [hasDays, setHasDays] = useState(false);
  const chip = useRef<HTMLSpanElement>(null);
  const [opened, setOpened] = useState<Room>();
  const [isOpen, setOpen] = useState(false);
  const rooms = useMemo(() => roomsOn(day, locale), [day, locale]);
  const suggestion = suggest(rooms, period, useMemo(() => stopsOn(own, day, today), [own, day, today]));
  const buildings = buildingsOf(rooms, period);
  const shown = buildingShown(buildings, prefs.building, placeOf(suggestion?.rooms[0].room.room ?? '')?.building);
  const names = useNames();
  const next = nextDay(day, today + DAYS - 1);
  const label = (day: number) => (day === today ? `${t('calendar_today')} ` : day === today + 1 ? `${t('widget_tomorrow')} ` : '') + dateText(day, locale);
  const select = (day: number) => setAt({ day, period });
  const open = (room: Room) => {
    setOpened(room);
    setOpen(true);
  };
  const place = opened && placeOf(opened.room);
  return (
    <TabPage title={t('feature_empty_classroom')} className="classrooms">
      <div className="classrooms-time">
        <Pressable className="date-chip" aria-expanded={hasDays} onClick={() => setHasDays(true)}><span ref={chip}><Text of="label-large">{label(day)}</Text><Icon name={icon('ArrowDropDown')} size={18} /></span></Pressable>
        <Menu
          isOpen={hasDays} from={chip} onClose={() => setHasDays(false)}
          sections={[Array.from({ length: DAYS }, (_, i) => ({ label: label(today + i), isChosen: today + i === day, onSelect: () => select(today + i) }))]}
        />
        <Text of="label-large" className="faint">{timesOf(period)}</Text>
      </div>
      <Periods period={period} ended={ended} current={isToday && over <= LAST ? over : undefined} onSelect={(period) => setAt({ day, period })} />
      {!rooms.length ? (
        <div className="box state-card">
          <Icon name={icon('EventBusy')} size={40} />
          <Text of="title-medium">{t('empty_classroom_no_data')}</Text>
          {next === undefined ? null : <Pressable className="fill-button" onClick={() => select(next)}><span><Text of="label-large">{dateText(next, locale)}</Text><Icon name={icon('automirrored/filled/KeyboardArrowRight')} size={18} /></span></Pressable>}
        </div>
      ) : <>
        {suggestion ? <Suggested suggestion={suggestion} period={period} ended={ended} onRoom={open} /> : null}
        {shown ? (
          <section className="building">
            <Text of="title-large" className="building-name">{names(shown.code)}</Text>
            <Buildings buildings={buildings} shown={shown.code} onPick={(building) => set({ building })} />
            {shown.free.length ? floorsOf(shown).map(({ level, rooms }) => (
              <div key={level} className="floor">
                <Text of="label-medium" className="faint">{floorLabel(level)}</Text>
                <div className="box">{rooms.map((room) => <Row key={room.room} room={room} period={period} ended={ended} onOpen={open} />)}</div>
              </div>
            )) : (
              <div className="box state-card">
                <Icon name={icon('Business')} size={40} />
                <Text of="title-medium">{t('empty_classroom_no_free_rooms')}</Text>
                <div className="no-room">
                  {nearby(buildings, shown.code).map((one) => <Chip key={one.code} building={one} onPick={(building) => set({ building })} />)}
                  {period < LAST ? <Pressable className="round-button" aria-label={t('a11y_empty_classroom_next_period')} onClick={() => setAt({ day, period: period + 1 })}><span><Icon name={icon('automirrored/filled/KeyboardArrowRight')} /></span></Pressable> : null}
                </div>
              </div>
            )}
          </section>
        ) : null}
      </>}
      <Sheet isOpen={isOpen} hasHalf onClose={() => setOpen(false)}>
        {opened ? <RoomDay room={opened} place={place ? `${names(place.building)} ${floorLabel(place.level)}` : opened.room} day={dateText(day, locale)} period={period} ended={ended} current={isToday && over <= LAST ? over : undefined} onClose={() => setOpen(false)} /> : null}
      </Sheet>
    </TabPage>
  );
}

/** Goes to the one before the item at `index`, which then has it whole. */
function goTo(room: HTMLElement, index: number, isAtOnce = false) {
  const before = room.children[Math.max(0, index - 1)] as HTMLElement | undefined;
  if (before) room.scrollTo({ left: before.offsetLeft - 16, behavior: isAtOnce || isInstant() ? 'instant' : 'smooth' });
}

function Periods({ period, ended, current, onSelect }: { period: number; ended: number; current?: number; onSelect: (period: number) => void }) {
  const { t } = useLocale();
  const join = useJoined();
  const room = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => goTo(room.current!, current ?? period, true), []);
  useEffect(() => {
    const { offsetLeft: left, offsetWidth: width } = room.current!.children[period] as HTMLElement;
    const { scrollLeft, clientWidth } = room.current!;
    if (left < scrollLeft || left + width > scrollLeft + clientWidth) goTo(room.current!, period);
  }, [period]);
  return (
    <div ref={room} className="periods" role="radiogroup">
      {ORDER.map((id, i) => (
        <Pressable
          key={id} className={`period-chip ${i < ended ? 'over' : ''} ${i === current ? 'now' : ''}`} role="radio" aria-checked={i === period} onClick={() => onSelect(i)}
          aria-label={join(t('a11y_empty_classroom_period', id), timesOf(i), i === current ? t('home_time_slider_now') : '')}
        >
          <Text of="title-medium-bold">{id}</Text><Text of="label-small">{startOf(i)}</Text>
        </Pressable>
      ))}
    </div>
  );
}

function Suggested({ suggestion: { previous, next, rooms: [best, ...others] }, period, ended, onRoom }: { suggestion: Suggestion; period: number; ended: number; onRoom: (room: Room) => void }) {
  const place = placeOf(best.room.room);
  const until = Math.max(period, next ? Math.min(best.freeUntil, next.first - 1) : best.freeUntil);
  const into = previous && moveBetween(placeOf(previous.room), place);
  const onward = next && moveBetween(place, placeOf(next.room));
  const move = useMove();
  const join = useJoined();
  const { t } = useLocale();
  return (
    <div className="suggested">
      <Pressable className="box best" onClick={() => onRoom(best.room)} aria-label={[best.room.room, t('a11y_empty_classroom_free_span', startOf(period), PERIODS[ORDER[until]][1]), join(previous?.room ?? '', move(into, true), move(onward, true), next?.room ?? '')].filter(Boolean).join(', ')}>
        <span className="best-title"><Text of="headline-large">{best.room.room}</Text><Text of="title-medium" className="free-words">{timesOf(period, until)}</Text></span>
        <span className="route">
          {previous ? <><i className="route-class" /><Leg move={into} /></> : null}
          <i className="route-room" />
          {next ? <><Leg move={onward} /><i className="route-class" /></> : null}
        </span>
        <span className="route-names"><Text of="body-small">{previous?.room ?? ''}</Text><Text of="body-small">{next?.room ?? ''}</Text></span>
      </Pressable>
      {others.length ? <div className="box">{others.map(({ room }) => <Row key={room.room} room={room} period={period} ended={ended} onOpen={onRoom} />)}</div> : null}
    </div>
  );
}

/** What a way between two rooms is called, as it is written or as it is read. */
function useMove(): (move: Move | null | undefined, isRead?: boolean) => string {
  const { t } = useLocale();
  return (move, isRead) => {
    if (!move) return '';
    if (move.kind === 'same') return isRead ? t('a11y_empty_classroom_same_room') : '';
    if (move.kind === 'walk') return isRead ? t('a11y_empty_classroom_walk_minutes', move.minutes) : t('empty_classroom_walk_minutes', move.minutes);
    const floors = Math.abs(move.floors);
    if (!isRead) return `${move.floors > 0 ? '↑' : '↓'}${floors}`;
    return move.floors > 0 ? t('a11y_empty_classroom_floors_up', floors) : t('a11y_empty_classroom_floors_down', floors);
  };
}

function Leg({ move }: { move: Move | null | undefined }) {
  const words = useMove()(move);
  const track = (
    <svg className={`route-track ${move?.kind === 'walk' ? 'walked' : ''}`} height="4" aria-hidden="true"><line x1="0" y1="2" x2="100%" y2="2" /></svg>
  );
  return <span className="route-leg">{track}{words ? <><Icon name={move!.kind === 'walk' ? icon('automirrored/filled/DirectionsWalk') : icon('Stairs')} size={16} /><Text of="label-medium">{words}</Text>{track}</> : null}</span>;
}

function Row({ room, period, ended, onOpen }: { room: Room; period: number; ended: number; onOpen: (room: Room) => void }) {
  const { t } = useLocale();
  const join = useJoined();
  const until = freeUntil(room, period);
  const end = until === null ? '' : PERIODS[ORDER[until]][1];
  return (
    <Pressable className="room" onClick={() => onOpen(room)} aria-label={join(room.room, end && t('a11y_empty_classroom_free_span', startOf(period), end))}>
      <Text of="title-small-bold">{room.room}</Text>
      <Bar room={room} period={period} ended={ended} />
      <Text of="label-medium" className="free-words">{end}</Text>
    </Pressable>
  );
}

/** A room's day: what is left of its free periods, and a needle at the one that is looked at (AvailabilityBar). */
function Bar({ room, period, ended }: { room: Room; period: number; ended: number }) {
  const runs: [first: number, last: number][] = [];
  for (let i = ended; i <= LAST; i += 1) {
    const last = freeUntil(room, i);
    if (last === null) continue;
    runs.push([i, last]);
    i = last;
  }
  const share = (periods: number) => `${(periods / ORDER.length) * 100}%`;
  return (
    <span className="bar" aria-hidden="true">
      {runs.map(([first, last]) => <i key={first} className={first <= period && period <= last ? 'on' : ''} style={{ left: share(first), width: share(last - first + 1) }} />)}
      <b style={{ left: share(period) }} />
    </span>
  );
}

function Buildings({ buildings, shown, onPick }: { buildings: Building[]; shown: string; onPick: (code: string) => void }) {
  const room = useRef<HTMLDivElement>(null) as RefObject<HTMLDivElement>;
  useEffect(() => goTo(room.current, buildings.findIndex(({ code }) => code === shown)), [shown, buildings.length]);
  return <div ref={room} className="buildings" role="radiogroup">{buildings.map((one) => <Chip key={one.code} building={one} isShown={one.code === shown} onPick={onPick} />)}</div>;
}

function Chip({ building: { code, free }, isShown = false, onPick }: { building: Building; isShown?: boolean; onPick: (code: string) => void }) {
  const { t } = useLocale();
  const names = useNames();
  const join = useJoined();
  return (
    <Pressable className="building-chip" role="radio" aria-checked={isShown} aria-label={[join(names(code), t('a11y_empty_classroom_free_count', free.length)), code, free.length].join(', ')} onClick={() => onPick(code)}>
      <span><Text of="label-large-bold">{code}</Text><i className={free.length ? 'some' : ''}><Text of="label-medium-bold">{String(free.length)}</Text></i></span>
    </Pressable>
  );
}
