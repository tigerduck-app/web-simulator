import { assignmentsOf, demoTime, text, type Assignment } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { useMoodleSite, useTextLink } from '../../lib/link';
import { useNav, usePlace } from '../../lib/nav';
import { clock, monthDay, MINUTE_MS, useNow } from '../../lib/time';
import { icon, Icon } from '../../ui/Icon';
import { PushedPage } from '../../ui/Page';
import { Paragraph } from '../../ui/Paragraph';
import { Pressable } from '../../ui/Pressable';
import { Rich } from '../../ui/Rich';
import { Text } from '../../ui/Text';
import { useTables } from '../classtable/state';
import { assignmentOf, durationText, personName, saidTime, scoreOf } from './moodle';
import { Files, MoodlePage, useCourse } from './parts';

/** A course's assignments (MoodleAssignmentsScreen): what is to come by when it is due, then what is past, the latest first. */
export function AssignmentsPage() {
  const { t } = useLocale();
  const { push } = useNav();
  const { courseNo, course } = useCourse();
  const now = useNow(MINUTE_MS);
  const all = assignmentsOf(now).filter((one) => one.courseNo === courseNo);
  const rows = [...all.filter(({ due }) => due > now).sort((a, b) => a.due - b.due), ...all.filter(({ due }) => due <= now).sort((a, b) => b.due - a.due)];
  return (
    <MoodlePage title={t('course_detail_assignments_label')} path={`/mod/assign/index.php?id=${course.moodleId}`}>
      <div className="moodle-list"><div className="moodle-card">
        {rows.map(({ id, title, due, submitted }) => (
          <Pressable key={id} className="assignment-row" onClick={() => push('assignment', id)}>
            <Text of="body-large" className="two-lines">{title}</Text>
            <span className="assignment-end">
              {submitted ? <Text of="label-medium" className="good">{t('assignment_status_submitted')}</Text> : due <= now ? <Text of="label-medium" className="bad">{t('assignment_status_overdue')}</Text> : null}
              <Text of="label-medium" className="faint">{`${monthDay(due)} ${clock(due)}`}</Text>
            </span>
            <Icon name={icon('ChevronRight')} className="settings-chevron" />
          </Pressable>
        ))}
      </div></div>
    </MoodlePage>
  );
}

