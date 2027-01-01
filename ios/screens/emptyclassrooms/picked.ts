import { phoneState } from '../../lib/phoneState';

/** The building the student last picked, which the page shows again, and the order they moved the buildings into. */
export const BuildingChoice = phoneState<{ picked: string | null; order: readonly string[] }>('BuildingChoice', () => ({ picked: null, order: [] }));
