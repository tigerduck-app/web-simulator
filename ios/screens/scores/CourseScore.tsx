import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { moodleCourse, text } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { PERIODS } from '../../lib/schedule';
import { SectionHeader } from '../../ui/controls';
import { CopyFact, Fact } from '../../ui/detail';
import { Icon, sf } from '../../ui/Icon';
import { setText } from '../../ui/Lines';
import { Shrunk } from '../../ui/Shrunk';
import { useSchoolCourses, useWithdrawnCourses } from '../classtable/tables';
import { CourseBody } from '../course/CoursePage';
import { langOf } from '../mail/mailbox';
import { GradeMenu } from './GradeMenu';
import { ManualGrades } from './manual';
import { shownGrade, type Grade } from './scores';

/** The letters the school's course pages write a weekday with (the app's CourseRoster). */
const DAYS = ' MTWRFSU';
const ORDER = PERIODS.map(({ id }) => id);

/** Half of a score card's width, less what is between the name and the grade. */
const HALF = 157;

/** Shares the card out as SwiftUI does: a grade wider than half of it leaves the name as much at most, and shrinks into the rest.
    Answers for which grade it has done so. */
function useShared(head: RefObject<HTMLElement | null>, label: string): string {
  const [shared, setShared] = useState('');
  useLayoutEffect(() => {
    const card = head.current!;
    delete card.dataset.wide;
    if ((card.lastElementChild as HTMLElement).offsetWidth > HALF) card.dataset.wide = '';
    setShared(label);
  }, [head, label]);
  return shared;
}

/** The app's ScoreCourseDetailSheet. */
export default function CourseScore({ course }: { course: Grade }) {
  const { t, locale } = useLocale();
  const [manual] = ManualGrades.useValue();
  const roster = [...useSchoolCourses(course.term), ...useWithdrawnCourses(course.term)].find(({ courseNo }) => courseNo === course.code);
  const { label, color } = shownGrade(course, manual, t);
  const head = useRef<HTMLDivElement>(null);
  const shared = useShared(head, label);
  const grade = <b className="large-title bold digits" style={{ color }}><Shrunk least={0.6} fits={shared}>{label}</Shrunk></b>;
  const instructor = text(roster?.instructor, locale);
  const room = [...new Set(roster?.classroom?.split(', '))].join(', ');
  const periods = Object.entries(roster?.schedule ?? {}).flatMap(([day, ids]) => ids.toSorted((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).map((id) => DAYS[Number(day)] + id)).join(', ');
  return (
    <CourseBody title={course.name} moodle={moodleCourse(course.code)}>
      <div ref={head} className="card score-detail-head">
        <span className="score-lines">
          <h1 key={shared} className="title-2 bold lines">{setText(course.name)}</h1>
          <span className="caption">{course.term.year} {course.term.semester === 1 ? t('score_semester_first') : t('score_semester_second')}</span>
        </span>
        {course.status === 'pending' ? <GradeMenu course={course}>{grade}<Icon name={sf('chevron.up.chevron.down', 'semibold')} size={12} /></GradeMenu> : grade}
      </div>
      <div className="detail-facts">
        {roster ? <CopyFact label={t('course_detail_instructor_label')} value={instructor} hint={t('course_detail_copy_instructor')} toast={t('course_detail_instructor_copied')} /> : null}
        <CopyFact label={t('course_detail_code_label')} value={course.code} hint={t('course_detail_copy_code')} toast={t('course_detail_code_copied')} />
        <Fact label={t('course_detail_credits_label')} value={String(course.credits)} />
        {roster ? (
          <>
            {roster.capacity ? <Fact label={t('score_course_detail_enrollment_label')} value={`${roster.students ?? 0} / ${roster.capacity}`} /> : null}
            <CopyFact label={t('course_detail_location_label')} value={room} hint={t('class_table_copy_location')} toast={t('class_table_location_copied')} />
            {periods ? <Fact label={t('score_course_detail_schedule_label')} value={periods} /> : null}
          </>
        ) : null}
      </div>
      {roster ? null : (
        <div className="card score-no-roster course-inset">
          <Icon name={sf('tray')} size={17} />
          <span className="caption">{t('course_detail_no_roster')}</span>
        </div>
      )}
      {course.remark ? (
        <div className="score-remark">
          <SectionHeader title={t('score_info_note')} />
          <div className="card course-inset" lang={langOf(course.remark, locale)}>{course.remark}</div>
        </div>
      ) : null}
    </CourseBody>
  );
}
