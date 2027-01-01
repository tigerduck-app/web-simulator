import type { MoodleCourse } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { demoTime } from '../../lib/demo';
import { dateTime, hhmm, spokenShortDate } from '../../lib/time';
import { Disclosure } from '../../ui/controls';
import { useJoined } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { Pressable } from '../../ui/Pressable';
import { AssignmentPage } from './AssignmentPage';
import { assignmentsOf, gradesOf, moodlePage, spokenGrade } from './moodle';
import { Clamped, MoodleList, Rows } from './parts';

export function AssignmentsPage({ course }: { course: MoodleCourse }) {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const nav = useNav();
  const grades = gradesOf(course, locale).listed;
  const now = Date.now();
  return (
    <MoodleList gradeScale title={t('course_detail_assignments_label')} page={moodlePage(`/mod/assign/index.php?id=${course.moodleId}`)}>
      <div className="moodle-inset">
        <Rows>
          {assignmentsOf(course, locale).map((item) => {
            const grade = grades.find((entry) => entry.assignment?.id === item.id);
            const handedIn = demoTime(item.moodle?.submission?.time);
            const status = item.submitted
              ? handedIn !== null && handedIn > item.due ? { text: t('assignment_status_submitted_late'), color: 'var(--tint-orange)' } : { text: t('assignment_status_submitted'), color: 'var(--tint-green)' }
              : item.due < now ? { text: t('assignment_status_overdue'), color: 'var(--red-text)' } : null;
            const points = grade?.grade ? (grade.max ? `${grade.grade} / ${grade.max}` : grade.grade) : null;
            return {
              key: item.id,
              inset: 16,
              row: (
                <Pressable
                  className="assignment-row"
                  aria-label={joined(item.title, points && spokenGrade(grade!, t), status?.text, `${spokenShortDate(item.due, locale)} ${hhmm(item.due)}`)}
                  onClick={() => nav.push(<AssignmentPage assignment={item} from={t('course_detail_assignments_label')} />)}
                >
                  <span className="assignment-text">
                    <Clamped>{item.title}</Clamped>
                    {points ? <span className="caption secondary digits">{points}</span> : null}
                  </span>
                  <span className="assignment-when caption">
                    {status ? <span className="semibold" style={{ color: status.color }}>{status.text}</span> : null}
                    <span className="secondary digits">{dateTime(item.due)}</span>
                  </span>
                  <Disclosure />
                </Pressable>
              ),
            };
          })}
        </Rows>
      </div>
    </MoodleList>
  );
}
