/**
 * Walks the page and lists what it paints, back to front: boxes, texts, pictures, and the glass among them. Only elements that can
 * show through some glass are looked at.
 */
import { backdropFilterOf, growRadii, inset, isClear, isOpaque, length, overlaps, px, radiiOf, scaleAndAngle, shadowsOf, sides, split, type Box, type Radii } from './css';
import { isGradient, paintGradient } from './gradient';
import { drawing, fitted, picture, pictureOf } from './pictures';
import type { Frost } from './renderer';
import type { Space, SpaceMap } from './spaces';
import { decorate, displayText, ellipsize, linesOf, measure, paintLine, textStyle, type Decoration, type TextStyle } from './text';

export type Paint = OffscreenCanvasRenderingContext2D;

/** On elements that are no part of what glass shows: its own canvases, and what floats over the page for a moment. */
export const SKIP = 'data-glass-skip';

/** A rounded box, in the pixels of a space, that hides what is outside it. */
export interface Cut extends Box { readonly space: Space; readonly radius: number }

/** `element` is what paints it. */
interface Scope { readonly element: Element; readonly space: Space; readonly cuts: readonly Cut[]; readonly opacity: number }

/** One thing the page paints. Its box and its drawing are in the pixels of its space. */
export interface Item extends Scope {
  readonly kind: 'item';
  readonly box: Box;
  /** Changes whenever the drawing would. */
  readonly key: string;
  /** The opaque colour it has all over its box, when it has one. */
  readonly solid?: string;
  /** Blurs what is under it, and paints nothing. */
  readonly frost?: Frost;
  paint(context: Paint): void;
}

export interface GlassItem extends Scope { readonly kind: 'glass'; readonly surface: number }
export type Entry = Item | GlassItem;

/** `region` is what a surface can show of the page, in viewport points and inside the viewport, and `density` how many texels it needs to a point. */
export interface Glass { readonly id: number; readonly region: Box; readonly density: number }

/** `zoom` is the pixels of the space to one of the element's own. */
interface State extends Scope { readonly zoom: number; readonly angle: number; readonly decorations: readonly Decoration[] }
interface Fragment { readonly z: number; readonly entries: Entry[] }
type Drawing = (context: Paint, box: Box) => void;

const SKIPPED = new Set(['SCRIPT', 'STYLE', 'LINK', 'TEMPLATE', 'BR']);
/** Shadows and glyphs may reach this far out of their element. */
const BLEED = 64;
const nothing = () => {};

export function walk(root: Element, spaces: SpaceMap, glass: ReadonlyMap<Element, Glass>): Entry[] {
  return new Walk(spaces, glass).run(root);
}

class Walk {
  readonly #spaces: SpaceMap;
  readonly #glass: ReadonlyMap<Element, Glass>;
  readonly #regions: readonly Box[];

  constructor(spaces: SpaceMap, glass: ReadonlyMap<Element, Glass>) {
    this.#spaces = spaces;
    this.#glass = glass;
    this.#regions = [...glass.values()].map(({ region }) => region);
  }

  run(root: Element): Entry[] {
    const state: State = { element: root, space: this.#spaces.root(), cuts: [], opacity: 1, zoom: 1, angle: 0, decorations: [] };
    const entries: Entry[] = [];
    const fragments: Fragment[] = [];
    this.#element(root, state, entries, fragments);
    const all = stack(entries, fragments);
    // What a page covers whole is not drawn, such as the page it was opened from.
    const cover = all.findLastIndex((entry) => entry.kind === 'item' && entry.solid && this.#covers(entry));
    return all.slice(Math.max(0, cover));
  }

  #covers({ space, box, cuts, opacity }: Item): boolean {
    if (opacity * space.opacity < 1 || space.moving) return false;
    return [{ ...box, space, radius: 0 }, ...cuts].every((cut) => cut.radius === 0 && this.#regions.every((region) => holds(cut.space.outOf(cut), region)));
  }

  /** Whether glass could show any of `box`, in viewport points, now or after a little scrolling of its space. */
  #seen(box: Box, { slackX, slackY }: Space): boolean {
    const wide = grown(box, BLEED + slackX, BLEED + slackY);
    return this.#regions.some((region) => overlaps(region, wide));
  }

  /** The same for a box in the space's own pixels. */
  #near(box: Box, space: Space): boolean {
    return this.#seen(space.outOf(box), space);
  }

