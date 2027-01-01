import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { trapTab } from '../lib/focus';
import { useLocale } from '../lib/i18n';
import { morph } from './morph';
import { useLeave, useOverlays, usePour, type LayerProps, type Poured } from './overlays';
import { zoom } from './zoom';
import './popover.css';

/** How close UIKit's popovers come to the edges of the screen. */
const EDGE = 28;
const [WIDTH, HEIGHT] = [402, 874];

/** Out of a toolbar it pours as a menu does, and back into the one button of the bar that opened it. */
const poursInto = (button: Element): typeof morph => ({ control, ...parts }, way, onControlBack) => {
  const { x, width } = button.getBoundingClientRect();
  const into = way === 'close' ? new DOMRect(x + (width - control.height) / 2, control.y, control.height, control.height) : control;
  return morph({ ...parts, control: into, button: null }, way, onControlBack);
};

/**
 * SwiftUI's `popover`, which stays one on a phone: content of its own over the glass control it comes out of. A tap outside closes it, also while it still opens.
 * shortcut: has no arrow, which iOS draws only beside a control without glass; `Dialog` of ui/overlays has one to take when such a control needs it.
 */
export function usePopover(): (button: Element, label: string, content: ReactNode) => void {
  const { popover } = useOverlays();
  return (button, label, content) => popover(button, (from, layer) => <Popover {...from} {...layer} button={button} label={label}>{content}</Popover>);
}

function Popover({ button, source, anchor, glass, label, children, gone, inert }: Poured & LayerProps & { button: Element; label: string; children: ReactNode }) {
  const { t } = useLocale();
  const { leaving, leave, leaveBy, done } = useLeave(gone);
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number }>();
  useLayoutEffect(() => {
    const style = getComputedStyle(panel.current!);
    // SwiftUI gives a text whole pixels.
    const [width, height] = [Math.ceil(parseFloat(style.width) * 3 - 0.01) / 3, parseFloat(style.height)];
    setPlace({
      left: Math.min(WIDTH - EDGE - width, Math.max(EDGE, anchor.left + (anchor.width - width) / 2)),
      top: Math.max(62, Math.min(HEIGHT - EDGE - height, anchor.top)),
    });
  }, [anchor]);
  // Hidden until it has its place, it would not take the focus before.
  useLayoutEffect(() => {
    if (place) panel.current!.focus({ preventScroll: true });
  }, [place]);
  const [moves] = useState(() => (source.matches('.bar-glass') ? poursInto(button) : zoom));
  const { shell, content } = usePour(source, anchor, place !== undefined, leaving, done, glass, moves);
  return (
    <div className="layer" inert={inert || leaving} onPointerDown={(event) => event.target === event.currentTarget && leaveBy(event)}>
      <div
        ref={panel}
        className="menu popover"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        style={place ?? { visibility: 'hidden' }}
        onKeyDown={(event) => {
          if (trapTab(event, event.currentTarget) || event.key !== 'Escape') return;
          event.preventDefault();
          leave();
        }}
      >
        <div ref={shell} className="menu-glass glass" />
        <div ref={content} className="menu-content">
          {children}
          <button type="button" className="visually-hidden" onClick={() => leave()}>{t('action_close')}</button>
        </div>
      </div>
    </div>
  );
}
