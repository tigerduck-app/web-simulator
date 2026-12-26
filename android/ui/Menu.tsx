import { Fragment, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useBack } from '../lib/back';
import { isInstant, springTiming, SPRINGS } from '../lib/motion';
import { icon, Icon, type IconName } from './Icon';
import { Layer } from './layers';
import { placeMenu } from './place';
import { Pressable } from './Pressable';
import { Text } from './Text';

export interface MenuItem {
  label: string;
  icon?: IconName;
  /** Makes the item a switch that stands so. */
  checked?: boolean;
  /** Makes it one to choose from, with a mark before the one that is chosen. */
  isChosen?: boolean;
  /** Makes it one to choose from, with a ring before it that is filled when it is chosen. */
  radio?: boolean;
  /** Makes it a box to tick. */
  isTicked?: boolean;
  /** Marks the one that shows by its color alone. */
  isCurrent?: boolean;
  /** For what cannot be undone. */
  isRisky?: boolean;
  isOff?: boolean;
  onSelect: () => void;
}

const SCALE = springTiming(SPRINGS.fastSpatial);
const FADE = springTiming(SPRINGS.fastEffects);
/** Material's dropdown menu for the element `from`. `sections` stand apart by a line. */
export function Menu({ isOpen, from, sections, head, onClose, className = '' }: { isOpen: boolean; from: RefObject<HTMLElement | null>; sections: readonly (readonly MenuItem[])[]; /** What stands over the items, with controls of its own. */ head?: ReactNode; onClose: () => void; className?: string }) {
  const [isThere, setThere] = useState(isOpen);
  if (isOpen && !isThere) setThere(true);
  const box = useRef<HTMLDivElement>(null);
  /** It keeps what it showed as it goes. */
  const shown = useRef(sections);
  if (isOpen) shown.current = sections;
  useBack(isOpen, onClose);

  useLayoutEffect(() => {
    const menu = box.current;
    if (!isThere || !menu || !from.current) return;
    if (isOpen) {
      // Compose rounds a text's width up to a whole pixel.
      menu.style.width = `${Math.ceil(parseFloat(getComputedStyle(menu).width) * 3 - 0.05) / 3 + 0.02}px`;
      const phone = document.getElementById('app')!.getBoundingClientRect();
      const { left, top, right, bottom } = from.current.getBoundingClientRect();
      const place = placeMenu({ left: left - phone.left, top: top - phone.top, right: right - phone.left, bottom: bottom - phone.top }, { width: parseFloat(menu.style.width), height: menu.offsetHeight }, phone);
      Object.assign(menu.style, { left: `${place.left}px`, top: `${place.top}px`, transformOrigin: place.origin.map((share) => `${share * 100}%`).join(' ') });
    }
    if (isInstant()) {
      if (!isOpen) setThere(false);
      return;
    }
    const way = (frames: Keyframe[], timing: typeof FADE) => menu.animate(isOpen ? frames : frames.reverse(), { ...timing, fill: 'both' });
    way([{ transform: 'scale(0.8)' }, { transform: 'scale(1)' }], SCALE);
    const fade = way([{ opacity: 0 }, { opacity: 1 }], FADE);
    if (isOpen) return;
    let isOver = false;
    fade.finished.then(() => isOver || setThere(false), () => {});
    // Opened again before it was gone, it stays.
    return () => void (isOver = true);
  }, [isOpen, isThere]);

  if (!isThere) return null;
  const row = (item: MenuItem): ReactNode => (
    <Pressable
      key={item.label}
      className={`menu-item ${item.isRisky ? 'risky' : ''}`}
      role={(item.isChosen ?? item.radio) !== undefined ? 'radio' : item.isTicked !== undefined ? 'checkbox' : item.checked === undefined ? 'menuitem' : 'switch'}
      aria-checked={item.isChosen ?? item.radio ?? item.isTicked ?? item.checked}
      data-current={item.isCurrent ? '' : undefined}
      disabled={item.isOff}
      onClick={() => {
        onClose();
        item.onSelect();
      }}
    >
      {item.radio === undefined ? null : <i className="menu-radio" />}
      {item.isTicked === undefined ? null : <i className="menu-box"><Icon name={icon('Check')} size={16} /></i>}
      {item.icon ? <Icon name={item.icon} /> : item.isChosen === undefined ? null : item.isChosen ? <Icon name={icon('Check')} /> : <i className="menu-blank" />}
      <Text of="label-large">{item.label}</Text>
      {item.checked === undefined ? null : <i className="switch" aria-hidden="true" />}
    </Pressable>
  );
  return (
    <Layer leaves={!isOpen} onPointerDown={(event) => box.current?.contains(event.target as Node) || onClose()}>
      <div ref={box} className={`menu ${className}`} role="menu">
        {head ? <>{head}<hr /></> : null}
        {shown.current.map((items, i) => <Fragment key={items[0].label}>{i ? <hr /> : null}{items.map(row)}</Fragment>)}
      </div>
    </Layer>
  );
}
