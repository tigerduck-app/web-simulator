import demo from '../../demo/demo.json' with { type: 'json' };
import { demoTime, type DemoText } from '../../lib/demo.ts';

/** An assignment that a pen pal shares, which says less than one of the student's own (PenPalAssignment). */
export interface PalAssignment {
  id: number;
  courseNo: string;
  title: DemoText;
  due: number;
  description: DemoText;
}
export const palAssignmentsOf = (now: number): PalAssignment[] =>
  (demo.penPal.assignments as unknown as (Omit<PalAssignment, 'due'> & { due: string })[]).map(({ due, ...one }) => ({ ...one, due: demoTime(due, now) }));
