import { useMemo } from 'react';
import { demoTime } from '../../lib/demo';
import { phoneState } from '../../lib/phoneState';
import { penPalData, useClassTables } from '../classtable/tables';

/** The pen pals page's own order, once one was moved. */
const order = phoneState<readonly string[]>('PenPalsOrder', () => []);
export const PenPalsOrderProvider = order.Provider;

/** The app's PenPalsPageOrder: ones never moved come last, by the time they paired. */
export function usePenPals() {
  const { people } = useClassTables();
  const [moved, setMoved] = order.useValue();
  return useMemo(() => {
    const paired = (id: string) => demoTime(penPalData(id)?.pairedAt) ?? 0;
    const place = (id: string) => (moved.includes(id) ? moved.indexOf(id) : moved.length);
    const penPals = people.filter(({ isPenPal }) => isPenPal).sort((a, b) => place(a.id) - place(b.id) || paired(a.id) - paired(b.id));
    return {
      penPals,
      /** Before `next`, or after everyone without one. */
      move: (id: string, next?: string) => {
        const others = penPals.map((one) => one.id).filter((one) => one !== id);
        setMoved(others.toSpliced(next ? others.indexOf(next) : others.length, 0, id));
      },
    };
  }, [people, moved, setMoved]);
}
