import { useRef, type ReactNode } from 'react';
import { AssignmentMarks, assignments, IgnoredCourses } from '../../lib/assignments';
import { moodleCourse, text, type DemoCourse } from '../../lib/demo';
import { useFold } from '../../lib/fold';
import { useLocale, type Locale, type Translate } from '../../lib/i18n';
import { changeDays, changedRoom, courseColor, meetingsOn, roomFor, type CourseChange, type Meeting } from '../../lib/schedule';
import { dayWeekday, hhmm, monthDay } from '../../lib/time';
import { Icon, iconHeight, sf } from '../../ui/Icon';
import { useNav } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { useBrowser } from '../browser/Browser';
import { Pressable } from '../../ui/Pressable';
import { AssignmentPage } from './AssignmentPage';
import { AssignmentsPage } from './AssignmentsPage';
import { AnnouncementsPage, ForumPage } from './DiscussionsPage';
import { FilesPage } from './FilesPage';
import { GradesPage } from './GradesPage';
import { MembersPage } from './MembersPage';
import { moodlePage, plainText, ReadDiscussions, sectionRows, summaryOf } from './moodle';
import { Chevron, Clamped, Dot, MoodleText, Rows, Wrapped } from './parts';

/** The app's CourseDetailChanges: what changes on each day to come, without what the cards above already show. */
function changeRows(course: DemoCourse, shown: Meeting | undefined, locale: Locale, t: Translate): { day: number; summary: string }[] {
  return changeDays(course.courseNo, Date.now()).flatMap((day) => {
    const parts = new Set<string>();
    const meetings = meetingsOn([course], day, locale).filter((meeting) => meeting.changes.length);
    const held: CourseChange[] = [];
    for (const meeting of meetings) {
      if (meeting.changes.some((change) => change.kind === 'cancelled')) {
        if (meeting.id !== shown?.id) parts.add(t('course_card_cancelled'));
        continue;
      }
      const room = meeting.changes.find((change) => change.kind === 'room')?.room;
      if (room && meeting.id !== shown?.id) parts.add(room);
      held.push(...meeting.changes);
    }
    const note = (change: CourseChange) => text(change.note, locale);
    for (const change of held) if (change.kind === 'assessment' && note(change)) parts.add(`${t('course_change_assessment')} · ${note(change)}`);
    for (const change of held) if (change.kind === 'online') parts.add([t('course_change_online'), note(change)].filter(Boolean).join(' · '));
    for (const change of held) if (change.kind === 'note' && note(change)) parts.add(note(change));
    return parts.size ? [{ day, summary: [...parts].join(' · ') }] : [];
  }).slice(0, 8);
}

