import { useMemo } from 'react';
import { phoneState } from '../../lib/phoneState';

export interface Block {
  studentId: string;
  name?: string;
}

const blocks = phoneState<readonly Block[]>('PenPalBlocks', () => []);
export const PenPalBlocksProvider = blocks.Provider;

/** The app's DemoPenPalBlocks: whom the demo account has blocked, the last one on top. */
export function usePenPalBlocks() {
  const [blocked, setBlocked] = blocks.useValue();
  return useMemo(() => {
    const without = (all: readonly Block[], studentId: string) => all.filter((one) => one.studentId !== studentId);
    return {
      blocked,
      block: (studentId: string, name?: string) => setBlocked((all) => [{ studentId, name }, ...without(all, studentId)]),
      unblock: (studentId: string) => setBlocked((all) => without(all, studentId)),
    };
  }, [blocked, setBlocked]);
}
