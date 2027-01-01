import { cubicBezier } from 'motion/react';
import table from '../demo/strings.json';
import { demo as data, text as textIn, type DemoText } from './lib/demo';
import { format, type Locale } from './lib/i18n';
import { seen } from './lib/seen';
import { restAt, restSharp } from './ui/pageEnd';

/** What a step acts on: a localization key, a text's place in demo.json, or a label, and how to match it. See fidelity/README.md. */
export type Target = string | {
  key?: string;
  demo?: string;
  label?: string | Record<Locale, string>;
  args?: (string | number)[];
  match?: 'equals' | 'prefix' | 'contains';
  kind?: 'button' | 'text' | 'field' | 'switch';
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
  | { drag: Point; to: Point; ms?: number }
  | { scrollTo: Target }
  | { type: string; into: Target }
  | { back: true }
  | { waitFor: Target }
  | { wait: number };

export type Kind = 'button' | 'link' | 'switch' | 'field' | 'tab' | 'slider' | 'image' | 'header' | 'text' | 'other';
export interface ScreenElement {
  kind: Kind | 'symbol' | 'lines';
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
    /** Whether the glass is all drawn, once its engine is there. */
    __glassRests?: () => boolean;
  }
}

const WIDTH = 402;
const HEIGHT = 874;
/** Between these heights scrollTo leaves an element. */
const SCROLL_TOP = 120;
const SCROLL_BOTTOM = 760;
const STILL_MS = 5000;
/** A page or a file may take this long to come over a slow network: as long as the host gives a screen to open. */
const LOAD_MS = 20_000;
const FIND_MS = 2000;
/** Points a drag moves per frame, about 600 a second, and one that nobody sees. */
const DRAG_STEP = 10;
const BRISK_STEP = 100;
/** Long enough at rest for the app to give a drag no speed (lib/gesture.ts). */
const BRISK_HOLD_MS = 100;
const SCROLL_STARTS = 10;
/** The finger of the app's own test: XCTest's pace, read from its recordings, points per second for a drag and for a swipe back, and its rest at the end. */
const PACE = cubicBezier(0.254, 0.17, 0.759, 0.892);
const SLOW = 250;
const BACK = 500;
const HOLD_MS = 500;
const GLIDE_FRAMES = 30;
/** It rests on the screen this long before it sets off (press(forDuration:) in SimulatorReferenceTests.swift). */
const PRESS_MS = 50;
/** No finger or mouse has this id. */
const POINTER = 9041;

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
/** A background tab draws no frames, so the timer goes on without one. */
export const frame = () => new Promise<number>((done) => {
  requestAnimationFrame(done);
  setTimeout(() => done(performance.now()), 100);
});

const loading = () => (window.__busy ?? 0) > 0 || !!document.querySelector('.nav-loading:not([data-away] *)');
/** `long`: also what takes a second or more, as the ring of a countdown or a label that goes after three. No way to a page does. */
const moving = (long: boolean) => loading() || document.getAnimations().some(({ playState, timeline, effect }) => {
  if (playState !== 'running' || timeline !== document.timeline || (effect as KeyframeEffect | null)?.target?.closest('.cover')) return false;
  return Number(effect!.getComputedTiming().endTime) < (long ? Infinity : 1000);
});

/** Waits until nothing has moved for two frames. What turns for ever does not count. */
export const settled = async (long = true): Promise<void> => {
  const latest = performance.now() + LOAD_MS;
  let end = performance.now() + STILL_MS;
  for (let still = 0; still < 2;) {
    await frame();
    if (loading()) end = Math.min(latest, performance.now() + STILL_MS);
    still = moving(long) ? 0 : still + 1;
    if (performance.now() > end) {
      console.error(`[steps] still moving after ${STILL_MS} ms`);
      return;
    }
  }
};

