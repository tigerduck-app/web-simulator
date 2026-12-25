import type { IconName } from './Icon';
import { Icon } from './Icon';
import { Pressable } from './Pressable';
import { Text } from './Text';

export interface Tab {
  id: string;
  label: string;
  icon: IconName;
}

/** Material's navigation bar (BottomTabBar), and under it the room of Android's gesture bar. */
export function BottomBar({ tabs, selected, onSelect }: { tabs: readonly Tab[]; selected?: string; onSelect: (id: string) => void }) {
  return (
    <nav className="tabs" role="tablist">
      {tabs.map(({ id, label, icon }) => (
        <Pressable key={id} className="tab" role="tab" aria-selected={id === selected} onClick={() => onSelect(id)}>
          <span className="tab-icon"><Icon name={icon} /></span>
          <Text of="tab-label">{label}</Text>
        </Pressable>
      ))}
    </nav>
  );
}
