/**
 * Liquid Glass as iOS draws it, on every element with the class `glass`: it bends and blurs what the page shows behind the element.
 * The engine watches the page, draws anew what changed of it, follows what only moves, and has the glass above drawn in the same
 * frame. While nothing changes it does nothing. Where a browser has no WebGL2, the glass of theme.css stays.
 *
 * How a page gets under the glass is taken from github.com/Glass-HQ/liquid-glass (MIT, see LICENSE), cut down to what this one needs.
 */
import { colorOf, grown, holds, overlaps, px, type Box } from './css';
import { outsetOf, recipeOf } from './optics';
import { awaitsPictures, forgetDrawing, whenPicturesLoad } from './pictures';
import { areaOf, cut, densityOf, isLarge, Renderer, type Frame, type Layer } from './renderer';
import { SpaceMap } from './spaces';
import { forgetFonts } from './text';
import { Tiles } from './tiles';
import { SKIP, walk, type Entry, type Glass } from './walk';

interface Surface {
  readonly id: number;
  readonly host: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  /** What was drawn of the page for it. */
  covered: Box | null;
}

/** Points of page drawn around glass that moves by itself, so that it is not drawn again with every frame. */
const ROAM = 96;
/** The engine stays awake this long after the last sign of a movement. */
const LINGERS = 100;
/** What lies on glass may stand out of it by this much, such as the shadow of a text. */
const RIM = 12;
/** What moves an element without a new drawing of it. */
const MOVES = /(?:^|;)\s*(?:transform|translate|scale|opacity|will-change)\s*:[^;]*/g;
/** Set on glass whose canvas is there, for theme.css. */
const DRAWN = 'data-glass-drawn';
const WATCHED = '.glass';
/** In glass, what marks the choice. */
const PILL = 'data-glass-pill';
/** Those of glass that is no drop. */
const NO_CORNERS = [0, 0, 0, 0, 0, 0, 0, 0];

/** The same for the keyframes of an animation. */
const MOVING = new Set(['transform', 'translate', 'scale', 'opacity', 'offset', 'computedOffset', 'easing', 'composite']);

const withoutMoves = (style: string | null) => (style ?? '').replace(MOVES, '').replace(/[;\s]+/g, ' ').trim();

const kinds = new WeakMap<KeyframeEffect, boolean>();
function onlyMoves(effect: KeyframeEffect): boolean {
  let moves = kinds.get(effect);
  if (moves === undefined) kinds.set(effect, (moves = effect.getKeyframes().every((frame) => Object.keys(frame).every((name) => MOVING.has(name)))));
  return moves;
}

class Engine {
  readonly #renderer: Renderer;
  readonly #tiles: Tiles;
  readonly #spaces = new SpaceMap();
  readonly #surfaces = new Map<HTMLElement, Surface>();
  readonly #root: HTMLElement;
  /** Elements that paint something, by themselves or with what is in them: false for what only lies on glass, as a button's symbol does. */
  #under = new Map<Element, boolean>();
  #entries: readonly Entry[] = [];
  #layers: Layer[] = [];
  /** The page has to be drawn anew. */
  #dirty = true;
  /** Glass may have come or gone. */
  #recount = true;
  #shown = '';
  #awakeUntil = 0;
  /** The browser changes something under the glass by itself. */
  #changing = false;
  #count = 0;
  #frame = 0;
  /** Changes its size with every frame: browsers tell of that when all is laid out, and before they paint. */
  readonly #sized = document.createElement('span');
  #asked = false;
  /** Ends when drawing fails, and with it all that watches the page. */
  readonly #watching = new AbortController();

