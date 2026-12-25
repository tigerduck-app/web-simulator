import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { isInstant, springTiming, SPRINGS } from '../lib/motion';
import { Icon, type IconName } from './Icon';
import { Pressable } from './Pressable';
import { Text } from './Text';

export interface MenuItem {
  label: string;
  icon?: IconName;
  /** Makes the item a switch that stands so. */
  checked?: boolean;
  onSelect: () => void;
}

const SCALE = springTiming(SPRINGS.fastSpatial);
const FADE = springTiming(SPRINGS.fastEffects);

/**
 * Material's dropdown menu in the element it opens from, which is `position: relative`. `sections` stand apart by a line.
 * It opens out of the corner next to its element and takes every touch until it is closed.
 */
export function Menu({ isOpen, sections, onClose, className = '' }: { isOpen: boolean; sections: readonly (readonly MenuItem[])[]; onClose: () => void; className?: string }) {
  const [isThere, setThere] = useState(isOpen);
  if (isOpen && !isThere) setThere(true);
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef(false);

  useLayoutEffect(() => {
    if (!isThere || !box.current || seen.current === isOpen) return;
    seen.current = isOpen;
    if (isInstant()) {
      if (!isOpen) setThere(false);
      return;
    }
    const way = (from: Keyframe, to: Keyframe, timing: typeof FADE) => box.current!.animate(isOpen ? [from, to] : [to, from], { ...timing, fill: 'both' });
    way({ transform: 'scale(0.8)' }, { transform: 'scale(1)' }, SCALE);
    const fade = way({ opacity: 0 }, { opacity: 1 }, FADE);
    if (!isOpen) fade.finished.then(() => setThere(false), () => {});
  }, [isOpen, isThere]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    addEventListener('keydown', onKey, { capture: true });
    return () => removeEventListener('keydown', onKey, { capture: true });
  }, [isOpen]);

  if (!isThere) return null;
  const row = (item: MenuItem): ReactNode => (
    <Pressable
      key={item.label}
      className="menu-item"
      role={item.checked === undefined ? 'menuitem' : 'switch'}
      aria-checked={item.checked}
      onClick={() => { onClose(); item.onSelect(); }}
    >
      {item.icon ? <Icon name={item.icon} /> : null}
      <Text of="label-large">{item.label}</Text>
      {item.checked === undefined ? null : <i className="switch" aria-hidden="true" />}
    </Pressable>
  );
  return (
    <>
      <div className="menu-behind" aria-hidden="true" onPointerDown={(event) => { event.stopPropagation(); onClose(); }} />
      <div ref={box} className={`menu ${className}`} role="menu" onPointerDown={(event) => event.stopPropagation()}>
        {sections.map((items, i) => <Fragment key={items[0].label}>{i ? <hr /> : null}{items.map(row)}</Fragment>)}
      </div>
    </>
  );
}
