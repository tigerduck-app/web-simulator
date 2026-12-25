import { phoneState } from '../../lib/phoneState';

/** The building the student last picked, which the page shows again. */
export const PickedBuilding = phoneState<string | null>('PickedBuilding', () => null);
