import type { ReactNode } from 'react';
import { HEADLINE, setLine } from '../../ui/Lines';
import './courseName.css';

/** A course's name, underlined with dashes when that day's class is an assessment. `lines`: the name as it is set, if not on one line. */
export function CourseName({ name, assessment, lines = setLine(name, HEADLINE) }: { name: string; assessment: boolean; lines?: ReactNode }) {
  // As in the app, the line belongs to a clear copy of the name that a mask cuts into dashes.
  return assessment ? <span className="assessment-name">{lines}<span className="assessment-line" aria-hidden="true">{lines}</span></span> : lines;
}
