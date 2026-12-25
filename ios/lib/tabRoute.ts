import { createContext } from 'react';
import type { Feature } from '../features';

/** Shows the tab of a feature that has one in the bar, and tells whether it has. */
export const TabRoute = createContext<(id: Feature) => boolean>(() => false);
