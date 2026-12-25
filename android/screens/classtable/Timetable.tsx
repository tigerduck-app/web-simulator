import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { penPal } from '../../demo/demo.json';
import { assignmentsOf, darkOf, text, type Course } from '../../lib/demo';
import { useFinger } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { PERIODS } from '../../lib/periods';
import { dayOf, MINUTE_MS, minutesOf, useNow, weekdayOf } from '../../lib/time';
import { icon, Icon } from '../../ui/Icon';
import { Menu, type MenuItem } from '../../ui/Menu';
import { Pressable } from '../../ui/Pressable';
import { spanOf, Text } from '../../ui/Text';
import { useHome } from '../home/state';
import { useTables } from './state';
import { isShortRoom, lessonsOf, nameOf, nowRow, rowOf, rowsOf, shortened, weekdaysOf, type Activity, type Lesson } from './table';

const ROW = 52;
/** What the page keeps on its left for the periods. */
const LEFT = 40;
const WIDE = 412 - LEFT - 4;
/** What a cell's foot keeps for its room. */
const HINT = 44 / 3;
/** On whole pixels of the reference device, as Compose places everything. */
const snap = (value: number) => Math.round(value * 3) / 3;

export type CourseAction = 'rename' | 'paint' | 'delete';

/** The week (TimetableGrid): each lesson a block over the periods it takes, each club's activity one as long as it lasts. */
export function Timetable({ onOpen, onAct, onClub }: { onOpen: (lesson: Lesson) => void; onAct: (action: CourseAction, course: Course) => void; onClub: (activity: Activity) => void }) {
  const { t, locale } = useLocale();
  const { owner, courses, activities, names } = useTables();
  const now = useNow(MINUTE_MS);
  const today = dayOf(now);
  const online = t('course_change_online');
  const rows = useMemo(() => rowsOf(courses, activities), [courses, activities]);
  const days = useMemo(() => weekdaysOf(courses, activities), [courses, activities]);
  const lessons = useMemo(() => courses.flatMap((course) => lessonsOf(course, online)), [courses, online]);
  const labels = [t('weekday_mon_short'), t('weekday_tue_short'), t('weekday_wed_short'), t('weekday_thu_short'), t('weekday_fri_short'), t('weekday_sat_short'), t('weekday_sun_short')];
  const place = (day: number, from: number, to: number): CSSProperties => {
    const wide = WIDE / days.length;
    return { left: snap(LEFT + wide * days.indexOf(day)) + 1, top: snap(from * ROW) + 1, width: snap(wide) - 2, height: snap((to - from) * ROW) - 2 };
  };
  const taken = new Set(lessons.flatMap(({ weekday, periods }) => periods.map((period) => `${weekday}-${period}`)));
  const line = days.includes(weekdayOf(today)) ? nowRow(now, today, rows) : undefined;
  return (
    <section className="timetable">
      <div className="weekdays">
        {days.map((day) => <span key={day} className={day === weekdayOf(today) ? 'today' : ''} style={{ left: place(day, 0, 1).left, width: place(day, 0, 1).width }}><Text of="label-medium-bold">{labels[day - 1]}</Text></span>)}
      </div>
      <div className="timetable-rows" style={{ height: rows.length * ROW }}>
        {rows.map((row, i) => (
          <div key={row} className="period" style={{ top: i * ROW }}>
            <Text of="period-time">{PERIODS[row][0]}</Text>
            <Text of="period-id">{row}</Text>
            <Text of="period-time">{PERIODS[row][1]}</Text>
          </div>
        ))}
        {days.flatMap((day) => rows.map((row, i) => (taken.has(`${day}-${row}`) ? null : <i key={`${day}-${row}`} className="free" style={place(day, i, i + 1)} />)))}
        {lessons.map((lesson) => {
          const first = rows.indexOf(lesson.periods[0]);
          return (
            <Block
              key={`${lesson.course.courseNo}-${lesson.weekday}-${lesson.periods[0]}`}
              lesson={lesson} name={nameOf(lesson.course, names, locale)} day={labels[lesson.weekday - 1]} isEditable={owner === 'own'}
              style={place(lesson.weekday, first, first + lesson.periods.length)}
              onOpen={() => onOpen(lesson)} onAct={(action) => onAct(action, lesson.course)}
            />
          );
        })}
        {activities.map((activity) => <ClubBlock key={activity.id} activity={activity} style={place(activity.weekday, rowOf(minutesOf(activity.start), rows), rowOf(minutesOf(activity.end), rows))} onOpen={() => onClub(activity)} />)}
        {line === undefined ? null : <i className="now-line" style={{ top: snap(line * ROW - 3.5) }} />}
      </div>
    </section>
  );
}

