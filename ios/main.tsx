import './theme.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { isMessage, MARK, type HostMessage, type SimulatorMessage, type Theme } from '../embed/messages';
import { App } from './App';
import { guard } from './lib/guard';
import type { Locale } from './lib/i18n';
import { install, play, type Step } from './steps';

const asked = new URLSearchParams(location.search);
const root = document.documentElement;

const tell = (event: SimulatorMessage['event'], ping?: number) => {
  if (parent !== window) parent.postMessage({ type: MARK, event, ping } satisfies SimulatorMessage, '*');
};

interface ScreenFile {
  screens: Record<string, { from?: string; steps: Step[] }>;
}

/** Opens a screen by the steps a finger would take, without their animations. */
async function open(id: string, lang: Locale) {
  if (id === 'home') return;
  const files = import.meta.glob<ScreenFile>('../fidelity/screens/*.json', { import: 'default' });
  const screens = Object.assign({}, ...(await Promise.all(Object.values(files).map((load) => load()))).map((file) => file.screens)) as ScreenFile['screens'];
  const steps: Step[] = [];
  for (let screen = screens[id]; screen; screen = screens[screen.from ?? '']) steps.unshift(...screen.steps);
  await play(steps, { lang, instant: true });
}

function Root() {
  const [locale, setLocale] = useState<Locale>(asked.get('lang') === 'en' ? 'en' : 'zh');
  // index.html shows the asked theme before the first paint.
  const [theme, setTheme] = useState<Theme>(root.dataset.theme === 'dark' ? 'dark' : 'light');
  // Another screen starts the app again, so its steps always begin at Home.
  const [run, setRun] = useState({ count: 0, screen: asked.get('screen') ?? 'home' });

  useEffect(() => {
    root.lang = locale === 'en' ? 'en' : 'zh-Hant';
  }, [locale]);

  useEffect(() => {
    void open(run.screen, locale)
      .catch((error) => console.error(error))
      .then(() => requestAnimationFrame(() => tell('ready')));
    // A new language starts the app at Home, as iOS does, and opens nothing.
  }, [run]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== parent || !isMessage<HostMessage>(event.data)) return;
      const { lang, theme, screen, ping } = event.data;
      if (lang === 'zh' || lang === 'en') setLocale(lang);
      if (theme === 'light' || theme === 'dark') setTheme(theme);
      if (typeof screen === 'string') setRun(({ count }) => ({ count: count + 1, screen }));
      if (ping !== undefined) tell('pong', ping);
    };
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !event.defaultPrevented && tell('escape');
    const onTouch = (event: PointerEvent) => event.isTrusted && tell('touched');
    addEventListener('message', onMessage);
    addEventListener('keydown', onKey);
    addEventListener('pointerdown', onTouch, { capture: true, once: true });
    return () => {
      removeEventListener('message', onMessage);
      removeEventListener('keydown', onKey);
      removeEventListener('pointerdown', onTouch, { capture: true });
    };
  }, []);

  return <App key={run.count} locale={locale} setLocale={setLocale} theme={theme} />;
}

guard();
install();
createRoot(document.getElementById('app')!).render(<Root />);
