import demo from '../../demo/demo.json' with { type: 'json' };
import { text, type DemoText } from '../../lib/demo.ts';
import type { Locale } from '../../lib/i18n.ts';
import { termBefore } from '../../lib/terms.ts';

export interface Rank {
  classRank: number;
  deptRank: number;
  gpa: number;
}
export interface Grade {
  code: string;
  name: string;
  credits: number;
  grade: string;
  isPassed: boolean;
}
export interface Term {
  term: string;
  semester: Rank;
  cumulative: Rank;
  grades: Grade[];
}
export type Scope = 'semester' | 'cumulative';

interface Written {
  termsAgo: number;
  semester: Rank;
  cumulative: Rank;
  courses: { code: string; name: DemoText; credits: number; grade: string; status?: string }[];
}
export const NOW = termBefore(0);
const { student, terms } = demo.scores as unknown as { student: DemoText; terms: Written[] };

export const studentOf = (locale: Locale) => text(student, locale);
/** The demo account's transcript, the first term first (DemoFeatures.report). */
export const termsOf = (locale: Locale): Term[] =>
  terms.map(({ termsAgo, semester, cumulative, courses }) => ({
    term: termBefore(termsAgo), semester, cumulative,
    grades: courses.map(({ code, name, credits, grade, status }) => ({ code, name: text(name, locale), credits, grade, isPassed: status === 'passed' })),
  })).sort((a, b) => (a.term < b.term ? -1 : 1));
export const creditsOf = (list: readonly { credits?: number }[]) => list.reduce((sum, { credits = 0 }) => sum + credits, 0);

/** A grade's color, by its letter. */
export const colorOf = ({ grade, isPassed }: Grade) => (isPassed ? '#4ecdc4' : { A: '#2ecc71', B: '#3498db', C: '#f1c40f', D: '#ff6b6b', E: '#ff6b6b', F: '#ff6b6b' }[grade[0]] ?? '#95a5a6');

const MOST = 4.3;
/** The range that the trend's axis shows: a little more than its points take (computeYDomain). */
export function rangeOf(values: readonly number[]): [low: number, high: number] {
  const [low, high] = [Math.max(0, Math.min(...values) - 0.3), Math.min(MOST, Math.max(...values) + 0.3)];
  return high - low < 0.2 ? [Math.max(0, low - 0.1), Math.min(MOST, high + 0.1)] : [low, high];
}

export interface Spot {
  x: number;
  y: number;
}
/** A line through the points that never goes past them (monotoneCubicPath). */
export function monotone(points: readonly Spot[]): string {
  if (points.length < 3) return points.map(({ x, y }, i) => `${i ? 'L' : 'M'}${x},${y}`).join('');
  const last = points.length - 1;
  const slopes = points.slice(1).map((to, i) => (to.y - points[i].y) / (to.x - points[i].x));
  const tangents = points.map((_, i) => (i === 0 ? slopes[0] : i === last ? slopes[last - 1] : slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2));
  slopes.forEach((slope, i) => {
    if (!slope) {
      tangents[i] = tangents[i + 1] = 0;
      return;
    }
    const [a, b] = [tangents[i] / slope, tangents[i + 1] / slope];
    const far = Math.hypot(a, b);
    if (far > 3) [tangents[i], tangents[i + 1]] = [(3 / far) * a * slope, (3 / far) * b * slope];
  });
  return points.slice(1).reduce((path, to, i) => {
    const from = points[i];
    const third = (to.x - from.x) / 3;
    return `${path}C${from.x + third},${from.y + tangents[i] * third},${to.x - third},${to.y - tangents[i + 1] * third},${to.x},${to.y}`;
  }, `M${points[0].x},${points[0].y}`);
}
