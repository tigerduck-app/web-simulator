import { createContext, createElement, useContext, useMemo, useState, type ReactNode } from 'react';
import { usePrefs } from './prefs';

/** The page of the web that the app's own browser is on. */
function useBrowserState() {
  const [url, setUrl] = useState<string>();
  return useMemo(() => ({ url, open: setUrl, close: () => setUrl(undefined) }), [url]);
}
const Context = createContext<ReturnType<typeof useBrowserState> | null>(null);
export const BrowserState = ({ children }: { children: ReactNode }) => createElement(Context.Provider, { value: useBrowserState() }, children);
export function useBrowser() {
  const value = useContext(Context);
  if (!value) throw new Error('useBrowser needs BrowserState above it');
  return value;
}

/** Opens a link as the setting has it (openLink): in the app's browser, or in the phone's own, which is another app and none of this one's. */
export function useLink(): (url: string) => void {
  const { prefs } = usePrefs();
  const { open } = useBrowser();
  return (url) => prefs.opensLinksInApp && url.startsWith('https:') && open(url);
}

const MOODLE = 'https://moodle2.ntust.edu.tw';
/** Opens a page of Moodle, by its path there. The app does so in its own browser, whatever the setting. */
export function useMoodleSite(): (path: string) => void {
  const { open } = useBrowser();
  return (path) => open(MOODLE + path);
}
/** Opens what a text of Moodle links to: a page of Moodle as such, and any other as a link. */
export function useTextLink(): (link: { href: string }) => void {
  const open = useLink();
  const openSite = useMoodleSite();
  return ({ href }) => (href.startsWith(`${MOODLE}/`) ? openSite(href.slice(MOODLE.length)) : open(href));
}