const ROLES: Record<string, Kind> = {
  button: 'button', menuitem: 'button', menuitemradio: 'button', menuitemcheckbox: 'button', option: 'button', radio: 'button', combobox: 'button',
  link: 'link', switch: 'switch', checkbox: 'switch', textbox: 'field', searchbox: 'field', tab: 'tab', slider: 'slider', img: 'image', heading: 'header',
};
const TAGS: Record<string, Kind> = { BUTTON: 'button', SUMMARY: 'button', SELECT: 'button', TEXTAREA: 'field', IMG: 'image' };
const INPUTS: Record<string, Kind> = { checkbox: 'switch', radio: 'button', button: 'button', submit: 'button', color: 'button', range: 'slider' };

/** Whether a text stands in an element itself, not only in what it holds. */
const holdsText = (element: Element) => [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.nodeValue?.trim());

function kindOf(element: Element): Kind | null {
  const role = element.getAttribute('role');
  if (role && ROLES[role]) return ROLES[role];
  if (element instanceof HTMLInputElement) return INPUTS[element.type] ?? 'field';
  if (element instanceof HTMLAnchorElement && element.href) return 'link';
  if (TAGS[element.tagName]) return TAGS[element.tagName];
  if (/^H[1-6]$/.test(element.tagName)) return 'header';
  if (holdsText(element)) return 'text';
  return element.hasAttribute('aria-label') ? 'other' : null;
}

const plain = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
const hidden = (element: Element) =>
  element.getAttribute('aria-hidden') === 'true' || element.hasAttribute('inert') || !element.checkVisibility({ visibilityProperty: true, opacityProperty: true });

function textOf(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? '';
  return node instanceof Element && !hidden(node) ? [...node.childNodes].map(textOf).join('') : '';
}

/** The texts and images inside an element, each on its own, as iOS reads a button's. */
function parts(element: Element): string[] {
  return [...element.children].filter((child) => !hidden(child)).flatMap((child) => (kindOf(child) ? [labelOf(child)] : parts(child))).filter(Boolean);
}

function labelOf(element: Element): string {
  const by = element.getAttribute('aria-labelledby');
  if (by) return plain(by.split(/\s+/).map((id) => document.getElementById(id)?.textContent).join(' '));
  const own = element.getAttribute('aria-label') ?? element.getAttribute('alt');
  if (own !== null) return plain(own);
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return plain([...(element.labels ?? [])].map((label) => label.textContent).join(' ')) || plain(element.placeholder);
  }
  return holdsText(element) ? plain(textOf(element)) : parts(element).join(', ');
}

/** Every element iOS would name, in the page's order, seen or not. A control's insides belong to it.
    `inside` also gives the texts in a button, which only the app's test tells apart from it. */
function* accessible(root: Element, inside = false): Generator<{ element: Element; kind: Kind }> {
  for (const element of root.children) {
    if (hidden(element)) continue;
    const kind = kindOf(element);
    if (kind) yield { element, kind };
    if (!kind || kind === 'other' || (inside && kind === 'button')) yield* accessible(element, inside);
    // A link or a button may stand in the middle of a text.
    else if (kind === 'text' || kind === 'header') yield* [...accessible(element)].filter((inner) => inner.kind !== 'text');
  }
}

/** The part of an element that its scroll containers and the screen leave, or null. */
function visible(element: Element): DOMRect | null {
  const box = element.getBoundingClientRect();
  let [left, top, right, bottom] = [Math.max(0, box.left), Math.max(0, box.top), Math.min(innerWidth, box.right), Math.min(innerHeight, box.bottom)];
  for (let above = element.parentElement; above && above !== document.body; above = above.parentElement) {
    if (getComputedStyle(above).overflow === 'visible') continue;
    const clip = above.getBoundingClientRect();
    [left, top, right, bottom] = [Math.max(left, clip.left), Math.max(top, clip.top), Math.min(right, clip.right), Math.min(bottom, clip.bottom)];
  }
  return right - left >= 1 && bottom - top >= 1 ? new DOMRect(left, top, right - left, bottom - top) : null;
}

