import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isDayOff, TERMS } from '../../lib/academicCalendar';
import type { ClubOccurrence } from '../../lib/clubs';
import type { DemoCourse } from '../../lib/demo';
import { k, useLocale } from '../../lib/i18n';
import { changedRoom, comingDay, currentTerm, isAssessment, meetingsOn, pastel, pastelOutline, PERIODS, tint, type Meeting, type Term } from '../../lib/schedule';
import { useSettings } from '../../lib/settings';
import { DAY_MS, hhmm, MINUTE_MS, minutesOf, partialRange, startOfTaipeiDay, taipei } from '../../lib/time';
import { text } from '../../lib/demo';
import { DOWN, fit, UP } from '../../lib/fit';
import { ContextMenu } from '../../ui/ContextMenu';
import { Icon, sf } from '../../ui/Icon';
import { drawn, widthsOf } from '../../ui/Lines';
import type { MenuSection } from '../../ui/overlays';
import { Pressable } from '../../ui/Pressable';
import { Shrunk } from '../../ui/Shrunk';
import { CourseName, dashesOf } from '../course/CourseName';
import { sameTerm } from './tables';

const WEEKDAYS = [
  k('weekday_mon_short'), k('weekday_tue_short'), k('weekday_wed_short'), k('weekday_thu_short'), k('weekday_fri_short'),
  k('weekday_sat_short'), k('weekday_sun_short'),
];
const ALWAYS = ['1', '2', '3', '4', '6', '7', '8', '9', '10'];
const CELL = 52;
const PITCH = 55;
/** The app shows only a room that is a code, such as TR-513 or 國際101. */
const ROOM_CODE = /^([A-Za-z0-9]{2}-[A-Za-z0-9]{3}(-[A-Za-z0-9])?|[A-Za-z0-9]{2} [A-Za-z0-9] [A-Za-z0-9]{3}|\p{Script=Han}{1,3}[A-Za-z]?\d{2,4}(-\d)?)$/u;
/** The size of a block's name, in points. */
const NAME = 12.32;
const LEAST = 0.7;
/** What a room or a new time takes from the height of a name, at the usual size without the 2 points between them. */
const HINT = 0.85 * NAME;
/** Between a name and its block. */
const PADDING = 2;
const FADE_OUT_MS = 100;
const NONE: DemoCourse[] = [];

const minutes = (ms: number) => (ms - startOfTaipeiDay(ms)) / MINUTE_MS;

type Row = (typeof PERIODS)[number];
/** Where a minute of the day is under the first row's top: the breaks between periods take up the gaps between rows. */
function offsetOf(minute: number, rows: Row[]): number {
  for (const [index, row] of rows.entries()) {
    const [start, end] = [minutesOf(row.start), minutesOf(row.end)];
    if (minute < start) {
      if (index === 0) return 0;
      const before = minutesOf(rows[index - 1].end);
      return index * PITCH - (PITCH - CELL) * (1 - (minute - before) / (start - before));
    }
    if (minute <= end) return index * PITCH + (CELL * (minute - start)) / (end - start);
  }
  return rows.length * PITCH - (PITCH - CELL);
}

/** The week of the term `day` is in, from the Monday of its first day's week. */
function weekOf(term: Term, day: number): number | null {
  const span = TERMS.find((one) => one.code === `${term.year}${term.semester}`);
  if (!span || day < span.start || day >= span.end + DAY_MS) return null;
  const monday = span.start - (taipei(span.start).weekday - 1) * DAY_MS;
  return Math.floor((day - monday) / (7 * DAY_MS)) + 1;
}

/** `book.fill` struck through, as the app draws the symbol that SF Symbols lacks. */
function IgnoredMark() {
  return <span className="tt-struck"><Icon name={sf('book.fill')} size={8} /></span>;
}

interface TimetableProps {
  courses: DemoCourse[];
  /** Courses the student has left, in the periods nothing else takes. */
  withdrawn?: DemoCourse[];
  clubs: ClubOccurrence[];
  term: Term;
  now: number;
  /** Courses with something still to hand in, and those whose assignments are ignored. */
  due: ReadonlySet<string>;
  ignored: ReadonlySet<string>;
  /** On the student's own table, the holidays they still have class on. */
  attended?: ReadonlySet<number>;
  onCourse: (course: DemoCourse, meeting: Meeting) => void;
  onClub: (club: ClubOccurrence) => void;
  /** The rows of a held course's or club's menu; without them nothing answers a hold. */
  courseMenu?: (course: DemoCourse) => MenuSection[];
  clubMenu?: (club: ClubOccurrence) => MenuSection[];
}

