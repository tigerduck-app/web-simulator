import { useLayoutEffect, useRef, useState, type ComponentType, type Ref } from 'react';
import { SheetClose } from '../ui/controls';
import { useSheet } from '../ui/overlays';
import { Spinner } from '../ui/Spinner';
import { newOnesFirst, partLater, wait } from './background';
import { useLocale } from './i18n';
import { busy } from './springs';

/**
 * Whether only a new start brings a part that did not come so many times. A new deployment takes the files of the last one
 * away: its page names other scripts than this one runs. And some browsers never ask again for code that failed once.
 */
async function needsNewStart(tries: number): Promise<boolean> {
  const page = await fetch(location.href, { cache: 'no-store' }).then((answer) => (answer.ok ? answer.text() : '')).catch(() => '');
  if (!page) return false;
  if ([...document.scripts].some(({ src }) => src.startsWith(`${location.origin}/`) && !page.includes(new URL(src).pathname.split('/').at(-1)!))) return performance.now() > 10_000;
  return tries > 4 && performance.getEntriesByType('navigation').every((entry) => (entry as PerformanceNavigationTiming).type !== 'reload');
}

/** Whether the visitor has an element before them: a page that is away or under a sheet is not. */
function isSeen(element: Element | null): boolean {
  if (!element || document.hidden) return false;
  const { left, top, width, height } = element.getBoundingClientRect();
  return element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
}

/** What stands in for a page whose code is on its way. */
function Loading({ ref }: { ref: Ref<HTMLDivElement> }) {
  const { t } = useLocale();
  return (
    <div ref={ref} className="nav-loading" role="status">
      <Spinner />
      <span className="visually-hidden">{t('refreshing_message')}</span>
      {useSheet() ? <SheetClose /> : null}
    </div>
  );
}

/**
 * A part whose code comes when it is needed, or before that in the background. Once it is here it draws at once, where React's
 * `lazy` shows nothing for a moment although the code is there, and one that does not come is asked for again.
 */
export function later<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  let ready: ComponentType<P> | undefined;
  const bring = async () => (ready ??= await load());
  partLater(bring);
  return function Later(props: P) {
    const [Part, setPart] = useState(() => ready);
    const wheel = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
      if (Part) return;
      let waits = true;
      const insist = async () => {
        for (let tries = 1; waits; tries += 1) {
          const nextFirst = newOnesFirst();
          if (tries === 1) busy(1);
          const part = await bring().catch(() => undefined);
          if (tries === 1) busy(-1);
          if (part) {
            // What the open page leads to comes before the rest.
            nextFirst();
            if (waits) setPart(() => part);
            return;
          }
          // It forgets what the visitor did, so it is only for one who waits for this.
          if (isSeen(wheel.current) && (await needsNewStart(tries)) && isSeen(wheel.current)) location.reload();
          do await wait(Math.min(tries * 1000, 5000));
          while (waits && !isSeen(wheel.current));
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
