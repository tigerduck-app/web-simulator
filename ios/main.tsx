// Before all that reads the time.
import { startDay } from './lib/demoDay';
import './theme.css';
import { useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { isMessage, MARK, type HostMessage, type SimulatorMessage, type Theme } from '../embed/messages';
import { App } from './App';
import { guard } from './lib/guard';
import type { Locale } from './lib/i18n';
import { Spinner } from './ui/Spinner';
import { fetchRest } from './lib/background';
import { frame, install, play, type Step } from './steps';

const asked = new URLSearchParams(location.search);
const root = document.documentElement;

const tell = (event: SimulatorMessage['event'], more?: Pick<SimulatorMessage, 'ping' | 'screen' | 'lang'>) => {
  if (parent !== window) parent.postMessage({ type: MARK, event, ...more } satisfies SimulatorMessage, '*');
};

const TOUCHES = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'click', 'contextmenu', 'wheel', 'keydown', 'keyup'] as const;
/** Keeps a visitor's fingers and keys from coming between the steps that open a screen, until it is called off. */
function holdOff(): () => void {
  const over = new AbortController();
  const stop = (event: Event) => {
    if (!event.isTrusted) return;
    // Tab still leads out of the phone, and the browser keeps its shortcuts.
    if (event instanceof KeyboardEvent && (event.key === 'Tab' || event.ctrlKey || event.metaKey)) return;
    event.stopImmediatePropagation();
    if (event.type === 'keydown' && (event as KeyboardEvent).key === 'Escape') tell('escape');
    if (event.cancelable) event.preventDefault();
  };
  for (const type of TOUCHES) addEventListener(type, stop, { capture: true, passive: false, signal: over.signal });
  return () => over.abort();
}

interface ScreenFile {
  screens: Record<string, { from?: string | string[]; steps: Step[] }>;
}

/** `800`, or `800,400,1200`: the milliseconds before each step on the way to a screen. Without them nothing of the way shows. */
function pausesOf(interval: string) {
  const pauses = interval.split(',').map(parseFloat);
  return pauses.every((ms) => ms >= 0) ? pauses : undefined;
}

/** Opens a screen by the steps a finger would take. `onPlay`: they begin, for someone who watches. */
async function open(id: string, pauses: number[] | undefined, lang: Locale, signal: AbortSignal, onPlay: () => void) {
  if (id === 'home') return;
  const files = import.meta.glob<ScreenFile>('../fidelity/screens/*.json', { import: 'default' });
  const screens = Object.assign({}, ...(await Promise.all(Object.values(files).map((load) => load()))).map((file) => file.screens)) as ScreenFile['screens'];
  // The waits are for the shots; here each step waits for its own target.
  const stepsTo = (id: string): Step[] => (screens[id] ? [...[screens[id].from ?? []].flat().flatMap(stepsTo), ...screens[id].steps.filter((step) => !('wait' in step))] : []);
  if (!pauses) return play(stepsTo(id), { lang, instant: true, brisk: true, signal });
  await frame();
  if (!signal.aborted) onPlay();
  await play(stepsTo(id), { lang, pauses, signal });
}

function Root() {
  const [locale, setLocale] = useState<Locale>(asked.get('lang') === 'en' ? 'en' : 'zh');
  // index.html shows the asked theme before the first paint.
  const [theme, setTheme] = useState<Theme>(root.dataset.theme === 'dark' ? 'dark' : 'light');
  // Another screen starts the app again, so its steps always begin at Home.
  const [run, setRun] = useState({ count: 0, screen: asked.get('screen') ?? 'home', pauses: pausesOf(asked.get('interval') ?? '') });
  /** The last start whose screen stands. */
  const [arrived, setArrived] = useState(-1);

  /** The language it speaks, or is about to. */
  const speaks = useRef(locale);
  /** The steps under way. The next app starts once their last finger is off this one. */
  const opening = useRef<{ stop: () => void; over: Promise<unknown> }>({ stop: () => {}, over: Promise.resolve() });
  const restart = (lang?: Locale, screen?: string, interval?: string) => {
    opening.current.stop();
    if (lang) speaks.current = lang;
    void opening.current.over.then(() => {
      startDay();
      if (lang) setLocale(lang);
      setRun((last) => ({ count: last.count + 1, screen: screen ?? last.screen, pauses: interval === undefined ? last.pauses : pausesOf(interval) }));
    });
  };

  useEffect(() => {
    speaks.current = locale;
    root.lang = locale === 'en' ? 'en' : 'zh-Hant';
  }, [locale]);

  useEffect(() => {
    const stop = new AbortController();
    const letIn = holdOff();
    const what = { screen: run.screen, lang: locale };
    opening.current = {
      stop: () => stop.abort(),
      over: open(run.screen, run.pauses, locale, stop.signal, () => tell('playing', what))
        .catch((error) => stop.signal.aborted || console.error(error))
        .then(frame)
        .then(() => {
          letIn();
          if (stop.signal.aborted) return;
          setArrived(run.count);
          tell('ready', what);
          void fetchRest();
        }),
    };
    // A language chosen in the simulator's own settings starts it at Home, as iOS does.
  }, [run]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== parent || !isMessage<HostMessage>(event.data)) return;
      const { theme, screen, interval, ping } = event.data;
      const lang = (event.data.lang === 'zh' || event.data.lang === 'en') && event.data.lang !== speaks.current ? event.data.lang : undefined;
      // iOS starts an app again for a new language; the host then still wants the screen it asked for.
      if (lang || typeof screen === 'string') restart(lang, screen, typeof interval === 'string' ? interval : undefined);
      if (theme === 'light' || theme === 'dark') setTheme(theme);
      // A new start then shows what the host asked for last.
      const url = new URL(location.href);
      for (const [key, value] of Object.entries({ theme, lang, screen, interval })) if (typeof value === 'string') url.searchParams.set(key, value);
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

  return (
    <>
      <App key={run.count} locale={locale} setLocale={setLocale} theme={theme} />
      {arrived < run.count && run.screen !== 'home' && !run.pauses ? <div className="cover" data-glass-skip=""><Spinner /></div> : null}
    </>
  );
}

guard();
install();
const app = document.getElementById('app')!;
createRoot(app).render(<Root />);
// The first screen does not wait for it: until then theme.css draws the glass.
void import('./glass/engine').then(({ drawGlass }) => (window.__glassRests = drawGlass(app)), () => {});
