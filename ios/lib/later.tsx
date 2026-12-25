import { lazy, useState, type ComponentType } from 'react';
import { busy } from './springs';

/** What nobody has asked for yet, the nearest first. */
const parts: (() => Promise<unknown>)[] = [];
const pictures: string[] = [];
/** A style did not come. The build's loader asks for each only once, so its page would stand there without it. */
let unstyled = false;
/** What the background fetches now. The loader waits for a style only the first time it is asked for, so a page waits for this too. */
let coming: Promise<unknown> = Promise.resolve();

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** A new start that did not bring a part is not tried again at once, or the phone would start for ever. */
const hasJustStartedAnew = () => performance.now() < 60_000 && performance.getEntriesByType('navigation').some((entry) => (entry as PerformanceNavigationTiming).type === 'reload');

/** Loads a part that a page waits for, however long it takes. What a new deployment took away comes only with a new start. */
async function insist<T>(bring: () => Promise<T>): Promise<T> {
  for (let tries = 1; ; tries += 1) {
    const [part] = await Promise.all([unstyled ? undefined : bring().catch(() => undefined), coming.catch(() => {})]);
    if (part && !unstyled) return part;
    if ((unstyled || tries > 1) && !hasJustStartedAnew() && (await fetch(location.href, { cache: 'no-store' }).then(({ ok }) => ok, () => false))) location.reload();
    await wait(1000);
  }
}

/**
 * A part whose code comes when it is needed, or before that in the background. Once it is here it draws at once, where React's
 * `lazy` shows nothing for a moment although the code is there.
 */
export function later<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> & { fetch: () => Promise<unknown> } {
  let ready: ComponentType<P> | undefined;
  const bring = async () => {
    try {
      return await load();
    } catch (error) {
      unstyled ||= String(error).includes('preload CSS');
      throw error;
    }
  };
  const fetch = async () => {
    if (ready) return { default: ready };
    busy(1);
    const before = new Set(parts);
    try {
      return { default: (ready = await insist(bring)) };
    } finally {
      busy(-1);
      // What the open page leads to comes before the rest.
      const isNew = (part: (typeof parts)[number]) => !before.has(part);
      parts.splice(0, parts.length, ...parts.filter(isNew), ...parts.filter((part) => !isNew(part)));
    }
  };
  // It is ready only with its style, or a page that is drawn again meanwhile would stand there without.
  parts.push(async () => (ready = await bring()));
  const Lazy = lazy(fetch) as unknown as ComponentType<P>;
  function Later(props: P) {
    const [Part] = useState(() => ready ?? Lazy);
    return <Part {...props} />;
  }
  return Object.assign(Later, { fetch });
}

/** Has the background fetch pictures too. */
export function picturesLater(urls: readonly string[]): void {
  pictures.push(...urls);
}

/** So many pictures are fetched at a time. */
const AT_ONCE = 8;

/** Waits until nothing on the screen moves and the browser has nothing to do. */
async function quiet(): Promise<void> {
  do await ('requestIdleCallback' in window ? new Promise((done) => requestIdleCallback(done)) : wait(50));
  while (window.__busy);
}

async function fetchParts(): Promise<void> {
  while (parts.length) {
    await quiet();
    const part = parts.shift();
    try {
      await (coming = part?.() ?? Promise.resolve());
    } catch (error) {
      parts.unshift(part!);
      throw error;
    }
  }
}

async function fetchPictures(): Promise<void> {
  while (pictures.length) {
    await quiet();
    await Promise.all(pictures.splice(0, AT_ONCE).map((src) => new Promise((done) => Object.assign(new Image(), { onload: done, onerror: done, fetchPriority: 'low', src }))));
  }
}

let fetching = false;

/** Fetches all that is left, one part after another and some pictures beside it, unless the visitor saves data. Without a network it stops until there is one. */
export async function fetchRest(): Promise<void> {
  if (fetching || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  fetching = true;
  try {
    await Promise.all([fetchParts(), fetchPictures()]);
    // Those that the last parts named.
    await fetchPictures();
  } catch {
    addEventListener('online', () => void fetchRest(), { once: true });
  } finally {
    fetching = false;
  }
}
