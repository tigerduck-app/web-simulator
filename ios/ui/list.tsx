import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { useMotionValue, useTransform } from 'motion/react';
import { panClaims, usePan } from '../lib/gesture';
import { useLocale } from '../lib/i18n';
import { useLatest } from '../lib/latest';
import { animateTo, spring } from '../lib/springs';
import { Lines, setText } from './Lines';
import { Icon, iconDrop, sf, type Symbol } from './Icon';
import { Motion } from './Motion';
import { useOverlays, type MenuSection } from './overlays';
import { Pressable } from './Pressable';
import './list.css';

/** iOS's inset grouped list: `Section`s of `Row`s. Goes into a `Page`. */
export function List({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className ? `list ${className}` : 'list'}>{children}</div>;
}

/** One card of rows, with a header above it and a footer below. A footer of several paragraphs takes an array of `<p>`. */
export function Section({ header, footer, className, children }: { header?: ReactNode; footer?: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <section className="list-section" data-header={header ? '' : undefined} data-footer={footer ? '' : undefined}>
      {header ? <h2 className="list-header headline">{header}</h2> : null}
      <div className={className ? `list-card ${className}` : 'list-card'}>{children}</div>
      {footer ? <div className="list-footer footnote">{typeof footer === 'string' ? <Lines>{footer}</Lines> : footer}</div> : null}
    </section>
  );
}

interface RowProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  icon?: Symbol;
  iconColor?: string;
  value?: ReactNode;
  /** Opens a page: an arrow at the end, and the row stays grey under the page. */
  navigates?: boolean;
  /** The title's colour: a button's tint, or a destructive button's red. */
  tint?: 'accent' | 'destructive';
  /** What stands after the value. */
  trailing?: ReactNode;
  disabled?: boolean;
  /** Why the row is closed (the app's `disabled(because:)`): dims it, and a tap says so. */
  closed?: string;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  /** The accessible name, where it is not the title and the value. */
  label?: string;
  selected?: boolean;
  /** `link` for SwiftUI's Link. */
  role?: 'link';
  className?: string;
  /** What a search calls the row, where that is not its title. */
  mark?: string;
  /** In place of the title and subtitle. */
  children?: ReactNode;
}

/** iOS joins the texts of one control with its language's comma. */
export const useJoined = () => {
  const { locale } = useLocale();
  return (...parts: unknown[]) => parts.filter((part) => typeof part === 'string' && part).join(locale === 'zh' ? '、' : ', ');
};

/** A row of a `Section`: a button when it has `onClick` or is closed, only itself otherwise. */
export function Row({ title, subtitle, icon, iconColor, value, navigates, tint, trailing, disabled, closed, onClick, label, selected, role, className, mark, children }: RowProps) {
  const { toast } = useOverlays();
  const joined = useJoined();
  const off = disabled || closed !== undefined;
  const acts = onClick || closed !== undefined;
  const props = {
    className: ['list-row', acts && 'list-press', className].filter(Boolean).join(' '),
    'data-icon': icon ? '' : undefined,
    'data-mark': mark,
    'data-disabled': off ? '' : undefined,
  };
  const inside = (
    <>
      {icon ? <span className="list-icon" style={{ color: iconColor }}><Icon name={icon} size={17} style={{ translate: `0 ${iconDrop(icon, 17)}px` }} /></span> : null}
      {children ?? (
        <span className={tint ? `list-texts list-${tint === 'accent' ? 'tinted' : tint}` : 'list-texts'}>
          <span className="lines">{typeof title === 'string' ? setText(title) : title}</span>
          {subtitle ? <span className="list-subtitle caption lines">{typeof subtitle === 'string' ? setText(subtitle) : subtitle}</span> : null}
        </span>
      )}
      {value !== undefined ? <span className="list-value lines">{value}</span> : null}
      {trailing}
      {navigates ? <Icon className="list-chevron" name={sf('chevron.right', 'semibold')} size={13} /> : null}
    </>
  );
  if (!acts) return <div {...props}>{inside}</div>;
  return (
    <Pressable
      {...props}
      press="none"
      role={role}
      aria-label={label ?? (joined(title, subtitle, value) || undefined)}
      aria-pressed={selected}
      disabled={disabled}
      aria-disabled={off || undefined}
      onClick={(event) => {
        if (closed !== undefined) return toast(closed);
        // The row that opened the page on top, for the style of rows under a page.
        event.currentTarget.closest('.list')?.querySelector('[data-chosen]')?.removeAttribute('data-chosen');
        event.currentTarget.toggleAttribute('data-chosen', navigates);
        onClick?.(event);
      }}
    >
      {inside}
    </Pressable>
  );
}

