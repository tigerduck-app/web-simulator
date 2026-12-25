import { lazy, useState, type ComponentType } from 'react';
import { busy } from './springs';

/** What nobody has asked for yet, the nearest first. */
const queue: (() => Promise<unknown>)[] = [];

/**
 * A part whose code comes when it is needed, or before that in the background. Once it is here it draws at once, where React's
 * `lazy` shows nothing for a moment although the code is there.
 */
export function later<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> & { fetch: () => Promise<unknown> } {
  let ready: ComponentType<P> | undefined;
  const bring = async () => (ready ??= await load());
  const fetch = async () => {
    if (ready) return { default: ready };
    busy(1);
    const named = queue.length;
    try {
      return { default: await bring() };
    } finally {
      busy(-1);
      // What the open page leads to comes before the rest.
      queue.unshift(...queue.splice(named));
    }
  };
  queue.push(bring);
  const Lazy = lazy(fetch) as unknown as ComponentType<P>;
  function Later(props: P) {
    const [Part] = useState(() => ready ?? Lazy);
    return <Part {...props} />;
  }
  return Object.assign(Later, { fetch });
}

/** Has the background fetch pictures too, beside the parts that come after them. */
export function picturesLater(urls: readonly string[]): void {
  queue.push(async () => {
    for (const src of urls) void Object.assign(new Image(), { fetchPriority: 'low', src });
  });
}

const idle = () => new Promise<void>((done) => ('requestIdleCallback' in window ? requestIdleCallback(() => done()) : setTimeout(done, 50)));

/** Fetches all that is left, one part after another, while nothing on the screen moves. Without a network it stops: a part still comes when it is opened. */
export async function fetchRest(): Promise<void> {
  while (queue.length) {
    do await idle(); while (window.__busy);
    try {
      await queue.shift()?.();
    } catch {
      return;
    }
  }
}
