/**
 * Liquid Glass as iOS draws it, on every element with the class `glass`: it bends and blurs what the page shows behind the element.
 * The engine watches the page, draws anew what changed of it, follows what only moves, and has the glass above drawn in the same
 * frame. While nothing changes it does nothing. Where a browser has no WebGL2, the glass of theme.css stays.
 *
 * How a page gets under the glass is taken from github.com/Glass-HQ/liquid-glass (MIT, see LICENSE), cut down to what this one needs.
 */
import { overlaps, px, type Box } from './css';
import { outsetOf, recipeOf } from './optics';
import { forgetDrawing, whenPicturesLoad } from './pictures';
import { areaOf, Renderer, type Frame, type Layer } from './renderer';
import { SpaceMap } from './spaces';
import { forgetFonts } from './text';
import { Tiles } from './tiles';
import { SKIP, walk, type Glass } from './walk';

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
/** What moves an element without a new drawing of it. */
const MOVES = /(?:^|;)\s*(?:transform|translate|scale|opacity|will-change)\s*:[^;]*/g;
/** Set on glass whose canvas is there, for theme.css. */
const DRAWN = 'data-glass-drawn';
const WATCHED = '.glass';

const withoutMoves = (style: string | null) => (style ?? '').replace(MOVES, '').replace(/[;\s]+/g, ' ').trim();
const holds = (outer: Box, box: Box) => box.x >= outer.x && box.y >= outer.y && box.x + box.width <= outer.x + outer.width && box.y + box.height <= outer.y + outer.height;

class Engine {
  readonly #renderer: Renderer;
  readonly #tiles: Tiles;
  readonly #spaces = new SpaceMap();
  readonly #surfaces = new Map<HTMLElement, Surface>();
  readonly #root: HTMLElement;
  #layers: Layer[] = [];
  /** The page has to be drawn anew. */
  #dirty = true;
  /** Glass may have come or gone. */
  #recount = true;
  #shown = '';
  #awakeUntil = 0;
  /** The browser moves or fades something by itself. */
  #animating = false;
  #count = 0;
  #frame = 0;
  /** Changes its size with every frame: browsers tell of that when all is laid out, and before they paint. */
  readonly #sized = document.createElement('span');
  #asked = false;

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
    new ResizeObserver(() => this.#laidOut()).observe(this.#sized);
    this.#watch();
    this.#wake();
  }

