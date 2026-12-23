import { useRef, type ReactNode } from 'react';
import { useLocale } from '../lib/i18n';
import { Icon, sf, type Symbol } from './Icon';
import { useOverlays, type MenuSection } from './overlays';
import { Pressable } from './Pressable';
import './controls.css';

/** A 36 pt circle of glass, as the app's header controls and UIKit's bar buttons. */
export function GlassCircle({ icon, label, size = 17, color, wide, onClick }: {
  icon: Symbol;
  label: string;
  size?: number;
  color?: string;
  /** Takes touches in 44 pt around it, as the app gives some of its circles. */
  wide?: boolean;
  onClick: (button: HTMLButtonElement) => void;
}) {
  if (wide) {
    return (
      <Pressable press="glass" className="header-wide" aria-label={label} onClick={(event) => onClick(event.currentTarget)}>
        <span className="header-circle glass" style={{ color }}><Icon name={icon} size={size} /></span>
      </Pressable>
    );
  }
  return (
    <Pressable press="glass" className="header-circle glass" style={{ color }} aria-label={label} onClick={(event) => onClick(event.currentTarget)}>
      <Icon name={icon} size={size} />
    </Pressable>
  );
}

/** The app's HeaderMenuButton. */
export function HeaderMenu({ label, sections }: { label?: string; sections: MenuSection[] }) {
  const { t } = useLocale();
  const { menu } = useOverlays();
  return <GlassCircle icon={sf('ellipsis', 'medium', 'large')} size={15} label={label ?? t('action_more_actions')} onClick={(button) => menu(button, sections)} />;
}

/** UISegmentedControl. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label?: string }) {
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  const thumb = useRef<HTMLDivElement>(null);
  return (
    <div className="segmented" role="group" aria-label={label}>
      <div
        ref={thumb}
        className="segmented-thumb"
        style={{ width: `calc(${100 / options.length}% - 4px)`, transform: `translateX(calc(${index * 100}% + ${index * 4}px))` }}
      />
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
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
