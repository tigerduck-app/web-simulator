import { seen } from './seen';

/** What nobody has asked for yet, the nearest first. */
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

/** Moves the parts that are named from now on before the rest, once the returned function is called. */
export function newOnesFirst(): () => void {
  const before = new Set(parts);
  return () => {
    const isNew = (part: (typeof parts)[number]) => !before.has(part);
    parts.splice(0, parts.length, ...parts.filter(isNew), ...parts.filter((part) => !isNew(part)));
  };
}

/** So many pictures are fetched at a time. */
const AT_ONCE = 8;

/** Waits until nothing on the phone moves, the browser has nothing to do and the phone is seen. */
async function quiet(): Promise<void> {
  await seen();
  while (window.__busy) await wait(100);
  await ('requestIdleCallback' in window ? new Promise((done) => requestIdleCallback(done)) : wait(50));
  await seen();
}

let fetching = false;

/** Fetches all that is left, a part and some pictures at a time, unless the visitor saves data. What does not come is left to the page that needs it, and without a network all waits for one. */
export async function fetchRest(): Promise<void> {
  if (fetching || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  fetching = true;
  const failed = <T>(queue: T[], one: T) => {
    if (!navigator.onLine) queue.push(one);
  };
  while (navigator.onLine && (parts.length || pictures.length)) {
    await quiet();
    const part = parts.shift();
    await Promise.all([
      part?.().catch(() => failed(parts, part)),
      ...pictures.splice(0, AT_ONCE).map((src) => new Promise((done) => Object.assign(new Image(), { onload: done, onerror: () => done(failed(pictures, src)), fetchPriority: 'low', src }))),
    ]);
  }
  fetching = false;
  if (parts.length || pictures.length) addEventListener('online', fetchRest, { once: true });
}
