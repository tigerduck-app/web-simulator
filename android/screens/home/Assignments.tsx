import { useMemo, useRef, useState } from 'react';
import { assignmentsOf, courseOf, text, type Assignment } from '../../lib/demo';
import { useFinger } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { run, SPRINGS } from '../../lib/motion';
import { clock, DAY_MS, dayOf, HOUR_MS, MINUTE_MS, monthDay, useNow } from '../../lib/time';
import { icon, Icon } from '../../ui/Icon';
import { Menu } from '../../ui/Menu';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { useHome, type Filter } from './state';

/** Home's assignments (HomeSections.kt, HomeAssignmentList.kt): three tabs and the rows of the one chosen. */
export function Assignments() {
  const { t } = useLocale();
  const { filter, setFilter, ignored, ignoredCourses } = useHome();
  const now = useNow(MINUTE_MS);
  const today = dayOf(now);
  const all = useMemo(() => assignmentsOf(now), [today]);
  const isIgnored = ({ id, courseNo, submitted }: Assignment) => !submitted && (ignored.has(id) || ignoredCourses.has(courseNo));
  const byDue = (list: Assignment[]) => list.sort((a, b) => a.due - b.due);
  const shown = filter === 'incomplete' ? byDue(all.filter((one) => !one.submitted && !isIgnored(one)))
    : filter === 'ignored' ? byDue(all.filter(isIgnored))
      // What is to come, the soonest first, over what is past, the latest first.
      : [...byDue(all.filter(({ due }) => due > now)), ...byDue(all.filter(({ due }) => due <= now)).reverse()];
  const tabs: [Filter, string][] = [['incomplete', t('assignment_filter_incomplete')], ['all', t('assignment_filter_all')]];
  // Its tab stays while it is chosen, so that the last one taken out does not take the list away under the finger.
  if (filter === 'ignored' || all.some(isIgnored)) tabs.push(['ignored', t('assignment_filter_ignored')]);
  return (
    <section className="assignments">
      <Text of="title-medium" className="section-title">{t('home_section_upcoming_assignments')}</Text>
      <div className="segments" role="radiogroup">
        {tabs.map(([id, label]) => (
          <Pressable key={id} className="segment" role="radio" aria-checked={id === filter} onClick={() => setFilter(id)}>
            <span className="segment-face">
              <span className="segment-check"><Icon name={icon('Check')} size={18} /></span>
              <Text of="label-medium">{label}</Text>
            </span>
          </Pressable>
        ))}
      </div>
      {shown.length ? <div className="rows">{shown.map((one) => <Row key={one.id} assignment={one} now={now} />)}</div> : <Empty filter={filter} />}
    </section>
  );
}

function Empty({ filter }: { filter: Filter }) {
  const { t } = useLocale();
  const [mark, title, message] = filter === 'ignored'
    ? [icon('VisibilityOff'), t('home_assignments_no_ignored'), t('home_assignments_ignore_hint')]
    : [icon('CheckCircle'), t('home_assignments_all_good'), t('home_assignments_none')];
  return (
    <div className="empty">
      <Icon name={mark} size={48} />
      <Text of="title-medium">{title}</Text>
      <Text of="body-small">{message}</Text>
    </div>
  );
}

const SWIPE_FROM = 100;
const FOLLOWS = 0.6;

