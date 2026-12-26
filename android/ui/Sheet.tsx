import { useContext, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { useBack } from '../lib/back';
import { track } from '../lib/gesture';
import { MATERIAL, useLocale } from '../lib/i18n';
import { isInstant, run } from '../lib/motion';
import { useNav, usePlace } from '../lib/nav';
import { ShownContext } from '../lib/seen';
import { Layer } from './layers';

/** The app's own sheet, which moves itself (DetentSheet.kt), and its numbers. */
const MOVES_MS = 300;
const SPEED = 80;
const FAR = 32;
/** How high the status bar is, which a sheet that has the whole screen keeps free. */
const STATUS = 24;

/** How far along the sheet is a share `t` of the way through: a cubic that starts at `slope` and comes to rest at its end. */
export const sheetProgress = (t: number, slope: number) => 3 * t ** 2 - 2 * t ** 3 + slope * (t ** 3 - 2 * t ** 2 + t);
/** Its slope for a finger that let go at `speed` with `way` to go: the finger's own, between a gentle start and the steepest that does not pass the end. */
export const sheetSlope = (speed: number, way: number) => Math.min(3, Math.max(2, Math.sign(speed) === Math.sign(way) ? (Math.abs(speed) * MOVES_MS) / 1000 / Math.abs(way) : 0));

/** How fast what was thrown slows down, in milliseconds, as Android's own scrolling about does. */
const GLIDE_MS = 325;

/**
 * A sheet as tall as what it holds, up from the foot of the screen. One that `hasHalf` is as tall as the screen and opens at half of it
 * first. A finger on it takes it up in full before it scrolls what is in it, and back down only from the top of that. A pull down, a tap
 * outside or a back closes it, from the full height by way of the half.
 */
export function Sheet({ isOpen, onClose, onBack, hasHalf, isWhole, className = '', children }: { isOpen: boolean; onClose: () => void; /** What a back does first, on a page of the sheet that lies over another. */ onBack?: () => void; hasHalf?: boolean; /** It takes the whole screen, as it does for a keyboard. */ isWhole?: boolean; className?: string; children: ReactNode }) {
  const { t, locale } = useLocale();
  const { over } = useNav();
  const { key, isTop } = usePlace();
  const isShown = useContext(ShownContext);
  const [isThere, setThere] = useState(isOpen);
  if (isOpen && !isThere) setThere(true);
  const sheet = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const dim = useRef<HTMLButtonElement>(null);
  const shown = useRef(children);
  if (isOpen) shown.current = children;
  /** How far down it is from its full height, and where it rests. */
  const down = useRef(Infinity);
  const rest = useRef(0);
  const speed = useRef(0);
  const stop = useRef(() => {});
  /** Whether what is in it still scrolls on by itself. */
  const glides = useRef(false);
  const isUp = useRef(isOpen);
  isUp.current = isOpen;

  const at = (value: number) => {
    down.current = value;
    if (!sheet.current) return;
    sheet.current.style.transform = value ? `translateY(${value}px)` : '';
    if (hasHalf) sheet.current.style.paddingTop = `${Math.max(0, Math.min(STATUS, STATUS - value))}px`;
  };
  const goTo = (to: number, onEnd?: () => void) => {
    const from = down.current;
    const slope = sheetSlope(speed.current, to - from);
    speed.current = 0;
    stop.current();
    if (Math.abs(from - to) < 0.5) {
      at(to);
      return onEnd?.();
    }
    stop.current = run(0, 1, (share) => at(from + (to - from) * sheetProgress(share, slope)), { ms: MOVES_MS, isLinear: true, onEnd });
  };
  /** Where it can rest, but for closed. */
  const half = () => {
    const { offsetHeight: height, offsetParent } = sheet.current!;
    // On a whole pixel, as Compose rounds it.
    const over = height - Math.floor((offsetParent as HTMLElement).offsetHeight * 1.5) / 3;
    return hasHalf && over > 0 ? over : 0;
  };
  const settle = (to: number) => {
    rest.current = to;
    goTo(to);
  };
  useLayoutEffect(() => {
    if (isWhole && isOpen && isThere) settle(0);
  }, [isWhole]);
  const back = () => (onBack ? onBack() : rest.current < half() ? settle(half()) : onClose());
  useBack(isOpen && isTop, back);

  useLayoutEffect(() => {
    if (!isThere || !sheet.current) return;
    const height = sheet.current.offsetHeight;
    if (down.current === Infinity) at(height);
    if (isOpen) settle(half());
    else goTo(height, () => {
      down.current = Infinity;
      setThere(false);
    });
    if (!isInstant()) dim.current!.animate([{ opacity: isOpen ? 0 : 1 }, { opacity: isOpen ? 1 : 0 }], { duration: MOVES_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' });
  }, [isOpen, isThere]);

  const pull = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button || !event.isPrimary) return;
    const inner = room.current!;
    // One finger holds what the last one threw.
    if (glides.current) stop.current();
    glides.current = false;
    let last = 0;
    let isScroll = false;
    track(event, {
      onStart: () => stop.current(),
      onMove: (_, dy) => {
        let step = dy - last;
        last = dy;
        if (step < 0) {
          const lifts = Math.min(-step, down.current);
          at(down.current - lifts);
          step += lifts;
          if (step < 0) isScroll = scroll(inner, -step) !== 0;
        } else if (step > 0) {
          step += scroll(inner, -step);
          at(down.current + step);
        }
      },
      onEnd: ({ y }, isCancelled) => {
        // Closed by something else meanwhile, it is on its way.
        if (!isUp.current) return;
        if (down.current <= rest.current && down.current === 0 && inner.scrollHeight > inner.clientHeight && (isScroll || inner.scrollTop > 0)) {
          rest.current = 0;
          glides.current = !isCancelled;
          if (!isCancelled) stop.current = run(0, 1, glide(inner, -y), { ms: GLIDE_MS * 4, isLinear: true });
          return;
        }
        speed.current = y;
        const height = sheet.current!.offsetHeight;
        const stops = [0, half(), height].filter((one, i, all) => all.indexOf(one) === i);
        // On to the next one when thrown, or let go far enough past the last: that is the one behind it, seen from where it rested.
        const isDown = Math.abs(y) >= SPEED ? y > 0 : down.current > rest.current;
        const ahead = isDown ? stops.find((one) => one >= down.current) ?? height : stops.findLast((one) => one <= down.current) ?? 0;
        const passed = isDown ? stops.findLast((one) => one <= down.current) ?? 0 : stops.find((one) => one >= down.current) ?? height;
        const to = isCancelled ? rest.current : Math.abs(y) >= SPEED || Math.abs(down.current - passed) >= FAR ? ahead : passed;
        if (to === height) onClose();
        else settle(to);
      },
    });
  };

  if (!isThere) return null;
  return (
    <Layer leaves={!isOpen} isUnder={!isTop} node={(node) => over(key, node)} data-away={isShown ? undefined : ''} className="sheet-behind">
      <button ref={dim} type="button" className="sheet-dim" aria-label={t('action_close')} tabIndex={-1} onClick={onClose} />
      <div ref={sheet} className={`sheet ${hasHalf ? 'whole' : ''} ${className}`} role="dialog" aria-modal="true" onPointerDown={pull}>
        <button type="button" className="sheet-handle" aria-label={MATERIAL[locale].dragHandle} onClick={() => (rest.current > 0 ? settle(0) : onClose())}><i /></button>
        <div ref={room} className="sheet-room">{shown.current}</div>
      </div>
    </Layer>
  );
}

/** Scrolls by so much, as far as it goes, and says how far that was. */
function scroll(room: HTMLElement, by: number): number {
  const from = room.scrollTop;
  room.scrollTop = from + by;
  return room.scrollTop - from;
}

/** Lets a room that was thrown at `speed` points a second glide on, slower and slower. */
function glide(room: HTMLElement, speed: number): (share: number) => void {
  const from = room.scrollTop;
  const way = (speed * GLIDE_MS) / 1000;
  return (share) => {
    if (Math.abs(speed) >= SPEED) room.scrollTop = from + way * (1 - Math.exp(-4 * share));
  };
}
