import { lazy, useState, type ComponentType } from 'react';

/**
 * A part whose code comes when it is needed. Opened after its `fetch`, it draws at once, where React's
 * `lazy` shows nothing for a moment although the code is there.
 */
export function later<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> & { fetch: () => Promise<unknown> } {
  let ready: ComponentType<P> | undefined;
  const fetch = async () => ({ default: (ready ??= await load()) });
  const Lazy = lazy(fetch) as unknown as ComponentType<P>;
  function Later(props: P) {
    const [Part] = useState(() => ready ?? Lazy);
    return <Part {...props} />;
  }
  return Object.assign(Later, { fetch });
}
