// Plays the steps that lead to a screen, and tells what the screen shows. The steps are those of fidelity/README.md, without the
// one no Android screen needs: `kind: "field"` of a target.
import data from './demo/demo.json';
import table from './demo/strings.json';
import { text as textIn, type DemoText } from './lib/demo';
import type { Locale } from './lib/i18n';

/** What a step acts on: a localization key, a text's place in demo.json, or a label, and how to match it. */
export type Target = string | {
  key?: string;
  demo?: string;
  label?: string | Record<Locale, string>;
  match?: 'equals' | 'prefix' | 'contains';
  kind?: 'button' | 'text' | 'switch';
  index?: number;
};
type Point = [x: number, y: number];
export type Step =
  | { tab: string }
  | { tap: Target }
  | { hold: Target }
  | { press: Target; ms: number }
  | { at: Point; ms?: number }
  | { swipe: Target; dir: 'left' | 'right' | 'up' | 'down'; by: number }
  | { drag: Point; to: Point }
  | { scrollTo: Target }
  | { type: string; into: Target }
  | { back: true }
  /** `nudge` is for the app alone: where its drags, which end some points off, are set right. */
  | { waitFor: Target; nudge?: Point }
  | { wait: number };

type Kind = 'button' | 'field' | 'image' | 'switch' | 'tab' | 'slider' | 'header' | 'text';
export interface ScreenElement {
  kind: Kind;
  label: string;
  value: string;
  frame: [x: number, y: number, width: number, height: number];
  enabled: boolean;
  selected: boolean;
}

declare global {
  interface Window {
    /** Above zero while the app moves something that document.getAnimations() does not list. */
    __busy?: number;
    __simulator?: { play: typeof play; settled: typeof settled; elements: typeof elements };
  }
}

const STILL_MS = 5000;
const FIND_MS = 2000;
const HOLD_MS = 600;
/** Points a drag moves per frame, about 600 a second, and one that nobody sees. */
const DRAG_STEP = 10;
const BRISK_STEP = 100;
/** Long enough at rest for the app to give a drag no speed (RESTS_MS of lib/gesture.ts). */
const BRISK_REST_MS = 100;
/** No finger or mouse has this id. */
const POINTER = 9041;

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
/** A background tab draws no frames, so the timer goes on without one. */
export const frame = () => new Promise<void>((done) => {
  requestAnimationFrame(() => done());
  setTimeout(done, 100);
});

/** Waits until nothing has moved for two frames. */
export async function settled(): Promise<void> {
  const end = performance.now() + STILL_MS;
  for (let still = 0; still < 2;) {
    await frame();
    still = (window.__busy ?? 0) > 0 || document.getAnimations().some(({ playState }) => playState === 'running') ? 0 : still + 1;
    if (performance.now() > end) return console.error(`[steps] still moving after ${STILL_MS} ms`);
  }
}

const ROLES: Record<string, Kind> = { button: 'button', img: 'image', menuitem: 'button', radio: 'button', switch: 'switch', tab: 'tab', slider: 'slider', heading: 'header' };

const plain = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
const hidden = (element: Element) =>
  element.getAttribute('aria-hidden') === 'true' || element.hasAttribute('inert') || !element.checkVisibility({ visibilityProperty: true, opacityProperty: true });

function kindOf(element: Element): Kind | null {
  const role = element.getAttribute('role');
  if (role && ROLES[role]) return ROLES[role];
  if (element.tagName === 'BUTTON') return 'button';
  if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') return 'field';
  return element.classList.contains('text') ? 'text' : null;
}

/** A control is named by its label, or else by the texts in it, each on its own, as TalkBack reads them. */
function labelOf(element: Element): string {
  // Android reads what is in a field, and its name only while it is empty.
  const { value, type } = element as HTMLInputElement;
  const own = kindOf(element) === 'field' && value ? (type === 'password' ? '•'.repeat(value.length) : value) : element.getAttribute('aria-label');
  if (own !== null) return plain(own);
  if (kindOf(element) === 'text') return plain(element.textContent);
  return [...element.querySelectorAll('.text, [role=img]')].filter((part) => !part.closest('[aria-hidden="true"]')).map(labelOf).filter(Boolean).join(', ');
}

function* accessible(root: Element): Generator<{ element: Element; kind: Kind }> {
  for (const element of root.children) {
    if (hidden(element)) continue;
    const kind = kindOf(element);
    if (kind) yield { element, kind };
    yield* accessible(element);
  }
}

