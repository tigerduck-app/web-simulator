import { useEffect, useRef } from 'react';

/** One that gives `false` has nothing to go back from. */
type Handler = () => void | false;
/** What a back does now is the last one's. */
const handlers: { current: Handler }[] = [];

/** Has a back, Escape or a swipe from the edge, do something while `isOn`. What is drawn last goes first. Gives what says whether it is the one that does. */
export function useBack(isOn: boolean, handler: Handler): () => boolean {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    if (!isOn) return;
    handlers.push(latest);
    return () => void handlers.splice(handlers.indexOf(latest), 1);
  }, [isOn]);
  return () => handlers.at(-1) === latest;
}

/** Whether there was something to go back from. */
export function goBack(): boolean {
  const last = handlers.at(-1);
  return last !== undefined && last.current() !== false;
}

/** Makes Escape the phone's back. One that finds nothing to go back from is the host's. */
export function useBackKey() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && goBack()) event.preventDefault();
    };
    addEventListener('keydown', onKey, { capture: true });
    return () => removeEventListener('keydown', onKey, { capture: true });
  }, []);
}