export default function CoursePage({ course, meeting }: { course: DemoCourse; meeting?: Meeting }) {
  const { t, locale } = useLocale();
  const nav = useNav();
  const open = useBrowser();
  const moodle = moodleCourse(course.courseNo);
  const cancelled = meeting?.changes.some((change) => change.kind === 'cancelled');
  const moved = meeting ? changedRoom(meeting.changes, t) : null;
  const room = moved ?? (meeting ? meeting.room : roomFor(course, 0, ''));
  const changes = changeRows(course, meeting?.changes.length ? meeting : undefined, locale, t);
  const time = cancelled ? t('course_card_cancelled') : meeting ? `${hhmm(meeting.start)}–${hhmm(meeting.end)}` : '—';
  const spokenTime = meeting && !cancelled ? t('a11y_time_range', hhmm(meeting.start), hhmm(meeting.end)) : time;

  return (
    <Page title={text(course.name, locale)} heading="none" className="course-root">
      <div className="course-stack">
        <header>
          <div className="course-title">
            <h1 className="title-1 bold"><Wrapped>{text(course.name, locale)}</Wrapped></h1>
            {moodle ? (
              <Pressable aria-label={t('a11y_course_detail_open_moodle')} onClick={() => open(moodlePage(`/course/view.php?id=${moodle.moodleId}`))}>
                <Icon name={sf('arrow.up.right.square.fill')} size={22} />
              </Pressable>
            ) : null}
          </div>
          <i className="course-color" style={{ background: courseColor(course) }} />
        </header>
        <div className="course-cards">
          <CopyValue label={t('course_detail_location_label')} value={room} toast={t('class_table_location_copied')} holds>
            <EmphasisCard label={t('course_detail_location_label')} value={room || '—'} changed={moved !== null} />
          </CopyValue>
          <EmphasisCard label={t('course_detail_time_label')} value={time} spoken={spokenTime} changed={cancelled} />
        </div>
        <div className="course-facts">
          <CopyValue label={t('course_detail_instructor_label')} value={text(course.instructor, locale)} toast={t('course_detail_instructor_copied')}>
            <Fact label={t('course_detail_instructor_label')} value={text(course.instructor, locale) || '—'} />
          </CopyValue>
          <CopyValue label={t('course_detail_code_label')} value={course.courseNo} toast={t('course_detail_code_copied')}>
            <Fact label={t('course_detail_code_label')} value={course.courseNo} />
          </CopyValue>
          <Fact label={t('course_detail_credits_label')} value={String(course.credits ?? 0)} />
          <Fact label={t('course_detail_enrollment_label')} value="0 / 0" />
        </div>
        {meeting && changes.length ? (
          <section className="course-changes">
            <i className="moodle-line" />
            <h2 className="headline">{t('course_detail_changes')}</h2>
            <div className="course-change-grid subheadline digits">
              {changes.map((row) => (
                <div key={row.day}>
                  <span className="secondary">{dayWeekday(row.day, locale)}</span>
                  <span className="one-line">{row.summary}</span>
                </div>
              ))}
            </div>
          </section>
        ) : null}
        <Unfinished course={course} />
      </div>
      {moodle ? <MoodleSection course={course} push={nav.push} /> : null}
    </Page>
  );
}

function EmphasisCard({ label, value, spoken, changed }: { label: string; value: string; spoken?: string; changed?: boolean }) {
  return (
    <span className="card course-card" data-changed={changed ? '' : undefined}>
      <span className="caption secondary">{label}</span>
      <span className="course-card-value"><span className="one-line" aria-label={spoken}>{value}</span></span>
    </span>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <span className="course-fact">
      <span className="secondary">{label}</span>
      <span>{value}</span>
    </span>
  );
}

const HOLD_MS = 450;