const middleOf = (element: Element): Point => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return [x + width / 2, y + height / 2];
};
/** Whether a touch there reaches the element. */
const isOpen = (element: Element, [x, y]: Point) => {
  const hit = document.elementFromPoint(x, y);
  return hit !== null && (element.contains(hit) || hit.contains(element));
};

/** What the screen shows, in the form of the reference shots' .json. */
export function elements(): ScreenElement[] {
  const round = (value: number) => Math.round(value * 100) / 100;
  return [...accessible(document.body)].flatMap(({ element, kind }) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    // The middle of what is on the screen: a row may run past its edge, and past that of the room that scrolls it.
    const room = element.closest('.page, .search-list')?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
    if (!isOpen(element, [(Math.max(0, x) + Math.min(innerWidth, x + width)) / 2, (Math.max(room.top, y) + Math.min(room.bottom, y + height)) / 2])) return [];
    return [{
      kind, label: labelOf(element), value: element.getAttribute('aria-valuetext') ?? (kind === 'switch' ? String(Number(element.getAttribute('aria-checked') === 'true')) : ''),
      frame: [round(x), round(y), round(width), round(height)], enabled: !element.matches(':disabled'),
      selected: ['aria-selected', 'aria-checked'].some((name) => element.getAttribute(name) === 'true'),
    }];
  });
}

function wordsOf(target: Target, lang: Locale): string {
  const { key, demo, label } = typeof target === 'string' ? { key: target } : target;
  const words = key ? (table as Record<Locale, Record<string, string>>)[lang][key]
    : demo ? textIn(demo.split('.').reduce<any>((at, name) => at?.[name], data) as DemoText, lang)
      : typeof label === 'object' ? label[lang] : label;
  if (!words) throw new Error(`no text for ${JSON.stringify(target)} (android/demo/sync.mjs adds the keys that steps use)`);
  return plain(words);
}

/** Waits for the element a target means, where a touch reaches it. */
async function find(target: Target, lang: Locale, signal?: AbortSignal, only?: Kind): Promise<Element> {
  const { kind = only, match = 'equals', index = 0 } = typeof target === 'string' ? {} : target;
  const words = wordsOf(target, lang);
  const fits = (label: string) => (match === 'equals' ? label === words : match === 'prefix' ? label.startsWith(words) : label.includes(words));
  const end = performance.now() + FIND_MS;
  for (;;) {
    signal?.throwIfAborted();
    const found = [...accessible(document.body)].filter((one) => (!kind || one.kind === kind) && fits(labelOf(one.element)) && isOpen(one.element, middleOf(one.element)));
    if (found[index]) return found[index].element;
    if (performance.now() > end) throw new Error(`no ${kind ?? 'element'} "${words}" to use on the screen, which has: ${elements().map(({ label }) => label).join(' | ')}`);
    await frame();
  }
}

/** A finger on the screen: real pointer events, sent to whatever is under it or has captured it. */
function touch([x, y]: Point) {
  const start = document.elementFromPoint(x, y) ?? document.body;
  let captured: Element | null = null;
  const { setPointerCapture } = Element.prototype;
  // Browsers refuse to capture a pointer that is not a real one.
  Element.prototype.setPointerCapture = function (id) {
    if (id === POINTER) captured = this;
    else setPointerCapture.call(this, id);
  };
  const init = () => ({ bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y });
  const send = (type: string) => (captured ?? start).dispatchEvent(new PointerEvent(type, { ...init(), pointerId: POINTER, pointerType: 'touch', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1 }));
  send('pointerdown');
  return {
    /** Whether something in the app follows the finger. */
    isTaken: () => captured !== null,
    move(to: Point) {
      [x, y] = to;
      send('pointermove');
    },
    end() {
      send('pointerup');
      Element.prototype.setPointerCapture = setPointerCapture;
      const last = document.elementFromPoint(x, y);
      // A browser clicks what holds both where the finger came down and where it lifted.
      let target: Element | null = start;
      while (target && !target.contains(last)) target = target.parentElement;
      if (start.isConnected) target?.dispatchEvent(new MouseEvent('click', { ...init(), detail: 1 }));
    },
  };
}

async function press(at: Point, ms = 0) {
  const finger = touch(at);
  await (ms ? sleep(ms) : frame());
  finger.end();
}

async function drag([x, y]: Point, [toX, toY]: Point, isBrisk = false) {
  const finger = touch([x, y]);
  const moves = Math.max(4, Math.ceil(Math.hypot(toX - x, toY - y) / (isBrisk ? BRISK_STEP : DRAG_STEP)));
  for (let i = 1; i <= moves; i += 1) {
    await frame();
    finger.move([x + ((toX - x) * i) / moves, y + ((toY - y) * i) / moves]);
  }
  if (isBrisk && finger.isTaken()) await sleep(BRISK_REST_MS);
  finger.end();
}

