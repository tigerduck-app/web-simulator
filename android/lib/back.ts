import { useEffect, useRef } from 'react';

type Handler = () => void;
/** What a back does now is the last one's. */
const handlers: { current: Handler }[] = [];

/** Has a back, Escape or a swipe from the edge, do something while `isOn`. What is drawn last goes first. */
export function useBack(isOn: boolean, handler: Handler) {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    if (!isOn) return;
    handlers.push(latest);
    return () => void handlers.splice(handlers.indexOf(latest), 1);
  }, [isOn]);
}

/** Whether there was something to go back from. */
export function goBack(): boolean {
  const last = handlers.at(-1);
  last?.current();
  return last !== undefined;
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
