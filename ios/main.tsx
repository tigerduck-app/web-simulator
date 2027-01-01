// Before all that reads the time.
import { startDay } from './lib/demoDay';
import { version } from '../demo/about.json';
import './theme.css';
import { useCallback, useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { isMessage, MARK, type HostMessage, type SimulatorMessage, type Theme } from '../embed/messages';
import { App } from './App';
import { guard } from './lib/guard';
import type { Locale } from './lib/i18n';
import { fetchRest, partLater, wait } from './lib/background';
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

interface ScreenFile {
  screens: Record<string, { from?: string | string[]; steps: Step[] }>;
}

/** `800`, or `800,400,1200`: the milliseconds before each step on the way to a screen. Without them nothing of the way shows. */
function pausesOf(interval: string) {
  const pauses = interval.split(',').map(parseFloat);
  return pauses.every((ms) => ms >= 0) ? pauses : undefined;
}

const files = Object.values(import.meta.glob<ScreenFile>('../fidelity/screens/*.json', { import: 'default' }));
const readScreens = async (): Promise<ScreenFile['screens']> => Object.assign({}, ...(await Promise.all(files.map((load) => load()))).map((file) => file.screens));
// A host may ask for another one.
if (parent !== window) partLater(readScreens);

/** The steps a finger would take from Home to a screen. */
async function wayTo(id: string): Promise<Step[]> {
  if (id === 'home') return [];
  const screens = await readScreens();
  // The waits are for the shots; here each step waits for its own target.
  const stepsTo = (id: string): Step[] => (screens[id] ? [...[screens[id].from ?? []].flat().flatMap(stepsTo), ...screens[id].steps.filter((step) => !('wait' in step))] : []);
  return stepsTo(id);
}

/** Waits for the icons of what shows, a moment at most. */
function iconsCome() {
  const shown = [...document.querySelectorAll<HTMLElement>('.sf')].filter((icon) => !icon.closest('[data-away], [inert]'));
  const urls = new Set(shown.map((icon) => icon.style.maskImage.slice(5, -2)));
  return Promise.race([wait(1000), Promise.all([...urls].map((src) => Object.assign(new Image(), { crossOrigin: '', src }).decode().catch(() => {})))]);
}

/** One screen the host asked for. */
interface Run {
  count: number;
  /** Another one is another start of the app. */
  app: number;
  /** The request it answers. */
  turn: number;
  screen: string;
  /** Those left to take, once they are known. */
  steps?: Step[];
  pauses?: number[];
  /** Whether the way there would flash by. */
  isCovered: boolean;
}

function Root() {
  const [locale, drawIn] = useState<Locale>(asked.get('lang') === 'en' ? 'en' : 'zh');
  // The new screens read the page's language as they are drawn.
  const setLocale = useCallback((lang: Locale) => {
    root.lang = lang === 'en' ? 'en' : 'zh-Hant';
    drawIn(lang);
  }, []);
  // index.html shows the asked theme before the first paint.
  const [theme, setTheme] = useState<Theme>(root.dataset.theme === 'dark' ? 'dark' : 'light');
  /** What the host asked for last. */
  const wanted = useRef({ lang: locale, screen: asked.get('screen') ?? 'home', interval: asked.get('interval') ?? '', turn: Number(asked.get('turn')) });
  const [run, setRun] = useState((): Run => {
    const { screen, interval } = wanted.current;
    const pauses = pausesOf(interval);
    return { count: 0, app: 0, turn: wanted.current.turn, screen, pauses, isCovered: !pauses && screen !== 'home' };
  });
  /** The last run whose screen stands. */
  const [arrived, setArrived] = useState(-1);

  /** The screen that stands as its steps left it. */
  const stands = useRef<{ screen: string; lang: Locale }>(undefined);
  /** Whether the phone is kept from its visitor while a screen opens. */
  const held = useRef(false);
  /** The steps under way. The next ones start once their last finger is off the phone. */
  const opening = useRef<{ stop: () => void; over: Promise<unknown> }>({ stop: () => {}, over: Promise.resolve() });
  const show = async (more: Partial<typeof wanted.current>) => {
    const mine = (wanted.current = { ...wanted.current, ...more });
    opening.current.stop();
    await opening.current.over;
    const at = stands.current;
    // A list that cannot be read leaves the new start to say so.
    const [way, done] = await Promise.all([wayTo(mine.screen), at && wayTo(at.screen)]).catch((): undefined[] => []);
    if (wanted.current !== mine) return;
    // What lies behind the screen that stands is opened from there. All else starts the app again, for nothing leads back.
    const left = way && done?.every((step, i) => step === way[i]) && stands.current === at && at?.lang === mine.lang ? way.slice(done.length) : undefined;
    const goesOn = left !== undefined;
    const steps = left ?? way;
    const pauses = pausesOf(mine.interval);
    if (!goesOn) {
      startDay();
      setLocale(mine.lang);
    }
    // One who asks again before this is drawn starts from what is on its way.
    stands.current = undefined;
    setRun(({ count, app }) => ({
      count: count + 1, app: goesOn ? app : app + 1, turn: mine.turn, screen: mine.screen, steps, pauses, isCovered: !pauses && (!steps || steps.filter((step) => !('waitFor' in step)).length > (goesOn ? 1 : 0)),
    }));
  };

  useEffect(() => {
    wanted.current.lang = locale;
  }, [locale]);

  useEffect(() => {
    const stop = new AbortController();
    const { signal } = stop;
    const letIn = holdOff();
    held.current = true;
    // Two requests may come so close that nobody has stopped the first one's steps.
    const before = opening.current;
    before.stop();
    const what = { screen: run.screen, lang: locale, version, turn: run.turn };
    stands.current = undefined;
    const open = async () => {
      await before.over;
      const steps = run.steps ?? (await wayTo(run.screen));
      if (!run.pauses || !steps.length) return play(steps, { lang: locale, instant: true, brisk: true, signal });
      await frame();
      if (!signal.aborted) tell('playing', what);
      await play(steps, { lang: locale, pauses: run.pauses, signal });
    };
    opening.current = {
      stop: () => stop.abort(),
      over: open()
        .then(iconsCome)
        .then(() => true, (error) => void (signal.aborted || console.error(error)))
        .then(async (isThere) => {
          await frame();
          letIn();
          if (signal.aborted) return;
          held.current = false;
          if (isThere) stands.current = what;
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
      const { theme, screen, interval, turn, ping } = event.data;
      const lang = (event.data.lang === 'zh' || event.data.lang === 'en') && event.data.lang !== wanted.current.lang ? event.data.lang : undefined;
      // iOS starts an app again for a new language; the host then still wants the screen it asked for.
      if (lang || typeof screen === 'string') void show({ ...(lang && { lang }), ...(typeof screen === 'string' && { screen }), ...(typeof interval === 'string' && { interval }), ...(typeof turn === 'number' && { turn }) });
      if (theme === 'light' || theme === 'dark') setTheme(theme);
      // A new start then shows what the host asked for last.
      const url = new URL(location.href);
      for (const [key, value] of Object.entries({ theme, lang, screen, interval, turn })) if (value !== undefined) url.searchParams.set(key, String(value));
      history.replaceState(null, '', url);
      if (ping !== undefined) tell('pong', { ping });
    };
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !event.defaultPrevented && tell('escape');
    const uses = ['pointerdown', 'wheel', 'keydown', 'click', 'input'] as const;
    let isUsed = false;
    const onUse = (event: Event) => {
      // The steps that open a screen press too, and the browser follows some with a click or input of its own.
      // Assistive technology sends these two alone.
      if (!event.isTrusted || held.current) return;
      stands.current = undefined;
      if (!isUsed) tell('touched');
      isUsed = true;
    };
    const gone = new AbortController();
    const { signal } = gone;
    addEventListener('message', onMessage, { signal });
    addEventListener('keydown', onKey, { signal });
    uses.forEach((name) => addEventListener(name, onUse, { capture: true, passive: true, signal }));
    return () => gone.abort();
  }, []);

  return (
    <>
      <App key={run.app} locale={locale} setLocale={setLocale} theme={theme} />
      {arrived < run.count && run.isCovered ? <div className="cover" data-glass-skip="" /> : null}
    </>
  );
}

guard();
install();
const app = document.getElementById('app')!;
// A computer without SF draws in a font of this page, which a browser asks for as it lays out a text. Each text is measured once, so all wait for it.
const letter = document.body.appendChild(Object.assign(document.createElement('i'), { textContent: 'a' }));
letter.style.visibility = 'hidden';
letter.getBoundingClientRect();
const fonts = [...document.fonts].filter(({ status }) => status === 'loading').map(({ loaded }) => loaded);
void Promise.race([wait(3000), Promise.allSettled(fonts)]).then(() => {
  letter.remove();
  createRoot(app).render(<Root />);
});
// The first screen does not wait for it: until then theme.css draws the glass.
void import('./glass/engine').then(({ drawGlass }) => (window.__glassRests = drawGlass(app)), () => {});