/** Whether nothing covers an element there: the status bar, which takes the touches on it, hides nothing. One that takes no pointers lets its parents or the rest of its page be hit. */
function open(element: Element, x: number, y: number): boolean {
  const hit = document.elementsFromPoint(x, y).find((one) => !one.matches('.page-time'));
  if (!hit) return false;
  return element.contains(hit) || hit.contains(element) || (getComputedStyle(element).pointerEvents === 'none' && element.closest('.page')?.contains(hit) === true);
}

function middle(element: Element): Point | null {
  const box = visible(element);
  if (!box) return null;
  const point: Point = [box.x + box.width / 2, box.y + box.height / 2];
  return open(element, ...point) ? point : null;
}

/** Also where only a strip of an element is left between two that float over it. */
function shows(element: Element): boolean {
  const box = visible(element);
  return box !== null && [0.5, 0.1, 0.9].some((x) => [0.5, 0.1, 0.9, 0.3, 0.7, 0.02].some((y) => open(element, box.x + box.width * x, box.y + box.height * y)));
}

const isField = (element: Element | null): element is HTMLInputElement | HTMLTextAreaElement =>
  element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;

function valueOf(element: Element, kind: Kind): string {
  if (kind === 'switch') return element.getAttribute('aria-checked') === 'true' || (element instanceof HTMLInputElement && element.checked) ? '1' : '0';
  return isField(element) || element instanceof HTMLSelectElement ? element.value : element.getAttribute('aria-valuetext') ?? element.getAttribute('aria-valuenow') ?? '';
}

/** Where an element is. A card that takes the touches of its whole row is as large as that, as in the app, and so are the glyphs that are touched beside them and a filter. */
function areaOf(element: Element): DOMRect {
  const box = element.getBoundingClientRect();
  if (!element.matches('.press-card, .sheet-close, .chip.touch-area, .home-add, .password-field > button')) return box;
  const { position, top, right, bottom, left } = getComputedStyle(element, '::after');
  if (position !== 'absolute') return box;
  const [up, east, down, west] = [top, right, bottom, left].map((side) => -parseFloat(side));
  // A row of Home takes touches from a little below the top of its frame, which lies on a whole point from its card.
  const over = Math.ceil(up);
  return new DOMRect(box.x - west, box.y - over, box.width + west + east, box.height + over + down);
}

/** What the screen shows, in the form of the reference shots' .json. */
export function elements(): ScreenElement[] {
  const round = (value: number) => Math.round(value * 100) / 100;
  // The sizes `npm run icons` draws symbols at, and where those of the page that shows lie.
  const symbols = [...document.querySelectorAll<HTMLElement>('[data-symbol]')].map((icon): ScreenElement => {
    const { x, y, width, height } = icon.closest('[data-away], [inert]') ? new DOMRect() : icon.getBoundingClientRect();
    return { kind: 'symbol', label: icon.dataset.symbol!, value: '', frame: [round(x), round(y), round(width), round(height)], enabled: true, selected: false };
  });
  // The texts `npm run texts` asks iOS about.
  const lines = [...document.querySelectorAll<HTMLElement>('[data-setting]')].map((node): ScreenElement => (
    { kind: 'lines', label: node.dataset.text!, value: node.dataset.setting!, frame: [0, 0, 0, 0], enabled: true, selected: false }
  ));
  return [...accessible(document.body)].filter(({ element }) => shows(element)).map(({ element, kind }): ScreenElement => {
    const { x, y, width, height } = areaOf(element);
    return {
      kind,
      label: labelOf(element),
      value: valueOf(element, kind),
      frame: [round(x), round(y), round(width), round(height)],
      enabled: !element.matches(':disabled') && element.getAttribute('aria-disabled') !== 'true',
      selected: ['aria-selected', 'aria-current', 'aria-pressed'].some((name) => !['false', null].includes(element.getAttribute(name)))
        || (kind === 'button' && element.getAttribute('aria-checked') === 'true'),
    };
  }).concat(symbols, lines);
}

