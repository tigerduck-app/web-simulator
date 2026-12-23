import { demo, text } from '../../lib/demo';
import { k, type Locale, type Translate } from '../../lib/i18n';
import { currentTerm, termsBefore, type Term } from '../../lib/schedule';

export interface Rank {
  classRank?: number;
  deptRank?: number;
  gpa?: number;
}
export interface Grade {
  code: string;
  name: string;
  credits: number;
  grade: string;
  passed: boolean;
  term: Term;
}
export interface TermScores {
  key: string;
  term: Term;
  semester: Rank;
  cumulative: Rank;
  courses: Grade[];
}

/** The demo transcript, oldest term first, as DemoFixture.Scores.report builds it. */
export function transcript(locale: Locale, now: number): { terms: TermScores[]; earned: number; enrolled: number } {
  const current = currentTerm(now);
  const terms = (demo.scores?.terms ?? []).map((entry) => {
    const term = termsBefore(current, entry.termsAgo);
    return {
      key: `${term.year}${term.semester}`,
      term,
      semester: entry.semester ?? {},
      cumulative: entry.cumulative ?? entry.semester ?? {},
      courses: (entry.courses ?? []).map((course): Grade => ({
        code: course.code, name: text(course.name, locale), credits: course.credits ?? 0, grade: course.grade, passed: course.status === 'passed', term,
      })),
    };
  }).sort((a, b) => a.key.localeCompare(b.key));
  const credits = (list: { credits?: number }[]) => list.reduce((sum, course) => sum + (course.credits ?? 0), 0);
  return { terms, earned: credits(terms.flatMap((term) => term.courses)), enrolled: credits(demo.courses ?? []) };
}

const half = ({ semester }: Term) => (semester === 1 ? k('score_semester_first_short') : k('score_semester_second_short'));
export const termName = (term: Term, t: Translate) => t('score_academic_year_semester', term.year, t(half(term)));
export const shortTerm = (term: Term, t: Translate) => `${term.year}-${t(half(term))}`;

/** The app's ScoreColor, by the grade's letter. */
export function gradeColor({ grade, passed }: Grade): string {
  if (passed) return 'var(--tint-teal)';
  return { A: 'var(--tint-green)', B: 'var(--tint-blue)', C: 'var(--tint-yellow)' }[grade[0]] ?? 'var(--tint-coral)';
}
