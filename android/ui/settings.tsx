import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { claimFlash } from '../lib/flash';
import { isInstant } from '../lib/motion';
import { icon, Icon } from './Icon';
import { Menu } from './Menu';
import { Paragraph } from './Paragraph';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { toast } from './toast';

/** One that the search of the settings leads to lights up as its page opens (flashOnRequest). */
export const useFlash = (label: string, section?: string) => {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!claimFlash(label, section)) return;
    row.current!.scrollIntoView({ block: 'nearest' });
    if (isInstant()) return;
    // Twice up and down within a second (FlashHighlight).
    const [dark, lit] = [{ opacity: 0 }, { opacity: 0.24 }];
    const light = document.createElement('i');
    light.className = 'flash';
    row.current!.append(light);
    light.animate([dark, lit, dark, lit, dark], { duration: 1000 }).finished.then(() => light.remove(), () => light.remove());
  }, [label]);
  return row;
};

/** A row that is `isOff` can not be used now. One that is `closed` neither, and a tap on it says why. */
interface RowProps {
  label: string;
  isOff?: boolean;
  closed?: string;
  section?: string;
}

export function ToggleRow({ label, note, isOn, isOff, closed, section, onToggle }: RowProps & { note?: string; isOn: boolean; onToggle: () => void }) {
  const row = useFlash(label, section);
  return (
    <Pressable ref={row as RefObject<HTMLButtonElement>} className={`settings-row ${note ? 'noted' : ''}`} role="switch" aria-checked={isOn} disabled={isOff} data-closed={closed && ''} onClick={closed ? () => toast(closed) : onToggle}>
      <span className="settings-label"><Text of="body-medium" className="lines">{label}</Text>{note ? <Paragraph of="body-small" className="faint">{note}</Paragraph> : null}</span>
      <i className="switch" aria-hidden="true" />
    </Pressable>
  );
}

export function LinkRow({ label, value, isOff, closed, section, mark, onOpen }: RowProps & { value?: string; /** What stands before the arrow. */ mark?: ReactNode; onOpen: () => void }) {
  const row = useFlash(label, section);
  return (
    <Pressable ref={row as RefObject<HTMLButtonElement>} className="settings-row" disabled={isOff} data-closed={closed && ''} onClick={closed ? () => toast(closed) : onOpen}>
      <span className="settings-pair"><Text of="body-medium" className="lines">{label}</Text>{value ? <Text of="body-small" className="faint">{value}</Text> : null}</span>
      {mark}
      <Icon name={icon('ChevronRight')} size={18} className="settings-chevron" />
    </Pressable>
  );
}

/** A row that opens a menu of what it can be. */
export function PickRow<T extends string>({ label, all, chosen, onPick }: RowProps & { all: readonly (readonly [id: T, name: string])[]; chosen: T; onPick: (id: T) => void }) {
  const row = useFlash(label);
  const value = useRef<HTMLSpanElement>(null);
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <Pressable ref={row as RefObject<HTMLButtonElement>} className="settings-row" aria-expanded={isOpen} onClick={() => setOpen(true)}>
        <span className="settings-pair"><Text of="body-medium" className="lines">{label}</Text><span ref={value}><Text of="body-small" className="faint">{all.find(([id]) => id === chosen)![1]}</Text></span></span>
      </Pressable>
      <Menu isOpen={isOpen} from={value} onClose={() => setOpen(false)} sections={[all.map(([id, name]) => ({ label: name, radio: id === chosen, onSelect: () => onPick(id) }))]} />
    </>
  );
}

/** A row that does something at once. */
export function ActionRow({ label, isRisky, isOff, onDo }: RowProps & { isRisky?: boolean; onDo: () => void }) {
  const row = useFlash(label);
  return <Pressable ref={row as RefObject<HTMLButtonElement>} className={`settings-row ${isRisky ? 'risky-words' : ''}`} disabled={isOff} onClick={onDo}><Text of="body-medium" className="settings-label lines">{label}</Text></Pressable>;
}

/** The parts between the cards of a page: the title of a section, which is larger on the settings' own page, and a note under a card. */
export const Title = ({ children, isLarge }: { children: string; isLarge?: boolean }) => <Text of={isLarge ? 'title-large' : 'title-medium'} className="settings-title lines">{children}</Text>;
export const Note = ({ children }: { children: string }) => <div className="settings-note">{children.split('\n').map((line, i) => <Paragraph key={i} of="label-small">{line}</Paragraph>)}</div>;
export const Gap = ({ high = 24 }: { high?: number }) => <div style={{ height: high }} />;
export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`box settings-rows ${className}`}>{children}</div>;
