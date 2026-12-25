import { useRef } from 'react';
import type { MoodleCourse } from '../../lib/demo';
import { useFold } from '../../lib/fold';
import { useLocale } from '../../lib/i18n';
import { useBrowser } from '../browser/Browser';
import { ContextMenu } from '../../ui/ContextMenu';
import { Disclosure } from '../../ui/controls';
import { Icon, sf } from '../../ui/Icon';
import { useNav } from '../../ui/NavStack';
import { Pressable } from '../../ui/Pressable';
import { AssignmentPage } from './AssignmentPage';
import { gradesOf, moodlePage, spokenGrade, type Grade } from './moodle';
import { Clamped, FILE_INSET, MoodleList, MoodleText, OPEN_ICON, Rows } from './parts';

export function GradesPage({ course }: { course: MoodleCourse }) {
  const { t, locale } = useLocale();
  const open = useBrowser();
  const { total, listed } = gradesOf(course, locale);
  const held = useRef<string>(undefined);
  return (
    <MoodleList title={t('course_detail_moodle_grades_label')} page={moodlePage(`/grade/report/user/index.php?id=${course.moodleId}`)}>
      {/* The whole list is one cell, which lifts whichever row is held. */}
      <ContextMenu
        sections={() => {
          const page = listed.find((grade) => String(grade.id) === held.current)?.page;
          return page ? [{ items: [{ label: t('action_open_in_moodle'), icon: OPEN_ICON, onSelect: () => open(page) }] }] : [];
        }}
      >
        <div className="grades" onPointerDownCapture={(event) => (held.current = (event.target as Element).closest<HTMLElement>('[data-grade]')?.dataset.grade)}>
          {total ? (
            <div className="card grade-total">
              <span className="caption secondary">{t('score_credit_total')}</span>
              <span className="grade-total-line">
                <span className="title-2 semibold rounded digits">{total.grade}</span>
                {total.max ? <span className="caption secondary digits">/ {total.max}</span> : null}
              </span>
            </div>
          ) : null}
          <Rows>
            {listed.map((grade) => ({
              key: grade.id,
              inset: FILE_INSET,
              row: <div data-grade={grade.id}><GradeRow grade={grade} /></div>,
            }))}
          </Rows>
        </div>
      </ContextMenu>
    </MoodleList>
  );
}

/** An activity's grade. It opens its assignment, or unfolds what the teacher wrote. */
function GradeRow({ grade }: { grade: Grade }) {
  const { t } = useLocale();
  const nav = useNav();
  const part = useRef<HTMLDivElement>(null);
  const [open, turn] = useFold(part);
  const { assignment, feedback } = grade;
  const spoken = spokenGrade(grade, t);
  const line = (
    <span className="grade">
      <span className="grade-line">
        <span className="grade-icon"><Icon name={grade.symbol} size={17} /></span>
        <span className="grade-name">
          <Clamped>{grade.name}</Clamped>
          {feedback ? <Icon className="secondary" name={sf('text.bubble')} size={12} /> : null}
        </span>
        <span className="grade-points">
          <span className="title-3 semibold digits" style={grade.grade === null ? { color: 'var(--text-2)' } : undefined}>{grade.grade ?? '—'}</span>
          {grade.max ? <span className="caption secondary digits">/ {grade.max}</span> : null}
        </span>
      </span>
      {assignment ? <Disclosure /> : null}
    </span>
  );
  if (assignment) return <Pressable className="moodle-button" aria-label={grade.name} aria-description={spoken} onClick={() => nav.push(<AssignmentPage assignment={assignment} from={t('course_detail_moodle_grades_label')} />)}>{line}</Pressable>;
  if (!feedback) return <div className="moodle-button">{line}</div>;
  return (
    <div ref={part} className="moodle-button">
      <Pressable className="moodle-button" aria-label={grade.name} aria-description={spoken} aria-expanded={open} onClick={turn}>{line}</Pressable>
      {open ? <div className="grade-feedback"><MoodleText html={feedback} /></div> : null}
    </div>
  );
}
