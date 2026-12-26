import { useEffect, useState, type ComponentType } from 'react';
import { busy } from './motion';

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** What nobody has asked for yet. */
const parts: (() => Promise<unknown>)[] = [];

/** Fetches every part that is left once the first screen stands and the browser has nothing to do, unless the visitor saves data. What does not come is left to who opens it. */
export async function fetchRest(): Promise<void> {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  for (let part = parts.shift(); part; part = parts.shift()) {
    await ('requestIdleCallback' in window ? new Promise((done) => requestIdleCallback(done)) : wait(200));
    await part().catch(() => {});
  }
}

/** Whether the site has been published anew: its page then names other scripts than this one runs, whose parts are gone. */
async function isOutdated(): Promise<boolean> {
  const page = await fetch(location.href, { cache: 'no-store' }).then((answer) => (answer.ok ? answer.text() : ''), () => '');
  return page !== '' && [...document.scripts].some(({ src }) => src.startsWith(`${location.origin}/`) && !page.includes(new URL(src).pathname.split('/').at(-1)!));
}

/** So long after a start another one would not help. */
const STARTS_AGAIN_MS = 60_000;

/** A page whose code comes when it is needed, or before that in the background. One that does not come is asked for again. */
export function later(load: () => Promise<ComponentType>): ComponentType {
  let ready: ComponentType | undefined;
  const bring = async () => (ready ??= await load());
  parts.push(bring);
  return function Later() {
    const [Part, setPart] = useState(() => ready);
    useEffect(() => {
      if (Part) return;
      let waits = true;
      let isFirst = true;
      busy(1);
      const free = () => {
        if (isFirst) busy(-1);
        isFirst = false;
      };
      void (async () => {
        for (let tries = 1; waits; tries += 1) {
          const part = await bring().catch(() => undefined);
          free();
          if (!waits) return;
          if (part) return setPart(() => part);
          if (performance.now() > STARTS_AGAIN_MS && await isOutdated() && waits) return location.reload();
          await wait(Math.min(tries, 5) * 1000);
        }
      })();
      return () => {
        waits = false;
        free();
      };
    }, [Part]);
    return Part ? <Part /> : null;
  };
}
