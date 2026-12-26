import { useEffect, useRef, useState, type ReactNode } from 'react';
import { copy } from '../../lib/copy';
import { assignmentsOf, darkOf, text } from '../../lib/demo';
import { k, useLocale } from '../../lib/i18n';
import { palAssignmentsOf } from './pal';
import { useMoodleSite, useTextLink } from '../../lib/link';
import { PERIODS } from '../../lib/periods';
import { clock, dayLabel, dayOf, midnightOf, MINUTE_MS, monthDay, useNow } from '../../lib/time';
import { icon, Icon, type IconName } from '../../ui/Icon';
import { Paragraph } from '../../ui/Paragraph';
import { Pressable } from '../../ui/Pressable';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { RenameDialog } from '../classtable/RenameDialog';
import { useTables } from '../classtable/state';
import { changesOf, nameOf, type Lesson } from '../classtable/table';
import type { Route } from '../../lib/nav';
import { Rich } from '../../ui/Rich';
import { countsOf, moodleOf, placeIn, summaryOf, type Counts } from './moodle';
import { useOpen } from './parts';
import { useMoodle } from './state';

const COPIED_MS = 1500;

/** A course (CourseDetailSheetPage): when and where it meets, what the school says of it, its homework and what Moodle has. */
export function CourseSheet({ lesson, isTheirs, isPal, onClose }: { lesson?: Lesson; isTheirs?: boolean; /** Whose it is shares their assignments too. */ isPal?: boolean; onClose: () => void }) {
  const [isRenaming, setRenaming] = useState(false);
  return (
    <Sheet isOpen={lesson !== undefined} hasHalf onClose={onClose}>
      {lesson ? <Detail lesson={lesson} isTheirs={isTheirs} isPal={isPal} onRename={isTheirs ? undefined : () => setRenaming(true)} /> : null}
      <RenameDialog course={isRenaming ? lesson?.course : undefined} onClose={() => setRenaming(false)} />
    </Sheet>
  );
}

