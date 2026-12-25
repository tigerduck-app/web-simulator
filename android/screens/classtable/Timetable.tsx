import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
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
        <BlockName name={name} most={periods.length > 1 ? 3 : 2} height={(style.height as number) - 4 - (hint ? HINT : 0)} isAssessment={isAssessment} />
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
      <BlockName name={club} most={3} height={(style.height as number) - HINT} />
      <span className="block-hint"><Text of="cell-hint" className="cut">{location}</Text></span>
    </Pressable>
  );
}

/** A name in the middle of what its block has for it. In English one that takes too many lines keeps its two ends. */
function BlockName({ name, most, height, isAssessment }: { name: string; most: number; height: number; isAssessment?: boolean }) {
  const { locale } = useLocale();
  const box = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(name);
  const [last, setLast] = useState(name);
  if (last !== name) {
    setLast(name);
    setShown(name);
  }
  useLayoutEffect(() => {
    const line = box.current!.firstElementChild as HTMLElement;
    const high = parseFloat(getComputedStyle(line).height);
    const fits = most * parseFloat(getComputedStyle(line).lineHeight);
    if (locale === 'en' && high > fits + 1) setShown(shortened(name, Math.max(5, lettersIn(box as RefObject<HTMLElement>, most))));
    line.style.marginTop = `${snap((height - Math.min(high, fits)) / 2)}px`;
  });
  return (
    <span ref={box} className="block-name" style={{ '--most': most } as CSSProperties}>
      <Text of="cell-name">{isAssessment ? <span className="assessment">{shown}</span> : shown}</Text>
    </span>
  );
}

/** How many letters a text would show if it ended in an ellipsis on line `most`, as Android counts them. */
function lettersIn(box: RefObject<HTMLElement>, most: number): number {
  const nodes = document.createTreeWalker(box.current!, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const words = box.current!.textContent!;
  let [count, line, top] = [0, 0, -Infinity];
  while (nodes.nextNode() && line < most) {
    const node = nodes.currentNode as globalThis.Text;
    for (let i = 0; i < node.length && line < most; i += 1) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const at = range.getBoundingClientRect();
      if (at.width && at.top > top + at.height / 2) [line, top] = [line + 1, at.top];
      if (line < most) count += 1;
    }
  }
  const room = (box.current!.parentElement as HTMLElement).clientWidth - 4 - spanOf('cell-name', '…');
  const last = words.slice(count);
  let shown = 0;
  while (shown < last.length && spanOf('cell-name', last.slice(0, shown + 1)) <= room) shown += 1;
  return count + shown;
}
