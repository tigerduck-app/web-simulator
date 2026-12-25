import type { Ref } from 'react';
import { useFinger } from '../lib/gesture';
import type { IconName } from './Icon';
import { Icon } from './Icon';
import { Pressable } from './Pressable';
import { Text } from './Text';

export interface Tab {
  id: string;
  label: string;
  icon: IconName;
}

/** Material's navigation bar (BottomTabBar), one tab of which has a menu for who stays on it, and under it the room of Android's gesture bar. */
export function BottomBar({ tabs, selected, onSelect, held }: { tabs: readonly Tab[]; selected?: string; onSelect: (id: string) => void; held: { id: string; ref: Ref<HTMLElement>; onHold: () => void } }) {
  const { handlers, spent } = useFinger({ onHold: held.onHold });
  return (
    <nav className="tabs" role="tablist">
      {tabs.map(({ id, label, icon }) => (
        <Pressable key={id} className="tab" role="tab" aria-selected={id === selected} {...(id === held.id ? { ...handlers, onClick: () => spent.current || onSelect(id) } : { onClick: () => onSelect(id) })}>
          {id === held.id ? <i ref={held.ref} className="menu-anchor" /> : null}
          <span className="tab-icon"><Icon name={icon} /></span>
          <Text of="tab-label">{label}</Text>
        </Pressable>
      ))}
    </nav>
  );
}
