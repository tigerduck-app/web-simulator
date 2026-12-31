import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isDayOff, TERMS } from '../../lib/academicCalendar';
import type { ClubOccurrence } from '../../lib/clubs';
import type { DemoCourse } from '../../lib/demo';
import { k, useLocale } from '../../lib/i18n';
import { changedRoom, comingDay, currentTerm, isAssessment, meetingsOn, pastel, pastelOutline, PERIODS, tint, type Meeting, type Term } from '../../lib/schedule';
import { useSettings } from '../../lib/settings';
import { words } from '../../lib/words';
import { DAY_MS, hhmm, MINUTE_MS, minutesOf, partialRange, startOfTaipeiDay, taipei } from '../../lib/time';
import { text } from '../../lib/demo';
import { ContextMenu } from '../../ui/ContextMenu';
import { Icon, sf } from '../../ui/Icon';
import type { MenuSection } from '../../ui/overlays';
import { Pressable } from '../../ui/Pressable';
import { Shrunk } from '../../ui/Shrunk';
import { CourseName } from '../course/CourseName';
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
/** The highest line iOS gives a name, as a share of its size; the lines of a club stand a little further apart. */
const LINE = 1.204;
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
  const line = isCurrent && minute >= minutesOf(rows[0].start) && minute <= minutesOf(rows.at(-1)!.end) ? offsetOf(minute, rows) : null;

  /** The line of the time over a block, for the copy that lifts when the block is held: iOS takes the line with it. */
  const lineOver = (weekday: number, top: number, height: number) =>
    line === null || line < top || line > top + height ? null : <i className="tt-now tt-now-held" style={{ top: line - top - 0.75, left: days.indexOf(weekday) === 0 ? 0 : -10 }} />;

  const wide = (394 - side) / days.length - 3;
  const middleOf = (weekday: number) => 7 + side + (wide + 3) * days.indexOf(weekday) + wide / 2;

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
            <BlockName name={meeting.title} assessment={assessment} over={(room !== null || mark !== null) && index === periods.length - 1} under={newTime !== '' && index === 0} lines={3} size={size} middle={middleOf(weekday)} />
          </span>
        )) : <BlockName name={meeting.title} assessment={assessment} over={room !== null} under={newTime !== ''} lines={periods.length > 1 ? 3 : 2} size={size} middle={middleOf(weekday)} />}
        {room ? (
          <span className={state ? 'tt-room tt-state' : moved ? 'tt-room tt-moved' : 'tt-room'} data-marked={mark ? '' : undefined}>
            {moved ? <Icon name={sf('arrow.left.arrow.right', 'bold')} size={8.38 * size} /> : null}
            <Shrunk least={0.6} fits={`${size} ${wide}`}>{room}</Shrunk>
          </span>
        ) : null}
        {newTime ? <span className="tt-room tt-moved tt-time"><Icon name={sf('clock.fill', 'bold')} size={8.38 * size} /><Shrunk least={0.6} fits={`${size} ${wide}`} className="digits">{newTime}</Shrunk></span> : null}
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
      <span className="tt-day secondary" data-shrunk={tiles && week !== null && week > 9 ? '' : undefined} style={{ gridArea: '1 / 1' }} aria-label={week === null ? undefined : t('a11y_class_table_week', week)}>{week === null ? null : `W${week}`}</span>
      {days.map((day, index) => (
        <span key={day} className={holidays.has(day) ? 'tt-day secondary tt-holiday' : isCurrent && day === today ? 'tt-day tt-today' : 'tt-day secondary'} style={{ gridArea: `1 / ${index + 2}` }}>{t(WEEKDAYS[day - 1])}</span>
      ))}
      {rows.map((row, index) => (
        <div key={row.id} className="tt-period" data-period={row.id} style={{ gridArea: `${index + 2} / 1` }}>
          {tiles ? null : <span className="secondary">{row.start}</span>}
          <b>{row.id}</b>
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
            <BlockName name={club.clubName} over lines={3} size={size} middle={middleOf(taipei(club.start).weekday) + 1.5} />
            <span className="tt-room"><Shrunk least={0.6} fits={`${size} ${wide}`}>{club.location}</Shrunk></span>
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

/** A block's name, which shrinks to 0.7 of its size before a word is broken or the name is cut. */
function BlockName({ name, ...rest }: BlockNameProps) {
  // iOS leaves no Chinese character alone on the last line that ends a longer word.
  const kept = [...(words(name, 1).at(-1) ?? '')].length > 1 ? name.replace(/(?<=\p{Script=Han})(?=\p{Script=Han}$)/u, '\u2060') : name;
  return <FittedName key={`${kept} ${rest.size} ${rest.lines} ${rest.over} ${rest.under} ${rest.middle}`} name={kept} {...rest} />;
}

interface BlockNameProps {
  name: string;
  assessment?: boolean;
  /** Whether a room stands under it, and a new time over it. */
  over: boolean;
  under?: boolean;
  lines: number;
  size: number;
  /** Where it is centered on the page, from the left. */
  middle: number;
}

function FittedName({ name, assessment = false, over, under, lines, size, middle }: BlockNameProps) {
  const { locale } = useLocale();
  const block = useRef<HTMLSpanElement>(null);
  /** Where the last line of a name that is cut begins and ends: iOS cuts it between two letters and centers it with its dots. */
  const [[last, end], setCut] = useState([name.length, name.length]);
  useLayoutEffect(() => {
    const node = block.current!;
    const whole = NAME * size;
    // A shrunk size is a whole number of quarter points, as iOS's.
    for (let quarters = Math.ceil(whole * 4); quarters >= Math.floor(whole * LEAST * 4); quarters -= 1) {
      node.style.fontSize = `${Math.min(whole, quarters / 4)}px`;
      const broken = breaksWord(node);
      node.toggleAttribute('data-broken', broken);
      // The scroll height is a whole number, too coarse for a cell that is a fraction of a point too low.
      const { height, lineHeight } = getComputedStyle(node);
      const line = parseFloat(lineHeight);
      const needs = Math.round((node.scrollHeight - 4) / line) * Math.min(line, LINE * parseFloat(node.style.fontSize)) + 4;
      if (needs <= parseFloat(height) + 0.1 && !broken) return;
    }
    // A name with a bracket after Chinese stands in several pieces.
    const pieces = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let [letters, before] = [pieces.nextNode() as Text, 0];
    const range = document.createRange();
    const tops = new Set<number>();
    for (let i = 0; i < name.length; i += 1) {
      if (i - before >= letters.length) [letters, before] = [pieces.nextNode() as Text, i];
      range.setStart(letters, i - before);
      range.setEnd(letters, i - before + 1);
      if (/\S/.test(name[i])) tops.add(Math.round(range.getBoundingClientRect().top));
      if (tops.size < lines) continue;
      node.style.whiteSpace = 'nowrap';
      // WebKit gives a range's width in whole points only, and an element's as it is.
      const line = node.appendChild(document.createElement('span'));
      const fits = (text: string) => {
        line.textContent = text;
        return line.getBoundingClientRect().width <= node.getBoundingClientRect().width * (1 - 4.1 / parseFloat(getComputedStyle(node).width));
      };
      let end = name.length;
      if (!fits(name.slice(i))) while (end > i + 1 && !fits(`${name.slice(i, end).trimEnd()}…`)) end -= 1;
      line.remove();
      node.style.whiteSpace = '';
      return end < name.length ? setCut([i, end]) : undefined;
    }
  }, [name, lines, size]);
  const cut = last < name.length;
  useLayoutEffect(() => {
    const node = block.current!;
    const { width, height } = getComputedStyle(node);
    const room = parseFloat(width) - 4;
    const widest = widestLine(node, locale === 'en');
    node.style.setProperty('--dashes', `${Math.max(0, room - widest) / 2}px`);
    // iOS begins a text on a whole pixel, WebKit between two.
    if (locale === 'zh') {
      const half = Math.ceil(Math.min(room, widest) * 3 - 0.1) / 6;
      // A glyph iOS puts on the nearest quarter of a pixel, WebKit on the one before.
      node.style.setProperty('--aside', `${Math.round((middle - half) * 3) / 3 + half - middle + 0.04}px`);
      return;
    }
    // The columns of the style "TAT" are a hair wider than their pixels, except the fifth of six.
    const hair = node.closest('.tt-pastel') && Math.round(middle) !== 306 ? 0.1 : 0;
    const start = middle * 3 - Math.ceil(Math.min(room + hair, widest) * 3 - 0.02) / 2;
    // The fifth of six columns begins a hair before its pixel in the app, and its names half a pixel.
    const early = Math.round(middle) === 310 ? 0.5 : 0;
    node.style.setProperty('--aside', `${(Math.floor(start + 0.55) - start - early) / 3 - 0.02}px`);
    // iOS makes a text a whole number of pixels high, the rest of the last one under it.
    const tall = (parseFloat(height) - 4) * 3;
    node.style.setProperty('--raise', `${(tall - Math.ceil(tall - 0.01)) / 6}px`);
  }, [name, lines, size, middle, cut, locale]);
  return (
    <span ref={block} className={`tt-name${over ? ' tt-name-over' : ''}${under ? ' tt-name-under' : ''}${cut ? ' tt-name-cut' : ''}`} style={{ WebkitLineClamp: lines }}>
      <CourseName name={name.slice(0, last)} assessment={assessment} />
      {cut ? <span className="tt-last"><CourseName name={`${name.slice(last, end).trimEnd()}…`} assessment={assessment} /></span> : null}
    </span>
  );
}

const pen = document.createElement('canvas').getContext('2d')!;

/** The width of a name's widest line in points, as the app's text has it: an English one counts the space that ends it, and
    the style's letter-spacing, less where it is cut. WebKit gives the width of a range in whole points only. */
function widestLine(node: HTMLElement, english: boolean): number {
  const { fontWeight, fontSize, fontFamily, letterSpacing } = getComputedStyle(node);
  const spacing = parseFloat(letterSpacing) || 0;
  const texts = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const lines = new Map<number, string>();
  while (texts.nextNode()) {
    const letters = texts.currentNode as Text;
    if (letters.parentElement!.closest('.assessment-line')) continue;
    for (let i = 0; i < letters.length; i += 1) {
      range.setStart(letters, i);
      range.setEnd(letters, i + 1);
      const top = Math.round(range.getBoundingClientRect().top / 4);
      lines.set(top, (lines.get(top) ?? '') + letters.data[i]);
    }
  }
  pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
  return Math.max(...[...lines.values()].map((line) => {
    if (!english) return pen.measureText(line.trim()).width;
    return pen.measureText(line).width - (line.endsWith('…') && spacing < 0 ? 0.13 : -spacing * (line.trim().length - 1));
  }));
}

function breaksWord(node: HTMLElement): boolean {
  const room = parseFloat(getComputedStyle(node).width);
  Object.assign(node.style, { overflowWrap: 'normal', width: 'min-content' });
  const longest = parseFloat(getComputedStyle(node).width);
  Object.assign(node.style, { overflowWrap: '', width: '' });
  // iOS looks for the size before it rounds it, so that a word may be a little wider than its room.
  return longest > room + 0.15;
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
