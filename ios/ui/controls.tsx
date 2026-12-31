import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useMotionValue } from 'motion/react';
import { BEHIND_FOR, between, dragged, dropLetsGo, END, look, UP, type Sides } from '../lib/drop';
import { panClaims } from '../lib/gesture';
import { useLocale } from '../lib/i18n';
import { SNAPPY } from '../lib/listMotion';
import { animateTo, prefersReducedMotion } from '../lib/springs';
import { Icon, iconDrop, sf, type Symbol } from './Icon';
import { Lines } from './Lines';
import { useOverlays, useSheet, type MenuSection } from './overlays';
import { Pressable } from './Pressable';
import './controls.css';

/** A 36 pt circle of glass, as the app's header controls and UIKit's bar buttons. */
export function GlassCircle({ icon, label, size = 17, color, wide, menu, dot, onClick }: {
  icon: Symbol;
  label: string;
  size?: number;
  color?: string;
  /** Takes touches in 44 pt around it, as the app gives some of its circles. */
  wide?: boolean;
  /** Opens a menu, also under a finger that stays. */
  menu?: boolean;
  /** A red dot on the symbol for what the student has not seen, with what VoiceOver says of it. */
  dot?: string;
  onClick: (button: HTMLButtonElement) => void;
}) {
  const drawn = <Icon name={icon} size={size} style={{ top: iconDrop(icon, size) }} />;
  const symbol = dot === undefined ? drawn : <span className="header-dotted">{drawn}<i /></span>;
  if (wide) {
    return (
      <Pressable press="glass" className="header-wide" aria-haspopup={menu ? 'menu' : undefined} aria-label={label} aria-description={dot} onClick={(event) => onClick(event.currentTarget)}>
        <span className="header-circle glass" style={{ color }}>{symbol}</span>
      </Pressable>
    );
  }
  return (
    <Pressable press="glass" className="header-circle glass" style={{ color }} aria-haspopup={menu ? 'menu' : undefined} aria-label={label} aria-description={dot} onClick={(event) => onClick(event.currentTarget)}>
      {symbol}
    </Pressable>
  );
}

/** The app's HeaderIconButton. `icon` is `sf(name, 'medium', 'large')`. */
export const HeaderIcon = (props: Pick<ComponentProps<typeof GlassCircle>, 'icon' | 'label' | 'dot' | 'onClick'>) => <GlassCircle size={15} {...props} />;

/** The app's HeaderMenuButton. */
export function HeaderMenu({ icon = sf('ellipsis', 'medium', 'large'), label, sections }: { icon?: Symbol; label?: string; sections: MenuSection[] }) {
  const { t } = useLocale();
  const { menu } = useOverlays();
  return <GlassCircle icon={icon} size={15} menu label={label ?? t('action_more_actions')} onClick={(button) => menu(button, sections, 'text')} />;
}

/** The app's UnreadDot. */
export const UnreadDot = () => <i className="unread-dot" />;

/** A white cross in a red disc, which removes what it sits on (the app's RemoveBadge). Its page says where. */
export function RemoveBadge({ className, ...props }: ComponentProps<typeof Pressable>) {
  return <Pressable className={`on-disc remove-badge ${className ?? ''}`} {...props}><Icon name={sf('xmark.circle.fill')} size={20} /></Pressable>;
}

/** Closes a sheet that draws its own header (the app's SheetCloseButton). */
export function SheetClose() {
  const { t } = useLocale();
  const sheet = useSheet();
  return <Pressable press="glass" className="sheet-close glass" aria-label={t('action_close')} onClick={() => sheet?.dismiss()}><Icon name={sf('xmark', 'medium')} size={20} /></Pressable>;
}

/** The chevron at the end of a row that opens a page (the app's ButtonDisclosureIndicator). */
export const Disclosure = () => <Icon className="disclosure" name={sf('chevron.right', 'semibold')} size={13} />;

