import { Icon, sf } from './Icon';
import './ribbon.css';

/** How an assignment stands. */
export type Standing = 'submitted' | 'submittedLate' | 'overdue' | 'ignored';

const SIDE = 26;
const STRIPES = Array.from({ length: Math.ceil((2 * SIDE) / 6) }, (_, i) => `M${i * 6 - SIDE} ${SIDE}l${SIDE} -${SIDE}`).join('');

/** The app's AssignmentRibbon, in the top right corner of what it lies in, with a star on a graded one. What is pending has none until it is graded. */
export function Ribbon({ status, graded }: { status?: Standing; graded?: boolean }) {
  if (!status && !graded) return null;
  return (
    <span className="ribbon" data-status={status} aria-hidden="true">
      <svg viewBox={`0 0 ${SIDE} ${SIDE}`}>
        <path d={`M0 0H${SIDE}V${SIDE}Z`} />
        {status === 'ignored' ? <path className="ribbon-stripes" d={STRIPES} /> : null}
      </svg>
      {graded ? <Icon name={sf('star.fill')} size={8} /> : null}
    </span>
  );
}
