/**
 * Turns what the page paints into the renderer's layers. Each layer is cut into tiles, and a tile is known by what is painted in it:
 * the same content is never drawn twice, wherever it went.
 */
import { overlaps, type Box } from './css';
import { type Layer, type Placed, type Renderer } from './renderer';
import type { Space } from './spaces';
import type { Entry, Glass, GlassItem, Item, Paint } from './walk';

interface Above extends Glass { readonly space: Space }
/** Neighbours in paint order that move and fade together, and the glass above them. */
interface Group { readonly items: Item[]; readonly under: readonly Above[] }
interface Tile { readonly id: number; used: number }

/** Texels across a tile. */
const TEXELS = 384;
/** Tiles that nothing shows any more are kept for this many drawings, for when they scroll back. */
const KEPT_FOR = 30;

export class Tiles {
  readonly #renderer: Renderer;
  readonly #tiles = new Map<string, Tile>();
  readonly #context: Paint = new OffscreenCanvas(TEXELS + 2, TEXELS + 2).getContext('2d', { willReadFrequently: true })!;
  #clock = 0;
  #count = 0;
  /** Texels to a point. */
  #density = 1;

  constructor(renderer: Renderer) {
    this.#renderer = renderer;
    this.#context.imageSmoothingQuality = 'high';
  }

  /** The renderer lost its pictures. */
  reset(): void {
    this.#tiles.clear();
  }

