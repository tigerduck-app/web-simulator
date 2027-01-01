import { useLocale } from '../../lib/i18n';
import type { BarItem } from '../../ui/bar';
import { setText } from '../../ui/Lines';
import { usePopover } from '../../ui/Popover';
import { Pressable } from '../../ui/Pressable';
import { POINTS } from './gpa';
import { gradeColor } from './scores';
import './gradeScale.css';

/** The scores that get each grade, as in the app's NTUSTGradePoints. */
const SCORES: Readonly<Record<string, string>> = {
  'A+': '90–100', A: '85–89', 'A-': '80–84', 'B+': '77–79', B: '73–76', 'B-': '70–72', 'C+': '67–69', C: '63–66', 'C-': '60–62', D: '50–59', E: '1–49', X: '0',
};

/** The three bars of the app's GradeScaleGlyph. */
const Glyph = () => <span className="scale-glyph"><i /><i /><i /></span>;

/** The app's GradeScaleTable. */
function GradeScaleTable() {
  return (
    <div className="scale subheadline digits" role="list">
      {Object.entries(POINTS).map(([letter, points]) => (
        <div key={letter} role="listitem" aria-label={`${letter}, ${points.toFixed(1)}, ${SCORES[letter]}`} style={{ ['--grade' as string]: gradeColor(letter) }}>
          <b>{letter}</b>
          <span className="scale-bar"><i style={{ width: `${(100 * points) / 4.3}%` }} /></span>
          <span>{setText(points.toFixed(1))}</span>
          <span className="secondary">{setText(SCORES[letter])}</span>
        </div>
      ))}
    </div>
  );
}

function useGradeScale(): { label: string; show: (button: Element) => void } {
  const { t } = useLocale();
  const popover = usePopover();
  const label = t('score_grade_scale');
  return { label, show: (button) => popover(button, label, <GradeScaleTable />) };
}

/** The app's GradeScaleButton in a page's header. */
export function GradeScaleButton() {
  const { label, show } = useGradeScale();
  return <Pressable press="glass" className="header-circle glass" aria-label={label} aria-haspopup="dialog" onClick={(event) => show(event.currentTarget)}><Glyph /></Pressable>;
}

/** And in a toolbar. */
export function useGradeScaleItem(): BarItem {
  const { label, show } = useGradeScale();
  return { label, glyph: <Glyph />, menu: 'dialog', onClick: show };
}
