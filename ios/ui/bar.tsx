import { Icon, sf, type Symbol } from './Icon';
import { Pressable } from './Pressable';
import './bar.css';

export interface BarItem {
  /** Shown as a word without an `icon`, and the name of the button either way. */
  label: string;
  icon?: Symbol;
  /** Filled with the accent: a confirming button with a symbol. */
  prominent?: boolean;
  /** A confirming button with a word. */
  strong?: boolean;
  disabled?: boolean;
  /** Opens a menu, also under a finger that stays. */
  menu?: boolean;
  onClick: (button: HTMLButtonElement) => void;
}

/** UIKit's bar buttons: 44 pt of glass around one or more words or symbols. */
export function BarButtons({ items }: { items: BarItem[] }) {
  return (
    <div className={items[0].prominent ? 'bar-glass bar-prominent' : 'bar-glass glass'}>
      {items.map(({ label, icon, strong, disabled, menu, onClick }) => (
        <Pressable key={label} press="none" className={icon ? 'bar-item bar-symbol' : strong ? 'bar-item bar-strong' : 'bar-item'} aria-label={icon ? label : undefined} aria-haspopup={menu ? 'menu' : undefined} disabled={disabled} onClick={(event) => onClick(event.currentTarget)}>
          {icon ? <Icon name={icon} size={17} /> : label}
        </Pressable>
      ))}
    </div>
  );
}

/** One bar button. */
export const BarButton = (item: BarItem) => <BarButtons items={[item]} />;

/** The round back button of a page, which iOS names after the page below. */
export function BackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Pressable press="glass" className="bar-back glass" aria-label={label} onClick={onClick}>
      <Icon name={sf('chevron.backward', 'semibold', 'large')} size={17} />
    </Pressable>
  );
}
