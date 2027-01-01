import { demo, text } from '../../lib/demo';
import { k, type Locale, type Translate } from '../../lib/i18n';
import { currentTerm, termsBefore, type Term } from '../../lib/schedule';
import { sf, type Symbol } from '../../ui/Icon';
import { estimate, POINTS, twoPlaces, type Graded, type Manual, type Rank } from './gpa';

export interface Grade extends Graded {
  name: string;
  status: 'graded' | 'pending' | 'passed' | 'withdrew' | 'exempted';
  notCounted: boolean;
  dimension?: string;
  distance: boolean;
  remark: string;
  term: Term;
}
export interface TermScores {
  key: string;
  term: Term;
  courses: Grade[];
  /** What the GPA trend shows of it: nothing before a course has a grade. */
  point: { semester: Rank; cumulative: Rank } | null;
}

export const creditsOf = (courses: { credits?: number }[]) => courses.reduce((sum, { credits = 0 }) => sum + credits, 0);

/** The demo transcript, oldest term first, as DemoFixture.Scores.report builds it. */
export function transcript(locale: Locale, now: number, manual: Manual): { terms: TermScores[]; earned: number; enrolled: number } {
  const current = currentTerm(now);
  const soFar: Grade[] = [];
  const terms = (demo.scores?.terms ?? []).toSorted((a, b) => b.termsAgo - a.termsAgo).map((entry): TermScores => {
    const term = termsBefore(current, entry.termsAgo);
    const courses = (entry.courses ?? []).map((course): Grade => ({
      code: course.code, name: text(course.name, locale), credits: course.credits ?? 0, grade: course.grade, status: (course.status ?? 'graded') as Grade['status'],
      notCounted: course.creditType === 'not_counted', dimension: course.dimension, distance: course.distanceLearning ?? false, remark: course.remark ?? '', term,
    }));
    soFar.push(...courses);
    const { semester, cumulative = semester } = entry;
    return { key: `${term.year}${term.semester}`, term, courses, point: semester ? { semester, cumulative: cumulative! } : estimate(courses, soFar, manual) };
  });
  // A grade of the current term leaves its credits under enrolled, and C- is the lowest that passes.
  const earned = soFar.filter(({ term, status, notCounted, grade }) =>
    (term.year !== current.year || term.semester !== current.semester) && ['graded', 'passed', 'exempted'].includes(status) && !notCounted && !(POINTS[grade] < POINTS['C-']));
  return { terms, earned: creditsOf(earned), enrolled: creditsOf(demo.courses ?? []) };
}

const half = ({ semester }: Term) => (semester === 1 ? k('score_semester_first_short') : k('score_semester_second_short'));
export const termName = (term: Term, t: Translate) => t('score_academic_year_semester', term.year, t(half(term)));
export const shortTerm = (term: Term, t: Translate) => `${term.year}-${t(half(term))}`;

/** The app's GPAText: an estimated one has a star, which VoiceOver says in a word. */
export function gpaText({ gpa, estimated }: Rank, t: Translate): { shown: string; spoken: string } {
  const number = twoPlaces(gpa!);
  return estimated ? { shown: `${number}*`, spoken: `${number}, ${t('score_gpa_provisional')}` } : { shown: number, spoken: number };
}

/** The app's ScoreColor, by the grade's letter. */
export const gradeColor = (grade: string) => ({ A: 'var(--tint-green)', B: 'var(--tint-blue)', C: 'var(--tint-yellow)', D: 'var(--tint-coral)', E: 'var(--tint-coral)' }[grade[0]] ?? 'var(--text)');

/** What a pending course's menu offers after "pending". */
export const MANUAL_GRADES = [...Object.keys(POINTS), 'withdrew'];
export const manualName = (grade: string, t: Translate) => (grade === 'withdrew' ? t('score_grade_withdrew') : grade);

/** A grade as the pages show it: a pending one as the student set it by hand. */
export function shownGrade({ status, grade, code }: Grade, manual: Manual, t: Translate): { label: string; color: string; icon?: Symbol } {
  const picked = manual[code];
  switch (status) {
    case 'pending': return { label: picked ? manualName(picked, t) : t('score_grade_pending'), color: picked && picked !== 'withdrew' ? gradeColor(picked) : 'var(--tint-grey)', icon: sf('hourglass') };
    case 'withdrew': return { label: t('score_grade_withdrew'), color: 'var(--tint-grey)', icon: sf('xmark.circle') };
    case 'exempted': return { label: t('score_grade_exempted'), color: 'var(--tint-sky)', icon: sf('checkmark.seal') };
    case 'passed': return { label: t('score_grade_passed'), color: 'var(--tint-teal)', icon: sf('checkmark') };
    default: return { label: grade, color: gradeColor(grade) };
  }
}