const KINDS: Record<string, readonly Kind[]> = { button: ['button', 'link', 'tab'], text: ['text', 'header'], field: ['field'], switch: ['switch'] };

function textFor(target: Target, lang: Locale): string {
  const { key, demo, label, args = [] } = typeof target === 'string' ? { key: target } : target;
  if (key === undefined) {
    const text = demo ? textIn(demo.split('.').reduce<any>((at, name) => at?.[name], data) as DemoText, lang) : typeof label === 'object' ? label[lang] : label;
    if (!text) throw new Error(`a target needs a key, a text of demo.json or a label: ${JSON.stringify(target)}`);
    return text;
  }
  const text = (table as Record<Locale, Record<string, string>>)[lang][key];
  if (text === undefined) throw new Error(`demo/strings.json has no ${key} (npm run sync-demo adds the keys that steps use)`);
  return format(text, args);
}

function fitting(target: Target, lang: Locale): (label: string) => boolean {
  const { match = 'equals' } = typeof target === 'string' ? {} : target;
  const wanted = plain(textFor(target, lang));
  return (label) => (match === 'equals' ? label === wanted : match === 'prefix' ? label.startsWith(wanted) : label.includes(wanted));
}

/** The element a target means. `usable` leaves out the ones a step cannot use yet. */
async function find(target: Target, lang: Locale, usable: (element: Element) => unknown, kinds?: readonly Kind[], signal?: AbortSignal): Promise<Element> {
  const { kind, index = 0 } = typeof target === 'string' ? {} : target;
  const allowed = kinds ?? (kind && KINDS[kind]);
  const fits = fitting(target, lang);
  const end = performance.now() + FIND_MS;
  for (;;) {
    signal?.throwIfAborted();
    const found = [...accessible(document.body, kind === 'text')].filter((one) => (!allowed || allowed.includes(one.kind)) && fits(labelOf(one.element)) && usable(one.element));
    // The tab bar is the lowest of what has tabs.
    const element = kinds ? found.at(-1) : found[index];
    if (element) return element.element;
    if (performance.now() > end) {
      const labels = elements().map((one) => one.label).filter(Boolean).join(' | ');
      throw new Error(`no ${kinds?.[0] ?? kind ?? 'element'} "${textFor(target, lang)}"${index ? ` number ${index + 1}` : ''} to use on the screen, which has: ${labels}`);
    }
    await frame();
  }
}

/** A finger on the screen: real pointer events, sent to whatever is under it or has captured it. */
function touch(x: number, y: number) {
  let captured: Element | null = null;
  const { setPointerCapture, releasePointerCapture, hasPointerCapture } = Element.prototype;
  // Browsers refuse to capture a pointer that is not a real one.
  Element.prototype.setPointerCapture = function (id) {
    if (id === POINTER) captured = this;
    else setPointerCapture.call(this, id);
  };
  Element.prototype.releasePointerCapture = function (id) {
    if (id === POINTER) captured = null;
    else releasePointerCapture.call(this, id);
  };
  Element.prototype.hasPointerCapture = function (id) {
    return id === POINTER ? captured === this : hasPointerCapture.call(this, id);
  };
  const under = () => document.elementFromPoint(x, y) ?? document.body;
  const start = under();
  const init = () => ({ bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y });
  const send = (type: string) => (captured ?? (start.isConnected ? start : under())).dispatchEvent(new PointerEvent(type, {
    ...init(), pointerId: POINTER, pointerType: 'touch', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerdown' || type === 'pointermove' ? 1 : 0,
  }));
  let last = start;
  send('pointerdown');
  return {
    start,
    move(toX: number, toY: number) {
      [x, y] = [toX, toY];
      send('pointermove');
    },
    end(type: 'pointerup' | 'pointercancel' = 'pointerup') {
      last = under();
      send(type);
      Object.assign(Element.prototype, { setPointerCapture, releasePointerCapture, hasPointerCapture });
    },
    click() {
      if (!start.isConnected) return;
      const field = start.closest('input, textarea');
      if (field instanceof HTMLElement) field.focus({ preventScroll: true });
      // A browser clicks what holds both where the finger came down and where it lifted.
      let target = start;
      while (!target.contains(last) && target.parentElement) target = target.parentElement;
      target.dispatchEvent(new MouseEvent('click', { ...init(), detail: 1 }));
    },
  };
}