/** The app's TintBadge: in a row beside other text, or `large` on the page of one item. */
export const TintBadge = ({ text, tint = 'var(--accent)', large }: { text: string; tint?: string; large?: boolean }) => (
  <span className={large ? 'tint-badge caption' : 'tint-badge caption-2'} style={{ '--tint': tint } as CSSProperties} data-large={large ? '' : undefined}>{text}</span>
);

/** The app's PrimaryButton, as wide as its card or page. */
export const PrimaryButton = ({ title, ...props }: { title: string } & ComponentProps<typeof Pressable>) => (
  <Pressable press="glass" className="primary-button glass glass-tinted semibold" {...props}>{title}</Pressable>
);

/** The app's FloatingCircleButton. `lift` raises a symbol that hangs low in its box. */
export const FloatingCircle = ({ icon, label, lift = 0, ...props }: { icon: Symbol; label: string; lift?: number } & ComponentProps<typeof Pressable>) => (
  <Pressable press="glass" className="floating-circle glass glass-tinted" aria-label={label} {...props}>
    <Icon name={icon} size={22} style={lift ? { top: iconDrop(icon, 22) - lift } : undefined} />
  </Pressable>
);

/** The app's FloatingCapsuleButton. */
export const FloatingCapsule = ({ icon, label, onClick }: { icon: Symbol; label: string; onClick: () => void }) => (
  <Pressable press="glass" className="floating-capsule glass glass-tinted callout semibold" onClick={onClick}>
    <Icon name={icon} size={16} />
    <span>{label}</span>
  </Pressable>
);

/** The app's WarningBanner. */
export function WarningBanner({ icon = sf('exclamationmark.triangle.fill'), text, action }: { icon?: Symbol; text: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="warning-banner card">
      <Icon name={icon} size={17} />
      <Lines className="subheadline">{text}</Lines>
      {action ? <Pressable className="small-button bordered subheadline" onClick={action.onClick}>{action.label}</Pressable> : null}
    </div>
  );
}

/** SwiftUI's ColorPicker, with the browser's own panel. */
export function ColorWell({ label, color, onPick }: { label: string; color: string; onPick: (color: string) => void }) {
  return (
    <label className="color-well" style={{ ['--picked' as string]: color }}>
      <input type="color" aria-label={label} value={color.toLowerCase()} onChange={(event) => onPick(event.target.value)} />
    </label>
  );
}

/** What moves a row of a List, with iOS's own name. */
export function ReorderHandle({ of, ...props }: { of: string } & ComponentProps<'button'>) {
  const { locale } = useLocale();
  return <button type="button" className="reorder-handle" aria-label={locale === 'zh' ? `重新排列${of}` : `Reorder ${of}`} {...props}><i /><i /><i /></button>;
}

const INSET = 2;
const THUMB = 28;
/** How far a drop may reach past the control's ends. */
const PAST = 6;
/** How long a page waits before it hands a touch on. */
const SCROLLS_MS = 150;
const SLOP = 6;
/** The glass is where the finger that drags it was so long ago, on the mean, and so comes to rest softly. */
const LAGS_MS = [18, 42, 67];

