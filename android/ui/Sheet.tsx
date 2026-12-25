import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { useBack } from '../lib/back';
import { track } from '../lib/gesture';
import { MATERIAL, useLocale } from '../lib/i18n';
import { isInstant, run } from '../lib/motion';
import { Layer } from './layers';

/** The app's own sheet, which moves itself (DetentSheet.kt), and its numbers. */
const MOVES_MS = 300;
const SPEED = 80;
const FAR = 32;

/** How far along the sheet is a share `t` of the way through: a cubic that starts at `slope` and comes to rest at its end. */
export const sheetProgress = (t: number, slope: number) => 3 * t ** 2 - 2 * t ** 3 + slope * (t ** 3 - 2 * t ** 2 + t);
/** Its slope for a finger that let go at `speed` with `way` to go: the finger's own, between a gentle start and the steepest that does not pass the end. */
export const sheetSlope = (speed: number, way: number) => Math.min(3, Math.max(2, Math.sign(speed) === Math.sign(way) ? (Math.abs(speed) * MOVES_MS) / 1000 / Math.abs(way) : 0));

/** A sheet as tall as what it holds, up from the foot of the screen. A pull down, a tap outside or a back closes it. */
export function Sheet({ isOpen, onClose, children }: { isOpen: boolean; onClose: () => void; children: ReactNode }) {
  const { t, locale } = useLocale();
  const [isThere, setThere] = useState(isOpen);
  if (isOpen && !isThere) setThere(true);
  const sheet = useRef<HTMLDivElement>(null);
  const dim = useRef<HTMLButtonElement>(null);
  const shown = useRef(children);
  if (isOpen) shown.current = children;
  /** How far down it is from where it rests. */
  const down = useRef(Infinity);
  const speed = useRef(0);
  const stop = useRef(() => {});
  const isUp = useRef(isOpen);
  isUp.current = isOpen;
  useBack(isOpen, onClose);

  const at = (value: number) => {
    down.current = value;
    if (sheet.current) sheet.current.style.transform = value ? `translateY(${value}px)` : '';
  };
  const goTo = (to: number, onEnd?: () => void) => {
    const from = down.current;
    const slope = sheetSlope(speed.current, to - from);
    speed.current = 0;
    stop.current();
    if (from === to) return onEnd?.();
    stop.current = run(0, 1, (share) => at(from + (to - from) * sheetProgress(share, slope)), { ms: MOVES_MS, isLinear: true, onEnd });
  };

  useLayoutEffect(() => {
    if (!isThere || !sheet.current) return;
    const height = sheet.current.offsetHeight;
    if (down.current === Infinity) at(height);
    goTo(isOpen ? 0 : height, isOpen ? undefined : () => {
      down.current = Infinity;
      setThere(false);
    });
    if (!isInstant()) dim.current!.animate([{ opacity: isOpen ? 0 : 1 }, { opacity: isOpen ? 1 : 0 }], { duration: MOVES_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' });
  }, [isOpen, isThere]);

  const pull = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button || !event.isPrimary) return;
    let from = 0;
    track(event, {
      onStart: () => {
        stop.current();
        from = down.current;
      },
      onMove: (_, dy) => at(Math.max(0, from + dy)),
      onEnd: ({ y }, isCancelled) => {
        // Closed by something else meanwhile, it is on its way.
        if (!isUp.current) return;
        speed.current = y;
        // Thrown down, or let go far enough from where it rests.
        const closes = !isCancelled && (Math.abs(y) >= SPEED ? y > 0 : down.current >= FAR);
        if (closes) onClose();
        else goTo(0);
      },
    });
  };

  if (!isThere) return null;
  return (
    <Layer leaves={!isOpen} className="sheet-behind">
      <button ref={dim} type="button" className="sheet-dim" aria-label={t('action_close')} tabIndex={-1} onClick={onClose} />
      <div ref={sheet} className="sheet" role="dialog" aria-modal="true" onPointerDown={pull}>
        <button type="button" className="sheet-handle" aria-label={MATERIAL[locale].dragHandle} onClick={onClose}><i /></button>
        {shown.current}
      </div>
    </Layer>
  );
}
