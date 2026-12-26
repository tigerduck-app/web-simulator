import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useBack } from '../lib/back';
import { isInstant } from '../lib/motion';
import { Layer } from './layers';
import { Paragraph } from './Paragraph';
import { Pressable } from './Pressable';
import { Text } from './Text';

/** How Android's own dialog window comes and goes (popup_enter_material, popup_exit_material), which dims what is behind for as much of that time as it dims it. */
const DIM = 0.6;
const IN = { opacity: 0, transform: 'translateY(20px)', duration: 220, easing: 'cubic-bezier(0.2, 0, 0, 1)' };
const OUT = { opacity: 0, transform: 'translateY(-10px)', duration: 150, easing: 'cubic-bezier(0.3, 0, 1, 1)' };

/** The app's one dialog (TigerDuckDialog): a title over its body, which scrolls, and its buttons under each other. */
export function Dialog({ isOpen, title, message, confirm, dismiss, look = '', onDismiss, children }: { /** `login` is wider, its title at the start. */ look?: '' | 'login'; isOpen: boolean; title: string; message?: string; confirm?: { label: string; isRisky?: boolean; isOff?: boolean; onConfirm: () => void }; dismiss?: string; onDismiss: () => void; children?: ReactNode }) {
  const [isThere, setThere] = useState(isOpen);
  if (isOpen && !isThere) setThere(true);
  const box = useRef<HTMLDivElement>(null);
  /** It keeps what it showed as it goes. */
  const shown = useRef({ title, message, children });
  if (isOpen) shown.current = { title, message, children };
  useBack(isOpen, onDismiss);
  useLayoutEffect(() => {
    const dialog = box.current;
    if (!isThere || !dialog) return;
    // In the middle, on a whole pixel, as Android puts a window.
    dialog.style.top = `${Math.floor(((dialog.parentElement!.offsetHeight - parseFloat(getComputedStyle(dialog).height)) / 2) * 3 + 0.01) / 3}px`;
    if (isInstant()) {
      if (!isOpen) setThere(false);
      return;
    }
    const { duration, easing, ...away } = isOpen ? IN : OUT;
    const way = (frames: Keyframe[]) => (isOpen ? frames : frames.reverse());
    const card = dialog.animate(way([away, { opacity: 1, transform: 'none' }]), { duration, easing, fill: 'both' });
    dialog.parentElement!.animate(way([{ backgroundColor: 'rgb(0 0 0 / 0)' }, { backgroundColor: `rgb(0 0 0 / ${DIM})` }]), { duration: duration * DIM, fill: 'both' });
    if (isOpen) return;
    let isOver = false;
    card.finished.then(() => isOver || setThere(false), () => {});
    // Opened again before it was gone, it stays.
    return () => void (isOver = true);
  }, [isOpen, isThere]);
  if (!isThere) return null;
  return (
    <Layer leaves={!isOpen} className="dialog-behind" onPointerDown={(event) => box.current?.contains(event.target as Node) || onDismiss()}>
      <div ref={box} className={`dialog ${look}`} role="dialog" aria-modal="true" aria-label={shown.current.title}>
        <div className="dialog-body">
          <Text of="headline-small" className="dialog-title">{shown.current.title}</Text>
          {shown.current.message ? <Paragraph of="body-medium" className="dialog-message">{shown.current.message}</Paragraph> : null}
          {shown.current.children}
        </div>
        {confirm || dismiss ? <div className="dialog-buttons">
          {confirm ? <Pressable className={`wide-button filled ${confirm.isRisky ? 'risky' : ''}`} disabled={confirm.isOff} onClick={confirm.onConfirm}><span><Text of="label-large">{confirm.label}</Text></span></Pressable> : null}
          {dismiss ? <Pressable className="wide-button outlined" onClick={onDismiss}><span><Text of="label-large">{dismiss}</Text></span></Pressable> : null}
        </div> : null}
      </div>
    </Layer>
  );
}