  #element(element: Element, outer: State, entries: Entry[], fragments: Fragment[]): void {
    if (SKIPPED.has(element.tagName) || element.hasAttribute(SKIP)) return;
    const rect = element.getBoundingClientRect();
    const reach = this.#spaces.reachOf(element, rect);
    if (reach && !this.#seen(reach, outer.space)) return;
    const style = getComputedStyle(element);
    if (style.display === 'none') return;
    const opacity = Number(style.opacity);
    const own = scaleAndAngle(style);
    const angle = outer.angle + own.angle;
    const space = this.#spaces.of(element, style, outer.space, angle !== 0);
    const apart = space !== outer.space;
    // One that fades by itself has its opacity read every frame instead.
    if (opacity === 0 && !space.moving) return;

    const placed = style.position !== 'static';
    const state: State = {
      element,
      space,
      opacity: outer.opacity * (apart && space.moving ? 1 : opacity),
      zoom: apart && space.own ? 1 : outer.zoom * own.scale,
      angle,
      decorations: decorate(style, placed || style.display.startsWith('inline-') ? [] : outer.decorations),
      cuts: outer.cuts,
    };
    const box = space.into(rect);
    const contextual =
      (placed && style.zIndex !== 'auto') || style.position === 'fixed' || style.position === 'sticky' || opacity < 1 || style.isolation === 'isolate' ||
      style.transform !== 'none' || style.scale !== 'none' || style.translate !== 'none' || style.rotate !== 'none' || style.filter !== 'none' ||
      style.willChange === 'transform' || style.containerType !== 'normal' || backdropFilterOf(style) !== null;
    if (!placed && !contextual) return this.#paint(element, box, style, state, entries, fragments);
    // Placed elements are painted after the content around them, and what makes a stacking context as one piece.
    const mine: Entry[] = [];
    const inner: Fragment[] = [];
    fragments.push({ z: Number(style.zIndex) || 0, entries: mine });
    this.#paint(element, box, style, state, mine, contextual ? inner : fragments);
    if (contextual) mine.splice(0, mine.length, ...stack(mine, inner));
  }

  #paint(element: Element, rect: Box, style: CSSStyleDeclaration, state: State, entries: Entry[], fragments: Fragment[]): void {
    const { space, zoom } = state;
    const visible = style.visibility === 'visible';
    const glass = this.#glass.get(element);
    let inner = state;
    if (style.overflow !== 'visible' || style.clipPath.startsWith('inset(')) {
      const borders = sides(style, 'border').map((side) => side * zoom);
      const radii = growRadii(radiiOf(style, rect, zoom), -Math.max(...borders));
      const radius = Math.max(0, ...radii.map(([x, y]) => Math.min(x, y)));
      inner = { ...state, cuts: [...state.cuts, { ...snapped(cutOf(rect, borders, style, zoom)), space, radius }] };
    }
    // What it clips are its children and its own ::before and ::after.
    const clipped = inner;
    if (visible) {
      this.#frost(rect, style, state, entries);
      if (style.display !== 'contents') this.#box(rect, style, state, entries);
      if (glass) entries.push({ ...scopeOf(state), kind: 'glass', surface: glass.id });
      else this.#pseudo(element, '::before', rect, style, clipped, entries);
      if (style.display === 'list-item') this.#marker(element, rect, style, state, entries);
    }
    const content = this.#spaces.content(element, style, space, state.angle !== 0);
    if (content !== space) inner = { ...inner, space: content, zoom: content.own ? 1 : zoom };