/** The app's TimetableGridView, whose visual style "TAT" draws a tile for each period on banded rows. The demo account has no two classes at once, so there is no cell for a conflict. */
export function Timetable({ courses, withdrawn = NONE, clubs, term, now, due, ignored, attended, onCourse, onClub, courseMenu, clubMenu }: TimetableProps) {
  const { t, locale } = useLocale();
  const { settings } = useSettings();
  const size = settings.courseNameSize;
  const tiles = settings.visualPreset === 'tat';
  const side = tiles ? 20 : 36;
  const today = taipei(now).weekday;
  const isCurrent = sameTerm(term, currentTerm(now));

  const { days, rows, meetings } = useMemo(() => {
    const week = (from: DemoCourse[]) => [1, 2, 3, 4, 5, 6, 7].flatMap((weekday) => meetingsOn(from, comingDay(weekday, now), locale));
    const own = week(courses);
    const met = (weekday: number, id: string) => {
      const period = PERIODS.find((one) => one.id === id)!;
      return clubs.some((club) => taipei(club.start).weekday === weekday && minutes(club.start) < minutesOf(period.end) && minutesOf(period.start) < minutes(club.end));
    };
    const free = withdrawn.map((course) => ({
      ...course,
      schedule: Object.fromEntries(Object.entries(course.schedule ?? {}).map(([day, periods]) => [
        day, periods.filter((id) => !met(+day, id) && !own.some((meeting) => meeting.weekday === +day && meeting.periods.includes(id))),
      ])),
    }));
    const meetings = [...own, ...week(free)];
    const busy = new Set([...own, ...week(withdrawn), ...clubs].map((item) => taipei(item.start).weekday));
    const used = new Set([...ALWAYS, ...(settings.showAllPeriods ? PERIODS.map(({ id }) => id) : []), ...[...own, ...week(withdrawn)].flatMap((meeting) => meeting.periods)]);
    for (const club of clubs) {
      for (const period of PERIODS) if (minutes(club.start) < minutesOf(period.end) && minutesOf(period.start) < minutes(club.end)) used.add(period.id);
    }
    return { days: [1, 2, 3, 4, 5, 6, 7].filter((day) => day < 6 || busy.has(day)), rows: PERIODS.filter(({ id }) => used.has(id)), meetings };
  }, [courses, withdrawn, clubs, now, locale, settings.showAllPeriods]);

  const holidays = new Set(days.filter((day) => isDayOff(comingDay(day, now), attended)));
  const week = weekOf(term, startOfTaipeiDay(now));
  const minute = minutes(now);
  const line = settings.marksNow && isCurrent && minute >= minutesOf(rows[0].start) && minute <= minutesOf(rows.at(-1)!.end) ? offsetOf(minute, rows) : null;

  /** The line of the time over a block, for the copy that lifts when the block is held: iOS takes the line with it. */
  const lineOver = (weekday: number, top: number, height: number) =>
    line === null || line < top || line > top + height ? null : <i className="tt-now tt-now-held" style={{ top: line - top - 0.75, left: days.indexOf(weekday) === 0 ? 0 : -10 }} />;

  // A stack shares out what is left one column after the other, and iOS rounds the names' widths by the last digit of that.
  let left = 394 - side - 3 * days.length;
  const columns = days.map((_, index) => {
    const width = left / (days.length - index);
    left -= width;
    return { width, middle: 7 + side + (width + 3) * index + width / 2 };
  });
  const columnOf = (weekday: number) => columns[days.indexOf(weekday)];

  const cells = meetings.map((meeting) => {
    const { course, weekday, periods, cancelled } = meeting;
    const left = course.withdrawn ?? false;
    // The app shows the course's one room only when it has no list of rooms by period.
    const place = Object.keys(course.classroomMap ?? {}).length ? course.classroomMap![`${weekday}-${periods[0]}`] ?? '' : meeting.room;
    const code = ROOM_CODE.test(place) ? place : null;
    const moved = settings.showClassroom && !cancelled ? changedRoom(meeting.changes, t) : null;
    const state = left ? t('score_grade_withdrew') : cancelled ? t('course_card_cancelled') : null;
    const room = state ?? (settings.showClassroom ? moved ?? code : null);
    const newTime = cancelled ? '' : partialRange(meeting.startsAnew ? hhmm(meeting.start) : '', meeting.endsAnew ? hhmm(meeting.end) : '');
    const assessment = isAssessment(meeting.changes);
    const notes = meeting.changes.filter((change) => change.kind === 'note').map((change) => text(change.note, locale)).filter(Boolean);
    const mark = left ? null : due.has(course.courseNo) ? 'due' : ignored.has(course.courseNo) ? 'ignored' : null;
    const outlined = settings.outlineRequiredCourses && course.requireOption?.toUpperCase() === 'R';
    const spoken = [
      meeting.title, assessment && t('course_change_assessment'), left && state, moved ?? (left || !settings.showClassroom ? null : code),
      cancelled ? state : newTime && t('a11y_time_range', hhmm(meeting.start), hhmm(meeting.end)), ...notes,
      mark && t(mark === 'due' ? k('a11y_class_table_cell_assignment_indicator') : k('a11y_class_table_cell_assignments_ignored')),
    ].filter(Boolean).join(', ');
    const first = rows.findIndex(({ id }) => id === periods[0]);
    const button = (
      <Pressable
        press="none"
        className={tiles ? 'tt-course tt-pastel' : 'tt-course'}
        data-state={left ? 'withdrawn' : cancelled ? 'cancelled' : undefined}
        style={{ ['--size' as string]: size, ['--row' as string]: first, ['--outline' as string]: outlined ? (tiles ? pastelOutline(meeting.color) : meeting.color) : undefined, background: tiles ? undefined : `linear-gradient(${tint(meeting.color, cancelled ? 0.12 : 0.3)} 0 0), var(--bg)` }}
        aria-label={t('a11y_timetable_cell', t(WEEKDAYS[weekday - 1]), periods[0], spoken)}
        onClick={() => onCourse(course, meeting)}
      >
        {tiles ? periods.map((period, index) => (
          <span key={period} className={outlined ? 'tt-tile tt-outline' : 'tt-tile'} style={{ top: index * PITCH, background: pastel(meeting.color, cancelled ? 0.4 : 1) }}>
            <BlockName name={meeting.title} assessment={assessment} bottom={(room !== null || mark !== null) && index === periods.length - 1} top={newTime !== '' && index === 0} lines={3} size={size} {...columnOf(weekday)} height={CELL} />
          </span>
        )) : <BlockName name={meeting.title} assessment={assessment} bottom={room !== null} top={newTime !== ''} lines={periods.length > 1 ? 3 : 2} size={size} {...columnOf(weekday)} height={periods.length * PITCH - (PITCH - CELL)} />}
        {room ? (
          <span className={state ? 'tt-room tt-state semibold' : moved ? 'tt-room tt-moved semibold' : 'tt-room'} data-marked={mark ? '' : undefined}>
            {moved ? <Icon name={sf('arrow.left.arrow.right', 'bold')} size={8.38 * size} /> : null}
            <Shrunk plain least={0.6} fits={`${size} ${columnOf(weekday).width}`}>{room}</Shrunk>
          </span>
        ) : null}
        {newTime ? <span className="tt-room tt-moved tt-time semibold"><Icon name={sf('clock.fill', 'bold')} size={8.38 * size} /><Shrunk plain least={0.6} fits={`${size} ${columnOf(weekday).width}`} className="digits">{newTime}</Shrunk></span> : null}
        {notes.length ? <span className="tt-note"><Icon name={sf('bubble.left.fill')} size={10} /></span> : null}
        {mark ? <span className="tt-mark">{mark === 'due' ? <Icon name={sf('book.fill')} size={8} /> : <IgnoredMark />}</span> : null}
        {outlined && !tiles ? <i className="tt-outline" /> : null}
        {lineOver(weekday, first * PITCH, periods.length * PITCH - (PITCH - CELL))}
      </Pressable>
    );
    return {
      key: `${course.courseNo} ${weekday}-${periods[0]} ${periods.length} ${meeting.title} ${room} ${newTime}`,
      weekday, period: periods[0], span: periods.length,
      node: courseMenu ? <ContextMenu className="tt-hold" sections={() => courseMenu(course)}>{button}</ContextMenu> : button,
      first,
    };
  });
  const leaving = useLeaving(cells);

  const place = (weekday: number, first: number, span: number) => ({ gridColumn: days.indexOf(weekday) + 2, gridRow: `${first + 2} / span ${span}` });
  return (
    <div className={tiles ? 'tt tt-tiles' : 'tt'} style={{ ['--side' as string]: `${side}px`, gridTemplateColumns: `${side}px repeat(${days.length}, minmax(0, 1fr))` }}>
      {tiles ? rows.map(({ id }, index) => <i key={id} className="tt-band" style={{ gridArea: `${index + 2} / 1 / auto / -1` }} />) : null}
      <span className="tt-day caption semibold secondary" style={{ gridArea: '1 / 1' }} aria-label={week === null ? undefined : t('a11y_class_table_week', week)}>{week === null ? null : <Shrunk least={0.35} fits={side}>{`W${week}`}</Shrunk>}</span>
      {days.map((day, index) => (
        <span key={day} className={`tt-day caption semibold ${holidays.has(day) ? 'secondary tt-holiday' : isCurrent && day === today ? 'tt-today' : 'secondary'}`} style={{ gridArea: `1 / ${index + 2}` }}>{t(WEEKDAYS[day - 1])}</span>
      ))}
      {rows.map((row, index) => (
        <div key={row.id} className="tt-period" data-period={row.id} style={{ gridArea: `${index + 2} / 1` }}>
          {tiles ? null : <span className="secondary">{row.start}</span>}
          <b className="caption">{row.id}</b>
          {tiles ? null : <span className="secondary">{row.end}</span>}
        </div>
      ))}
      {rows.flatMap((row, index) => days.map((day) => {
        const covered = cells.some((cell) => cell.weekday === day && cell.first <= index && index < cell.first + cell.span);
        return covered ? null : <i key={`${day}-${row.id}`} className={holidays.has(day) ? 'tt-empty tt-empty-holiday' : 'tt-empty'} style={place(day, index, 1)} />;
      }))}
      {leaving.map((cell) => {
        const first = rows.findIndex(({ id }) => id === cell.period);
        return first < 0 || !days.includes(cell.weekday) ? null : <div key={`out ${cell.key}`} className="tt-cell tt-out" inert style={place(cell.weekday, first, cell.span)}>{cell.node}</div>;
      })}
      {cells.map((cell) => (
        <div key={cell.key} className={holidays.has(cell.weekday) ? 'tt-cell tt-cell-holiday' : 'tt-cell'} style={place(cell.weekday, cell.first, cell.span)}>{cell.node}</div>
      ))}
      {clubs.map((club) => {
        const column = columnOf(taipei(club.start).weekday);
        const top = offsetOf(minutes(club.start), rows);
        const height = offsetOf(minutes(club.end), rows) - top;
        const block = (
          <Pressable
            press="none"
            className={tiles ? 'tt-club tt-pastel' : 'tt-club'}
            data-ignored={club.ignored ? '' : undefined}
            style={{ ['--size' as string]: size, ['--club' as string]: club.color, background: `linear-gradient(${tiles ? pastel(club.color, club.ignored ? 0.4 : 1) : tint(club.color, club.ignored ? 0.12 : 0.3)} 0 0), var(--bg)` }}
            aria-label={[club.clubName, club.ignored && t('a11y_class_table_club_ignored'), club.name, t('a11y_time_range', hhmm(club.start), hhmm(club.end)), club.location].filter(Boolean).join(', ')}
            onClick={() => onClub(club)}
          >
            <BlockName name={club.clubName} bottom lines={3} size={size} middle={column.middle + 1.5} from={top} width={column.width - 3} height={height} />
            <span className="tt-room"><Shrunk plain least={0.6} fits={`${size} ${column.width}`}>{club.location}</Shrunk></span>
            {lineOver(taipei(club.start).weekday, top, height)}
          </Pressable>
        );
        const style = { gridColumn: days.indexOf(taipei(club.start).weekday) + 2, marginTop: top, height };
        return clubMenu
          ? <ContextMenu key={club.id} className="tt-club-place" style={style} sections={() => clubMenu(club)}>{block}</ContextMenu>
          : <div key={club.id} className="tt-club-place" style={style}>{block}</div>;
      })}
      {line === null ? null : <i className="tt-now" style={{ top: 33 + line - 0.75 }} />}
    </div>
  );
}

