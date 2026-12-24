/**
 * Turns what the page paints into the renderer's layers. Each layer is cut into tiles, and a tile is known by what is painted in it:
 * the same content is never drawn twice, wherever it went. All that a frame draws goes to the graphics processor as one picture.
 */
import { grown, holds, overlaps, type Box } from './css';
import type { Layer, Placed, Renderer, Tile } from './renderer';
import type { Space } from './spaces';
import type { Entry, Glass, GlassItem, Item } from './walk';

interface Above extends Glass { readonly space: Space }
/** Neighbours in paint order that move and fade together, and the glass above them. */
interface Group { readonly items: Item[]; readonly under: readonly Above[] }
interface Kept extends Tile { used: number; texels: number }
/** A tile to be drawn. `flat` is one colour all over, which takes a single texel. */
interface Fresh { readonly tile: Kept; readonly items: readonly Item[]; readonly box: Box; readonly density: number; readonly flat: boolean }

/** Texels across a tile, and across a picture of them. */
const TEXELS = 384;
const ACROSS = 2048;
const HIGHEST = 4096;
/** Tiles that nothing shows any more are kept for this many drawings, for when they scroll back. */
const KEPT_FOR = 30;
/** A picture is kept whole while one of its tiles is. When all of them have this many texels more than thrice what is shown, all is drawn anew. */
const SPARE = 4e6;

export class Tiles {
  readonly #renderer: Renderer;
  readonly #tiles = new Map<string, Kept>();
  readonly #canvas = new OffscreenCanvas(1, 1);
  readonly #context = this.#canvas.getContext('2d')!;
  #fresh: Fresh[] = [];
  /** How many tiles are kept of each picture, and its texels. */
  readonly #pictures = new Map<number, { tiles: number; texels: number }>();
  #clock = 0;
  #count = 0;

  constructor(renderer: Renderer) {
    this.#renderer = renderer;
  }

  /** The renderer lost its pictures. */
  reset(): void {
    this.#tiles.clear();
    this.#pictures.clear();
  }

  /** Lists the page as layers, and draws the tiles that are new. */
  layers(entries: readonly Entry[], glass: ReadonlyMap<number, Glass>): Layer[] {
    this.#clock += 1;
    const layers: Layer[] = [];
    for (const group of groups(entries, glass)) {
      if ('surface' in group) {
        layers.push({ kind: 'glass', surface: group.surface, density: glass.get(group.surface)!.density, space: group.space, opacity: group.opacity });
        continue;
      }
      const [{ space, opacity, cuts, frost, box }] = group.items;
      const images = frost ? [{ ...box, tile: null, density: 0 }] : [...new Set(group.under.map(({ density }) => density))].flatMap((density) => this.#tiled(group, density));
      if (images.length) layers.push({ kind: 'images', space, opacity, frost, images, clips: cuts.filter((cut) => frost || cut.space !== space) });
    }
    this.#draw();
    let shown = 0;
    for (const [key, { image, used, texels }] of this.#tiles) {
      if (used === this.#clock) shown += texels;
      if (this.#clock - used < KEPT_FOR) continue;
      this.#tiles.delete(key);
      const picture = this.#pictures.get(image)!;
      picture.tiles -= 1;
      if (picture.tiles) continue;
      this.#pictures.delete(image);
      this.#renderer.dropImage(image);
    }
    const kept = [...this.#pictures.values()].reduce((sum, { texels }) => sum + texels, 0);
    if (kept <= SPARE + 3 * shown) return layers;
    for (const image of this.#pictures.keys()) this.#renderer.dropImage(image);
    this.reset();
    return this.layers(entries, glass);
  }

  /** What the glass of this density shows of a group. */
  #tiled({ items, under }: Group, density: number): Placed[] {
    const { space } = items[0];
    const side = TEXELS / density;
    const cells = new Set<string>();
    const all = around(items);
    for (const { region, space: own, density: needs } of under) {
      if (needs !== density) continue;
      const { x, y, width, height } = space.into(region);
      // What scrolls along with the glass stays where it is behind it.
      const [slackX, slackY] = own === space ? [0, 0] : [space.aheadX / space.scaleX, space.aheadY / space.scaleY];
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
      const flat = inside.length === 1 && cover >= 0;
      const key = flat ? `flat ${inside[0].solid}` : `${cell} ${density} ${inside.map(hashOf).join(' ')}`;
      const drawn = flat ? box : trimmed(box, around(inside), density);
      if (drawn.width <= 0 || drawn.height <= 0) continue;
      let tile = this.#tiles.get(key);
      if (!tile) {
        tile = { image: 0, source: [], used: 0, texels: 0 };
        this.#tiles.set(key, tile);
        this.#fresh.push({ tile, items: inside, box: drawn, density, flat });
      }
      tile.used = this.#clock;
      placed.push({ ...drawn, tile, density });
    }
    return placed;
  }

  /** Draws what is new side by side, the highest first. */
  #draw(): void {
    // One texel more on every side, so that tiles meet without a seam.
    const rest = this.#fresh.map((fresh) => {
      const across = (side: number) => (fresh.flat ? 1 : Math.round(side * fresh.density) + 2);
      return { ...fresh, x: 0, y: 0, width: across(fresh.box.width), height: across(fresh.box.height) };
    }).sort((a, b) => b.height - a.height);
    this.#fresh = [];
    while (rest.length) {
      const page: typeof rest = [];
      let [x, y, row, wide] = [0, 0, 0, 0];
      while (rest.length) {
        const [next] = rest;
        if (x + next.width > ACROSS) [x, y, row] = [0, y + row, 0];
        if (y + next.height > HIGHEST) break;
        Object.assign(next, { x, y });
        x += next.width;
        row = Math.max(row, next.height);
        wide = Math.max(wide, x);
        page.push(rest.shift()!);
      }
      Object.assign(this.#canvas, { width: wide, height: y + row });
      this.#context.imageSmoothingQuality = 'high';
      const image = (this.#count += 1);
      for (const one of page) this.#paint(one, image);
      this.#pictures.set(image, { tiles: page.length, texels: wide * (y + row) });
      this.#renderer.addImage(image, this.#canvas);
    }
  }

  #paint({ tile, items, box, density, flat, x, y, width, height }: Fresh & Box, image: number): void {
    const context = this.#context;
    const edge = flat ? 0 : 1;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.save();
    context.beginPath();
    context.rect(x, y, width, height);
    context.clip();
    for (const item of items) {
      context.setTransform(density, 0, 0, density, x + edge - box.x * density, y + edge - box.y * density);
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
    context.restore();
    const [wide, tall] = [this.#canvas.width, this.#canvas.height];
    const source = flat ? [x + 0.5, y + 0.5, 0, 0] : [x + 1, y + 1, width - 2, height - 2];
    Object.assign(tile, { image, texels: width * height, source: [source[0] / wide, source[1] / tall, source[2] / wide, source[3] / tall] });
  }
}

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
    const near = grown(space.outOf(entry.box), space.aheadX, space.aheadY);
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
