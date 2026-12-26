import { createContext, useContext, useId, useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes, type ReactNode, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';

interface Layers {
  /** Where they are drawn, over the page and its bars. */
  room: HTMLElement | null;
  open: readonly string[];
  enter: (id: string) => void;
  leave: (id: string) => void;
}
const Context = createContext<Layers | null>(null);

/** Holds the phone's pages, and over them whatever a window of its own is in the app: menus, dialogs, sheets. Only the topmost takes touches, keys and focus. */
export function LayerHost({ children }: { children: ReactNode }) {
  const [room, setRoom] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState<readonly string[]>([]);
  const value = useMemo(() => ({
    room, open,
    enter: (id: string) => setOpen((ids) => [...ids, id]),
    leave: (id: string) => setOpen((ids) => ids.filter((one) => one !== id)),
  }), [room, open]);
  return (
    <Context.Provider value={value}>
      <div className="stage" inert={open.length > 0}>{children}</div>
      <div ref={setRoom} className="layers" />
    </Context.Provider>
  );
}

/** React hands on what happens here to what it was drawn from, which lies under it and has no part in it. */
const stop = (event: SyntheticEvent) => event.stopPropagation();

/**
 * One window over the pages, there for as long as it is drawn. While it `leaves` nothing in it answers any more, and what lies under it
 * does again. It takes the focus, and gives it back to what had it. One that `isUnder` another page waits there with its own, out of reach.
 */
export function Layer({ leaves = false, isUnder = false, node, children, className = '', ...props }: HTMLAttributes<HTMLDivElement> & { leaves?: boolean; isUnder?: boolean; node?: (node: HTMLDivElement | null) => void }) {
  const layers = useContext(Context);
  if (!layers) throw new Error('Layer needs a LayerHost above it');
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const { room, open, enter, leave } = layers;
  useLayoutEffect(() => {
    if (leaves || isUnder) return;
    const opener = document.activeElement;
    enter(id);
    // A field in it may have the cursor already.
    if (!box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true });
    return () => {
      leave(id);
      // Once the page is free again: what is inert takes no focus.
      requestAnimationFrame(() => opener instanceof HTMLElement && opener.isConnected && (!document.activeElement || document.activeElement === document.body || document.activeElement.closest('[inert]')) && opener.focus({ preventScroll: true }));
    };
  }, [leaves, isUnder]);
  useLayoutEffect(() => {
    node?.(box.current);
    return () => node?.(null);
  }, [room]);
  if (!room) return null;
  return createPortal(<div ref={box} tabIndex={-1} inert={leaves || isUnder || (open.includes(id) && open.at(-1) !== id)} className={`layer ${className}`} {...props} onPointerDown={(event) => { stop(event); props.onPointerDown?.(event); }} onContextMenu={stop} onClick={stop}>{children}</div>, room);
}
