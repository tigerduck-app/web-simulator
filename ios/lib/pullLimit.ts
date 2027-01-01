/** The app's PullLimit: so many refreshes start within a while, those of all pages together. */
const PULLS = 5;
export const PULLS_WITHIN = 30_000;

let starts: number[] = [];

/** How long the next refresh has to wait. */
export function pullWaits(now: number): number {
  starts = starts.filter((start) => now - start < PULLS_WITHIN);
  return starts.length < PULLS ? 0 : starts[0] + PULLS_WITHIN - now;
}

export function notePull(now: number): void {
  starts.push(now);
}