  #drop(key: string, { id }: Tile): void {
    this.#renderer.dropImage(id);
    this.#tiles.delete(key);
  }

  /** Lists the page as layers, and draws the tiles that are new. */
  layers(entries: readonly Entry[], glass: ReadonlyMap<number, Glass>, density: number): Layer[] {
    this.#clock += 1;
    if (density !== this.#density) for (const [key, tile] of this.#tiles) this.#drop(key, tile);
    this.#density = density;
    const layers: Layer[] = [];
    for (const group of groups(entries, glass)) {
      if ('surface' in group) {
        layers.push(group);
        continue;
      }
      const [{ space, opacity, cuts, frost, box }] = group.items;
      const images = frost ? [{ id: 0, ...box, inset: 0 }] : this.#tiled(group);
      if (images.length) layers.push({ kind: 'images', space, opacity, frost, images, clips: cuts.filter((cut) => frost || cut.space !== space) });
    }
    for (const [key, tile] of this.#tiles) if (this.#clock - tile.used >= KEPT_FOR) this.#drop(key, tile);
    return layers;
  }

  #tiled({ items, under }: Group): Placed[] {
    const { space } = items[0];
    const side = TEXELS / this.#density;
    const cells = new Set<string>();
    const all = around(items);
    for (const { region, space: own } of under) {
      const { x, y, width, height } = space.into(region);
      // What scrolls along with the glass stays where it is behind it.
      const [slackX, slackY] = own === space ? [0, 0] : [space.slackX / space.scaleX, space.slackY / space.scaleY];
      const lastRow = Math.floor(Math.min(all.y + all.height, y + height + slackY) / side);
      const lastColumn = Math.floor(Math.min(all.x + all.width, x + width + slackX) / side);
      for (let row = Math.floor(Math.max(all.y, y - slackY) / side); row <= lastRow; row += 1) {
        for (let column = Math.floor(Math.max(all.x, x - slackX) / side); column <= lastColumn; column += 1) cells.add(`${column} ${row}`);
      }
    }
    const placed: Placed[] = [];
    for (const cell of cells) {
      const [column, row] = cell.split(' ').map(Number);
      const box = { x: column * side, y: row * side, width: side, height: side };
      let inside = items.filter((item) => overlaps(item.box, box) && item.cuts.every((cut) => cut.space !== space || overlaps(cut, box)));
      const cover = inside.findLastIndex((item) => item.solid && covers(item, box));
      if (cover > 0) inside = inside.slice(cover);
      if (!inside.length) continue;
      const flat = inside.length === 1 && cover === 0;
      const key = flat ? `flat ${inside[0].solid}` : `${cell} ${inside.map(hashOf).join(' ')}`;
      const drawn = flat ? box : trimmed(box, around(inside), this.#density);
      let tile = this.#tiles.get(key);
      if (!tile) {
        tile = { id: (this.#count += 1), used: 0 };
        this.#tiles.set(key, tile);
        this.#draw(tile.id, inside, drawn, flat);
      }
      tile.used = this.#clock;
      placed.push({ id: tile.id, ...drawn, inset: flat ? 0 : 1 });
    }
    return placed;
  }

  /** `flat` is one colour all over, which takes a single texel. */
  #draw(id: number, items: readonly Item[], box: Box, flat: boolean): void {
    const context = this.#context;
    const density = this.#density;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, TEXELS + 2, TEXELS + 2);
    // One texel more on every side, so that tiles meet without a seam.
    const edge = flat ? 0 : 1;
    for (const item of items) {
      context.setTransform(density, 0, 0, density, edge - box.x * density, edge - box.y * density);
      context.save();
      for (const cut of item.cuts) {
        if (cut.space !== item.space) continue;
        context.beginPath();
        context.roundRect(cut.x, cut.y, cut.width, cut.height, cut.radius);
        context.clip();
      }
      item.paint(context);
      context.restore();
    }
    const across = (side: number) => (flat ? 1 : Math.round(side * density) + 2);
    this.#renderer.setImage(id, context.canvas, across(box.width), across(box.height));
  }
}

const holds = (outer: Box, box: Box) => outer.x <= box.x && outer.y <= box.y && outer.x + outer.width >= box.x + box.width && outer.y + outer.height >= box.y + box.height;
const covers = (item: Item, box: Box) => holds(item.box, box) && item.cuts.every((cut) => cut.space !== item.space || (cut.radius === 0 && holds(cut, box)));

/** The box around all that is drawn. */
function around(items: readonly Item[]): Box {
  const x = Math.min(...items.map(({ box }) => box.x));
  const y = Math.min(...items.map(({ box }) => box.y));
  return { x, y, width: Math.max(...items.map(({ box }) => box.x + box.width)) - x, height: Math.max(...items.map(({ box }) => box.y + box.height)) - y };
}

/** A tile without its empty sides, in whole texels. */
function trimmed(box: Box, to: Box, density: number): Box {
  const texels = (value: number) => Math.min(TEXELS, Math.max(0, value * density));
  const [left, top] = [Math.floor(texels(to.x - box.x)) / density, Math.floor(texels(to.y - box.y)) / density];
  const [right, bottom] = [Math.ceil(texels(to.x + to.width - box.x)) / density, Math.ceil(texels(to.y + to.height - box.y)) / density];
  return { x: box.x + left, y: box.y + top, width: right - left, height: bottom - top };
}

const cutsKey = (item: Item, own: boolean) => item.cuts.filter((cut) => (cut.space === item.space) === own).map(({ space, x, y, width, height, radius }) => [space.id, x, y, width, height, radius].join()).join(';');

const hashes = new WeakMap<Item, string>();
function hashOf(item: Item): string {
  let hash = hashes.get(item);
  if (hash === undefined) hashes.set(item, (hash = digest(`${item.key}${cutsKey(item, true)}`)));
  return hash;
}

/** cyrb53, by bryc: 53 bits, enough to tell a page's items apart. */
function digest(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** The page without what no glass can show. */
function groups(entries: readonly Entry[], glass: ReadonlyMap<number, Glass>): (Group | GlassItem)[] {
  const result: (Group | GlassItem)[] = [];
  const above: Above[] = [];
  let last: { signature: string; group: Group } | undefined;
  for (const entry of entries.toReversed()) {
    if (entry.kind === 'glass') {
      above.push({ ...glass.get(entry.surface)!, space: entry.space });
      result.push(entry);
      last = undefined;
      continue;
    }
    const { space } = entry;
    const { x, y, width, height } = space.outOf(entry.box);
    const near = { x: x - space.slackX, y: y - space.slackY, width: width + 2 * space.slackX, height: height + 2 * space.slackY };
    if (!above.some(({ region }) => overlaps(region, near))) continue;
    const signature = `${space.id} ${entry.opacity} ${cutsKey(entry, false)}`;
    if (last?.signature === signature && !entry.frost) {
      last.group.items.unshift(entry);
      continue;
    }
    const group = { items: [entry], under: [...above] };
    result.push(group);
    last = entry.frost ? undefined : { signature, group };
  }
  return result.reverse();
}