  constructor(root: HTMLElement) {
    this.#root = root;
    this.#renderer = new Renderer(() => this.#fallBack(), () => {
      this.#tiles.reset();
      this.#changed();
    });
    this.#tiles = new Tiles(this.#renderer);
    this.#sized.setAttribute(SKIP, '');
    this.#sized.style.cssText = 'position:fixed;contain:strict;visibility:hidden;width:1px';
    root.append(this.#sized);
    const laidOut = new ResizeObserver(() => this.#laidOut());
    laidOut.observe(this.#sized);
    this.#watching.signal.addEventListener('abort', () => laidOut.disconnect());
    this.#watch();
    this.#wake();
  }

  readonly #changed = (): void => {
    this.#dirty = true;
    this.#wake();
  };

  readonly #wake = (): void => {
    this.#awakeUntil = performance.now() + LINGERS;
    if (document.visibilityState === 'visible' && !this.#watching.signal.aborted) this.#frame ||= requestAnimationFrame(this.#tick);
  };

  readonly #tick = (): void => {
    this.#frame = 0;
    // In a frame that is not shown nothing is laid out; it is resized when it comes.
    if (!innerWidth || !innerHeight) return;
    this.#asked = true;
    this.#frame = requestAnimationFrame(this.#tick);
    this.#sized.style.height = this.#sized.style.height === '1px' ? '2px' : '1px';
  };

  #laidOut(): void {
    if (!this.#asked) return;
    this.#asked = false;
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    try {
      // Drawing may have asked for the next frame already: two in one would undo each other.
      if (this.#draw()) this.#frame ||= requestAnimationFrame(this.#tick);
    } catch (error) {
      // It comes back with the graphics processor.
      if (this.#renderer.lost) return;
      // A browser that cannot do this keeps the glass of theme.css.
      console.warn(error);
      this.#watching.abort();
      this.#fallBack();
      this.#renderer.end();
    }
  }

  /** Whether all is drawn, or never will be. */
  get rests(): boolean {
    return this.#watching.signal.aborted || this.#renderer.lost || (this.#frame === 0 && !awaitsPictures());
  }

  // ---- What can change ----

  #watch(): void {
    const { signal } = this.#watching;
    const everywhere = { capture: true, passive: true, signal } as const;
    addEventListener('scroll', this.#wake, everywhere);
    addEventListener('resize', () => {
      this.#spaces.forgetAll();
      this.#changed();
    }, { signal });
    for (const event of ['input', 'focusin', 'focusout']) addEventListener(event, this.#changed, everywhere);
    for (const event of ['transitionrun', 'animationstart']) addEventListener(event, this.#wake, everywhere);
    for (const event of ['transitionend', 'transitioncancel', 'animationend']) {
      addEventListener(event, ({ target }) => {
        if (target instanceof Element && this.#isUnder(target) && !this.#spaces.moving.has(target)) this.#changed();
      }, everywhere);
    }
    document.addEventListener('load', this.#changed, everywhere);
    document.addEventListener('visibilitychange', this.#changed, { signal });
    document.fonts.addEventListener('loadingdone', () => {
      forgetFonts();
      this.#spaces.forgetAll();
      this.#changed();
    }, { signal });
    whenPicturesLoad(this.#changed);
    const seen = new MutationObserver((records) => this.#mutated(records));
    seen.observe(this.#root, { subtree: true, childList: true, attributes: true, attributeOldValue: true, characterData: true });
    seen.observe(document.documentElement, { attributes: true, attributeOldValue: true });
    signal.addEventListener('abort', () => seen.disconnect());
  }

  #mutated(records: readonly MutationRecord[]): void {
    for (const { target, type, attributeName, oldValue } of records) {
      const element = target instanceof Element ? target : target.parentElement;
      if (!element || element.closest(`[${SKIP}]`)) continue;
      if (attributeName === DRAWN) continue;
      if (type === 'childList' || attributeName === 'class') this.#recount = true;
      if (!this.#isUnder(element)) {
        this.#spaces.forget(element);
        this.#wake();
        continue;
      }
      // One that gets its first style is only being set up.
      if (attributeName === 'style' && oldValue !== null) {
        const style = element.getAttribute('style');
        if (style === oldValue) continue;
        if (withoutMoves(style) === withoutMoves(oldValue)) {
          this.#follow(element);
          continue;
        }
      }
      this.#spaces.forget(element);
      forgetDrawing(element);
      this.#changed();
    }
  }

  /** An element that only moves or fades is drawn once and then followed. */
  #follow(element: Element): void {
    const known = this.#spaces.moving.has(element);
    this.#spaces.moving.set(element, performance.now());
    this.#wake();
    if (known) return;
    this.#spaces.forget(element);
    this.#dirty = true;
  }

  /** Whether a change of an element can show through glass: not in what only lies on glass. */
  #isUnder(element: Element): boolean {
    for (let at: Element | null = element; at; at = at.parentElement) {
      const under = this.#under.get(at);
      if (under !== undefined) return under;
    }
    return true;
  }

  #sort(entries: readonly Entry[], glass: ReadonlyMap<number, Glass>): void {
    this.#under = new Map();
    const panes = entries.flatMap((entry, at) => (entry.kind === 'glass' ? [{ at, region: glass.get(entry.surface)!.region, rect: grown(entry.element.getBoundingClientRect(), RIM) }] : []));
    for (const [index, entry] of entries.entries()) {
      const { element, space } = entry;
      const box = entry.kind === 'glass' ? element.getBoundingClientRect() : space.outOf(entry.box);
      const lies = entry.kind === 'glass' || panes.some(({ at, rect }) => at < index && holds(rect, box));
      // What is painted after all glass stays above it, however it grows.
      const under = panes.some(({ at, region }) => at > index && (!lies || overlaps(region, grown(box, space.slackX, space.slackY))));
      for (let at: Element | null = element; at && (under ? !this.#under.get(at) : !this.#under.has(at)); at = at.parentElement) this.#under.set(at, under);
    }
  }

  /** Whether the browser moves something by itself. What it does to the page under glass has to be drawn. */
  #animates(): boolean {
    const changed = this.#changing;
    this.#changing = false;
    let awake = false;
    for (const { playState, effect } of document.getAnimations()) {
      if (playState !== 'running' || !(effect instanceof KeyframeEffect) || !effect.target) continue;
      const { target } = effect;
      // What turns for ever, as a spinner does, counts only where glass shows it. All else may come under the glass.
      awake ||= effect.getComputedTiming().endTime !== Infinity;
      if (!this.#isUnder(target)) continue;
      const rect = target.getBoundingClientRect();
      if (![...this.#surfaces.values()].some(({ covered }) => covered && overlaps(covered, rect))) continue;
      awake = true;
      if (target instanceof HTMLElement && !effect.pseudoElement && onlyMoves(effect)) this.#follow(target);
      else this.#changing = true;
    }
    // Once more when it is over, for no event tells where it ended.
    if (changed || this.#changing) this.#dirty = true;
    return awake;
  }

  // ---- The glass ----

  #findGlass(): void {
    this.#recount = false;
    const hosts = new Set(this.#root.querySelectorAll<HTMLElement>(WATCHED));
    for (const [host, { id, canvas }] of this.#surfaces) {
      if (hosts.has(host)) continue;
      this.#surfaces.delete(host);
      this.#renderer.removeSurface(id);
      canvas.remove();
      host.removeAttribute(DRAWN);
    }
    for (const host of hosts) {
      if (this.#surfaces.has(host)) continue;
      const canvas = document.createElement('canvas');
      canvas.className = 'glass-view';
      canvas.setAttribute(SKIP, '');
      canvas.setAttribute('aria-hidden', 'true');
      const surface = { id: (this.#count += 1), host, canvas, covered: null };
      this.#surfaces.set(host, surface);
      this.#renderer.addSurface(surface.id, canvas);
    }
  }

  #fallBack(): void {
    for (const host of this.#surfaces.keys()) host.removeAttribute(DRAWN);
  }

  /** How a surface is to look now, or null while nobody sees it or theme.css draws it. */
  #frameOf({ host }: Surface, ratio: number): Frame | null {
    const rect = host.getBoundingClientRect();
    if (!rect.width || !rect.height || !host.checkVisibility({ visibilityProperty: true })) return null;
    const style = getComputedStyle(host);
    const look = style.getPropertyValue('--glass-look');
    if (look === 'flat') return host.removeAttribute(DRAWN), null;
    const dark = look === 'dark';
    const [width, height] = [px(style.width), px(style.height)];
    // A style's lengths are rounded, which is no scale.
    const [scaleX, scaleY] = [rect.width / width, rect.height / height].map((scale) => (Math.abs(scale - 1) < 0.0005 ? 1 : scale));
    const [budX, budY, bud, meld, tailX, tail] = ['--bud-x', '--bud-y', '--bud', '--meld', '--tail-x', '--tail'].map((name) => Number(style.getPropertyValue(name)));
    const side = Math.max(Math.min(width, height), 2 * bud);
    /** How far those stand out of it, on the left, above, on the right and below. */
    const [left, top, right, bottom] = [bud - budX, Math.max(bud - budY, tail), budX + bud - width, Math.max(budY + bud - height, -tail)].map((far) => (bud || tail ? Math.max(0, far) : 0));
    const recipe = recipeOf(side, dark, ratio);
    const outset = outsetOf(recipe);
    // Browsers put a canvas on whole points, and would stretch and blur one that lies between them.
    const step = Number.isInteger(ratio) ? 1 : 1 / ratio;
    const snap = (at: number, scale: number, before: number) => (scale === 1 ? at - Math.floor((at - before) / step) * step : before);
    const shape = { x: snap(rect.x, scaleX, outset + left), y: snap(rect.y, scaleY, outset + top), width, height };
    const curve = Number(/superellipse\(([\d.]+)\)/.exec(style.getPropertyValue('corner-top-left-shape'))?.[1] ?? 1);
    const smooth = curve > 1.3 ? 1.528 : 1;
    const radii = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius];
    const isDrop = radii.some((radius) => radius !== radii[0] || radius.includes(' '));
    const pill = host.querySelector(`[${PILL}]`);
    const chosen = pill?.checkVisibility({ visibilityProperty: true }) ? pill.getBoundingClientRect() : null;
    return {
      x: rect.x - shape.x * scaleX,
      y: rect.y - shape.y * scaleY,
      width: Math.ceil((shape.x + width + right + outset) / step) * step,
      height: Math.ceil((shape.y + height + bottom + outset) / step) * step,
      scaleX,
      scaleY,
      shape,
      radius: Math.min(side / 2, px(style.borderTopLeftRadius) / smooth),
      recipe,
      tint: colorOf(style.getPropertyValue('--glass-tint')),
      corners: isDrop ? radii.flatMap((radius) => { const [wide, high = wide] = radius.split(' ').map(px); return [wide, high]; }) : NO_CORNERS,
      full: isDrop ? 2 ** curve : 0,
      bud: [shape.x + budX, shape.y + budY, bud, meld],
      tail: [shape.x + tailX, tail],
      clear: Number(style.getPropertyValue('--glass-clear')),
      pill: chosen && { x: shape.x + (chosen.x - rect.x) / scaleX, y: shape.y + (chosen.y - rect.y) / scaleY, width: chosen.width / scaleX, height: chosen.height / scaleY },
      dark,
    };
  }

  // ---- A frame ----

  /** Whether there is more to come. */
  #draw(): boolean {
    if (document.visibilityState !== 'visible') return false;
    if (!this.#renderer.ready) return !this.#renderer.lost;
    if (this.#recount) this.#findGlass();
    if (!this.#surfaces.size) return false;
    const animates = this.#animates();

    const ratio = Math.min(devicePixelRatio, 3);
    const view = { x: 0, y: 0, width: innerWidth, height: innerHeight };
    const frames = new Map<number, Frame>();
    const glass = new Map<Element, Glass>();
    const byId = new Map<number, Glass>();
    for (const space of this.#spaces.used) space.measure();
    for (const surface of this.#surfaces.values()) {
      const frame = this.#frameOf(surface, ratio);
      const area = frame && areaOf(frame, ratio);
      if (!frame || !area || !overlaps(area, view)) continue;
      frames.set(surface.id, frame);
      const seen = cut(area, view);
      const escaped = surface.covered !== null && !holds(surface.covered, seen);
      if (escaped) this.#dirty = true;
      const density = densityOf(frame.recipe, ratio);
      // Large glass sees far, and with few texels: it has the whole page drawn at once, however it moves and grows.
      const entry = { id: surface.id, region: isLarge(frame.recipe) ? view : escaped ? cut(grown(seen, ROAM), view) : seen, density };
      glass.set(surface.host, entry);
      byId.set(surface.id, entry);
    }
    const shown = [...frames.keys()].join();
    if (this.#dirty || shown !== this.#shown || [...this.#spaces.used].some((space) => space.strayed)) {
      this.#dirty = false;
      this.#shown = shown;
      for (const surface of this.#surfaces.values()) surface.covered = byId.get(surface.id)?.region ?? null;
      this.#spaces.begin();
      this.#entries = walk(this.#root, this.#spaces, glass);
      this.#sort(this.#entries, byId);
      this.#layers = this.#tiles.layers(this.#entries, byId);
    } else if ([...this.#spaces.used].some((space) => space.bare)) {
      for (const space of this.#spaces.used) space.settle(false);
      this.#layers = this.#tiles.layers(this.#entries, byId);
    }
    this.#renderer.draw(ratio, this.#layers, frames);
    for (const { id, host, canvas } of this.#surfaces.values()) {
      const frame = frames.get(id);
      if (!frame) continue;
      const { shape, width, height } = frame;
      const place = `left:${-shape.x}px;top:${-shape.y}px;width:${width}px;height:${height}px`;
      if (canvas.dataset.place !== place) {
        canvas.dataset.place = place;
        canvas.style.cssText = place;
      }
      // Only now, when nothing is read any more, or the browser would lay the page out once again. React may have taken it out.
      if (canvas.parentNode !== host) host.prepend(canvas);
      if (!host.hasAttribute(DRAWN)) host.setAttribute(DRAWN, '');
    }
    if (animates || performance.now() < this.#awakeUntil) return true;
    if (this.#renderer.failed) throw new Error('the graphics processor has no memory left');
    return false;
  }
}

/** Starts the glass, once for the page. The answer tells whether all of it is drawn. */
export function drawGlass(root: HTMLElement): () => boolean {
  try {
    const engine = new Engine(root);
    return () => engine.rests;
  } catch {
    // The glass of theme.css stays.
    return () => true;
  }
}