/** Taps a point. If an `element` was there and leaves before the finger lifts, that takes the finger away and answers false. */
async function tap([x, y]: Point, element?: Element): Promise<boolean> {
  if (element && !(element.isConnected && open(element, x, y))) return false;
  const finger = touch(x, y);
  await frame();
  // One that the press itself took away has had its tap.
  const stays = !element?.isConnected || open(element, x, y);
  finger.end(stays ? 'pointerup' : 'pointercancel');
  if (stays) finger.click();
  return stays;
}

/** Taps an element, and again where it comes to stand if it was still on its way, as on a sheet that the keyboard lifts. */
async function tapOn(reach: () => Promise<Element>, rest: () => Promise<void>): Promise<void> {
  for (let tries = 1; ; tries += 1) {
    const element = await reach();
    if (await tap(middle(element)!, tries < 4 ? element : undefined)) return;
    await rest();
  }
}

const scrolls = (element: Element, axis: 'x' | 'y') => {
  const style = getComputedStyle(element);
  return /auto|scroll/.test(axis === 'x' ? style.overflowX : style.overflowY)
    && (axis === 'x' ? element.scrollWidth > element.clientWidth : element.scrollHeight > element.clientHeight);
};

/** What the browser itself would scroll for a drag that starts on an element. */
function scrollerUnder(element: Element | null, axis: 'x' | 'y'): Element | null {
  let still: Element | null = null;
  for (let at = element; at; at = at.parentElement) {
    const { touchAction, overflowY } = getComputedStyle(at);
    if (!/auto|manipulation/.test(touchAction) && !touchAction.includes(`pan-${axis}`)) return still;
    if (scrolls(at, axis)) return at;
    // A browser takes the drag for a scroll of a page that has nothing to scroll too.
    if (axis === 'y' && /auto|scroll/.test(overflowY)) still ??= at;
  }
  return still;
}

