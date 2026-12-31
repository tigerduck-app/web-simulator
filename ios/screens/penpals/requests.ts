import { useMemo } from 'react';
import { demo, demoTime, text, type DemoPenPalRequest } from '../../lib/demo';
import { useLocale, type Locale } from '../../lib/i18n';
import { phoneState } from '../../lib/phoneState';

export interface PenPalRequest {
  studentId: string;
  /** Missing on one sent by student ID, which names nobody. */
  name?: string;
  date: number;
  withdrawn: boolean;
}

/** The students whose request has been refused, cleared or withdrawn. */
const dropped = phoneState<ReadonlySet<string>>('PenPalRequests', () => new Set());
export const PenPalRequestsProvider = dropped.Provider;

const listed = (requests: DemoPenPalRequest[] = [], gone: ReadonlySet<string>, locale: Locale) =>
  requests.filter(({ studentId }) => !gone.has(studentId)).map(({ studentId, name, date, withdrawn = false }): PenPalRequest => ({
    studentId, name: text(name, locale) || undefined, date: demoTime(date)!, withdrawn,
  }));

/** The app's PenPalRequestStore for the demo account, which drops a request but accepts none. */
export function usePenPalRequests() {
  const { locale } = useLocale();
  const [gone, setGone] = dropped.useValue();
  return useMemo(() => {
    const received = listed(demo.penPalRequests?.received, gone, locale);
    return {
      received,
      sent: listed(demo.penPalRequests?.sent, gone, locale),
      /** How many still wait for an answer. */
      waiting: received.filter(({ withdrawn }) => !withdrawn).length,
      drop: (studentId: string) => setGone((all) => new Set([...all, studentId])),
    };
  }, [gone, locale, setGone]);
}
