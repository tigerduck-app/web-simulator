import { useRef, type ReactNode } from 'react';
import { IgnoredAssignments, assignments, IgnoredCourses } from '../../lib/assignments';
import { demo, demoTime, moodleCourse, text, type DemoCourse } from '../../lib/demo';
import { useFold } from '../../lib/fold';
import { k, useLocale, type Locale, type Translate } from '../../lib/i18n';
import { changeDays, changedRoom, courseColor, meetingsOn, roomFor, weekCode, type CourseChange, type Meeting } from '../../lib/schedule';
import { dateTime, dayWeekday, hhmm, spokenDay, spokenShortDate, timeRange } from '../../lib/time';
import { Disclosure } from '../../ui/controls';
import { CopyValue, EmphasisCards, Fact } from '../../ui/detail';
import { Icon, sf } from '../../ui/Icon';
import { setLine, setText } from '../../ui/Lines';
import { useJoined } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { Page } from '../../ui/Page';
import { restBefore } from '../../ui/pageEnd';
import { useBrowser } from '../browser/Browser';
import { mayRead } from '../classtable/tables';
import { Pressable } from '../../ui/Pressable';
import { SharedAssignmentPage } from '../penpals/SharedAssignmentPage';
import { AssignmentPage } from './AssignmentPage';
import { AssignmentsPage } from './AssignmentsPage';
import { AnnouncementsPage, ForumPage, ForumsPage } from './DiscussionsPage';
import { FilesPage } from './FilesPage';
import { GradesPage } from './GradesPage';
import { MembersPage } from './MembersPage';
import { finalGrade, forumsOf, moodlePage, ownerOf, plainText, ReadDiscussions, sectionRows, summaryOf } from './moodle';
import { Clamped, CountRow, MoodleText, Rows, Title, Wrapped } from './parts';

/** The app's CourseDetailChanges: what changes on each day to come, without what the cards above already show. */
function changeRows(course: DemoCourse, shown: Meeting | undefined, locale: Locale, t: Translate): { day: number; summary: string; spoken: string }[] {
  return changeDays(course.courseNo, Date.now()).flatMap((day) => {
    // Each text once, with what VoiceOver says for it.
    const parts = new Map<string, string>();
    const add = (part: string, spoken = part) => part && !parts.has(part) && parts.set(part, spoken);
    const meetings = meetingsOn([course], day, locale).filter((meeting) => meeting.changes.length);
    for (const meeting of meetings) {
      if (meeting.id === shown?.id) continue;
      if (meeting.cancelled) {
        add(t('course_card_cancelled'));
        continue;
      }
      add(meeting.changes.find((change) => change.kind === 'room')?.room ?? '');
      const [start, end] = [hhmm(meeting.start), hhmm(meeting.end)];
      if (meeting.startsAnew || meeting.endsAnew) add(timeRange(start, end), t('a11y_time_range', start, end));
    }
    const held = meetings.filter(({ cancelled }) => !cancelled).flatMap(({ changes }) => changes);
    const note = (change: CourseChange) => text(change.note, locale);
    for (const change of held) if (change.kind === 'assessment' && note(change)) add(`${t('course_change_assessment')} · ${note(change)}`);
    for (const change of held) if (change.kind === 'online') add([t('course_change_online'), note(change)].filter(Boolean).join(' · '));
    for (const change of meetings.flatMap(({ changes }) => changes)) if (change.kind === 'note') add(note(change));
    return parts.size ? [{ day, summary: [...parts.keys()].join(' · '), spoken: [...parts.values()].join(' · ') }] : [];
  }).slice(0, 8);
}

const DURATIONS: Record<string, string> = { F: k('course_detail_duration_full_year'), H: k('course_detail_duration_one_semester') };
const OPTIONS: Record<string, string> = { R: k('course_detail_require_option_required'), E: k('course_detail_require_option_elective') };