const WAYS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

/** Between these heights scrollTo leaves an element, unless the app's own shot has it elsewhere. */
const [HIGHEST, LOWEST] = [100, 800];

async function scrollTo(target: Target, lang: Locale, app: readonly ScreenElement[]) {
  const { kind, match = 'equals' } = typeof target === 'string' ? {} : target;
  const words = wordsOf(target, lang);
  const fits = (label: string) => (match === 'equals' ? label === words : match === 'prefix' ? label.startsWith(words) : label.includes(words));
  const found = [...accessible(document.querySelector('.stage') ?? document.body)].filter((one) => (!kind || one.kind === kind) && fits(labelOf(one.element)) && !one.element.closest('[data-away]')).at(-1);
  if (!found) throw new Error(`nothing to scroll to is called "${words}"`);
  let page: Element | null = found.element;
  while (page && !/auto|scroll/.test(getComputedStyle(page).overflowY)) page = page.parentElement;
  const { top, bottom } = found.element.getBoundingClientRect();
  const there = app.find((one) => one.kind === found.kind && fits(plain(one.label)));
  page?.scrollBy({ top: there ? top - there.frame[1] : top < HIGHEST ? top - HIGHEST : Math.max(0, bottom - LOWEST), behavior: 'instant' });
}

/** React watches the value property of the element itself and would take a plain assignment for its own. */
function type(field: HTMLInputElement, text: string) {
  field.focus({ preventScroll: true });
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, field.value + text);
  field.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
}

async function perform(step: Step, { lang, app = [], brisk, signal }: PlayOptions) {
  const reach = async (target: Target, only?: Kind) => middleOf(await find(target, lang, signal, only));
  if ('tab' in step) await press(await reach(step.tab, 'tab'));
  else if ('tap' in step) await press(await reach(step.tap));
  else if ('hold' in step) await press(await reach(step.hold), HOLD_MS);
  else if ('press' in step) await press(await reach(step.press), step.ms);
  else if ('at' in step) await press(step.at, step.ms);
  else if ('drag' in step) await drag(step.drag, step.to, brisk);
  else if ('swipe' in step) {
    const [x, y] = await reach(step.swipe);
    const [dx, dy] = WAYS[step.dir];
    await drag([x, y], [x + dx * step.by, y + dy * step.by], brisk);
  } else if ('scrollTo' in step) await scrollTo(step.scrollTo, lang, app);
  else if ('type' in step) type(await find(step.into, lang, signal) as HTMLInputElement, step.type);
  // Where something is typed the first one only takes the keyboard away, which is not here.
  else if ('back' in step && document.activeElement?.matches('input, textarea')) return;
  else if ('back' in step) dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  else if ('waitFor' in step) await reach(step.waitFor);
  else if ('wait' in step) await sleep(step.wait);
}

interface PlayOptions {
  lang: Locale;
  /** What the app's shot of the screen shows: scrollTo then goes as far as the app did. */
  app?: readonly ScreenElement[];
  /** Asks the app, by data-instant on the root, to skip its animations. */
  instant?: boolean;
  /** Nobody sees the drags: they take no longer than the app needs to know them for such. */
  brisk?: boolean;
  /** Milliseconds to wait before each step that shows, the last of them before all that follow. */
  pauses?: readonly number[];
  signal?: AbortSignal;
}

/** Performs steps on the page. */
export async function play(steps: readonly Step[], options: PlayOptions): Promise<void> {
  const { instant = false, pauses, signal } = options;
  const root = document.documentElement;
  const before = root.dataset.instant;
  if (instant) root.dataset.instant = '';
  try {
    const isOver = new Promise<void>((done) => signal?.addEventListener('abort', () => done(), { once: true }));
    let shown = 0;
    for (const step of steps) {
      signal?.throwIfAborted();
      if (pauses && !('waitFor' in step)) await Promise.race([sleep(pauses[Math.min(shown++, pauses.length - 1)]), isOver]);
      signal?.throwIfAborted();
      try {
        await perform(step, options);
      } catch (error) {
        signal?.throwIfAborted();
        throw new Error(`${JSON.stringify(step)}: ${error instanceof Error ? error.message : error}`);
      }
      await settled();
    }
  } finally {
    if (instant && before === undefined) delete root.dataset.instant;
  }
}

export function install(): void {
  window.__simulator = { play, settled, elements };
}
