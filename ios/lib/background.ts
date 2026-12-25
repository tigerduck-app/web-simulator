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

/** Waits until nothing on the screen moves and the browser has nothing to do. */
async function quiet(): Promise<void> {
  while (window.__busy) await wait(100);
  await ('requestIdleCallback' in window ? new Promise((done) => requestIdleCallback(done)) : wait(50));
}

let fetching = false;

/** Fetches all that is left, a part and some pictures at a time, unless the visitor saves data. What does not come waits for the network. */
export async function fetchRest(): Promise<void> {
  if (fetching || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  fetching = true;
  const missing: { parts: typeof parts; pictures: typeof pictures } = { parts: [], pictures: [] };
  while (parts.length || pictures.length) {
    await quiet();
    const part = parts.shift();
    await Promise.all([
      part?.().catch(() => missing.parts.push(part)),
      ...pictures.splice(0, AT_ONCE).map((src) => new Promise((done) => Object.assign(new Image(), { onload: done, onerror: () => done(missing.pictures.push(src)), fetchPriority: 'low', src }))),
    ]);
  }
  parts.push(...missing.parts);
  pictures.push(...missing.pictures);
  fetching = false;
  if (parts.length || pictures.length) addEventListener('online', () => void fetchRest(), { once: true });
}