function Block({ lesson, name, day, isEditable, style, onOpen, onAct }: { lesson: Lesson; name: string; day: string; isEditable: boolean; style: CSSProperties; onOpen: () => void; onAct: (action: CourseAction) => void }) {
  const { t, locale } = useLocale();
  const { ignoredCourses, toggleIgnoredCourse } = useHome();
  const { owner } = useTables();
  const { course, periods, room, moved, isAssessment } = lesson;
  const [hasMenu, setMenu] = useState(false);
  const box = useRef<HTMLButtonElement>(null);
  const { handlers, spent } = useFinger({ onHold: isEditable ? () => setMenu(true) : undefined });
  const hasDue = useOutstanding(course.courseNo);
  const isIgnored = owner === 'own' && ignoredCourses.has(course.courseNo);
  const hasAssignment = hasDue && !isIgnored;
  const isMarked = hasAssignment || isIgnored;
  const hint = moved || (isShortRoom(room) && !(course.classroomMap && !course.classroomMap[`${lesson.weekday}-${periods[0]}`])) ? room : '';
  const note = text(lesson.note, locale);
  const label = [
    t('a11y_timetable_cell', day, periods[0], [
      [name, isAssessment && t('course_change_assessment'), room].filter(Boolean).join(', '),
      hasAssignment && t('a11y_class_table_cell_assignment_indicator'), isIgnored && t('a11y_class_table_cell_assignments_ignored'),
    ].filter(Boolean).join('. ')),
    note,
  ].filter(Boolean).join('. ');
  const items: MenuItem[] = [
    { label: t('class_table_rename_title'), icon: icon('Edit'), onSelect: () => onAct('rename') },
    { label: t('class_table_pick_color'), icon: icon('Palette'), onSelect: () => onAct('paint') },
    { label: t(isIgnored ? 'assignment_ignore_course_undo' : 'assignment_ignore_course'), icon: isIgnored ? icon('Visibility') : icon('VisibilityOff'), onSelect: () => toggleIgnoredCourse(course.courseNo) },
    { label: t('class_table_delete'), icon: icon('Delete'), isRisky: true, onSelect: () => onAct('delete') },
  ];
  return (
    <>
      <Pressable ref={box} className="block" aria-label={label} style={{ ...style, '--tint': course.colorHex, '--dark': darkOf(course.colorHex) } as CSSProperties} {...handlers} onClick={() => spent.current || onOpen()}>
        <BlockName name={name} most={periods.length > 1 ? 3 : 2} width={(style.width as number) - 4} height={(style.height as number) - 4 - (hint ? HINT : 0)} isAssessment={isAssessment} />
        {hint ? <span className={`block-hint ${moved ? 'moved' : ''}`} style={{ right: isMarked ? 18 : 3 }}>{moved ? <Icon name={icon('SwapHoriz')} size={12.546} /> : null}<Text of="cell-hint" className="cut">{hint}</Text></span> : null}
        {note ? <Icon name={icon('automirrored/filled/Chat')} size={9} className="block-note" /> : null}
        {isMarked ? <span className={`block-mark ${isIgnored ? 'struck' : ''}`}><Icon name={icon('Book')} size={12} /></span> : null}
      </Pressable>
      <Menu isOpen={hasMenu} from={box} onClose={() => setMenu(false)} sections={[items]} />
    </>
  );
}

/** Whether who the class table is of still has homework in the course to hand in. A classmate's is not known. */
function useOutstanding(courseNo: string) {
  const now = useNow(MINUTE_MS);
  const { owner } = useTables();
  if (owner !== 'own') return owner === 'penPal' && penPal.assignments.some((one) => one.courseNo === courseNo);
  return assignmentsOf(now).some((one) => one.courseNo === courseNo && !one.submitted);
}