    if (element instanceof HTMLImageElement) this.#picture(rect, style, state, entries, pictureOf(element), element.naturalWidth, element.naturalHeight);
    else if (element instanceof HTMLCanvasElement) this.#picture(rect, style, state, entries, element, element.width, element.height);
    else if (element instanceof SVGSVGElement) this.#svg(element, rect, style, state, entries);
    else if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) this.#field(element, rect, style, { ...state, cuts: inner.cuts }, entries);
    else this.#children(element, inner, entries, fragments, style);
    if (visible && !glass) this.#pseudo(element, '::after', rect, style, clipped, entries);
  }

  #children(parent: Element, state: State, entries: Entry[], fragments: Fragment[], style: CSSStyleDeclaration): void {
    let text: TextStyle | undefined;
    for (const child of parent.childNodes) {
      if (child instanceof Element) this.#element(child, state, entries, fragments);
      else if (child instanceof Text && child.data.trim() && style.visibility === 'visible') this.#text(child, (text ??= textStyle(style, state.decorations)), state, entries, parent, style);
    }
  }

  /** Adds something painted in `box`, and up to `spread` around it. */
  #add(state: State, entries: Entry[], box: Box, look: string, paint: Drawing, spread = 0, solid?: string): void {
    const { space, angle } = state;
    if (box.width <= 0 || box.height <= 0 || !this.#near(box, space)) return;
    const here = snapped(box);
    const { x, y, width, height } = here;
    entries.push({
      ...scopeOf(state),
      kind: 'item',
      box: grown(here, spread + Math.abs(Math.sin(angle)) * 4),
      key: `${x},${y},${width},${height} ${state.zoom} ${angle} ${look}`,
      solid,
      paint(context) {
        if (!angle) return paint(context, here);
        context.save();
        context.translate(x + width / 2, y + height / 2);
        context.rotate(angle);
        const [w, h] = unturned(width, height, angle);
        paint(context, { x: -w / 2, y: -h / 2, width: w, height: h });
        context.restore();
      },
    });
  }

  #frost(rect: Box, style: CSSStyleDeclaration, state: State, entries: Entry[]): void {
    const filter = backdropFilterOf(style);
    if (!filter || !this.#near(rect, state.space)) return;
    const { space, zoom } = state;
    const radius = Math.max(0, ...radiiOf(style, rect, zoom).map(([x]) => x));
    const cuts = [...state.cuts, { ...rect, space, radius }];
    entries.push({ ...scopeOf(state), cuts, kind: 'item', box: rect, key: 'frost', paint: nothing, frost: { radius: filter.radius * zoom, color: filter.color } });
  }

  #box(rect: Box, style: CSSStyleDeclaration, state: State, entries: Entry[]): void {
    const { zoom } = state;
    const { backgroundImage: image, backgroundColor: color, boxShadow } = style;
    const mask = /^url\(["']?(.*?)["']?\)$/s.exec(style.maskImage)?.[1];
    if (mask) {
      if (!isClear(color)) this.#symbol(rect, mask, color, state, entries);
      return;
    }
    const filled = !isClear(color);
    const pictured = image !== 'none';
    const borders = sides(style, 'border');
    if (!filled && !pictured && boxShadow === 'none' && !borders.some((width) => width > 0)) return;
    const lines = (['Top', 'Right', 'Bottom', 'Left'] as const).map((side, index) => ({ width: borders[index] * zoom, color: style[`border${side}Color`] }));
    const bordered = lines.some((line) => line.width > 0 && !isClear(line.color));
    const shadows = shadowsOf(boxShadow, zoom).filter((shadow) => !isClear(shadow.color));
    if (!filled && !bordered && !shadows.length && !pictured) return;
    const radii = radiiOf(style, rect, zoom);
    const images = pictured ? backgrounds(style, rect, zoom) : null;
    const spread = Math.max(0, ...shadows.map((it) => (it.inset ? 0 : it.blur + it.spread + Math.max(Math.abs(it.x), Math.abs(it.y)))));
    const plain = filled && !bordered && !pictured && !shadows.length && !radii.length && !state.angle && isOpaque(color);
    const look = [color, image, boxShadow, JSON.stringify(lines), JSON.stringify(radii), images?.key].join('|');
    const paint: Drawing = (context, box) => {
      const { a, b } = context.getTransform();
      /** Draws the shadow alone: what throws it is far off to the side. */
      const shade = (shadow: (typeof shadows)[number], throws: () => void) => {
        context.shadowColor = shadow.color;
        context.shadowBlur = shadow.blur * Math.hypot(a, b);
        context.shadowOffsetX = (shadow.x + 9999) * Math.hypot(a, b);
        context.shadowOffsetY = shadow.y * Math.hypot(a, b);
        throws();
        context.fill('evenodd');
      };
      const path = (...boxes: readonly (readonly [Box, Radii])[]) => {
        context.beginPath();
        for (const [at, corners] of boxes) context.roundRect(at.x, at.y, at.width, at.height, corners.length ? corners.map(([x, y]) => ({ x, y })) : 0);
      };
      for (const shadow of shadows.toReversed()) {
        if (shadow.inset) continue;
        context.save();
        // A shadow does not show through a translucent box.
        path([grown(box, 9e3), []], [box, radii]);
        context.clip('evenodd');
        shade(shadow, () => path([grown({ ...box, x: box.x - 9999 }, shadow.spread), growRadii(radii, shadow.spread)]));
        context.restore();
      }
      path([box, radii]);
      context.fillStyle = color;
      if (filled) context.fill();
      if (images) {
        context.save();
        context.clip();
        images.paint(context, box);
        context.restore();
      }
      const inside = inset(box, lines.map((line) => line.width));
      const innerRadii = growRadii(radii, -Math.max(...lines.map((line) => line.width)));
      for (const shadow of shadows) {
        if (!shadow.inset) continue;
        context.save();
        path([inside, innerRadii]);
        context.clip();
        const hole = grown({ ...inside, x: inside.x - 9999 }, -shadow.spread);
        shade(shadow, () => path([grown(hole, 999), []], [hole, growRadii(innerRadii, -shadow.spread)]));
        context.restore();
      }
      if (!bordered) return;
      context.save();
      path([box, radii], [inside, innerRadii]);
      context.clip('evenodd');
      const [top, right, bottom, left] = lines;
      for (const [line, x, y, width, height] of [
        [top, box.x, box.y, box.width, box.height / 2],
        [bottom, box.x, box.y + box.height / 2, box.width, box.height / 2],
        [left, box.x, inside.y, box.width / 2, inside.height],
        [right, box.x + box.width / 2, inside.y, box.width / 2, inside.height],
      ] as const) {
        context.fillStyle = line.color;
        if (line.width > 0) context.fillRect(x, y, width, height);
      }
      context.restore();
    };
    this.#add(state, entries, rect, look, paint, spread, plain ? color : undefined);
  }

  /** One of iOS's symbols: a colour that shows through a picture. */
  #symbol(rect: Box, mask: string, color: string, state: State, entries: Entry[]): void {
    const shape = picture(new URL(mask, location.href).href);
    if (!shape) return;
    this.#add(state, entries, rect, `symbol ${shape.src} ${color}`, (context, box) => {
      const { a } = context.getTransform();
      const [width, height] = [box.width, box.height].map((side) => Math.max(1, Math.round(side * a)));
      const cut = new OffscreenCanvas(width, height);
      const at = cut.getContext('2d')!;
      at.drawImage(shape, 0, 0, width, height);
      at.globalCompositeOperation = 'source-in';
      at.fillStyle = color;
      at.fillRect(0, 0, width, height);
      context.drawImage(cut, box.x, box.y, box.width, box.height);
    });
  }

  /** `::before` and `::after` that are placed boxes: washes, dots, lines. */
  #pseudo(element: Element, which: '::before' | '::after', rect: Box, parent: CSSStyleDeclaration, state: State, entries: Entry[]): void {
    if (parent.position === 'static') return;
    const style = getComputedStyle(element, which);
    if (style.content === 'none' || style.content === 'normal' || style.display === 'none') return;
    if (style.position !== 'absolute' || style.visibility !== 'visible' || Number(style.opacity) === 0) return;
    const { zoom } = state;
    const inside = inset(rect, sides(parent, 'border').map((side) => side * zoom));
    const box = { x: inside.x + px(style.left) * zoom, y: inside.y + px(style.top) * zoom, width: px(style.width) * zoom, height: px(style.height) * zoom };
    if (style.transform !== 'none') {
      const { e, f } = new DOMMatrixReadOnly(style.transform);
      box.x += e * zoom;
      box.y += f * zoom;
    }
    const own = { ...state, opacity: state.opacity * Number(style.opacity) };
    this.#frost(box, style, own, entries);
    this.#box(box, style, own, entries);
  }

  /** The dot or number beside a list item. */
  #marker(element: Element, rect: Box, style: CSSStyleDeclaration, state: State, entries: Entry[]): void {
    if (style.listStyleType === 'none') return;
    const { zoom } = state;
    const look = textStyle(getComputedStyle(element, '::marker'), []);
    const text = style.listStyleType === 'disc' ? '•' : `${[...element.parentElement!.children].indexOf(element) + 1}.`;
    const width = measure(text, look) * zoom;
    const box = { x: rect.x - width - look.size * 0.5 * zoom, y: rect.y + px(style.paddingTop) * zoom, width, height: (px(style.lineHeight) || look.size * 1.2) * zoom };
    this.#add(state, entries, box, `${text}|${look.key}`, (context, at) => paintLine(context, { ...at, text }, look, zoom));
  }

  #text(node: Text, text: TextStyle, state: State, entries: Entry[], parent: Element, style: CSSStyleDeclaration): void {
    if (isClear(text.color) && !text.shadows.length) return;
    const { zoom } = state;
    const frame = state.space.into(parent.getBoundingClientRect());
    for (const line of linesOf(node, text, state.space, zoom)) {
      if (!line.text) continue;
      let { text: shown, width } = line;
      if (style.textOverflow === 'ellipsis' && line.x + line.width > frame.x + frame.width + 1) {
        width = frame.x + frame.width - line.x - px(style.paddingRight) * zoom;
        shown = ellipsize(shown, text, width / zoom);
      }
      const spread = text.size * 0.4 + Math.max(0, ...text.shadows.map((it) => it.blur + Math.abs(it.y)));
      this.#add(state, entries, { ...line, width }, `${shown}|${text.key}`, (context, box) => paintLine(context, { ...box, text: shown }, text, zoom), spread);
    }
  }

  #picture(rect: Box, style: CSSStyleDeclaration, state: State, entries: Entry[], source: HTMLImageElement | HTMLCanvasElement | null, width: number, height: number): void {
    if (!source || !width || !height || style.visibility !== 'visible') return;
    const radii = radiiOf(style, rect, state.zoom);
    const name = source instanceof HTMLImageElement ? source.currentSrc : `canvas ${width} ${height}`;
    this.#add(state, entries, rect, `${name}|${style.objectFit}|${style.objectPosition}|${JSON.stringify(radii)}`, (context, box) => {
      const content = contentOf(box, style, state.zoom);
      const at = fitted(style, content, width, height);
      context.save();
      context.beginPath();
      context.roundRect(content.x, content.y, content.width, content.height, radii.length ? radii.map(([x, y]) => ({ x, y })) : 0);
      context.clip();
      context.drawImage(source, at.x, at.y, at.width, at.height);
      context.restore();
    });
  }

  #svg(svg: SVGSVGElement, rect: Box, style: CSSStyleDeclaration, state: State, entries: Entry[]): void {
    if (style.visibility !== 'visible' || !this.#near(rect, state.space)) return;
    const source = drawing(svg, style);
    if (!source) return;
    this.#add(state, entries, rect, source.src, (context, box) => {
      const { x, y, width, height } = contentOf(box, style, state.zoom);
      context.drawImage(source, x, y, width, height);
    });
  }

  #field(field: HTMLInputElement | HTMLTextAreaElement, rect: Box, style: CSSStyleDeclaration, state: State, entries: Entry[]): void {
    if (style.visibility !== 'visible' || (field instanceof HTMLInputElement && /^(checkbox|radio|range|file|color|hidden)$/.test(field.type))) return;
    const look = textStyle(field.value ? style : getComputedStyle(field, '::placeholder'), []);
    const { zoom } = state;
    const content = contentOf(rect, style, zoom);
    const height = (px(style.lineHeight) || look.size * 1.2) * zoom;
    const many = field instanceof HTMLTextAreaElement;
    // The browser does not tell where it wrapped the lines of a text area, so only its own breaks are kept.
    for (const [index, raw] of (many ? (field.value || field.placeholder).split('\n') : [field.value || field.placeholder]).entries()) {
      const text = displayText(raw, look);
      const y = many ? content.y + index * height - field.scrollTop * zoom : content.y + (content.height - height) / 2;
      if (text) this.#add(state, entries, { ...content, y, height }, `${text}|${look.key}`, (context, box) => paintLine(context, { ...box, text }, look, zoom));
    }
  }
}

