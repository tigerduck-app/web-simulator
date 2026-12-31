import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useMotionValue, useTransform } from 'motion/react';
import { useHold } from '../lib/gesture';
import { useLocale } from '../lib/i18n';
import { animateTo, spring } from '../lib/springs';
import { han } from './Lines';
import { useJoined } from './list';
import { Motion } from './Motion';
import { useOverlays } from './overlays';
import { Pressable } from './Pressable';
import './detail.css';

interface Emphasis {
  label: string;
  value: string;
  spoken?: string;
  changed?: boolean;
}

/** The two cards on top of a course or an activity (the app's EmphasisCards). One whose value is cut opens over the other at a tap, until the next tap. */
export function EmphasisCards({ place, time }: { place: Emphasis; time: Emphasis }) {
  const [open, setOpen] = useState<'place' | 'time' | null>(null);
  const card = (name: 'place' | 'time') => ({ open: open === name, covered: open !== null && open !== name, turn: (on: boolean) => setOpen(on ? name : null) });
  return (
    <div className="detail-cards">
      <ExpandableCard {...place} {...card('place')} edge="left" copies />
      <ExpandableCard {...time} {...card('time')} edge="right" />
    </div>
  );
}

const HOLD_MS = 450;
/** SwiftUI's `minimumScaleFactor`. */
const SMALLEST = 0.5;
/** A line of the value, in points. */
const LINE = 26.33;
const SIZE = 22;

function ExpandableCard({ label, value, spoken, changed, edge, copies, open, covered, turn }: Emphasis & { edge: 'left' | 'right'; copies?: boolean; open: boolean; covered: boolean; turn: (open: boolean) => void }) {
  const { t } = useLocale();
  const { toast } = useOverlays();
  const joined = useJoined();
  const slot = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const whole = useRef<HTMLSpanElement>(null);
  const shown = value.trim();
  /** How large the value fits on one line, and how much higher the card is that shows all of it. */
  const [fit, setFit] = useState({ scale: 1, more: 0 });
  const cut = fit.scale < 1;
  useLayoutEffect(() => {
    const text = line.current!;
    const fits = (scale: number) => {
      text.style.fontSize = `${SIZE * scale}px`;
      // iOS measures these letters a hair wider.
      return text.getBoundingClientRect().width * 1.002 <= text.parentElement!.getBoundingClientRect().width;
    };
    let scale = 1;
    if (!fits(1)) {
      let over = 1;
      scale = SMALLEST;
      // As near as SwiftUI looks for it.
      while (over - scale > 1 / 128) {
        const middle = (scale + over) / 2;
        if (fits(middle)) scale = middle;
        else over = middle;
      }
      fits(scale);
    }
    setFit({ scale, more: whole.current!.offsetHeight - LINE });
  }, [shown]);

  const share = useMotionValue(0);
  const opacity = useMotionValue(1);
  // The card that opened last lies on top until it has shrunk back.
  const [front, setFront] = useState(false);
  useLayoutEffect(() => {
    if (open) setFront(true);
    void animateTo(share, open ? 1 : 0, { ...spring('card'), onComplete: () => setFront(open) });
  }, [open, share]);
  useLayoutEffect(() => void animateTo(opacity, covered ? 0 : 1, spring('covered')), [covered, opacity]);
  const width = useTransform(share, (now) => `calc(100% + (100% + 12px) * ${now})`);
  const height = useTransform(share, (now) => `calc(100% + ${fit.more * now}px)`);
  const unshown = useTransform(share, (now) => 1 - now);

  useEffect(() => {
    if (!open) return;
    if (!cut) return turn(false);
    const sheet = slot.current!.closest('.page-scroll')!;
    const elsewhere = (event: Event) => !slot.current!.contains(event.target as Node) && turn(false);
    sheet.addEventListener('click', elsewhere, true);
    return () => sheet.removeEventListener('click', elsewhere, true);
  }, [open, cut, turn]);

  const act = () => {
    if (open) return turn(false);
    if (copies) toast(t('class_table_location_copied'));
    if (cut) turn(true);
  };
  const hold = useHold(HOLD_MS, act);
  const inside = (
    <>
      <span className="caption secondary">{label}</span>
      <Motion className="detail-card-line title-2 semibold" aria-hidden={open} live={{ opacity: unshown }}>
        <span ref={line} aria-label={spoken} style={{ fontSize: SIZE * fit.scale }}>{shown ? han(shown) : '—'}</span>
      </Motion>
      <Motion className="detail-card-whole title-2 semibold" aria-hidden="true" live={{ opacity: share }}><span ref={whole}>{han(shown)}</span></Motion>
    </>
  );
  return (
    <Motion ref={slot} className="detail-slot" data-front={front ? '' : undefined} inert={covered} live={{ opacity }}>
      <Motion className="card detail-card" data-edge={edge} data-changed={changed ? '' : undefined} live={{ width, height }}>
        {shown && (copies || cut) ? (
          <Pressable press="none" near className="detail-holds" aria-label={copies ? `${label}, ${shown}` : joined(label, spoken ?? shown)} aria-description={copies ? t('class_table_copy_location') : undefined} aria-expanded={cut ? open : undefined} onClick={act} {...hold}>
            {inside}
          </Pressable>
        ) : inside}
      </Motion>
    </Motion>
  );
}

/** The app's DetailInfoRow. */
export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <span className="detail-fact">
      <span className="secondary">{label}</span>
      {/* WebKit measures a text that may break after a hyphen without the kerning there, and sets it that much off: this one does not break. */}
      <span>{value.replaceAll('-', '\u2011')}</span>
    </span>
  );
}

/** A value that a tap copies; `hint` says so to who does not see it. Nothing here writes to the visitor's clipboard. */
export function CopyValue({ label, value, toast, hint, children }: { label: string; value: string; toast: string; hint: string; children: ReactNode }) {
  const overlays = useOverlays();
  if (!value) return children;
  return (
    <Pressable className="detail-copy" aria-label={`${label}, ${value}`} aria-description={hint} onClick={() => overlays.toast(toast)}>
      {children}
    </Pressable>
  );
}