/** A value that a tap copies, and with `holds` a press held for a moment. Nothing here writes to the visitor's clipboard. */
function CopyValue({ label, value, toast, holds, children }: { label: string; value: string; toast: string; holds?: boolean; children: ReactNode }) {
  const overlays = useOverlays();
  const timer = useRef(0);
  const held = useRef(false);
  if (!value) return children;
  const letGo = () => clearTimeout(timer.current);
  return (
    <Pressable
      press={holds ? 'none' : 'fade'}
      className={holds ? 'course-copy course-copy-holds' : 'course-copy'}
      aria-label={`${label}, ${value}`}
      onPointerDown={() => {
        held.current = false;
        letGo();
        if (!holds) return;
        timer.current = window.setTimeout(() => {
          held.current = true;
          overlays.toast(toast);
        }, HOLD_MS);
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onClick={() => {
        letGo();
        if (!held.current) overlays.toast(toast);
        held.current = false;
      }}
    >
      {children}
    </Pressable>
  );
}

/** The course's assignments still to hand in. */
function Unfinished({ course }: { course: DemoCourse }) {
  const { t, locale } = useLocale();
  const nav = useNav();
  const [marks] = AssignmentMarks.useValue();
  const [ignored] = IgnoredCourses.useValue();
  const list = assignments(locale).filter((item) => item.courseNo === course.courseNo && !item.submitted && !marks.has(item.id) && !ignored.has(item.courseNo));
  if (!list.length) return null;
  return (
    <>
      <i className="moodle-line moodle-line-strong course-inset" />
      <h2 className="headline course-inset">{t('course_detail_incomplete_assignments')}</h2>
      {list.map((item) => (
        <Pressable key={item.id} className="card course-assignment course-inset" aria-label={[item.title, t('course_detail_due_prefix', monthDay(item.due))].join(locale === 'zh' ? '、' : ', ')} onClick={() => nav.push(<AssignmentPage assignment={item} />)}>
          <Icon className="accent" name={sf('doc.text')} size={17} />
          <span className="course-assignment-text">
            <Wrapped>{item.title}</Wrapped>
            <span className="caption" style={{ color: item.due <= Date.now() ? 'var(--red)' : 'var(--text-2)' }}>{t('course_detail_due_prefix', monthDay(item.due))}</span>
          </span>
          <Icon className="secondary" name={sf('chevron.right')} size={12} />
        </Pressable>
      ))}
    </>
  );
}

function MoodleSection({ course, push }: { course: DemoCourse; push: (page: ReactNode) => void }) {
  const { t, locale } = useLocale();
  const [read] = ReadDiscussions.useValue();
  const moodle = moodleCourse(course.courseNo)!;
  const summary = summaryOf(moodle, locale);
  const pages: Record<string, () => ReactNode> = {
    announcements: () => <AnnouncementsPage course={moodle} />,
    materials: () => <FilesPage course={moodle} />,
    assignments: () => <AssignmentsPage course={moodle} />,
    grades: () => <GradesPage course={moodle} />,
    members: () => <MembersPage course={moodle} />,
    // With one forum the app opens it at once.
    forums: () => <ForumPage course={moodle} />,
  };
  return (
    <div className="course-stack course-moodle">
      <i className="moodle-line moodle-line-strong course-inset" />
      <h2 className="headline course-inset">{t('calendar_source_moodle')}</h2>
      <div className="course-inset">
        <Rows>
          {sectionRows(moodle, read, locale).map((row) => ({
            key: row.kind,
            inset: 56,
            row: (
              <Pressable
                className="moodle-count"
                aria-label={t(row.title)}
                aria-description={row.unread ? `${row.count}, ${t('bulletin_unread_dot_label')}` : String(row.count)}
                onClick={() => push(pages[row.kind]())}
              >
                <span className="moodle-count-icon" style={{ height: iconHeight(row.icon, 17) }}><Icon name={row.icon} size={17} /></span>
                <span className="moodle-count-title">{t(row.title)}</span>
                <span className="moodle-count-end">
                  {row.unread ? <Dot /> : null}
                  <span className="secondary digits">{row.count}</span>
                  <Chevron />
                </span>
              </Pressable>
            ),
          }))}
        </Rows>
      </div>
      {summary ? <Summary html={summary} /> : null}
    </div>
  );
}

/** The course's summary: four lines of its text, and all of it after a tap. */
function Summary({ html }: { html: string }) {
  const { t } = useLocale();
  const part = useRef<HTMLElement>(null);
  const [open, turn] = useFold(part);
  const label = t('course_detail_summary_label');
  return (
    <section ref={part} className="course-summary course-inset">
      <h2 className="headline">{label}</h2>
      {open ? (
        <div className="course-summary-open">
          <MoodleText html={html} />
          <Pressable aria-label={label} onClick={turn}><Icon className="secondary" name={sf('chevron.up', 'semibold')} size={13} /></Pressable>
        </div>
      ) : (
        <Pressable className="course-summary-closed" aria-label={plainText(html)} onClick={turn}>
          <Clamped lines={4}>{plainText(html)}</Clamped>
          <Icon className="secondary" name={sf('chevron.down', 'semibold')} size={13} />
        </Pressable>
      )}
    </section>
  );
}
