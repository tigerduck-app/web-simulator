import './ribbon.css';

/** How an assignment stands. */
export type Standing = 'submitted' | 'submittedLate' | 'overdue' | 'ignored';

const SIDE = 26;
const STRIPES = Array.from({ length: Math.ceil((2 * SIDE) / 6) }, (_, i) => `M${i * 6 - SIDE} ${SIDE}l${SIDE} -${SIDE}`).join('');

/** The app's AssignmentRibbon, in the top right corner of what it lies in. What is pending has none. The demo account never gets the star of a graded one. */
export function Ribbon({ status }: { status?: Standing }) {
  if (!status) return null;
  return (
    <span className="ribbon" data-status={status} aria-hidden="true">
      <svg viewBox={`0 0 ${SIDE} ${SIDE}`}>
        <path d={`M0 0H${SIDE}V${SIDE}Z`} />
        {status === 'ignored' ? <path className="ribbon-stripes" d={STRIPES} /> : null}
      </svg>
    </span>
  );
}
