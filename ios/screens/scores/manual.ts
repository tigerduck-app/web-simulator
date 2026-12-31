import { demo } from '../../lib/demo';
import { phoneState } from '../../lib/phoneState';
import type { Manual } from './gpa';

/** The grades the student set by hand, which the demo account starts with some of. */
export const ManualGrades = phoneState<Manual>('ManualGrades', () =>
  Object.fromEntries((demo.scores?.terms ?? []).flatMap(({ courses = [] }) => courses.flatMap(({ code, manualGrade }) => (manualGrade ? [[code, manualGrade]] : [])))));
