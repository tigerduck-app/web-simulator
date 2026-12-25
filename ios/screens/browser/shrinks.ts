const JITTER = 4;
const NEAR_TOP = 40;

/** The app's BrowserChromeCollapse: whether the bars are small once the page has scrolled from one offset to the next. A few points, and what is near its top, change nothing. */
export const shrinks = (small: boolean, from: number, to: number) => (to - from > JITTER && to > NEAR_TOP) || (small && to - from >= -JITTER);
