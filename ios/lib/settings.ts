import { phoneState } from './phoneState';

/** What the settings pages and the page menus switch, at the demo account's start. */
const DEFAULTS = {
  invertSlider: false,
  tigerSync: false,
  assignmentReminders: true,
  liveActivity: true,
};
export type Settings = typeof DEFAULTS;

const store = phoneState<Settings>('Settings', () => DEFAULTS);
export const SettingsProvider = store.Provider;

export function useSettings() {
  const [settings, setSettings] = store.useValue();
  return {
    settings,
    set: <K extends keyof Settings>(key: K, value: Settings[K]) => setSettings((all) => ({ ...all, [key]: value })),
  };
}
