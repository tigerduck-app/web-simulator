import { lazy, useState, type ComponentType } from 'react';
import { busy } from './springs';

/**
 * A part whose code comes when it is needed. Opened after its `fetch`, it draws at once, where React's
 * `lazy` shows nothing for a moment although the code is there.
 */
export function later<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> & { fetch: () => Promise<unknown> } {
  let ready: ComponentType<P> | undefined;
  const fetch = async () => {
    if (ready) return { default: ready };
    busy(1);
    try {
      return { default: (ready = await load()) };
    } finally {
      busy(-1);
    }
  };
  const Lazy = lazy(fetch) as unknown as ComponentType<P>;
  function Later(props: P) {
    const [Part] = useState(() => ready ?? Lazy);
    return <Part {...props} />;
  }
  return Object.assign(Later, { fetch });
}
