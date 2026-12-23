import { useHold } from '../lib/gesture';
import { Icon, sf } from './Icon';
import { useOverlays } from './overlays';
import { Pressable } from './Pressable';

const HOLD_MS = 500;

/** The app's HeaderUnreadFilter: a tap shows only what is unread, a long press offers to read it all. */
export function UnreadFilter({ on, onToggle, label, readAllLabel, readAll }: {
  on: boolean;
  onToggle: () => void;
  label: string;
  readAllLabel: string;
  /** Left out while nothing shown is unread. */
  readAll?: () => void;
}) {
  const { menu } = useOverlays();
  const hold = useHold(HOLD_MS, (button) => menu(button, [{ items: [{ label: readAllLabel, icon: sf('checkmark.circle'), disabled: !readAll, onSelect: readAll }] }], 'held'));
  return (
    <Pressable
      press="glass"
      className="header-circle glass"
      aria-label={label}
      aria-pressed={on}
      onClick={onToggle}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={hold}
    >
      <Icon name={on ? sf('line.3.horizontal.decrease.circle.fill', 'regular', 'large+layers') : sf('line.3.horizontal.decrease.circle', 'regular', 'large+layers')} size={17} />
    </Pressable>
  );
}
