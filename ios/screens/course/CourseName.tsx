import { HEADLINE, setLine } from '../../ui/Lines';
import './courseName.css';

/** A course's name, underlined with dashes when that day's class is an assessment. */
export function CourseName({ name, assessment }: { name: string; assessment: boolean }) {
  const set = setLine(name, HEADLINE);
  // As in the app, the line belongs to a clear copy of the name that a mask cuts into dashes.
  return assessment ? <span className="assessment-name">{set}<span className="assessment-line" aria-hidden="true">{set}</span></span> : set;
}
