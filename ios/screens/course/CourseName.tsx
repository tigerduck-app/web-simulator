import type { CSSProperties, ReactNode } from 'react';
import { underline } from '../../lib/underline';
import { HEADLINE, setLine } from '../../ui/Lines';
import './courseName.css';

/** A course's name, underlined with dashes when that day's class is an assessment. `lines`: the name as it is set, if not on one line, each with its own `dashesOf`. */
export function CourseName({ name, assessment, lines = setLine(name, HEADLINE) }: { name: string; assessment: boolean; lines?: ReactNode }) {
  // As in the app, the line belongs to a clear copy of the name that a mask cuts into dashes.
  return assessment ? <span className="assessment-name">{lines}<span className="assessment-line" style={dashesOf(name, 17)} aria-hidden="true">{lines}</span></span> : lines;
}

/** Where the dashes lie under a line, for the style sheets. */
export function dashesOf(text: string, size: number, weight: 500 | 600 = 600, spread = 2): CSSProperties {
  const { under, rows } = underline(text, size, weight, spread);
  return { '--under': under, '--rows': rows } as CSSProperties;
}
