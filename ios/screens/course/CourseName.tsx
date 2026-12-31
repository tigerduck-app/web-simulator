import { Fragment } from 'react';
import '../../ui/lines.css';


/** A course's name, underlined with dashes when that day's class is an assessment. */
export function CourseName({ name, assessment }: { name: string; assessment: boolean }) {
  // iOS sets a bracket apart from the Chinese before it.
  const set = name.split(/(?<=\p{Script=Han})(?=\()/u).map((part, i) => (i ? <Fragment key={i}><span className="apart" />{part}</Fragment> : part));
  return assessment ? <span className="assessment-name">{set}</span> : set;
}