function Detail({ lesson, isTheirs, isPal, onRename }: { lesson: Lesson; isTheirs?: boolean; isPal?: boolean; onRename?: () => void }) {
  const { t, locale } = useLocale();
  const { names } = useTables();
  const { read } = useMoodle();
  const open = useOpen();
  const openSite = useMoodleSite();
  const now = useNow(MINUTE_MS);
  const { course, periods, room, moved } = lesson;
  const all = changesOf(course.courseNo, dayOf(now));
  // A line a day (CourseChangeSummary): its rooms, but for the one that the cards above already tell, then its assessments, online classes and notes.
  const changes = [...new Set(all.map(({ day }) => day))].map((day) => {
    const what = (kind: string, word = '') => all.filter((one) => one.day === day && one.kind === kind && !(kind === 'room' && moved && one.weekday === lesson.weekday))
      .map((one) => [word || one.room, text(one.note, locale)].filter(Boolean).join(' · '));
    return { day: dayLabel(midnightOf(day), locale), what: [...what('room'), ...what('assessment', t('course_change_assessment')), ...what('online', t('course_change_online')), ...what('note')].join(' · ') };
  }).filter(({ what }) => what);
  const theirs = isPal ? palAssignmentsOf(now).filter((one) => one.courseNo === course.courseNo).map(({ id, title, due }) => ({ id: String(id), title: text(title, locale), due })).sort((a, b) => a.due - b.due) : [];
  const due = isTheirs ? theirs : assignmentsOf(now).filter((one) => one.courseNo === course.courseNo && !one.submitted).sort((a, b) => a.due - b.due);
  const counts = isTheirs ? undefined : countsOf(course.courseNo, read);
  const summary = isTheirs ? '' : summaryOf(course.courseNo, locale);
  return (
    <div className="course">
      <div className="course-head">
        <div className="course-title">
          <Text of="headline-small">{nameOf(course, isTheirs ? {} : names, locale)}</Text>
          {onRename ? <Pressable className="icon-button" aria-label={t('class_table_rename_title')} onClick={onRename}><Icon name={icon('Edit')} /></Pressable> : null}
          {counts ? <Pressable className="icon-button" aria-label={t('a11y_course_detail_open_moodle')} onClick={() => openSite(`/course/view.php?id=${moodleOf(course.courseNo)!.moodleId}`)}><Icon name={icon('automirrored/filled/OpenInNew')} /></Pressable> : null}
        </div>
        <i className="club-color" style={{ '--color': course.colorHex, '--dark': darkOf(course.colorHex) } as React.CSSProperties} />
      </div>
      <div className="club-cards">
        <Pressable className="club-card" onClick={() => copy(room)}><Text of="label-medium">{t('course_detail_classroom_label')}</Text><Text of="title-medium" className={moved ? 'changed' : ''}>{room || '—'}</Text></Pressable>
        <div className="club-card"><Text of="label-medium">{t('course_detail_time_label')}</Text><Text of="title-medium">{`${PERIODS[periods[0]][0]} - ${PERIODS[periods.at(-1)!][1]}`}</Text></div>
      </div>
      <div className="course-facts">
        <CopyFact label={t('course_detail_instructor_label')} value={text(course.instructor, locale)} />
        <CopyFact label={t('course_detail_code_label')} value={course.courseNo} />
        <Fact label={t('course_detail_credits_label')}>{String(course.credits ?? 0)}</Fact>
        <Fact label={t('course_detail_enrollment_label')}>0 / 0</Fact>
      </div>
      {changes.length ? (
        <Part title={t('course_detail_changes')}>
          <div className="course-changes">{changes.map(({ day, what }) => <div key={day}><Text of="body-medium">{day}</Text><Text of="body-medium" className="cut">{what}</Text></div>)}</div>
        </Part>
      ) : null}
      {due.length ? (
        <Part title={t('course_detail_incomplete_assignments')}>
          <div className="course-rows">
            {due.map((one) => (
              <Pressable key={one.id} className="course-row" onClick={() => open(isTheirs ? 'course/pal-assignment' : 'assignment', one.id)}>
                <Icon name={icon('outlined/Description')} />
                <span><Text of="body-large" className="two-lines">{one.title}</Text><Text of="body-medium" className="course-due">{t('course_detail_due_prefix', `${monthDay(one.due)} ${clock(one.due)}`)}</Text></span>
                <Icon name={icon('ChevronRight')} className="settings-chevron" />
              </Pressable>
            ))}
          </div>
        </Part>
      ) : null}
      {counts ? <Part title={t('calendar_source_moodle')}><MoodleRows counts={counts} courseNo={course.courseNo} />{summary ? <Summary words={summary} html={text(moodleOf(course.courseNo)!.summary, locale)} /> : null}</Part> : null}
    </div>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="course-part">
    <hr />
    <Text of="title-small">{title}</Text>
    {children}
  </section>
);

const Fact = ({ label, children }: { label: string; children: string }) => <div className="course-fact"><Text of="body-medium">{label}</Text><Text of="body-medium">{children}</Text></div>;

/** A fact that a tap copies, which a check says for a moment. */
function CopyFact({ label, value }: { label: string; value: string }) {
  const [isCopied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const press = () => {
    copy(value);
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
  };
  return (
    <Pressable className={`course-fact ${isCopied ? 'copied' : ''}`} onClick={press}>
      <Text of="body-medium">{label}</Text>
      <Icon name={isCopied ? icon('Check') : icon('ContentCopy')} size={16} />
      <Text of="body-medium">{value}</Text>
    </Pressable>
  );
}

const ROWS: readonly { id: keyof Counts; title: string; icon: IconName; to: Route }[] = [
  { id: 'announcements', title: k('feature_announcements'), icon: icon('outlined/Campaign'), to: 'course/announcements' },
  { id: 'materials', title: k('course_detail_files_label'), icon: icon('outlined/Folder'), to: 'course/files' },
  { id: 'assignments', title: k('course_detail_assignments_label'), icon: icon('automirrored/outlined/Assignment'), to: 'course/assignments' },
  { id: 'grades', title: k('course_detail_moodle_grades_label'), icon: icon('outlined/BarChart'), to: 'course/grades' },
  { id: 'members', title: k('course_detail_members_label'), icon: icon('outlined/Groups'), to: 'course/members' },
  { id: 'forums', title: k('course_detail_forums_label'), icon: icon('automirrored/outlined/Chat'), to: 'course/forum' },
];
/** What the course has in Moodle, and how much of it (MoodleCourseSection). */
function MoodleRows({ counts, courseNo }: { counts: Counts; courseNo: string }) {
  const { t } = useLocale();
  const open = useOpen();
  // The app has a list of forums, too, for a course with more than one, which the demo has none of.
  const forum = moodleOf(courseNo)?.forums?.[0]?.id ?? '';
  return (
    <div className="course-rows">
      {ROWS.filter(({ id }) => counts[id].count).map(({ id, title, icon: name, to }) => (
        <Pressable key={id} className="course-row" aria-label={t(title)} onClick={() => open(to, id === 'forums' ? placeIn(courseNo, forum) : courseNo)}>
          <Icon name={name} />
          <span><Text of="body-large">{t(title)}</Text></span>
          {counts[id].hasUnread ? <i className="course-unread" /> : null}
          <Text of="body-large" className="course-count">{String(counts[id].count)}</Text>
          <Icon name={icon('ChevronRight')} className="settings-chevron" />
        </Pressable>
      ))}
    </div>
  );
}

function Summary({ words, html }: { words: string; html: string }) {
  const openLink = useTextLink();
  const { t } = useLocale();
  const [isWhole, setWhole] = useState(false);
  return (
    <div className="course-summary">
      <Text of="title-small">{t('course_detail_summary_label')}</Text>
      {isWhole ? (
        <><Rich html={html} isCompact onLink={openLink} /><Pressable className="icon-button" aria-label={t('course_detail_summary_label')} aria-expanded onClick={() => setWhole(false)}><Icon name={icon('ExpandLess')} /></Pressable></>
      ) : (
        <Pressable aria-expanded={false} onClick={() => setWhole(true)}><Paragraph of="body-medium" most={4}>{words}</Paragraph><Icon name={icon('ExpandMore')} size={20} /></Pressable>
      )}
    </div>
  );
}
