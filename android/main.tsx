// Before all that reads the time.
import { startDay } from './lib/clock';
import { version } from './demo/about.json';
import './theme.css';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { isMessage, MARK, type HostMessage, type SimulatorMessage, type Theme } from '../embed/messages';
import { App } from './App';
import type { Locale } from './lib/i18n';
import { roboto } from './lib/roboto';
import { frame, install, play, type Step } from './steps';

const asked = new URLSearchParams(location.search);
const root = document.documentElement;

const tell = (event: SimulatorMessage['event'], more?: Omit<SimulatorMessage, 'type' | 'event'>) => {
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

/** `800`, or `800,400,1200`: the milliseconds before each step on the way to a screen. Without them nothing of the way shows. */
function pausesOf(interval: string) {
  const pauses = interval.split(',').map(parseFloat);
  return pauses.every((ms) => ms >= 0) ? pauses : undefined;
}

type Screens = Record<string, { from?: string | string[]; steps: Step[] }>;
/** The steps a finger would take from Home to a screen. */
async function wayTo(id: string): Promise<Step[]> {
  if (id === 'home') return [];
  const files = import.meta.glob<{ screens: Screens }>('./fidelity/screens/*.json', { import: 'default' });
  const screens: Screens = Object.assign({}, ...(await Promise.all(Object.values(files).map((load) => load()))).map((file) => file.screens));
  // The waits are for the shots; here each step waits for its own target.
  const stepsTo = (id: string): Step[] => (screens[id] ? [...[screens[id].from ?? []].flat().flatMap(stepsTo), ...screens[id].steps.filter((step) => !('wait' in step))] : []);
  return stepsTo(id);
}

/** One screen the host asked for. Each is a start of the app. */
interface Run {
  count: number;
  screen: string;
  lang: Locale;
  interval: string;
  turn: number;
}

function Root() {
  const [theme, setTheme] = useState<Theme>(asked.get('theme') === 'dark' ? 'dark' : 'light');
  const [run, setRun] = useState<Run>({
    count: 0, screen: asked.get('screen') ?? 'home', lang: asked.get('lang') === 'en' ? 'en' : 'zh', interval: asked.get('interval') ?? '', turn: Number(asked.get('turn')) || 0,
  });
  /** Whether the phone is kept from its visitor while a screen opens. */
  const held = useRef(true);
  /** The steps under way. The next ones start once their last finger is off the phone. */
  const over = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    root.dataset.theme = theme;
    root.style.colorScheme = theme === 'dark' ? 'only dark' : 'only light';
  }, [theme]);

  useEffect(() => {
    const { screen, lang, turn } = run;
    root.lang = lang === 'en' ? 'en' : 'zh-Hant';
    const stop = new AbortController();
    const { signal } = stop;
    const letIn = holdOff();
    held.current = true;
    const what = { screen, lang, version, turn };
    const before = over.current;
    const open = async () => {
      await before;
      if (signal.aborted) return;
      const steps = await wayTo(screen);
      const pauses = pausesOf(run.interval);
      if (pauses && steps.length) {
        await frame();
        if (!signal.aborted) tell('playing', what);
        await play(steps, { lang, pauses, signal });
      } else await play(steps, { lang, instant: true, signal });
    };
    over.current = open().catch((error) => void (signal.aborted || console.error(error))).then(async () => {
      await frame();
      letIn();
      if (signal.aborted) return;
      held.current = false;
      tell('ready', what);
    });
    return () => stop.abort();
  }, [run]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== parent || !isMessage<HostMessage>(event.data)) return;
      const { data } = event;
      // A host may send anything: what is not known is taken for left out.
      const theme = data.theme === 'light' || data.theme === 'dark' ? data.theme : undefined;
      const lang = data.lang === 'zh' || data.lang === 'en' ? data.lang : undefined;
      const [screen, interval] = [data.screen, data.interval].map((value) => (typeof value === 'string' ? value : undefined));
      const turn = typeof data.turn === 'number' ? data.turn : undefined;
      if (theme) setTheme(theme);
      if (screen !== undefined || lang) {
        startDay();
        setRun((last) => ({ count: last.count + 1, screen: screen ?? last.screen, lang: lang ?? last.lang, interval: interval ?? last.interval, turn: turn ?? last.turn }));
      }
      // A new start then shows what the host asked for last.
      const url = new URL(location.href);
      for (const [key, value] of Object.entries({ theme, lang, screen, interval, turn })) if (value !== undefined) url.searchParams.set(key, String(value));
      history.replaceState(null, '', url);
      if (data.ping !== undefined) tell('pong', { ping: data.ping });
    };
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !event.defaultPrevented && tell('escape');
    const uses = ['pointerdown', 'wheel', 'keydown', 'click'] as const;
    let isUsed = false;
    const onUse = (event: Event) => {
      if (!event.isTrusted || held.current || isUsed) return;
      isUsed = true;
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

  return <App key={run.count} locale={run.lang} />;
}

install();
void roboto().then(() => createRoot(document.getElementById('app')!).render(<Root />));