/** One assignment (MoodleAssignmentScreen). The app hands nothing in: its button opens Moodle, which is not drawn. */
export function AssignmentPage() {
  const { t, locale } = useLocale();
  const { of = '' } = usePlace();
  const { courseName } = useTables();
  const now = useNow(MINUTE_MS);
  const listed = assignmentsOf(now).find(({ id }) => id === of)!;
  const { assignment: { id, intro, attachments = [], submission } } = assignmentOf(of)!;
  const isSubmitted = submission?.status === 'submitted';
  const at = submission?.time === undefined ? undefined : demoTime(submission.time, now);
  const [files, written, comments, grade] = [submission?.files ?? [], text(submission?.text, locale), submission?.comments ?? [], submission?.grade];
  const words = text(intro, locale);
  const openSite = useMoodleSite();
  const openLink = useTextLink();
  const path = `/mod/assign/view.php?id=${id}`;
  const early = isSubmitted && at !== undefined ? listed.due - at : undefined;
  return (
    <PushedPage
      title="" className="moodle"
      actions={<Pressable className="icon-button" aria-label={t('action_open_in_moodle')} onClick={() => openSite(path)}><Icon name={icon('automirrored/filled/OpenInNew')} /></Pressable>}
      foot={<div className="page-foot"><Pressable className="wide-button filled" onClick={() => openSite(path)}><span><Icon name={icon('automirrored/filled/OpenInNew')} size={18} /><Text of="label-large">{t('assignment_detail_submit_on_moodle')}</Text></span></Pressable></div>}
    >
      <article className="article assignment-page">
        <header><Text of="body-medium" className="faint lines">{courseName(listed.courseNo, locale)}</Text><Paragraph of="headline-small-semibold">{listed.title}</Paragraph></header>
        <Summary assignment={listed} now={now} group={text(submission?.group?.name, locale)} isSubmitted={isSubmitted} />
        {words ? <section className="article-part"><Text of="title-small">{t('assignment_detail_description')}</Text><Rich html={words} onLink={openLink} /></section> : null}
        {attachments.length ? <section className="article-part"><Text of="title-small">{t('school_mail_attachments')}</Text><Files files={attachments} path={path} owner={`m${id}`} /></section> : null}
        <hr />
        <section className="article-part submission">
          <div className="submission-head">
            <Text of="title-small">{t('assignment_detail_submission')}</Text>
            <span className={`badge ${early === undefined ? '' : early >= 0 ? 'good' : 'bad'}`}>
              <Icon name={early === undefined ? icon('outlined/RadioButtonUnchecked') : icon('Check')} size={14} />
              <Text of="label-medium">{early === undefined ? t('assignment_detail_not_submitted') : early >= 0 ? t('assignment_detail_submitted_early', durationText(early, locale)) : t('assignment_detail_submitted_late_by', durationText(-early, locale))}</Text>
            </span>
          </div>
          {files.length || written || isSubmitted ? (
            <div className="moodle-card">
              <TimeRow label={isSubmitted ? t('assignment_detail_submitted_at') : t('assignment_detail_draft')} time={at === undefined ? '' : saidTime(at, locale)} />
              {files.length ? <Files files={files} path={path} owner={`s${id}`} /> : null}
              {written ? <div className="submission-text"><Rich html={written} onLink={openLink} /></div> : null}
            </div>
          ) : null}
          {comments.length ? (
            <div className="comments">
              <Text of="title-small" className="faint">{t('assignment_detail_comments')}</Text>
              <div className="moodle-card">
                {comments.map(({ author, time, content }, i) => (
                  <div key={i} className="comment"><Text of="label-medium" className="faint">{`${personName(text(author, locale))} · ${saidTime(demoTime(time, now), locale)}`}</Text><Rich html={text(content, locale)} isCompact onLink={openLink} /></div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
        {grade ? <GradeCard grade={grade.grade} at={grade.gradedAt && demoTime(grade.gradedAt, now)} feedback={text(grade.feedback, locale)} /> : null}
      </article>
    </PushedPage>
  );
}

const TimeRow = ({ label, time }: { label: string; time: string }) => <div className="time-row faint"><Text of="label-large">{label}</Text>{time ? <Text of="label-large">{time}</Text> : null}</div>;

function Summary({ assignment: { due }, now, group, isSubmitted }: { assignment: Assignment; now: number; group: string; isSubmitted: boolean }) {
  const { t, locale } = useLocale();
  const left = due - now;
  const [tone, words] = left >= 0 ? [isSubmitted ? 'faint' : 'urgent', t('assignment_detail_time_left', durationText(left, locale))]
    : isSubmitted ? ['faint', t('assignment_detail_due_passed')] : ['bad', t('assignment_detail_overdue_by', durationText(-left, locale))];
  const say = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === 'zh' ? 'zh-TW' : 'en-US', { ...options, timeZone: 'Asia/Taipei' }).format(due);
  return (
    <div className="moodle-card due-card">
      <div className="due-row">
        <div className={`due-day ${tone === 'bad' ? 'bad' : ''}`}><Text of="label-medium">{say({ month: 'short' })}</Text><Text of="headline-small">{monthDay(due).split('/')[1]}</Text></div>
        <div className="due-words">
          <Text of="label-medium" className="faint">{t('assignment_detail_due')}</Text>
          <Text of="title-medium">{`${say({ weekday: 'short' })} ${clock(due)}`}</Text>
          <Text of={tone === 'faint' ? 'body-medium-regular' : 'body-medium-semibold'} className={tone}>{words}</Text>
        </div>
      </div>
      {group ? <div className="due-group"><Icon name={icon('outlined/Groups')} size={18} className="faint" /><Text of="body-medium" className="faint">{t('assignment_detail_group')}</Text><Text of="title-small">{group}</Text></div> : null}
    </div>
  );
}

function GradeCard({ grade, at, feedback }: { grade?: string; at?: number | ''; feedback: string }) {
  const { t, locale } = useLocale();
  const openLink = useTextLink();
  const { value, max } = scoreOf(grade ?? '');
  return (
    <section className="article-part">
      <Text of="title-small">{t('assignment_detail_grade')}</Text>
      <div className="moodle-card grade-card">
        {grade ? <div className="score" aria-label={max ? `${value}, ${t('course_moodle_grade_out_of', max)}` : value}><Text of="display-small">{value}</Text>{max ? <Text of="title-medium" className="faint">{`/ ${max}`}</Text> : null}</div> : null}
        {at ? <TimeRow label={t('assignment_detail_graded_at')} time={saidTime(at, locale)} /> : null}
        {feedback ? <div className="grade-words"><Text of="label-medium" className="faint">{t('assignment_detail_feedback')}</Text><Rich html={feedback} onLink={openLink} /></div> : null}
      </div>
    </section>
  );
}