const scopeOf = ({ element, space, cuts, opacity }: Scope): Scope => ({ element, space, cuts, opacity });

/** Without the noise of measuring something that is scaled, which would pass for a change. */
function snapped({ x, y, width, height }: Box): Box {
  const snap = (value: number) => Math.round(value * 16) / 16;
  return { x: snap(x), y: snap(y), width: snap(width), height: snap(height) };
}

const holds = (outer: Box, box: Box) => outer.x <= box.x && outer.y <= box.y && outer.x + outer.width >= box.x + box.width && outer.y + outer.height >= box.y + box.height;

const grown = ({ x, y, width, height }: Box, across: number, down = across): Box => ({ x: x - across, y: y - down, width: width + 2 * across, height: height + 2 * down });

const contentOf = (box: Box, style: CSSStyleDeclaration, zoom: number): Box => {
  const borders = sides(style, 'border');
  return inset(box, sides(style, 'padding').map((side, index) => (side + borders[index]) * zoom));
};

/** What an element that hides its overflow, or has a clip path, lets show. */
function cutOf(rect: Box, borders: number[], style: CSSStyleDeclaration, zoom: number): Box {
  if (style.overflow !== 'visible') {
    const box = inset(rect, borders);
    // `clip` may let one axis through.
    if (style.overflowX === 'visible') return { ...box, x: -1e6, width: 2e6 };
    if (style.overflowY === 'visible') return { ...box, y: -1e6, height: 2e6 };
    return box;
  }
  const [top = '0px', right = top, bottom = top, left = right] = split(style.clipPath.slice(6, -1).split(' round ')[0], ' ');
  return inset(rect, [top, right, bottom, left].map((value, index) => length(value, (index % 2 ? rect.width : rect.height) / zoom) * zoom));
}