  readonly #changed = (): void => {
    this.#dirty = true;
    this.#wake();
  };

  readonly #wake = (): void => {
    this.#awakeUntil = performance.now() + LINGERS;
    if (document.visibilityState === 'visible') this.#frame ||= requestAnimationFrame(this.#tick);
  };

  readonly #tick = (): void => {
    this.#asked = true;
    // The page may not be laid out at all: then it goes on until it is.
    this.#frame = requestAnimationFrame(this.#tick);
    this.#sized.style.height = this.#sized.style.height === '1px' ? '2px' : '1px';
  };

  #laidOut(): void {
    if (!this.#asked) return;
    this.#asked = false;
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    if (this.#draw()) this.#frame = requestAnimationFrame(this.#tick);
  }

  // ---- What can change ----

  #watch(): void {
    const everywhere = { capture: true, passive: true } as const;
    addEventListener('scroll', this.#wake, everywhere);
    addEventListener('resize', () => {
      this.#spaces.forgetAll();
      this.#changed();
    });
    for (const event of ['input', 'focusin', 'focusout']) addEventListener(event, this.#changed, everywhere);
    for (const event of ['transitionrun', 'animationstart', 'transitionend', 'transitioncancel', 'animationend']) {
      addEventListener(event, () => {
        this.#animating = true;
        this.#changed();
      }, everywhere);
    }
    document.addEventListener('load', this.#changed, everywhere);
    document.addEventListener('visibilitychange', this.#changed);
    document.fonts.addEventListener('loadingdone', () => {
      forgetFonts();
      this.#spaces.forgetAll();
      this.#changed();
    });
    whenPicturesLoad(this.#changed);
    new MutationObserver((records) => this.#mutated(records)).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeOldValue: true, characterData: true });
  }

  #mutated(records: readonly MutationRecord[]): void {
    for (const { target, type, attributeName, oldValue } of records) {
      const element = target instanceof Element ? target : target.parentElement;
      if (!element || element.closest(`[${SKIP}]`)) continue;
      if (attributeName === DRAWN) continue;
      if (type === 'childList' || attributeName === 'class') this.#recount = true;
      if (type === 'attributes' && attributeName === 'style' && withoutMoves(oldValue) === withoutMoves(element.getAttribute('style'))) {
        this.#wake();
        if (this.#spaces.moving.has(element)) continue;
        this.#spaces.moving.add(element);
      }
      this.#spaces.forget(element);
      forgetDrawing(element);
      this.#changed();
    }
  }

  /** Whether the browser moves something by itself. What it does to the page under glass has to be drawn. */
  #animates(): boolean {
    const targets = document.getAnimations().filter(({ playState }) => playState === 'running').map(({ effect }) => (effect as KeyframeEffect).target);
    for (const target of targets) {
      if (!target || this.#dirty) continue;
      const rect = target.getBoundingClientRect();
      if ([...this.#surfaces.values()].some(({ host, covered }) => covered && !host.contains(target) && overlaps(covered, rect))) this.#dirty = true;
    }
    return targets.length > 0;
  }

  // ---- The glass ----

  #findGlass(): void {
    this.#recount = false;
    const hosts = new Set(this.#root.querySelectorAll<HTMLElement>(WATCHED));
    for (const [host, { id, canvas }] of this.#surfaces) {
      if (hosts.has(host) && canvas.isConnected) continue;
      this.#surfaces.delete(host);
      this.#renderer.removeSurface(id);
      canvas.remove();
    }
    for (const host of hosts) {
      if (this.#surfaces.has(host)) continue;
      const canvas = document.createElement('canvas');
      canvas.className = 'glass-view';
      canvas.setAttribute(SKIP, '');
      canvas.setAttribute('aria-hidden', 'true');
      const surface = { id: (this.#count += 1), host, canvas, covered: null };
      host.prepend(canvas);
      this.#surfaces.set(host, surface);
      this.#renderer.addSurface(surface.id, canvas);
    }
  }

  #fallBack(): void {
    for (const host of this.#surfaces.keys()) host.removeAttribute(DRAWN);
  }

  /** How a surface is to look now, or null while nobody sees it. */
  #frameOf({ host }: Surface, ratio: number, dark: boolean): Frame | null {
    const rect = host.getBoundingClientRect();
    if (!rect.width || !rect.height || !host.checkVisibility({ visibilityProperty: true })) return null;
    const style = getComputedStyle(host);
    const [width, height] = [px(style.width), px(style.height)];
    const [scaleX, scaleY] = [rect.width / width, rect.height / height];
    const side = Math.min(width, height);
    const recipe = recipeOf(side, dark, ratio);
    const outset = outsetOf(recipe);
    // The canvas lies on whole pixels, or the browser would blur it.
    const snap = (at: number, scale: number) => (scale === 1 ? at - Math.floor((at - outset) * ratio) / ratio : outset);
    const shape = { x: snap(rect.x, scaleX), y: snap(rect.y, scaleY), width, height };
    const smooth = Number(/superellipse\(([\d.]+)\)/.exec(style.getPropertyValue('corner-top-left-shape'))?.[1] ?? 1) > 1.3 ? 1.528 : 1;
    return {
      x: rect.x - shape.x * scaleX,
      y: rect.y - shape.y * scaleY,
      width: Math.ceil((shape.x + width + outset) * ratio) / ratio,
      height: Math.ceil((shape.y + height + outset) * ratio) / ratio,
      scaleX,
      scaleY,
      shape,
      radius: Math.min(side / 2, px(style.borderTopLeftRadius) / smooth),
      recipe,
    };
  }

  // ---- A frame ----

  /** Whether there is more to come. */
  #draw(): boolean {
    if (document.visibilityState !== 'visible') return false;
    if (!this.#renderer.ready) return true;
    if (this.#recount) this.#findGlass();
    if (!this.#surfaces.size) return false;
    if (this.#animating) this.#animating = this.#animates();

    const ratio = Math.min(devicePixelRatio, 3);
    const dark = document.documentElement.dataset.theme === 'dark';
    const view = { x: 0, y: 0, width: innerWidth, height: innerHeight };
    const frames = new Map<number, Frame>();
    const glass = new Map<Element, Glass>();
    const byId = new Map<number, Glass>();
    for (const space of this.#spaces.used) space.measure();
    for (const surface of this.#surfaces.values()) {
      const frame = this.#frameOf(surface, ratio, dark);
      const area = frame && areaOf(frame, ratio);
      if (!frame || !area || !overlaps(area, view)) continue;
      frames.set(surface.id, frame);
      const escaped = surface.covered !== null && !holds(surface.covered, area);
      if (escaped) this.#dirty = true;
      const room = escaped ? ROAM : 0;
      const entry = { id: surface.id, region: { x: area.x - room, y: area.y - room, width: area.width + 2 * room, height: area.height + 2 * room } };
      glass.set(surface.host, entry);
      byId.set(surface.id, entry);
    }
    const shown = [...frames.keys()].join();
    if (this.#dirty || shown !== this.#shown || [...this.#spaces.used].some((space) => space.strayed)) {
      this.#dirty = false;
      this.#shown = shown;
      for (const surface of this.#surfaces.values()) surface.covered = byId.get(surface.id)?.region ?? null;
      this.#spaces.begin();
      this.#layers = this.#tiles.layers(walk(this.#root, this.#spaces, glass), byId, ratio);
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
      if (!host.hasAttribute(DRAWN)) host.setAttribute(DRAWN, '');
    }
    return this.#animating || performance.now() < this.#awakeUntil;
  }
}

/** Starts the glass, once for the page. */
export function drawGlass(root: HTMLElement): void {
  try {
    new Engine(root);
  } catch {
    // The glass of theme.css stays.
  }
}
