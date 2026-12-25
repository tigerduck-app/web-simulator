const listeners = new Set<() => void>();
let isInWindow = true;
let isWatching = false;

/** Whether the phone is before the visitor: not in a hidden tab, nor scrolled out of the window of the site around it. */
const isSeen = () => isInWindow && !document.hidden;
const tell = () => listeners.forEach((listener) => listener());

function listen(listener: () => void) {
  listeners.add(listener);
  if (isWatching) return;
  isWatching = true;
  // Without a root of its own it goes by what the window of the whole page shows, also from inside a frame.
  new IntersectionObserver((entries) => {
    isInWindow = entries.at(-1)!.isIntersecting;
    tell();
  }).observe(document.documentElement);
  document.addEventListener('visibilitychange', tell);
}

/** Has something go on only while the phone is seen. `run` starts it and returns what stops it; so does this. */
export function whileSeen(run: () => () => void): () => void {
  let stop: (() => void) | undefined;
  const update = () => {
    if (isSeen()) stop ??= run();
    else {
      stop?.();
      stop = undefined;
    }
  };
  listen(update);
  update();
  return () => {
    listeners.delete(update);
    stop?.();
  };
}

/** Waits until the phone is seen. */
export const seen = () => new Promise<void>((done) => {
  const update = () => {
    if (!isSeen()) return;
    listeners.delete(update);
    done();
  };
  listen(update);
  update();
});