export default function CoursePage({ course, meeting }: { course: DemoCourse; meeting?: Meeting }) {
  const { t, locale } = useLocale();
  const nav = useNav();
  const open = useBrowser();
  const owner = ownerOf(course);
  const moodle = owner ? undefined : moodleCourse(course.courseNo);
  const cancelled = meeting?.cancelled;
  const moved = meeting ? changedRoom(meeting.changes, t) : null;
  const room = moved ?? (meeting ? meeting.room : roomFor(course, 0, ''));
  const changes = changeRows(course, meeting?.changes.length ? meeting : undefined, locale, t);
  const time = cancelled ? t('course_card_cancelled') : meeting ? timeRange(hhmm(meeting.start), hhmm(meeting.end)) : weekCode(course);
  const spokenTime = meeting && !cancelled ? t('a11y_time_range', hhmm(meeting.start), hhmm(meeting.end)) : time;
  const grade = owner ? null : finalGrade(course, t);
  const facts = [
    [t('course_detail_dimension_label'), course.dimension],
    [t('course_detail_duration_label'), DURATIONS[course.allYear ?? ''] && t(DURATIONS[course.allYear!])],
    [t('course_detail_require_option_label'), OPTIONS[course.requireOption ?? ''] && t(OPTIONS[course.requireOption!])],
    ...(course.credits || course.capacity ? [
      [t('course_detail_credits_label'), String(course.credits ?? 0)],
      [t('course_detail_enrollment_label'), `${course.students ?? 0} / ${course.capacity ?? 0}`],
    ] : []),
    [t('course_detail_grade_label'), grade],
  ];

  return (
    <Page title={text(course.name, locale)} heading="none" className="course-root">
      <div className="course-stack">
        <header>
          <div className="course-title">
            <Title className="title-2 bold">{text(course.name, locale)}</Title>
            {moodle ? (
              <Pressable aria-label={t('a11y_course_detail_open_moodle')} onClick={() => open(moodlePage(`/course/view.php?id=${moodle.moodleId}`))}>
                <Icon name={sf('arrow.up.right.square')} size={22} />
              </Pressable>
            ) : null}
          </div>
          {course.withdrawn ? <p className="course-withdrawn">{t('score_grade_withdrew')}</p> : null}
          <i className="detail-color" style={{ background: courseColor(course) }} />
        </header>
        <EmphasisCards
          place={{ label: t('course_detail_location_label'), value: room, changed: moved !== null }}
          time={{ label: t('course_detail_time_label'), value: time, spoken: spokenTime, changed: cancelled || meeting?.startsAnew || meeting?.endsAnew }}
        />
        <div className="detail-facts">
          <CopyValue label={t('course_detail_instructor_label')} value={text(course.instructor, locale)} hint={t('course_detail_copy_instructor')} toast={t('course_detail_instructor_copied')}>
            <Fact label={t('course_detail_instructor_label')} value={text(course.instructor, locale) || '—'} />
          </CopyValue>
          <CopyValue label={t('course_detail_code_label')} value={course.courseNo} hint={t('course_detail_copy_code')} toast={t('course_detail_code_copied')}>
            <Fact label={t('course_detail_code_label')} value={course.courseNo} />
          </CopyValue>
          {facts.map(([label, value]) => (value ? <Fact key={label} label={label!} value={value} /> : null))}
        </div>
        {meeting && changes.length ? (
          <section className="course-changes">
            <i className="hairline" />
            <h2 className="headline">{t('course_detail_changes')}</h2>
            <div className="course-change-grid subheadline digits">
              {changes.map((row) => (
                <div key={row.day}>
                  <span className="secondary" aria-label={spokenDay(row.day, locale)}>{setText(dayWeekday(row.day, locale))}</span>
                  <span className="one-line" aria-label={row.spoken}>{setLine(row.summary)}</span>
                </div>
              ))}
            </div>
          </section>
        ) : null}
        <Unfinished course={course} owner={owner} />
      </div>
      {moodle ? <MoodleSection course={course} push={nav.push} /> : null}
    </Page>
  );
}