/** UISegmentedControl: a touch lifts the thumb into a drop of glass, which swims to the finger's segment. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label?: string }) {
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  const box = useRef<HTMLDivElement>(null);
  const drop = useRef<HTMLDivElement>(null);
  const time = useMotionValue(0);
  /** Since the thumb began to follow a finger. */
  const setOff = useMotionValue(0);
  const sides = useRef<Sides>(null);
  /** The segment that has the drop, until it has settled. */
  const [under, setUnder] = useState<number | null>(null);
  /** Another segment than the chosen one under a finger: only its label answers, until the finger lifts. */
  const [touched, setTouched] = useState<number | null>(null);
  const byPointer = useRef(false);
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

  // One more or less makes the others move over, with the list below.
  const count = useRef(options.length);
  useLayoutEffect(() => {
    const [was, now] = [count.current, options.length].map((parts) => box.current!.offsetWidth / parts);
    count.current = options.length;
    if (was === now || prefersReducedMotion()) return;
    const [thumb, , ...buttons] = box.current!.children;
    thumb.animate([{ width: `${was - 2 * INSET}px`, transform: `translateX(${index * was}px)` }, {}], SNAPPY);
    buttons.forEach((button, i) => button.animate([{ transform: `translateX(${(i + 0.5) * (was - now)}px)`, opacity: (i + 1) * was > box.current!.offsetWidth + 1 ? 0 : 1 }, {}], SNAPPY));
  }, [index, options.length]);

  const placeOf = (i: number): Sides => {
    const each = box.current!.offsetWidth / options.length;
    return { left: i * each + INSET, right: (i + 1) * each - INSET };
  };

  const press = (event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    const still = prefersReducedMotion();
    stop.current?.();
    byPointer.current = true;
    const node = box.current!;
    const labels = node.querySelectorAll('button');
    const id = event.pointerId;
    const down = event.clientX;
    const { left: edge, width: drawn } = node.getBoundingClientRect();
    const zoom = drawn / node.offsetWidth;
    const segmentAt = (x: number) => Math.min(options.length - 1, Math.max(0, Math.floor((x / node.offsetWidth) * options.length)));
    let to = segmentAt((down - edge) / zoom);
    /** The finger has the thumb itself. */
    const holds = to === index;
    let from = sides.current ?? placeOf(index);
    let by = 0;
    /** Which way the thumb set off, once it follows the finger. */
    let goes = 0;
    /** Where the finger is, which the thumb has yet to reach. */
    let finger = 0;
    /** And where it was at each of those moments. */
    const was = LAGS_MS.map(() => 0);
    let held = dragged(0, 0);
    let settling = false;
    let gone = false;

    const middle = (gone = by) => (placeOf(index).left + placeOf(index).right) / 2 + gone;
    const underFinger = (): Sides => {
      const half = (placeOf(index).right - placeOf(index).left) / 2 + held.reach;
      const at = middle(Math.sign(by) * Math.max(0, Math.abs(by) - held.short));
      return { left: Math.max(-PAST, at - half - (goes > 0 ? held.behind : 0)), right: Math.min(node.offsetWidth + PAST, at + half + (goes < 0 ? held.behind : 0)) };
    };
    const back = (left: ReturnType<typeof dropLetsGo>): Sides => {
      const goal = placeOf(to);
      return {
        left: goal.left - held.reach * left.reach + (from.left - goal.left + held.reach) * left.way,
        right: goal.right + held.reach * left.reach + (from.right - goal.right - held.reach) * left.way,
      };
    };
    const draw = (seconds: number) => {
      const { swell: taps, fill } = look(seconds, to < index);
      const left = settling ? dropLetsGo(seconds - UP) : null;
      if (!left) held = dragged(seconds, setOff.get());
      const now = !holds ? between(from, placeOf(to), seconds) : left ? back(left) : underFinger();
      const swell = holds ? held.swell * (left?.height ?? 1) : taps;
      sides.current = now;
      const style = drop.current!.style;
      style.transform = `translate(${now.left}px, ${INSET - swell}px)`;
      style.width = `${now.right - now.left}px`;
      style.height = `${THUMB + 2 * swell}px`;
      style.setProperty('--fill', `${fill}`);
      style.setProperty('--glass-on', `${Math.min(1, (1 - fill) * 1.6)}`);
      // With the thumb's colour the label it leaves fades a little, and then the one it comes to.
      const faded = Math.max(0, 1 - Math.abs(fill - 0.73) / 0.2);
      labels.forEach((button, i) => button.style.setProperty('--faded', `${i === (seconds < UP ? index : to) ? faded : 0}`));
    };
    const run = (until: number, then?: () => void) => animateTo(time, until, { duration: (until - time.get()) * 1000, ease: 'linear', onComplete: then });
    const settle = () => {
      if (settling) return;
      settling = true;
      setOff.stop();
      from = sides.current!;
      setUnder(to);
      void run(END, () => {
        stop.current?.();
        sides.current = null;
        setUnder(null);
      });
    };
    const begin = () => {
      setTouched(null);
      if (still) return;
      time.jump(0);
      draw(0);
      setUnder(holds ? index : to);
      // The thumb comes up for as long as the finger stays; a tap elsewhere sends it all the way.
      if (holds) void run(UP, () => gone && settle());
      else void run(END, () => {
        stop.current?.();
        sides.current = null;
        setUnder(null);
      });
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const far = (e.clientX - down) / zoom;
      if (!holds) {
        to = segmentAt((e.clientX - edge) / zoom);
        if (to !== touched) setTouched(to === index ? null : to);
        return;
      }
      if (!goes && Math.abs(far) < SLOP) return;
      goes ||= Math.sign(far);
      finger = far;
      if (still) follow(far);
      else LAGS_MS.forEach((lag, i) => setTimeout(() => {
        was[i] = far;
        if (!gone) follow(was.reduce((sum, one) => sum + one) / was.length);
      }, lag));
    };
    const follow = (far: number) => {
      if (!still && !setOff.isAnimating() && setOff.get() === 0) void animateTo(setOff, BEHIND_FOR, { duration: BEHIND_FOR * 1000, ease: 'linear' });
      if (waits) begin();
      clearTimeout(waits);
      waits = 0;
      by = far;
      const next = segmentAt(middle());
      if (next !== to && !still) setUnder(next);
      to = next;
      if (!still && !time.isAnimating()) draw(time.get());
    };
    /** The finger has chosen `to`, or nothing. */
    const letGo = () => {
      off();
      if (goes) to = segmentAt(middle(finger));
      setTouched(null);
      if (!holds) {
        // One that was still on its way goes home.
        if (to !== index || sides.current) begin();
      } else if (waits) {
        clearTimeout(waits);
        waits = 0;
        begin();
      } else if (!still && !time.isAnimating()) settle();
    };
    const lift = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      if (e.type === 'pointercancel') [goes, to] = [0, index];
      letGo();
      if (to !== index) onChange(options[to].value);
      setTimeout(() => (byPointer.current = false), 250);
    };
    // The page scrolls with the finger; one that has hardly moved still clicks.
    const claimed = () => {
      if (goes) return;
      clearTimeout(waits);
      const lifted = holds && !waits;
      to = index;
      byPointer.current = false;
      if (lifted) letGo();
      else {
        off();
        setTouched(null);
      }
    };
    const off = () => {
      gone = true;
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', lift);
      removeEventListener('pointercancel', lift);
      panClaims.removeEventListener('claim', claimed);
    };
    setOff.jump(0);
    const unsubscribes = [time.on('change', draw), setOff.on('change', () => !settling && !time.isAnimating() && draw(time.get()))];
    stop.current = () => {
      off();
      clearTimeout(waits);
      unsubscribes.forEach((unsubscribe) => unsubscribe());
      time.stop();
      setOff.stop();
      stop.current = undefined;
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', lift);
    addEventListener('pointercancel', lift);
    panClaims.addEventListener('claim', claimed);
    // A page waits to see whether the finger scrolls; a label's fade does so in its style.
    let waits = 0;
    if (!holds) setTouched(to);
    else waits = window.setTimeout(() => {
      waits = 0;
      begin();
    }, SCROLLS_MS);
  };

  return (
    <div ref={box} className={under === null ? 'segmented' : 'segmented segmented-wet'} role="group" aria-label={label} onPointerDown={press}>
      <div className="segmented-thumb" style={{ width: `calc(${100 / options.length}% - 4px)`, transform: `translateX(calc(${index * 100}% + ${index * 4}px))` }} />
      <div ref={drop} className="segmented-drop" />
      {options.map((option, i) => (
        <button key={option.value} type="button" aria-pressed={i === index} data-under={i === (under ?? index) || undefined} data-touched={i === touched || undefined}
          // A finger chose when it lifted; the click serves the keyboard and assistive technology.
          onClick={() => !byPointer.current && onChange(option.value)}>
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  );
}

/** The app's SectionHeader. */
export function SectionHeader({ title, trailing }: { title: string; trailing?: ReactNode }) {
  return (
    <div className="section-header">
      <h2 className="headline">{title}</h2>
      {trailing}
    </div>
  );
}

export { BackButton, BarButton, BarButtons } from './bar';