/** `pace`, in points a second: goes as the app's own test, not just fast. `late`: starts this share of a frame after one. `pressMs`: first holds what is there. */
async function drag([x, y]: Point, [toX, toY]: Point, holdMs: number, pace = 0, late = 0, perFrame = DRAG_STEP, pressMs = 0) {
  const finger = touch(x, y);
  const scroller = pressMs ? null : scrollerUnder(finger.start, Math.abs(toX - x) > Math.abs(toY - y) ? 'x' : 'y');
  if (scroller) finger.end('pointercancel');
  // A page that takes the touch itself, to pull its sheet or its search, keeps the browser from scrolling.
  const tell = (type: string, clientX: number, clientY: number) => {
    if (!scroller || !finger.start) return true;
    const now = [{ identifier: POINTER, target: finger.start, clientX, clientY }];
    const down = type === 'touchend' ? [] : now;
    // Safari on a Mac makes no touches of its own.
    return finger.start.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { touches: down, targetTouches: down, changedTouches: now }));
  };
  tell('touchstart', x, y);
  const from = [scroller?.scrollLeft ?? 0, scroller?.scrollTop ?? 0];
  const page = scroller instanceof HTMLElement && scroller.matches(':has(> .page-content)') ? scroller : null;
  const far = Math.hypot(toX - x, toY - y);
  const moves = pace ? (far / pace) * 60 : Math.max(4, Math.ceil(far / perFrame));
  if (pace || pressMs) await sleep(pressMs || PRESS_MS);
  for (let i = 1; i < moves + late + 1; i += 1) {
    await frame();
    const share = Math.min(1, (i - late) / moves);
    const gone = pace ? PACE(share) : share;
    const [atX, atY] = [x + (toX - x) * gone, y + (toY - y) * gone];
    if (!scroller) finger.move(atX, atY);
    else if (tell('touchmove', atX, atY)) {
      // iOS begins to scroll when the finger has gone this far, and does not make up for it.
      const scrolled = Math.max(0, gone - SCROLL_STARTS / far);
      const top = from[1] + (y - toY) * scrolled;
      scroller.scrollTo({ left: from[0] + (x - toX) * scrolled, top, behavior: 'instant' });
      if (page && pace) restAt(page, top);
    }
  }
  if (holdMs) await sleep(holdMs);
  // An end of the page has no fraction left of what a `scrollTo` before added.
  if (scroller && (scroller.scrollTop <= 0 || scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1)) page?.querySelector<HTMLElement>(':scope > .page-content')!.style.removeProperty('top');
  if (page && pace) restSharp(page);
  if (scroller) tell('touchend', toX, toY);
  else {
    finger.end();
    // So short a way is a tap.
    if (far < SCROLL_STARTS) finger.click();
  }
}

/** `app` is what the app's shot shows, whose scroll position the element takes when it is in there. `glides`: for someone who watches. */
async function scrollIntoReach(element: Element, fits: (label: string) => boolean, app: readonly ScreenElement[], glides: boolean) {
  let scroller = element.parentElement;
  while (scroller && !scrolls(scroller, 'y')) scroller = scroller.parentElement;
  const { top, bottom } = areaOf(element);
  const same = app.find(({ kind, label, frame }) => kind === kindOf(element) && fits(plain(label)) && frame[1] >= SCROLL_TOP && frame[1] + frame[3] <= SCROLL_BOTTOM);
  const least = top < SCROLL_TOP ? top - SCROLL_TOP : Math.max(0, Math.min(bottom - SCROLL_BOTTOM, top - SCROLL_TOP));
  if (!scroller) return;
  const from = scroller.scrollTop;
  const wanted = from + (same ? top - same.frame[1] : least);
  if (glides) {
    for (let i = 1; i < GLIDE_FRAMES; i += 1) {
      await frame();
      scroller.scrollTop = from + (wanted - from) * PACE(i / GLIDE_FRAMES);
    }
  }
  scroller.scrollTop = Math.round(wanted);
  const content = same && scroller.querySelector<HTMLElement>(':scope > .page-content');
  if (!content) return;
  // The page then hears of it, and lets go of the fraction it stood at before.
  await frame();
  // At its end it sees to the fraction itself. Else the app rests at a third of a point, and a browser scrolls by whole ones.
  const off = areaOf(element).top - same.frame[1] - (parseFloat(content.style.top) || 0);
  if (scroller.scrollTop > scroller.scrollHeight - scroller.clientHeight - 0.5) content.style.removeProperty('top');
  else if (Math.abs(off) < 0.6) Object.assign(content.style, { position: 'relative', top: `${Math.round(-off * 3) / 3}px` });
}

function type(field: HTMLInputElement | HTMLTextAreaElement, typed: string) {
  // As in the app's own test, a line break at the end presses return in a field of one line.
  const submits = field instanceof HTMLInputElement && typed.endsWith('\n');
  const text = submits ? typed.slice(0, -1) : typed;
  // React watches the value property of the element itself and would take a plain assignment for its own.
  const prototype = field instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(field, field.value + text);
  field.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
  if (submits) field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
}

