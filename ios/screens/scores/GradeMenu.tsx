import type { ReactNode } from 'react';
import { useLocale } from '../../lib/i18n';
import { pickerMenu } from '../../ui/list';
import { useOverlays } from '../../ui/overlays';
import { Pressable } from '../../ui/Pressable';
import { ManualGrades } from './manual';
import { MANUAL_GRADES, manualName, type Grade } from './scores';

/** Sets the grade of a course that has none yet (the app's ManualGradeMenu). */
export function GradeMenu({ course, children }: { course: Grade; children: ReactNode }) {
  const { t } = useLocale();
  const { menu } = useOverlays();
  const [manual, setManual] = ManualGrades.useValue();
  const picked = manual[course.code] ?? '';
  const pending = t('score_grade_pending');
  const options = [{ value: '', label: pending }, ...MANUAL_GRADES.map((value) => ({ value, label: manualName(value, t) }))];
  return (
    <Pressable
      className="score-pick"
      aria-haspopup="menu"
      aria-label={`${course.name}, ${t('desktop_score_grade_column')}`}
      aria-description={picked ? `${pending}, ${manualName(picked, t)}` : pending}
      onClick={(event) => menu(event.currentTarget, pickerMenu(options, picked, (grade) => setManual((all) => ({ ...all, [course.code]: grade || undefined }))))}
    >
      {children}
    </Pressable>
  );
}