interface BlockNameProps {
  name: string;
  assessment?: boolean;
  /** Whether a room stands under it, and a new time over it. */
  bottom: boolean;
  top?: boolean;
  lines: number;
  size: number;
  /** Where the middle of its block is on the page, from the left, and where the block begins in the table. */
  middle: number;
  from?: number;
  /** Of its block. */
  width: number;
  height: number;
}

const PIXEL = 1 / 3;
const toPixel = (points: number) => Math.round(points / PIXEL + 1e-6) * PIXEL;
/** Without rounding first: iOS too gives 55.333333333333336 points 167 pixels. */
const toWholePixel = (points: number) => Math.ceil(points / PIXEL) * PIXEL;
const toPixelBefore = (points: number) => Math.floor(points / PIXEL) * PIXEL;

/** A block's name, which shrinks to 0.7 of its size before it is cut. */
function BlockName({ name, assessment = false, bottom, top = false, lines: most, size, middle, from = 0, width, height }: BlockNameProps) {
  const { locale } = useLocale();
  const { settings } = useSettings();
  const isMedium = settings.visualPreset === 'tat';
  const over = PADDING + (top ? HINT * size + 2 : 0);
  const room = height - over - PADDING - (bottom ? HINT * size + 2 : 0);
  const set = useMemo(() => {
    const weight = getComputedStyle(document.documentElement).getPropertyValue(isMedium ? '--medium' : '--semibold');
    const measure = widthsOf(weight, getComputedStyle(document.body).fontFamily);
    return fit(name, { room: width - 2 * PADDING, height: room, lines: most, least: LEAST, size: NAME * size, weight: isMedium ? 500 : 600, styled: false, plain: true, measure });
  }, [name, width, room, most, size, isMedium, locale]);
  // iOS begins the frame of a text and its first line's foot at a whole pixel, and puts the feet of the others down to the next. The dashes it draws between two.
  const pitch = (UP + DOWN) * set.size;
  const wide = toWholePixel(set.width);
  const tall = toWholePixel((set.starts.length + 1) * pitch);
  const origin = from + over + (room - tall) / 2;
  const foot = toPixel(origin) - from + toPixel(UP * set.size);
  const step = (round: typeof toPixel, i: number) => `${i ? round(i * pitch) - round((i - 1) * pitch) : foot}px`;
  const spread = Math.round((toPixel(origin + 0.8) - toPixel(origin)) / PIXEL);
  const lines = drawn(name, set.starts, set.end, set.look).map((line, i) => {
    const text = name.slice(set.starts[i - 1] ?? 0, set.starts[i] ?? set.end).trimEnd();
    const style = assessment && { ...dashesOf(text, set.size, isMedium ? 500 : 600, spread), '--dashes': step(toPixelBefore, i), '--past': i * pitch / PIXEL % 1 };
    return <span key={i} className="tt-line" style={{ ['--foot' as string]: step(toWholePixel, i), ...style }}>{line}</span>;
  });
  const style = {
    fontSize: set.size,
    // A browser's boxes end on 64ths, and the one before.
    left: toPixel(middle - wide / 2) - middle + width / 2 + 1 / 64,
    width: wide,
  };
  return <span className={`tt-name ${isMedium ? 'medium' : 'semibold'}`} style={style}><CourseName name={name} assessment={assessment} lines={lines} /></span>;
}

/** The cells that were there before the last change, for as long as they fade. */
function useLeaving<Cell extends { key: string; node: ReactNode }>(cells: Cell[]): Cell[] {
  const before = useRef(cells);
  const [leaving, setLeaving] = useState<Cell[]>([]);
  const keys = cells.map(({ key }) => key).join('\n');
  useEffect(() => {
    const gone = before.current.filter(({ key }) => !keys.split('\n').includes(key));
    before.current = cells;
    setLeaving((all) => (gone.length || all.length ? gone : all));
    if (!gone.length) return;
    const timer = setTimeout(() => setLeaving([]), FADE_OUT_MS);
    return () => clearTimeout(timer);
  }, [keys]);
  return leaving;
}
