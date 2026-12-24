/**
 * The page's coordinate systems. Everything is drawn once, in the space it lives in: the page, a scroller's content, or an element
 * that moves by itself. Scrolling and moving then only change where a space is.
 */
import type { Box } from './css';

let count = 0;

export class Space {
  readonly id = (count += 1);
  /** Where its zero is in the viewport, and viewport points to one of its own. */
  x = 0;
  y = 0;
  scaleX = 1;
  scaleY = 1;
  opacity = 1;
  /** How far around the glass the page is looked at, for when this moves. */
  slackX = 0;
  slackY = 0;
  /** It moves or fades by itself, so its opacity is read along with its place. */
  moving = false;
  outer: Space | undefined;
  /** Turned, so its size in the viewport does not tell its scale. */
  turned = false;
  /** Where it was when the page was last looked at, and when its tiles were last drawn. */
  #seen = { x: 0, y: 0, scaleX: 1, scaleY: 1 };
  #drawn = this.#seen;
  readonly element: Element;
  readonly #scrolls: boolean;

  constructor(element: Element, scrolls: boolean) {
    this.element = element;
    this.#scrolls = scrolls;
  }

  /** Whether its pixels are its element's own, before any scaling. */
  get own(): boolean {
    return this.element instanceof HTMLElement && !this.turned;
  }

  measure(): void {
    const { element } = this;
    const rect = element.getBoundingClientRect();
    const scale = (shown: number, laid: number) => (laid > 0 && Math.abs(laid - shown) > 0.5 ? shown / laid : 1);
    if (this.own) {
      this.scaleX = scale(rect.width, (element as HTMLElement).offsetWidth);
      this.scaleY = scale(rect.height, (element as HTMLElement).offsetHeight);
    }
    this.x = rect.x;
    this.y = rect.y;
    if (this.#scrolls) {
      this.x += (element.clientLeft - element.scrollLeft) * this.scaleX;
      this.y += (element.clientTop - element.scrollTop) * this.scaleY;
    }
    this.opacity = (this.outer?.opacity ?? 1) * (this.moving ? Number(getComputedStyle(element).opacity) : 1);
  }

  /** Its tiles are drawn where it is now, and the page is looked at too, or not. */
  settle(looked: boolean): void {
    const { x, y, scaleX, scaleY } = this;
    this.#drawn = { x, y, scaleX, scaleY };
    if (looked) this.#seen = this.#drawn;
  }

  /** How far around the glass its tiles are drawn. */
  get aheadX(): number {
    return Math.min(AHEAD, this.slackX);
  }

  get aheadY(): number {
    return Math.min(AHEAD, this.slackY);
  }

  into({ x, y, width, height }: Box): Box {
    return { x: (x - this.x) / this.scaleX, y: (y - this.y) / this.scaleY, width: width / this.scaleX, height: height / this.scaleY };
  }

  outOf({ x, y, width, height }: Box): Box {
    return { x: x * this.scaleX + this.x, y: y * this.scaleY + this.y, width: width * this.scaleX, height: height * this.scaleY };
  }

  #went({ x, y }: { x: number; y: number }, aheadX: number, aheadY: number): boolean {
    const far = (moved: number, ahead: number) => Math.abs(moved) > Math.max(1, ahead - LEFT);
    return (this.#scrolls || this.moving) && (far(this.x - x, aheadX) || far(this.y - y, aheadY));
  }

  /** Whether something that was not looked at may be in view, or it grew so much that its drawing is too coarse. */
  get strayed(): boolean {
    return this.scaleX > 2 * this.#seen.scaleX || this.scaleY > 2 * this.#seen.scaleY || this.#went(this.#seen, this.slackX, this.slackY);
  }

  /** Whether something without a tile may be in view. */
  get bare(): boolean {
    return this.#went(this.#drawn, this.aheadX, this.aheadY);
  }
}

/** Looked at beyond what is in view, in points, on an axis that scrolls; drawn beyond it; and what of either is left when there has to be more. */
const SLACK = 512;
const AHEAD = 128;
const LEFT = 32;
/** An element that has not moved for this long is drawn with what is around it again. */
const RESTS = 1000;

/** How far descendants stick out of an element of this size, clockwise from the top; null when it cannot be known. */
interface Overhang { readonly width: number; readonly height: number; readonly out: readonly [number, number, number, number] | null }