/** The course's assignments still to hand in, or those that a pen pal shares. */
function Unfinished({ course, owner }: { course: DemoCourse; owner?: ReturnType<typeof ownerOf> }) {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const nav = useNav();
  const [marked] = IgnoredAssignments.useValue();
  const [ignored] = IgnoredCourses.useValue();
  const list = owner
    ? (demo.penPals?.find((one) => one === owner && mayRead(one, 'assignments'))?.assignments ?? []).filter(({ courseNo }) => courseNo === course.courseNo).map((shared) => {
      const [title, due] = [text(shared.title, locale), demoTime(shared.due) ?? 0];
      return { id: shared.id, title, due, page: <SharedAssignmentPage assignment={{ id: String(shared.id), title, courseName: text(course.name, locale), due, description: text(shared.description, locale) }} /> };
    }).sort((a, b) => a.due - b.due)
    : assignments(locale).filter((item) => item.courseNo === course.courseNo && !item.submitted && !marked.has(item.id) && !ignored.has(item.courseNo)).map((item) => ({ id: item.id, title: item.title, due: item.due, page: <AssignmentPage assignment={item} /> }));
  if (!list.length) return null;
  return (
    <>
      <i className="hairline course-inset" />
      <h2 className="headline course-inset">{t('course_detail_incomplete_assignments')}</h2>
      {list.map((item) => (
        <Pressable key={item.id} className="card course-assignment course-inset" aria-label={joined(item.title, t('course_detail_due_prefix', `${spokenShortDate(item.due, locale)} ${hhmm(item.due)}`))} onClick={() => nav.push(item.page)}>
          <Icon className="accent" name={sf('doc.text')} size={17} />
          <span className="course-assignment-text">
            <Wrapped>{item.title}</Wrapped>
            <span className="caption" style={{ color: item.due <= Date.now() ? 'var(--red-text)' : 'var(--text-2)' }}>{t('course_detail_due_prefix', dateTime(item.due))}</span>
          </span>
          <Disclosure />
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
    forums: () => {
      const forums = forumsOf(moodle, locale);
      // With one forum the app opens it at once.
      return forums.length === 1 ? <ForumPage forum={forums[0]} /> : <ForumsPage course={moodle} />;
    },
  };
  return (
    <div className="course-stack course-moodle">
      <i className="hairline course-inset" />
      <h2 className="headline course-inset">{t('calendar_source_moodle')}</h2>
      <div className="course-inset">
        <Rows>
          {sectionRows(moodle, read, locale).map((row) => ({
            key: row.kind,
            inset: 56,
            row: <CountRow icon={row.icon} title={t(row.title)} count={row.count} unread={row.unread} onClick={() => push(pages[row.kind]())} />,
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
  const unfold = () => {
    const page = part.current!.closest<HTMLElement>('.page-scroll')!;
    // SwiftUI first lays the open text out 4 pt shorter than the closed one: a page at its end moves back by them.
    if (page.scrollTop && page.scrollTop >= page.scrollHeight - page.clientHeight - 1) restBefore(page, 4);
    turn();
  };
  return (
    <section ref={part} className="course-summary course-inset">
      <h2 className="headline">{label}</h2>
      {open ? (
        <div className="course-summary-open">
          <MoodleText html={html} />
          <Pressable aria-label={label} onClick={turn}><Icon className="secondary" name={sf('chevron.up', 'semibold')} size={13} /></Pressable>
        </div>
      ) : (
        <Pressable className="course-summary-closed" aria-label={plainText(html)} onClick={unfold}>
          <Clamped lines={4}>{plainText(html)}</Clamped>
          <Icon className="secondary" name={sf('chevron.down', 'semibold')} size={13} />
        </Pressable>
      )}
    </section>
  );
}
