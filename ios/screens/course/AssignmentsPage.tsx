import type { MoodleCourse } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { demoTime } from '../../lib/demo';
import { monthDayTime } from '../../lib/time';
import { useNav } from '../../ui/NavStack';
import { Pressable } from '../../ui/Pressable';
import { AssignmentPage } from './AssignmentPage';
import { assignmentsOf, gradesOf, moodlePage, spokenGrade } from './moodle';
import { Chevron, MoodleList, Rows } from './parts';

export function AssignmentsPage({ course }: { course: MoodleCourse }) {
  const { t, locale } = useLocale();
  const nav = useNav();
  const grades = gradesOf(course, locale).listed;
  const now = Date.now();
  return (
    <MoodleList title={t('course_detail_assignments_label')} page={moodlePage(`/mod/assign/index.php?id=${course.moodleId}`)}>
      <div className="moodle-inset">
        <Rows>
          {assignmentsOf(course, locale).map((item) => {
            const grade = grades.find((entry) => entry.assignment?.id === item.id);
            const handedIn = demoTime(item.moodle?.submission?.time);
            const status = item.submitted
              ? handedIn !== null && handedIn > item.due ? { text: t('assignment_status_submitted_late'), color: 'var(--orange)' } : { text: t('assignment_status_submitted'), color: 'var(--green)' }
              : item.due < now ? { text: t('assignment_status_overdue'), color: 'var(--red)' } : null;
            const points = grade?.grade ? (grade.max ? `${grade.grade} / ${grade.max}` : grade.grade) : null;
            return {
              key: item.id,
              inset: 16,
              row: (
                <Pressable
                  className="assignment-row"
                  aria-label={[item.title, points && spokenGrade(grade!, t), status?.text, monthDayTime(item.due)].filter(Boolean).join(locale === 'zh' ? '、' : ', ')}
                  onClick={() => nav.push(<AssignmentPage assignment={item} from={t('course_detail_assignments_label')} />)}
                >
                  <span className="assignment-text">
                    <span className="lines two-lines">{item.title}</span>
                    {points ? <span className="caption secondary digits">{points}</span> : null}
                  </span>
                  <span className="assignment-when caption">
                    {status ? <span className="semibold" style={{ color: status.color }}>{status.text}</span> : null}
                    <span className="secondary digits">{monthDayTime(item.due)}</span>
                  </span>
                  <Chevron />
                </Pressable>
              ),
            };
          })}
        </Rows>
      </div>
    </MoodleList>
  );
}