async function perform(step: Step, { lang, app = [], late, brisk = false, pauses, signal }: PlayOptions) {
  const paced = late !== undefined;
  const rest = () => restOf({ brisk, pauses });
  const seek = (target: Target, kinds?: readonly Kind[]) => find(target, lang, middle, kinds, signal);
  const reach = async (target: Target) => middle(await seek(target))!;
  if ('tab' in step) await tapOn(() => seek(step.tab, ['tab']), rest);
  else if ('tap' in step) await tapOn(() => seek(step.tap), rest);
  else if ('hold' in step) {
    const finger = touch(...await reach(step.hold));
    await sleep(1000);
    finger.end();
  } else if ('press' in step) {
    const finger = touch(...await reach(step.press));
    await sleep(step.ms);
    finger.end();
    finger.click();
  } else if ('at' in step) {
    const finger = touch(...step.at);
    if (step.ms) await sleep(step.ms);
    finger.end();
    // A browser takes the focus from a field when a finger taps beside it, unless what it taps keeps that.
    const field = document.activeElement;
    if (isField(field) && field !== finger.start) {
      if (finger.start.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))) field.blur();
      finger.start.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    }
    finger.click();
  } else if ('swipe' in step) {
    const [x, y] = await reach(step.swipe);
    const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[step.dir];
    await drag([x, y], [x + dx * step.by, y + dy * step.by], 0, paced ? SLOW : 0, late);
  } else if ('drag' in step) await drag(step.drag, step.to, paced ? HOLD_MS : brisk ? BRISK_HOLD_MS : 300, paced ? SLOW : 0, late, brisk ? BRISK_STEP : DRAG_STEP, step.ms);
  else if ('scrollTo' in step) await scrollIntoReach(await find(step.scrollTo, lang, () => true, undefined, signal), fitting(step.scrollTo, lang), app, pauses !== undefined);
  else if ('type' in step) {
    const element = await find(step.into, lang, middle, undefined, signal);
    await tap(middle(element)!);
    await rest();
    const field = isField(element) ? element : document.activeElement;
    if (!isField(field)) throw new Error('there is no field to type into');
    type(field, step.type);
  } else if ('back' in step) await drag([1, HEIGHT / 2], [WIDTH - 60, HEIGHT / 2], 0, paced ? BACK : 0, late);
  else if ('waitFor' in step) await find(step.waitFor, lang, shows, undefined, signal);
  else if ('wait' in step) await sleep(step.wait);
  else throw new Error('no such step');
}

interface PlayOptions {
  lang: Locale;
  /** Asks the app, by data-instant on the root, to skip its animations. */
  instant?: boolean;
  /** What the app's shot of the screen shows: scrollTo then scrolls as far as the app did. */
  app?: readonly ScreenElement[];
  /** Drags at the pace of the app's own test, which starts this share of a frame after one. */
  late?: number;
  /** Nobody sees the drags: they take no longer than the app needs to know them for such. */
  brisk?: boolean;
  /** Milliseconds to wait before each step that shows, the last of them before all that follow. */
  pauses?: readonly number[];
  /** Ends the steps, between two of them or while one looks for its target. */
  signal?: AbortSignal;
}

/** Someone who came for a screen waits only until the page stands. */
const restOf = ({ brisk, pauses }: Pick<PlayOptions, 'brisk' | 'pauses'>) => settled(!brisk && !pauses);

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
      if (pauses && !('waitFor' in step)) {
        await Promise.race([sleep(pauses[Math.min(shown, pauses.length - 1)]).then(seen), isOver]);
        shown += 1;
      }
      signal?.throwIfAborted();
      try {
        await perform(step, options);
      } catch (error) {
        signal?.throwIfAborted();
        throw new Error(`${JSON.stringify(step)}: ${error instanceof Error ? error.message : error}`);
      }
      await restOf(options);
    }
  } finally {
    if (instant && before === undefined) delete root.dataset.instant;
  }
}

export function install(): void {
  window.__simulator = { play, settled, elements };
}
