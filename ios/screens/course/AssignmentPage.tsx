import { use, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import { useReadsSubmission, type Assignment } from '../../lib/assignments';
import { demoTime, moodleCourse, text } from '../../lib/demo';
import { k, useLocale, type Locale, type Translate } from '../../lib/i18n';
import { fullDateTime, monthShort, spokenDateTime, tagOf, taipei, useNow, weekdayTime } from '../../lib/time';
import { useBrowser } from '../browser/Browser';
import { useCourseName, useOwnCourses } from '../classtable/tables';
import { useReadsInbox } from '../inbox/items';
import { PrimaryButton } from '../../ui/controls';
import { Icon, sf } from '../../ui/Icon';
import { han } from '../../ui/Lines';
import { useNav } from '../../ui/NavStack';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SheetCourseName, useOpenCourse } from './CourseSheet';
import { displayName, gradesOf, moodlePage, scoreOf } from './moodle';
import { Back, fileRows, MoodleText, Rows, Title, Wrapped } from './parts';

const MINUTE = 60;

/** The app's `Duration.units(allowed: [.days, .hours, .minutes], width: .abbreviated, maximumUnitCount: 2)`. */
function duration(ms: number, locale: Locale): string {
  let left = Math.floor(Math.max(ms / 1000, MINUTE));
  const tag = tagOf(locale);
  const parts: string[] = [];
  for (const [unit, seconds] of [['day', 86_400], ['hour', 3600], ['minute', MINUTE]] as const) {
    const count = Math.floor(left / seconds);
    left -= count * seconds;
    if (count && parts.length < 2) parts.push(new Intl.NumberFormat(tag, { style: 'unit', unit, unitDisplay: 'short' }).format(count));
  }
  return new Intl.ListFormat(tag, { type: 'unit', style: 'short' }).format(parts);
}

/** iOS leaves less between the figures and the Chinese of a date than in other texts. */
const Dated = ({ children }: { children: string }) => (
  <span className="dated">{children.split(/((?<!\d)\d+(?=\p{Script=Han}))/u).map((part, i) => (i % 2 ? <span key={i}>{part}</span> : part))}</span>
);

function deadline(due: number, submitted: boolean, now: number, t: Translate, locale: Locale) {
  if (due >= now) return { text: t('assignment_detail_time_left', duration(due - now, locale)), color: submitted ? 'var(--text-2)' : 'var(--tint-orange)', strong: !submitted, overdue: false };
  if (submitted) return { text: t('assignment_detail_due_passed'), color: 'var(--text-2)', strong: false, overdue: false };
  return { text: t('assignment_detail_overdue_by', duration(now - due, locale)), color: 'var(--red-text)', strong: true, overdue: true };
}

function badge(due: number, submitted: boolean, at: number | null, t: Translate, locale: Locale) {
  if (!submitted) return { text: t('assignment_detail_not_submitted'), color: 'var(--text-2)', icon: sf('circle', 'bold') };
  const icon = sf('checkmark', 'bold');
  if (at === null) return { text: t('assignment_status_submitted'), color: 'var(--tint-green)', icon };
  return at > due
    ? { text: t('assignment_detail_submitted_late_by', duration(at - due, locale)), color: 'var(--tint-orange)', icon }
    : { text: t('assignment_detail_submitted_early', duration(due - at, locale)), color: 'var(--tint-green)', icon };
}

