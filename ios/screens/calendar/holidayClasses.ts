import { phoneState } from '../../lib/phoneState';

/** Holidays on which the student still has class. */
export const HolidayClasses = phoneState<ReadonlySet<number>>('HolidayClasses', () => new Set());
