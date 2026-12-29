import { seen } from './seen';

/** What nobody has asked for yet. */
const parts: (() => Promise<unknown>)[] = [];
const pictures: string[] = [];

export const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Has the background fetch a part. */
export function partLater(bring: () => Promise<unknown>): void {
  parts.push(bring);
}

/** Has the background fetch pictures too. */
export function picturesLater(urls: readonly string[]): void {
  pictures.push(...urls);
}

/** So many pictures are fetched at a time. */
const AT_ONCE = 48;

/** Waits until nothing on the phone moves, the browser has nothing to do and the phone is seen. */
async function quiet(): Promise<void> {
  await seen();
  while (window.__busy) await wait(100);
  await ('requestIdleCallback' in window ? new Promise((done) => requestIdleCallback(done)) : wait(50));
  await seen();
}

let fetching = false;

/** Fetches all that is left, unless the visitor saves data: the code of every page at once, so that none is waited for, then the pictures. What does not come is left to the page that needs it, and without a network all waits for one. */
export async function fetchRest(): Promise<void> {
  if (fetching || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  fetching = true;
  const failed = <T>(queue: T[], one: T) => {
    if (!navigator.onLine) queue.push(one);
  };
  while (navigator.onLine && (parts.length || pictures.length)) {
    await quiet();
    // A part may name others, which come next.
    if (parts.length) await Promise.all(parts.splice(0).map((part) => part().catch(() => failed(parts, part))));
    else await Promise.all(pictures.splice(0, AT_ONCE).map((src) => new Promise((done) => Object.assign(new Image(), { onload: done, onerror: () => done(failed(pictures, src)), fetchPriority: 'low', src }))));
  }
  fetching = false;
  if (parts.length || pictures.length) addEventListener('online', fetchRest, { once: true });
}