/** An assignment of Moodle's: what it asks for, what was handed in, and what it got. `atGrade`: opens where the grade begins. */
export function AssignmentPage({ assignment, from, atGrade }: { assignment: Assignment; from?: string; atGrade?: boolean }) {
  const { t, locale } = useLocale();
  const open = useBrowser();
  const now = useNow();
  const { due, submitted, moodle } = assignment;
  useReadsInbox(['assignment', 'graded'], assignment.id);
  useReadsSubmission(assignment.id);
  const ownName = useCourseName(assignment);
  const courseName = use(SheetCourseName) ?? ownName;
  const held = useOwnCourses().find((one) => one.courseNo === assignment.courseNo);
  const openCourse = useOpenCourse();
  const { popToRoot } = useNav();
  // In a sheet the page came from the course, and goes back to it.
  const toCourse = useSheet() ? popToRoot : () => openCourse(held ?? { courseNo: assignment.courseNo, name: assignment.courseName });
  const page = moodlePage(`/mod/assign/view.php?id=${moodle?.cmid ?? ''}`);
  const submission = moodle?.submission;
  const at = submitted ? demoTime(submission?.time) : null;
  const handsIn = !moodle?.noSubmissions;
  const left = deadline(due, submitted || !handsIn, now, t, locale);
  const mark = badge(due, submitted, at, t, locale);
  const course = moodleCourse(assignment.courseNo);
  const reported = course && gradesOf(course, locale).listed.find((grade) => grade.assignment?.id === assignment.id);
  const intro = text(moodle?.intro, locale);
  const draft = text(submission?.text, locale);
  const files = submission?.files ?? [];
  const handedIn = files.length > 0 || draft !== '' || at !== null;
  const modified = demoTime(submission?.time);
  const graded = submission?.grade;
  const points = graded?.grade ? scoreOf(graded.grade) : !submission && reported?.grade ? { value: reported.grade, max: reported.max } : null;
  const feedback = graded ? text(graded.feedback, locale) : submission ? '' : reported?.feedback;
  const comments = submission?.comments ?? [];
  const grade = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const scroller = grade.current?.closest('.page-scroll');
    if (atGrade && scroller) scroller.scrollTop += grade.current!.getBoundingClientRect().top - scroller.getBoundingClientRect().top - parseFloat(getComputedStyle(scroller).paddingTop);
  }, [atGrade]);

  return (
    <Page
      title=""
      heading="none"
      leading={<Back to={from} />}
      className="moodle-article assignment"
      overlay={handsIn ? (
        <div className="assignment-submit">
          <PrimaryButton title={t('assignment_detail_submit_on_moodle')} onClick={() => open(page)} />
        </div>
      ) : undefined}
    >
      <header className="assignment-head">
        <Pressable className="assignment-course" onClick={toCourse}><Wrapped className="subheadline secondary">{courseName}</Wrapped></Pressable>
        <Title className="title-2 bold">{assignment.title}</Title>
      </header>
      <div className="card assignment-summary">
        <div className="assignment-due">
          <span className="assignment-day" data-overdue={left.overdue ? '' : undefined}>
            <span className="caption semibold"><Dated>{monthShort(due, locale)}</Dated></span>
            <span className="title-1 bold digits rounded">{taipei(due).day}</span>
          </span>
          <span className="assignment-due-text">
            <span className="caption secondary">{t('assignment_detail_due')}</span>
            <span className="title-3 semibold digits">{han(weekdayTime(due, locale))}</span>
            <span className="footnote digits" style={{ color: left.color, fontWeight: left.strong ? 'var(--semibold)' : 400 }}>{left.text}</span>
          </span>
        </div>
        {submission?.group ? (
          <>
            <i className="hairline" />
            <div className="assignment-group">
              <span className="subheadline secondary"><Icon name={sf('person.2')} size={15} />{t('assignment_detail_group')}</span>
              <span className="headline">{text(submission.group.name, locale)}</span>
            </div>
          </>
        ) : null}
      </div>
      {intro ? <Part title={t('assignment_detail_description')}><MoodleText html={intro} /></Part> : null}
      {moodle?.attachments?.length ? (
        <Part title={t('school_mail_attachments')}>
          <Rows>{fileRows(moodle.attachments, `module-${moodle.cmid}`, page)}</Rows>
        </Part>
      ) : null}
      {handsIn ? <><i className="hairline" />
      <Part
        title={t('assignment_detail_submission')}
        trailing={
          <span className="assignment-badge footnote semibold digits" style={{ color: mark.color, background: `rgb(from ${mark.color} r g b / calc(alpha * 0.16))` }}>
            <Icon name={mark.icon} size={11} />
            {mark.text}
          </span>
        }
      >
        {handedIn ? (
          <div className="card moodle-rows" data-only={files.length || draft ? undefined : ''}>
            <TimeRow inset label={t(submitted ? k('assignment_detail_submitted_at') : k('assignment_detail_draft'))} time={modified} locale={locale} />
            {fileRows(files, `submission-${assignment.id}`, page).map(({ key, inset, row }, index) => (
              <div key={key}>
                {index ? <i className="hairline" style={{ marginLeft: inset }} /> : null}
                {row}
              </div>
            ))}
            {draft ? (
              <>
                {files.length ? <i className="hairline" style={{ marginLeft: 56 }} /> : null}
                <MoodleText className="assignment-online" html={draft} />
              </>
            ) : null}
          </div>
        ) : null}
        {comments.length ? (
          <section ref={toWholePoint} className="assignment-comments">
            <h3 className="subheadline semibold secondary">{t('assignment_detail_comments')}</h3>
            <Rows>
              {comments.map((comment, index) => ({
                key: index,
                inset: 16,
                row: (
                  <div className="assignment-comment">
                    <span className="caption secondary digits one-line">{`${displayName(text(comment.author, locale))} · ${fullDateTime(demoTime(comment.time) ?? 0)}`}</span>
                    <MoodleText html={text(comment.content, locale)} />
                  </div>
                ),
              }))}
            </Rows>
          </section>
        ) : null}
      </Part></> : null}
      {points || feedback ? (
        <Part ref={grade} title={t('assignment_detail_grade')} className="assignment-graded">
          <div className="card assignment-grade">
            {points ? (
              <div className="assignment-score">
                <span className="digits rounded">{points.value}</span>
                {points.max ? <span className="title-3 secondary digits rounded">/ {points.max}</span> : null}
              </div>
            ) : null}
            {graded?.gradedAt ? <TimeRow label={t('assignment_detail_graded_at')} time={demoTime(graded.gradedAt)} locale={locale} /> : null}
            {feedback ? (
              <>
                <i className="hairline" />
                <div className="assignment-feedback">
                  <span className="footnote secondary">{t('assignment_detail_feedback')}</span>
                  <MoodleText html={feedback} />
                </div>
              </>
            ) : null}
          </div>
        </Part>
      ) : null}
    </Page>
  );
}

/** A LazyVStack, as the comments' is, is as high as the next whole point. */
const toWholePoint = (part: HTMLElement | null) => {
  if (!part) return;
  const high = parseFloat(getComputedStyle(part.lastElementChild!).height);
  part.style.paddingBottom = `${Math.ceil(high - 0.2) - high}px`;
};

function Part({ ref, title, trailing, className, children }: { ref?: Ref<HTMLElement>; title: string; trailing?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section ref={ref} className={className ? `assignment-part ${className}` : 'assignment-part'}>
      <div className="assignment-part-head">
        <h2 className="headline">{title}</h2>
        {trailing}
      </div>
      {children}
    </section>
  );
}

function TimeRow({ label, time, locale, inset }: { label: string; time: number | null; locale: Locale; inset?: boolean }) {
  return (
    <div className="assignment-time footnote secondary" data-inset={inset ? '' : undefined}>
      <span>{label}</span>
      {time === null ? null : <span className="digits" aria-label={spokenDateTime(time, locale)}>{fullDateTime(time)}</span>}
    </div>
  );
}