const TRAVEL = 22;

/** UISwitch without a name of its own. Put it in something that has `role="switch"`; `ToggleRow` and `Toggle` do. */
function Switch({ on, onChange, disabled }: { on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  const x = useMotionValue(on ? TRAVEL : 0);
  const [held, setHeld] = useState(false);
  /** What the thumb shows while a finger has it. */
  const [shown, setShown] = useState<boolean | null>(null);
  const from = useRef(0);
  const dragging = useRef(false);
  const now = shown ?? on;
  const first = useRef(true);

  useLayoutEffect(() => {
    if (dragging.current) return;
    if (first.current) x.set(on ? TRAVEL : 0);
    else void animateTo(x, on ? TRAVEL : 0, spring('smooth'));
    first.current = false;
  }, [on, held, x]);

  usePan(box, {
    axis: 'x',
    canStart: () => !disabled,
    onStart: () => {
      dragging.current = true;
      x.stop();
      from.current = x.get();
    },
    onMove: (info) => {
      const to = Math.min(TRAVEL, Math.max(0, from.current + info.dx));
      x.set(to);
      setShown(to > TRAVEL / 2);
    },
    onEnd: (_, cancelled) => {
      dragging.current = false;
      const to = x.get() > TRAVEL / 2;
      setShown(null);
      setHeld(false);
      if (!cancelled && to !== on) onChange(to);
      else void animateTo(x, on ? TRAVEL : 0, spring('smooth'));
    },
  });

  return (
    <span
      ref={box}
      className="switch"
      data-on={now ? '' : undefined}
      data-held={held ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
      aria-hidden="true"
      onPointerDown={(event) => {
        if (event.button !== 0 || disabled) return;
        const { pointerId } = event;
        setHeld(true);
        const end = (e?: PointerEvent) => {
          if (e && e.pointerId !== pointerId) return;
          removeEventListener('pointerup', end);
          removeEventListener('pointercancel', end);
          panClaims.removeEventListener('claim', claimed);
          setHeld(false);
          if (e?.type === 'pointerup') onChange(!on);
        };
        // Its own drag keeps the thumb; the page's scroll takes it away.
        const claimed = () => {
          if (!dragging.current) return end();
          removeEventListener('pointerup', end);
          removeEventListener('pointercancel', end);
          panClaims.removeEventListener('claim', claimed);
        };
        addEventListener('pointerup', end);
        addEventListener('pointercancel', end);
        panClaims.addEventListener('claim', claimed);
      }}
    >
      <span className="switch-track" />
      <Motion className="switch-thumb" live={{ x }} />
    </span>
  );
}

interface ToggleProps {
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  label: string;
}

const switchProps = ({ on, onChange, disabled, label }: ToggleProps) => ({
  role: 'switch',
  'aria-checked': on,
  'aria-label': label,
  'aria-disabled': disabled || undefined,
  tabIndex: disabled ? -1 : 0,
  onKeyDown: (event: KeyboardEvent) => {
    if (disabled || (event.key !== ' ' && event.key !== 'Enter')) return;
    event.preventDefault();
    onChange(!on);
  },
  // A finger's tap was the switch's own; this is assistive technology's.
  onClick: (event: MouseEvent) => {
    if (!disabled && event.detail === 0) onChange(!on);
  },
});

/** A switch without a row. */
export function Toggle(props: ToggleProps) {
  return <span className="toggle" {...switchProps(props)}><Switch {...props} /></span>;
}

/** SwiftUI's Toggle in a list: only the switch takes touches, not the row. */
export function ToggleRow({ closed, icon, children, ...props }: Omit<ToggleProps, 'label'> & { label: string; closed?: string; icon?: Symbol; children?: ReactNode }) {
  const { toast } = useOverlays();
  const disabled = props.disabled || closed !== undefined;
  const switching = switchProps({ ...props, disabled });
  return (
    <div
      className="list-row list-switch"
      data-disabled={disabled ? '' : undefined}
      data-icon={icon ? '' : undefined}
      {...switching}
      onClick={(event) => (closed !== undefined ? toast(closed) : switching.onClick(event))}
    >
      {icon ? <span className="list-icon"><Icon name={icon} size={17} style={{ translate: `0 ${iconDrop(icon, 17)}px` }} /></span> : null}
      <span className="list-texts"><span className="lines">{children ?? setText(props.label)}</span></span>
      <Switch {...props} disabled={disabled} />
    </div>
  );
}

/** A picker's menu: its options, the chosen one checked. */
export const pickerMenu = <T extends string>(options: { value: T; label: string }[], value: T, onChange: (value: T) => void): MenuSection[] =>
  [{ items: options.map((option) => ({ label: option.label, checked: option.value === value, onSelect: () => onChange(option.value) })) }];

/** SwiftUI's Picker in a list, in its menu style. */
export function PickerRow<T extends string>({ title, value, options, onChange, disabled }: {
  title: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const joined = useJoined();
  const { menu } = useOverlays();
  const anchor = useRef<HTMLSpanElement>(null);
  const chosen = options.find((option) => option.value === value)?.label ?? '';
  return (
    <div className="list-row" data-disabled={disabled ? '' : undefined}>
      <Pressable className="list-picker" aria-label={joined(title, chosen)} aria-haspopup="menu" disabled={disabled} onClick={() => menu(anchor.current!, pickerMenu(options, value, onChange), 'picker')}>
        <span className="list-texts"><span className="lines">{title}</span></span>
        <span ref={anchor} className="list-picked"><span className="lines">{chosen}</span><Icon name={sf('chevron.up.chevron.down')} size={13.36} /></span>
      </Pressable>
    </div>
  );
}

/** UISlider. `step` snaps the value; the thumb goes with the finger. */
export function Slider({ value, min, max, step, onChange, label, valueText, disabled }: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  label: string;
  valueText?: string;
  disabled?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const share = useMotionValue((value - min) / (max - min));
  const [held, setHeld] = useState(false);
  const from = useRef(0);
  const last = useLatest(value);
  const width = useTransform(share, (s) => `calc(${s} * (100% - 37px) + 18.5px)`);
  const left = useTransform(share, (s) => `calc(${s} * (100% - 37px))`);

  useEffect(() => {
    if (!held) void animateTo(share, (value - min) / (max - min), spring('smooth'));
  }, [value, min, max, held, share]);

  const set = (next: number) => {
    const snapped = Math.min(max, Math.max(min, min + Math.round((next - min) / step) * step));
    if (Math.abs(snapped - last.current) > step / 1000) onChange(snapped);
  };
  usePan(box, {
    axis: 'x',
    canStart: (info) => !disabled && info.target instanceof Element && info.target.closest('.slide-thumb') !== null,
    onStart: () => {
      share.stop();
      from.current = share.get();
      setHeld(true);
    },
    onMove: (info) => {
      const to = Math.min(1, Math.max(0, from.current + info.dx / (box.current!.offsetWidth - 37)));
      const snapped = Math.round((to * (max - min)) / step) * step;
      share.set(snapped / (max - min));
      set(min + snapped);
    },
    onEnd: () => setHeld(false),
  });

  return (
    <div
      ref={box}
      className="slide"
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      aria-disabled={disabled || undefined}
      data-disabled={disabled ? '' : undefined}
      data-held={held ? '' : undefined}
      onKeyDown={(event) => {
        const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
        if (!by || disabled) return;
        event.preventDefault();
        set(value + by * step);
      }}
    >
      <span className="slide-track"><Motion className="slide-fill" live={{ width }} /></span>
      <Motion className="slide-thumb" live={{ left }}><i /></Motion>
    </div>
  );
}