function Row({ assignment, now }: { assignment: Assignment; now: number }) {
  const { t, locale } = useLocale();
  const { ignored, toggleIgnored, ignoredCourses, toggleIgnoredCourse } = useHome();
  const { id, courseNo, title, due, submitted } = assignment;
  const isCourseIgnored = !submitted && ignoredCourses.has(courseNo);
  const isIgnored = isCourseIgnored || (!submitted && ignored.has(id));
  const course = courseOf(courseNo)!;

  const place = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const offset = useRef(0);
  const stop = useRef(() => {});
  const move = (to: number) => {
    offset.current = to;
    const share = Math.min(1, -to / SWIPE_FROM);
    row.current?.style.setProperty('--swiped', `${Math.round(to * 3) / 3}px`);
    row.current?.style.setProperty('--share', String(share));
  };
  const [hasMenu, setMenu] = useState(false);
  const { handlers } = useFinger({
    onHold: () => setMenu(true),
    drag: submitted || isCourseIgnored ? undefined : {
      onStart: () => stop.current(),
      onMove: (dx) => move(Math.min(0, offset.current + dx * FOLLOWS)),
      onEnd: (isCancelled) => {
        if (isCancelled || offset.current > -SWIPE_FROM) stop.current = run(offset.current, 0, move, { spring: SPRINGS.plain });
        // It flies 2000 points off in the app, too: the screen's edge takes it within the first of them.
        else stop.current = run(offset.current, -2000, move, { ms: 200, onEnd: () => { toggleIgnored(id); move(0); } });
      },
    },
  });

  const left = due - now;
  const later = t('assignment_time_suffix_later');
  const relative = left <= 0 ? undefined
    : left > 3 * DAY_MS ? t('assignment_time_days_with_suffix', Math.floor(left / DAY_MS), later)
      : left >= HOUR_MS ? t('assignment_time_hours_with_suffix', Math.floor(left / HOUR_MS), later)
        : left >= MINUTE_MS ? t('assignment_time_minutes_with_suffix', Math.floor(left / MINUTE_MS), later)
          : t('assignment_time_seconds_with_suffix', Math.max(1, Math.floor(left / 1000)), later);
  // A star follows what the student set by hand.
  const mark = isIgnored ? '*' : '';
  const date = `${monthDay(due)} ${clock(due)}`;
  const state = isIgnored ? t('assignment_filter_ignored') : submitted ? t('assignment_status_submitted') : left <= 0 ? t('assignment_status_overdue') : '';
  const spoken = [relative, date, state].filter(Boolean).join(', ');
  const tone = isIgnored ? 'gray' : submitted ? 'green' : left <= 0 ? 'red' : '';
  const own = submitted || isCourseIgnored ? [] : [isIgnored
    ? { label: t('assignment_ignore_undo'), icon: icon('Visibility'), onSelect: () => toggleIgnored(id) }
    : { label: t('assignment_ignore'), icon: icon('VisibilityOff'), onSelect: () => toggleIgnored(id) }];
  const whole = isCourseIgnored
    ? { label: t('assignment_ignore_course_undo'), icon: icon('Visibility'), onSelect: () => toggleIgnoredCourse(courseNo) }
    : { label: t('assignment_ignore_course'), icon: icon('VisibilityOff'), onSelect: () => toggleIgnoredCourse(courseNo) };
  return (
    <div ref={place} className="row-place">
      <div ref={row} className="row-clip">
        <span className="row-swipe" aria-hidden="true"><Icon name={isIgnored ? icon('Visibility') : icon('VisibilityOff')} size={26} /></span>
        <Pressable className={`row ${isIgnored ? 'is-ignored' : ''}`} {...handlers}>
          <i className="row-bar" style={{ background: course.colorHex }} />
          <span className="row-words">
            <span className="row-line">
              <Text of="body-medium" className="two-lines row-title">{title}</Text>
              {relative ? <Text of="label-small-regular" className={`due ${tone}`} hidden>{relative + mark}</Text> : null}
            </span>
            <span className="row-line">
              <Text of="label-small" className="cut row-course">{text(course.name, locale)}</Text>
              {relative ? <Text of="label-small" className="row-date" label={spoken}>{date + mark}</Text> : null}
            </span>
          </span>
          {relative ? null : <Text of="label-small-regular" className={`due ${tone}`} label={spoken}>{date + mark}</Text>}
        </Pressable>
      </div>
      <Menu isOpen={hasMenu} from={place} className="menu-of-row" onClose={() => setMenu(false)} sections={[own, [whole]].filter((items) => items.length)} />
    </div>
  );
}
