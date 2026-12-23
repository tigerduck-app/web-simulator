import { useEffect, type ReactNode } from 'react';
import type { Theme } from '../../embed/messages';
import { accentColor } from './accent';
import { useSettings } from './settings';

/** Shows the page in a theme. */
function show(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme === 'dark' ? 'only dark' : 'only light';
}

/** The theme and the accent chosen in the settings; `theme` is the host's, which "Follow system" follows. */
export function Look({ theme, children }: { theme: Theme; children: ReactNode }) {
  const { settings } = useSettings();
  const shown = settings.theme === 'system' ? theme : settings.theme;
  useEffect(() => show(shown), [shown]);
  return <div className="look" style={{ ['--accent' as string]: accentColor(settings.accent.stops[0]) }}>{children}</div>;
}