function ClubBlock({ activity, style, onOpen }: { activity: Activity; style: CSSProperties; onOpen: () => void }) {
  const { locale } = useLocale();
  const [club, name, location] = [activity.club, activity.name, activity.location].map((one) => text(one, locale));
  return (
    <Pressable className="block club-block" aria-label={[club, name, `${activity.start} - ${activity.end}`, location].filter(Boolean).join(', ')} style={{ ...style, '--tint': activity.color, '--dark': darkOf(activity.color) } as CSSProperties} onClick={onOpen}>
      <BlockName name={club} most={3} width={(style.width as number) - 7} height={(style.height as number) - HINT} />
      <span className="block-hint"><Text of="cell-hint" className="cut">{location}</Text></span>
    </Pressable>
  );
}

/** A name in the middle of what its block has for it, its lines where Android breaks and puts them. In English one that takes too many keeps its two ends. */
function BlockName({ name, most, width, height, isAssessment }: { name: string; most: number; width: number; height: number; isAssessment?: boolean }) {
  const { locale } = useLocale();
  const box = useRef<HTMLSpanElement>(null);
  const [lines, setLines] = useState<string[]>();
  const key = `${name}|${width}`;
  const [last, setLast] = useState(key);
  if (last !== key) {
    setLast(key);
    setLines(undefined);
  }
  useLayoutEffect(() => {
    if (lines) return;
    // The browser knows where Chinese and English break; the words' own widths say where a line is full.
    const probe = box.current!.firstElementChild as HTMLElement;
    let shown = name;
    for (;;) {
      probe.textContent = shown;
      const found = linesOf(probe);
      const next = locale === 'en' && found.length > most ? shortened(name, Math.max(5, lettersIn(found, most, width))) : shown;
      if (next === shown) return setLines((found.length > most ? [...found.slice(0, most - 1), `${found[most - 1].slice(0, -1)}…`] : found).map((line) => line.trimEnd()));
      shown = next;
    }
  }, [lines, name, locale]);
  const high = 15 * (lines?.length ?? 1) + (HAN.test(name) ? 1 / 3 : 0);
  return (
    <span ref={box} className="block-name" style={{ width: width + 2, top: snap((height - high) / 2) }}>
      {lines
        ? lines.map((line, i) => <span key={i} className="block-line" style={{ marginLeft: startOf(line, width * 3) / 3 }}><Text of="cell-name">{isAssessment ? <span className="assessment">{line}</span> : line}</Text></span>)
        : <span className="cell-name block-probe" />}
    </span>
  );
}

const HAN = /[\u2e80-\u9fff]/;
/** How many pixels in a line begins that Android sets in the middle of `room`. A Chinese letter takes some 37 of them. */
const startOf = (line: string, room: number) =>
  ([...line].every((letter) => HAN.test(letter)) ? Math.round((room - 37.2 * line.length) / 2) : Math.floor((room - (Math.floor(spanOf('cell-name', line) * 3 + 0.01) & ~1)) / 2) + 1);

/** The lines that a text breaks into. */
function linesOf(element: HTMLElement): string[] {
  const node = element.firstChild as globalThis.Text;
  const range = document.createRange();
  const lines: string[] = [];
  let top = -Infinity;
  for (let i = 0; i < node.length; i += 1) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const at = range.getBoundingClientRect();
    if (at.width && at.top > top + at.height / 2) {
      lines.push('');
      top = at.top;
    }
    lines[lines.length - 1] += node.data[i];
  }
  return lines;
}

/** How many letters a text would show if it ended in an ellipsis on line `most`, as Android counts them. */
function lettersIn(lines: readonly string[], most: number, width: number): number {
  const before = lines.slice(0, most - 1).join('').length;
  const last = lines.slice(most - 1).join('');
  let shown = 0;
  while (shown < last.length && spanOf('cell-name', last.slice(0, shown + 1)) <= width - spanOf('cell-name', '…')) shown += 1;
  return before + last.slice(0, shown).trimEnd().length;
}
