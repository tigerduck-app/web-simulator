import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useMotionValue } from 'motion/react';
import { between, END, look, settling, UP, type Sides } from '../lib/drop';
import { panClaims } from '../lib/gesture';
import { useLocale } from '../lib/i18n';
import { animateTo, prefersReducedMotion } from '../lib/springs';
import { Icon, sf, type Symbol } from './Icon';
import { useOverlays, type MenuSection } from './overlays';
import { Pressable } from './Pressable';
import './controls.css';

/** A 36 pt circle of glass, as the app's header controls and UIKit's bar buttons. */
export function GlassCircle({ icon, label, size = 17, color, wide, menu, onClick }: {
  icon: Symbol;
  label: string;
  size?: number;
  color?: string;
  /** Takes touches in 44 pt around it, as the app gives some of its circles. */
  wide?: boolean;
  /** Opens a menu, also under a finger that stays. */
  menu?: boolean;
  onClick: (button: HTMLButtonElement) => void;
}) {
  if (wide) {
    return (
      <Pressable press="glass" className="header-wide" aria-haspopup={menu ? 'menu' : undefined} aria-label={label} onClick={(event) => onClick(event.currentTarget)}>
        <span className="header-circle glass" style={{ color }}><Icon name={icon} size={size} /></span>
      </Pressable>
    );
  }
  return (
    <Pressable press="glass" className="header-circle glass" style={{ color }} aria-haspopup={menu ? 'menu' : undefined} aria-label={label} onClick={(event) => onClick(event.currentTarget)}>
      <Icon name={icon} size={size} />
    </Pressable>
  );
}

/** The app's HeaderMenuButton. */
export function HeaderMenu({ label, sections }: { label?: string; sections: MenuSection[] }) {
  const { t } = useLocale();
  const { menu } = useOverlays();
  return <GlassCircle icon={sf('ellipsis', 'medium', 'large')} size={15} menu label={label ?? t('action_more_actions')} onClick={(button) => menu(button, sections)} />;
}

const INSET = 2;
const THUMB = 28;
/** What a lifted drop is wider than its segment, and how far it may reach past the control's ends. */
const WIDER = 42;
const PAST = 1.5;
const SLOP = 6;

/** UISegmentedControl: a touch lifts the thumb into a drop of glass, which swims to the finger's segment. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label?: string }) {
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  const box = useRef<HTMLDivElement>(null);
  const drop = useRef<HTMLDivElement>(null);
  const time = useMotionValue(0);
  const sides = useRef<Sides>(null);
  /** The segment under the finger, until the drop has settled. */
  const [under, setUnder] = useState<number | null>(null);
  const byPointer = useRef(false);
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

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
    const id = event.pointerId;
    const down = [event.clientX, event.clientY];
    const zoom = node.getBoundingClientRect().width / node.offsetWidth;
    const segmentAt = (x: number) => Math.min(options.length - 1, Math.max(0, Math.floor(((x - node.getBoundingClientRect().left) / zoom / node.offsetWidth) * options.length)));
    let to = segmentAt(down[0]);
    let from = sides.current ?? placeOf(index);
    let follows = false;
    let up = false;
    let path = to === index ? held(placeOf(to)) : null;

    function held({ left, right }: Sides, middle = (left + right) / 2): Sides {
      const half = (right - left + WIDER) / 2;
      const at = Math.min(node.offsetWidth + PAST - half, Math.max(half - PAST, middle));
      return { left: at - half, right: at + half };
    }
    const draw = (seconds: number) => {
      const { swell, fill } = look(seconds);
      const lift = Math.min(1, swell / 7);
      const now = seconds > UP && (path || follows) ? settling(from, placeOf(to), seconds)
        : path ? { left: from.left + (path.left - from.left) * lift, right: from.right + (path.right - from.right) * lift }
        : between(from, placeOf(to), seconds);
      sides.current = now;
      const style = drop.current!.style;
      style.transform = `translate(${now.left}px, ${INSET - swell}px)`;
      style.width = `${now.right - now.left}px`;
      style.height = `${THUMB + 2 * swell}px`;
      style.setProperty('--fill', `${fill}`);
      style.setProperty('--glass-on', `${Math.min(1, (1 - fill) * 1.6)}`);
      // The label fades a little with the thumb's colour.
      node.style.setProperty('--faded', `${1 - 0.18 * Math.max(0, 1 - Math.abs(fill - 0.73) / 0.2)}`);
    };
    const settle = () => {
      if (path || follows) from = sides.current!;
      void animateTo(time, END, { duration: (END - UP) * 1000, ease: 'linear', onComplete: () => {
        stop.current?.();
        sides.current = null;
        setUnder(null);
      } });
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id || (!follows && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < SLOP)) return;
      const next = segmentAt(e.clientX);
      if (!follows && next === to) return;
      follows = true;
      from = { ...sides.current! };
      to = next;
      if (!still) setUnder(to);
      const width = placeOf(to);
      path = held(width, (e.clientX - node.getBoundingClientRect().left) / zoom);
      draw(UP);
    };
    const lift = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      if (e.type === 'pointercancel') to = index;
      letGo();
      if (to !== index) onChange(options[to].value);
      setTimeout(() => (byPointer.current = false), 250);
    };
    const letGo = () => {
      up = true;
      off();
      if (!still) setUnder(to);
      if (!time.isAnimating()) settle();
    };
    // The page scrolls with the finger; one that has hardly moved still clicks.
    const claimed = () => {
      if (follows) return;
      to = index;
      byPointer.current = false;
      letGo();
    };
    const off = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', lift);
      removeEventListener('pointercancel', lift);
      panClaims.removeEventListener('claim', claimed);
    };
    const unsubscribe = time.on('change', draw);
    stop.current = () => {
      off();
      unsubscribe();
      time.stop();
      stop.current = undefined;
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', lift);
    addEventListener('pointercancel', lift);
    panClaims.addEventListener('claim', claimed);
    time.jump(0);
    if (!still) setUnder(to);
    void animateTo(time, UP, { duration: UP * 1000, ease: 'linear', onComplete: () => up && settle() });
  };

  return (
    <div ref={box} className={under === null ? 'segmented' : 'segmented segmented-wet'} role="group" aria-label={label} onPointerDown={press}>
      <div className="segmented-thumb" style={{ width: `calc(${100 / options.length}% - 4px)`, transform: `translateX(calc(${index * 100}% + ${index * 4}px))` }} />
      <div ref={drop} className="segmented-drop" />
      {options.map((option, i) => (
        <button key={option.value} type="button" aria-pressed={i === index} data-under={i === (under ?? index) || undefined}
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
