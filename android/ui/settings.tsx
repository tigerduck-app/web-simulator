import type { ReactNode } from 'react';
import { icon, Icon } from './Icon';
import { Pressable } from './Pressable';
import { Text } from './Text';

/** A card of settings rows, a line between two (ContentCard, SettingsRows.kt). */
export const SettingsCard = ({ children }: { children: ReactNode }) => <div className="settings-card">{children}</div>;

export const ToggleRow = ({ label, isOn, onToggle }: { label: string; isOn: boolean; onToggle: () => void }) => (
  <Pressable className="settings-row" role="switch" aria-checked={isOn} onClick={onToggle}>
    <Text of="body-medium" className="settings-label">{label}</Text>
    <i className="switch" aria-hidden="true" />
  </Pressable>
);

export const LinkRow = ({ label, onOpen }: { label: string; onOpen: () => void }) => (
  <Pressable className="settings-row" onClick={onOpen}>
    <Text of="body-medium" className="settings-label">{label}</Text>
    <Icon name={icon('ChevronRight')} size={18} className="settings-chevron" />
  </Pressable>
);
