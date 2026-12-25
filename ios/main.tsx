// Before all that reads the time.
import { startDay } from './lib/demoDay';
import './theme.css';
import { useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { isMessage, MARK, type HostMessage, type SimulatorMessage, type Theme } from '../embed/messages';
import { App } from './App';
import { guard } from './lib/guard';
import type { Locale } from './lib/i18n';
import { fetchRest } from './lib/background';
import { frame, install, play, type Step } from './steps';

const asked = new URLSearchParams(location.search);
const root = document.documentElement;

const tell = (event: SimulatorMessage['event'], more?: Pick<SimulatorMessage, 'ping' | 'screen'>) => {
  if (parent !== window) parent.postMessage({ type: MARK, event, ...more } satisfies SimulatorMessage, '*');
};

interface ScreenFile {
  screens: Record<string, { from?: string | string[]; steps: Step[] }>;
}

/** Opens a screen by the steps a finger would take, without their animations. */
async function open(id: string, lang: Locale, signal: AbortSignal) {
  if (id === 'home') return;
  const files = import.meta.glob<ScreenFile>('../fidelity/screens/*.json', { import: 'default' });
  const screens = Object.assign({}, ...(await Promise.all(Object.values(files).map((load) => load()))).map((file) => file.screens)) as ScreenFile['screens'];
  // The waits are for the shots; here each step waits for its own target.
  const stepsTo = (id: string): Step[] => (screens[id] ? [...[screens[id].from ?? []].flat().flatMap(stepsTo), ...screens[id].steps.filter((step) => !('wait' in step))] : []);
  await play(stepsTo(id), { lang, instant: true, signal });
}

function Root() {
  const [locale, setLocale] = useState<Locale>(asked.get('lang') === 'en' ? 'en' : 'zh');
  // index.html shows the asked theme before the first paint.
  const [theme, setTheme] = useState<Theme>(root.dataset.theme === 'dark' ? 'dark' : 'light');
  // Another screen starts the app again, so its steps always begin at Home.
  const [run, setRun] = useState({ count: 0, screen: asked.get('screen') ?? 'home' });

  /** The language it speaks, or is about to. */
  const speaks = useRef(locale);
  /** The steps under way. The next app starts once their last finger is off this one. */
  const opening = useRef<{ stop: () => void; over: Promise<unknown> }>({ stop: () => {}, over: Promise.resolve() });
  const restart = (lang?: Locale, screen?: string) => {
    opening.current.stop();
    if (lang) speaks.current = lang;
    void opening.current.over.then(() => {
      startDay();
      if (lang) setLocale(lang);
      setRun((last) => ({ count: last.count + 1, screen: screen ?? last.screen }));
    });
  };

  useEffect(() => {
    speaks.current = locale;
    root.lang = locale === 'en' ? 'en' : 'zh-Hant';
  }, [locale]);

  useEffect(() => {
    const stop = new AbortController();
    opening.current = {
      stop: () => stop.abort(),
      over: open(run.screen, locale, stop.signal)
        .catch((error) => stop.signal.aborted || console.error(error))
        .then(frame)
        .then(() => {
          if (stop.signal.aborted) return;
          tell('ready', { screen: run.screen });
          void fetchRest();
        }),
    };
    // A language chosen in the simulator's own settings starts it at Home, as iOS does.
  }, [run]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== parent || !isMessage<HostMessage>(event.data)) return;
      const { theme, screen, ping } = event.data;
      const lang = (event.data.lang === 'zh' || event.data.lang === 'en') && event.data.lang !== speaks.current ? event.data.lang : undefined;
      // iOS starts an app again for a new language; the host then still wants the screen it asked for.
      if (lang || typeof screen === 'string') restart(lang, screen);
      if (theme === 'light' || theme === 'dark') setTheme(theme);
      // A new start then shows what the host asked for last.
      const url = new URL(location.href);
      for (const [key, value] of Object.entries({ theme, lang, screen })) if (typeof value === 'string') url.searchParams.set(key, value);
      history.replaceState(null, '', url);
      if (ping !== undefined) tell('pong', { ping });
    };
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !event.defaultPrevented && tell('escape');
    const uses = ['pointerdown', 'wheel', 'keydown'] as const;
    const onUse = (event: Event) => {
      // The steps that open a screen press too.
      if (!event.isTrusted) return;
      uses.forEach((name) => removeEventListener(name, onUse, { capture: true }));
      tell('touched');
    };
    addEventListener('message', onMessage);
    addEventListener('keydown', onKey);
    uses.forEach((name) => addEventListener(name, onUse, { capture: true, passive: true }));
    return () => {
      removeEventListener('message', onMessage);
      removeEventListener('keydown', onKey);
      uses.forEach((name) => removeEventListener(name, onUse, { capture: true }));
    };
  }, []);

  return <App key={run.count} locale={locale} setLocale={setLocale} theme={theme} />;
}

guard();
install();
const app = document.getElementById('app')!;
createRoot(app).render(<Root />);
// The first screen does not wait for it: until then theme.css draws the glass.
void import('./glass/engine').then(({ drawGlass }) => (window.__glassRests = drawGlass(app)), () => {});
