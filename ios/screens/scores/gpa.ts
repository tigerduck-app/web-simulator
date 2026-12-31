export interface Rank {
  classRank?: number;
  deptRank?: number;
  gpa?: number;
  /** Of courses of which some are still without a grade. */
  estimated?: boolean;
}
export interface Graded {
  code: string;
  credits: number;
  grade: string;
  status: string;
}
/** What the student set for the courses without a grade, by course number. */
export type Manual = Readonly<Record<string, string | undefined>>;

/** NTUST's grade points, as the app's NTUSTGradePoints. */
export const POINTS: Readonly<Record<string, number>> = {
  'A+': 4.3, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, 'C-': 1.7, D: 1, E: 0, X: 0,
};

function gpaOf(courses: Graded[], manual: Manual): number | undefined {
  let [weighted, credits] = [0, 0];
  for (const course of courses) {
    const points = POINTS[(course.status === 'graded' ? course.grade : manual[course.code]) ?? ''];
    if (points === undefined) continue;
    weighted += points * course.credits;
    credits += course.credits;
  }
  return credits ? weighted / credits : undefined;
}

/** A term the school has not ranked: what the grades so far come to, or null without any. */
export function estimate(courses: Graded[], soFar: Graded[], manual: Manual): { semester: Rank; cumulative: Rank } | null {
  const rank = (list: Graded[]): Rank => ({ gpa: gpaOf(list, manual), estimated: list.some(({ status }) => status === 'pending') });
  const semester = rank(courses);
  return semester.gpa === undefined ? null : { semester, cumulative: rank(soFar) };
}

/** As C's `%.2f`, which rounds a half to the even figure. */
export const twoPlaces = (value: number) => (value % 0.5 === 0.125 ? value - 0.005 : value).toFixed(2);