/** The parts of a stacking context from back to front. */
function stack(content: readonly Entry[], fragments: readonly Fragment[]): Entry[] {
  const sorted = fragments.toSorted((a, b) => a.z - b.z);
  const entriesOf = (which: (z: number) => boolean) => sorted.filter(({ z }) => which(z)).flatMap(({ entries }) => entries);
  return [...entriesOf((z) => z < 0), ...content, ...entriesOf((z) => z >= 0)];
}

/** The size that a turned box had before. */
function unturned(width: number, height: number, angle: number): [number, number] {
  const [c, s] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
  const d = c * c - s * s;
  if (Math.abs(d) < 0.05) return [width / (c + s), height / (c + s)];
  return [(width * c - height * s) / d, (height * c - width * s) / d];
}

/** An element's background images, painted back to front. */
function backgrounds(style: CSSStyleDeclaration, rect: Box, zoom: number): { key: string; paint: Drawing } {
  const [sizes, xs, ys, repeats] = [style.backgroundSize, style.backgroundPositionX, style.backgroundPositionY, style.backgroundRepeat].map((value) => split(value, ','));
  const layers = split(style.backgroundImage, ',').map((image, index) => {
    const url = /^url\(["']?(.*?)["']?\)$/s.exec(image)?.[1];
    const from = (values: string[]) => values[index % values.length];
    return { image, size: from(sizes), x: from(xs), y: from(ys), repeats: from(repeats) !== 'no-repeat', source: url ? picture(url) : null };
  }).filter((layer) => layer.source || isGradient(layer.image));
  return {
    key: `${layers.map((layer) => layer.source?.src ?? '').join()} ${style.backgroundSize} ${style.backgroundPosition} ${style.backgroundRepeat} ${rect.width}`,
    paint(context, box) {
      for (const { image, size, x, y, repeats: again, source } of layers.toReversed()) {
        const natural = source ? { width: source.naturalWidth * zoom, height: source.naturalHeight * zoom } : box;
        let { width, height } = natural;
        if (size === 'cover' || size === 'contain') {
          const scale = Math[size === 'cover' ? 'max' : 'min'](box.width / natural.width, box.height / natural.height);
          [width, height] = [natural.width * scale, natural.height * scale];
        } else {
          const [w = 'auto', h = 'auto'] = split(size, ' ');
          const along = (value: string, basis: number) => length(value, basis / zoom) * zoom;
          if (w !== 'auto') width = along(w, box.width);
          if (h !== 'auto') height = along(h, box.height);
          if (source && w !== 'auto' && h === 'auto') height = (width * natural.height) / natural.width;
          if (source && w === 'auto' && h !== 'auto') width = (height * natural.width) / natural.height;
        }
        if (width <= 0 || height <= 0) continue;
        const place = (value: string, basis: number, side: number) => length(value, (basis - side) / zoom) * zoom;
        const [left, top] = [box.x + place(x, box.width, width), box.y + place(y, box.height, height)];
        const startX = again ? left - Math.ceil((left - box.x) / width) * width : left;
        const startY = again ? top - Math.ceil((top - box.y) / height) * height : top;
        for (let atY = startY; atY < (again ? box.y + box.height - 0.01 : startY + 0.01); atY += height) {
          for (let atX = startX; atX < (again ? box.x + box.width - 0.01 : startX + 0.01); atX += width) {
            if (source) context.drawImage(source, atX, atY, width, height);
            else paintGradient(context, image, { x: atX, y: atY, width, height });
          }
        }
      }
    },
  };
}