export class SpaceMap {
  /** Elements that move by themselves, and when each last did. */
  readonly moving = new Map<Element, number>();
  /** The spaces the last walk ran into. */
  readonly used = new Set<Space>();
  readonly #own = new WeakMap<Element, Space>();
  readonly #content = new WeakMap<Element, Space>();
  #overhang = new WeakMap<Element, Overhang>();

  begin(): void {
    this.used.clear();
    const now = performance.now();
    for (const [element, at] of this.moving) {
      if (element.isConnected && now - at < RESTS) continue;
      this.moving.delete(element);
      this.forget(element);
    }
  }

  root(): Space {
    return this.#use(this.#own, document.documentElement, false, undefined, false);
  }

  /** The space an element is drawn in. */
  of(element: Element, style: CSSStyleDeclaration, outer: Space, turned: boolean): Space {
    const moving = this.moving.has(element);
    if (!moving && style.position !== 'fixed' && style.position !== 'sticky') return outer;
    const space = this.#use(this.#own, element, false, outer, turned, moving);
    space.slackX = outer.slackX + (moving ? SLACK : 0);
    space.slackY = outer.slackY + (moving ? SLACK : 0);
    return space;
  }

  /** The space of what is in an element, if it scrolls. */
  content(element: Element, style: CSSStyleDeclaration, outer: Space, turned: boolean): Space {
    const scrolls = (overflow: string) => overflow === 'auto' || overflow === 'scroll';
    const x = scrolls(style.overflowX) && element.scrollWidth > element.clientWidth;
    const y = scrolls(style.overflowY) && element.scrollHeight > element.clientHeight;
    if (!x && !y) return outer;
    const space = this.#use(this.#content, element, true, outer, turned);
    space.slackX = outer.slackX + (x ? SLACK : 0);
    space.slackY = outer.slackY + (y ? SLACK : 0);
    return space;
  }

  #use(from: WeakMap<Element, Space>, element: Element, scrolls: boolean, outer: Space | undefined, turned: boolean, moving = false): Space {
    let space = from.get(element);
    if (!space) from.set(element, (space = new Space(element, scrolls)));
    Object.assign(space, { moving, turned, outer });
    space.measure();
    space.settle(true);
    this.used.add(space);
    return space;
  }

  /** The box around an element and all that is in it, or null when that cannot be known. */
  reachOf(element: Element, rect: Box): Box | null {
    const out = this.#overhangOf(element, rect);
    return out && { x: rect.x - out[3], y: rect.y - out[0], width: rect.width + out[1] + out[3], height: rect.height + out[0] + out[2] };
  }

  /** Forgets what is known about an element that changed, and all it is in. */
  forget(node: Node): void {
    for (let at: Node | null = node; at; at = at.parentNode) if (at instanceof Element) this.#overhang.delete(at);
  }

  forgetAll(): void {
    this.#overhang = new WeakMap();
  }

  #overhangOf(element: Element, rect: Box): Overhang['out'] {
    const known = this.#overhang.get(element);
    if (known && known.width === rect.width && known.height === rect.height) return known.out;
    const out = this.#sum(element, rect);
    this.#overhang.set(element, { width: rect.width, height: rect.height, out });
    return out;
  }

  #sum(element: Element, rect: Box): Overhang['out'] {
    const style = getComputedStyle(element);
    if (style.display === 'none' || element instanceof SVGElement) return [0, 0, 0, 0];
    // These move without the elements around them.
    if (style.position === 'fixed' || style.display === 'contents' || this.moving.has(element)) return null;
    if (style.overflowX !== 'visible' && style.overflowY !== 'visible') return [0, 0, 0, 0];
    let [top, right, bottom, left] = [0, 0, 0, 0];
    if (element instanceof HTMLElement) {
      right = Math.max(0, element.scrollWidth - element.clientWidth);
      bottom = Math.max(0, element.scrollHeight - element.clientHeight);
    }
    let known = true;
    for (const child of element.children) {
      const inner = child.getBoundingClientRect();
      const out = this.#overhangOf(child, inner);
      if (!out) known = false;
      if (!out || (inner.width === 0 && inner.height === 0)) continue;
      top = Math.max(top, rect.y - inner.y + out[0]);
      right = Math.max(right, inner.right - rect.x - rect.width + out[1]);
      bottom = Math.max(bottom, inner.bottom - rect.y - rect.height + out[2]);
      left = Math.max(left, rect.x - inner.x + out[3]);
    }
    return known ? [top, right, bottom, left] : null;
  }
}
