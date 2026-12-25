import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type Ref } from 'react';
import { Spinner } from '../ui/Spinner';
import { useLocale } from './i18n';
import { busy } from './springs';

/** What nobody has asked for yet, the nearest first. */
const parts: (() => Promise<unknown>)[] = [];
const pictures: string[] = [];

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** A new deployment takes the files of the last one away. Its page names other scripts than this one runs. */
async function isOutdated(): Promise<boolean> {
  const page = await fetch(location.href, { cache: 'no-store' }).then((answer) => (answer.ok ? answer.text() : ''), () => '');
  return page !== '' && [...document.scripts].some(({ src }) => src.startsWith(`${location.origin}/`) && !page.includes(new URL(src).pathname.split('/').at(-1)!));
}

/** What stands in for a page whose code is on its way. */
function Loading({ ref }: { ref: Ref<HTMLDivElement> }) {
  const { t } = useLocale();
  useLayoutEffect(() => {
    busy(1);
    return () => busy(-1);
  }, []);
  return <div ref={ref} className="nav-loading" role="status"><Spinner /><span className="visually-hidden">{t('refreshing_message')}</span></div>;
}

/**
 * A part whose code comes when it is needed, or before that in the background. Once it is here it draws at once, where React's
 * `lazy` shows nothing for a moment although the code is there, and one that does not come is asked for again.
 */
export function later<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  let ready: ComponentType<P> | undefined;
  const bring = async () => (ready ??= await load());
  parts.push(bring);
  return function Later(props: P) {
    const [Part, setPart] = useState(() => ready);
    const wheel = useRef<HTMLDivElement>(null);
    useEffect(() => {
      if (Part) return;
      let waits = true;
      const insist = async () => {
        const before = new Set(parts);
        for (let pause = 1000; waits; pause = Math.min(pause * 2, 5000)) {
          const part = await bring().catch(() => undefined);
          if (part) {
            // What the open page leads to comes before the rest.
            const isNew = (one: (typeof parts)[number]) => !before.has(one);
            parts.splice(0, parts.length, ...parts.filter(isNew), ...parts.filter((one) => !isNew(one)));
            if (waits) setPart(() => part);
            return;
          }
          // Only a new start brings it then, which forgets what the visitor did: not while they are on another page.
          if ((await isOutdated()) && wheel.current?.checkVisibility({ visibilityProperty: true })) location.reload();
          await wait(pause);
        }
      };
      void insist();
      return () => {
        waits = false;
      };
    }, [Part]);
    return Part ? <Part {...props} /> : <Loading ref={wheel} />;
  };
}

/** Has the background fetch pictures too. */
export function picturesLater(urls: readonly string[]): void {
  pictures.push(...urls);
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
