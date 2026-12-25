/**
 * Draws glass as a browser composes a page. The page arrives as layers in paint order: tiles of drawn content and other glass. For
 * each surface it puts together the part of the page behind it, blurs that into a chain of ever softer levels, and runs the glass
 * shader over it. A surface is drawn again only if something in that part, or the surface itself, is different from last time.
 */
import { at, reachOf, RECIPE_LENGTH, toneMatrix, pillMatrix } from './optics';
import blurSource from './blur.frag?raw';
import frostSource from './frost.frag?raw';
import { createTarget, deleteTarget, Program, TargetPool, type Target } from './gl';
import glassSource from './glass.frag?raw';
import vertexSource from './glass.vert?raw';
import tileSource from './tile.frag?raw';

export interface Box { x: number; y: number; width: number; height: number }

/** One coordinate system of the page, such as a scroller's content: its place in the viewport, its scale and its opacity. */
export interface Placement { readonly x: number; readonly y: number; readonly scaleX: number; readonly scaleY: number; readonly opacity: number }

export interface Clip extends Box { readonly space: Placement; readonly radius: number }

/** An element that filters what is behind it. `color` is three rows of red, green, blue and bias. */
export interface Frost { readonly radius: number; readonly color: readonly number[] }

/** Where a tile is in one of the renderer's pictures: a corner and a size, in shares of the picture. */
export interface Tile { image: number; source: readonly number[] }

/** `density` is that of the glass it is drawn for, or 0 for any. What only filters has no tile. */
export interface Placed extends Box { readonly tile: Tile | null; readonly density: number }

export type Layer =
  | { readonly kind: 'images'; readonly space: Placement; readonly opacity: number; readonly clips: readonly Clip[]; readonly images: readonly Placed[]; readonly frost?: Frost }
  | { readonly kind: 'glass'; readonly surface: number; readonly density: number; readonly space: Placement; readonly opacity: number };

/** One surface as it is to look now: its canvas in the viewport, viewport points to one of its own, and its element in the canvas. */
export interface Frame extends Box {
  readonly scaleX: number;
  readonly scaleY: number;
  readonly shape: Box;
  readonly radius: number;
  readonly recipe: Float32Array;
  /** The pill on what is chosen in the glass, in the same points as `shape`. */
  readonly pill: Box | null;
  /** The colour laid over what the glass shows: red, green, blue and opacity. */
  readonly tint: readonly number[];
  /** The width and height of each corner of a drop, clockwise from the top left, and how full they are; 0 is no drop. */
  readonly corners: readonly number[];
  readonly full: number;
  /** The centre and radius of a round one that flows into it, and how far the two flow together. */
  readonly bud: readonly number[];
  /** Where the tip of a tail is across, and how high above it, or below as less than 0. */
  readonly tail: readonly number[];
  /** How much of the page shows as it is. */
  readonly clear: number;
  readonly dark: boolean;
}

interface Image { readonly texture: WebGLTexture | null; readonly version: number }

interface Surface {
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
  frame: Frame | null;
  /** What it was last drawn from. */
  signature: number[];
  /** Kept while other glass lies over this one, and when it last did. */
  output: Target | null;
  outputUsed: number;
  version: number;
}

interface Piece {
  readonly texture: WebGLTexture | null;
  readonly source: readonly number[];
  readonly rect: Box;
  readonly clip: Box;
  readonly clipRadius: number;
  readonly opacity: number;
  readonly frost?: Frost;
}

/** Large glass blurs what is behind it all over, and sees far. Small glass shows it sharp in its middle. */
export const isLarge = (recipe: Float32Array): boolean => recipe[at.blurAt0] > 0.4;
/** Texels to a point behind this glass: as many as the display has where it is sharp. */
export const densityOf = (recipe: Float32Array, ratio: number): number => (isLarge(recipe) ? 1 : ratio);
/** Drawings after which a picture of glass that nothing lies over any more is let go of. */
const KEPT_FOR = 240;
const HIGHEST = 2048;

const DEFINES = `${Object.entries(at).map(([name, index]) => `#define ${name} ${index}`).join('\n')}\n#define RECIPE_LENGTH ${RECIPE_LENGTH}\n`;

/** Centre and half size. */
const middled = ({ x, y, width, height }: Box) => [x + width / 2, y + height / 2, width / 2, height / 2];
export const cut = (a: Box, b: Box): Box => {
  const [x, y] = [Math.max(a.x, b.x), Math.max(a.y, b.y)];
  return { x, y, width: Math.min(a.x + a.width, b.x + b.width) - x, height: Math.min(a.y + a.height, b.y + b.height) - y };
};
const isEmpty = (box: Box) => box.width <= 0 || box.height <= 0;
const placeIn = ({ x, y, scaleX, scaleY }: Placement, box: Box): Box => ({ x: x + box.x * scaleX, y: y + box.y * scaleY, width: box.width * scaleX, height: box.height * scaleY });

/** The part of the page a surface can show. It starts on a whole texel, so that what is behind moving glass keeps still in it. */
export function areaOf({ x, y, scaleX, scaleY, shape, recipe }: Frame, ratio: number): Box {
  const margin = reachOf(recipe);
  const density = densityOf(recipe, ratio);
  const snap = (value: number) => Math.floor(value * density) / density;
  return { x: snap(x + (shape.x - margin) * scaleX), y: snap(y + (shape.y - margin) * scaleY), width: Math.ceil((shape.width + 2 * margin) * scaleX) + 2, height: Math.ceil((shape.height + 2 * margin) * scaleY) + 2 };
}

export class Renderer {
  readonly #canvas = new OffscreenCanvas(1, 1);
  readonly #gl: WebGL2RenderingContext;
  #tile!: Program;
  #blur!: Program;
  #frost!: Program;
  #glass!: Program;
  #pool!: TargetPool;
  readonly #images = new Map<number, Image>();
  readonly #surfaces = new Map<number, Surface>();
  #layers: readonly Layer[] = [];
  #version = 0;
  #clock = 0;
  #compiled = false;
  #lost = false;

  /** `lost` is called when the graphics processor goes away, `restored` when all pictures have to be set again. */
  constructor(lost: () => void, restored: () => void) {
    this.#canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.#lost = true;
      lost();
    });
    this.#canvas.addEventListener('webglcontextrestored', () => {
      this.#lost = false;
      this.#start();
      restored();
    });
    const gl = this.#canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false });
    if (!gl) throw new Error('there is no WebGL2');
    this.#gl = gl;
    this.#start();
  }

  #start(): void {
    const gl = this.#gl;
    this.#compiled = false;
    this.#images.clear();
    for (const surface of this.#surfaces.values()) Object.assign(surface, { signature: [], output: null });
    this.#tile = new Program(gl, vertexSource, tileSource);
    this.#blur = new Program(gl, vertexSource, blurSource);
    this.#frost = new Program(gl, vertexSource, frostSource);
    this.#glass = new Program(gl, vertexSource, glassSource.replace('precision highp float;', `precision highp float;\n${DEFINES}`));
    this.#pool = new TargetPool(gl);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(gl.createVertexArray());
  }

  get lost(): boolean {
    return this.#lost || this.#gl.isContextLost();
  }

  /** Whether the graphics processor had no memory left. Asking waits for all that was drawn. */
  get failed(): boolean {
    return this.#gl.getError() === this.#gl.OUT_OF_MEMORY;
  }

  /** Gives back all that the graphics processor keeps. */
  end(): void {
    this.#gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  /** Whether the shaders are compiled. */
  get ready(): boolean {
    this.#compiled ||= [this.#tile, this.#blur, this.#frost, this.#glass].every((program) => program.ready);
    return this.#compiled && !this.#lost;
  }

  addSurface(id: number, canvas: HTMLCanvasElement): void {
    this.#surfaces.set(id, { canvas, context: canvas.getContext('2d')!, frame: null, signature: [], output: null, outputUsed: 0, version: 0 });
  }

  removeSurface(id: number): void {
    const output = this.#surfaces.get(id)?.output;
    if (output) deleteTarget(this.#gl, output);
    this.#surfaces.delete(id);
  }

  /** Keeps what a canvas shows. */
  addImage(id: number, source: OffscreenCanvas): void {
    const gl = this.#gl;
    const texture = gl.createTexture();
    this.#images.set(id, { texture, version: ++this.#version });
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [name, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  dropImage(id: number): void {
    this.#gl.deleteTexture(this.#images.get(id)?.texture ?? null);
    this.#images.delete(id);
  }

  /** Draws every surface that changed. */
  draw(ratio: number, layers: readonly Layer[], frames: ReadonlyMap<number, Frame>): void {
    this.#clock += 1;
    this.#layers = layers;
    for (const [id, surface] of this.#surfaces) surface.frame = frames.get(id) ?? null;
    const drawn: { surface: Surface; row: number; width: number; height: number }[] = [];
    let row = 0;
    const present = () => {
      if (!drawn.length) return;
      const bitmap = this.#canvas.transferToImageBitmap();
      for (const { surface: { canvas, context }, row: from, width, height } of drawn) {
        if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
        context.globalCompositeOperation = 'copy';
        context.drawImage(bitmap, 0, from, width, height, 0, 0, width, height);
      }
      bitmap.close();
      drawn.length = 0;
      row = 0;
    };
    for (const [index, layer] of layers.entries()) {
      if (layer.kind !== 'glass') continue;
      const surface = this.#surfaces.get(layer.surface);
      const frame = surface?.frame;
      if (!frame || isEmpty(frame)) continue;
      const area = areaOf(frame, ratio);
      const signature = [ratio, frame.scaleX, frame.scaleY, frame.width, frame.height, frame.shape.x, frame.shape.y, frame.shape.width, frame.shape.height, frame.radius, frame.full, frame.clear, ...frame.corners, ...frame.bud, ...frame.tail, ...frame.tint, ...frame.recipe, ...(frame.pill ? [frame.pill.x, frame.pill.y, frame.pill.width, frame.pill.height] : [])];
      const pieces = this.#pieces(index, area, signature, ratio);
      if (signature.length === surface!.signature.length && signature.every((value, i) => value === surface!.signature[i])) continue;
      surface!.signature = signature;
      const [width, height] = [Math.round(frame.width * ratio), Math.round(frame.height * ratio)];
      // All that one frame draws shares a canvas, stacked, and is handed over once.
      if (row > 0 && row + height > Math.max(this.#canvas.height, HIGHEST)) present();
      if (this.#canvas.width < width || this.#canvas.height < row + height) {
        const tall = row + height;
        present();
        this.#canvas.width = Math.max(this.#canvas.width, width);
        this.#canvas.height = Math.max(Math.min(2 * this.#canvas.height, HIGHEST), tall);
      }
      this.#surface(surface!, frame, pieces, area, ratio, row);
      drawn.push({ surface: surface!, row, width, height });
      row += height;
    }
    present();
    this.#pool.sweep();
    for (const surface of this.#surfaces.values()) {
      if (!surface.output || this.#clock - surface.outputUsed <= KEPT_FOR) continue;
      deleteTarget(this.#gl, surface.output);
      surface.output = null;
    }
  }

  /** What the page shows in `area` under a layer, back to front. */
  #pieces(index: number, area: Box, signature: number[], ratio: number): Piece[] {
    const pieces: Piece[] = [];
    const { density } = this.#layers[index] as Extract<Layer, { kind: 'glass' }>;
    // Only what this surface sees counts, so that glass moving along with the page is not drawn again.
    const sign = (box: Box) => signature.push(near(box.x - area.x), near(box.y - area.y), near(box.width), near(box.height));
    const add = (piece: Piece, version: number) => {
      if (isEmpty(cut(piece.rect, piece.clip))) return;
      pieces.push(piece);
      signature.push(version, ...piece.source, near(piece.opacity), near(piece.clipRadius));
      sign(piece.rect);
      if (piece.clip !== area) sign(piece.clip);
    };
    for (const [below, layer] of this.#layers.slice(0, index).entries()) {
      const opacity = layer.opacity * layer.space.opacity;
      if (opacity <= 0) continue;
      if (layer.kind === 'glass') {
        const under = this.#surfaces.get(layer.surface);
        if (!under?.frame) continue;
        const { x, y, width, height, scaleX, scaleY } = under.frame;
        const rect = { x, y, width: width * scaleX, height: height * scaleY };
        if (isEmpty(cut(rect, area))) continue;
        if (!under.output) this.#keep(under, below, ratio);
        under.outputUsed = this.#clock;
        add({ texture: under.output!.texture, source: [0, 0, 1, 1], rect, clip: area, clipRadius: 0, opacity }, under.version);
        continue;
      }
      let clip = area;
      let clipRadius = 0;
      for (const one of layer.clips) {
        const placed = placeIn(one.space, one);
        const radius = one.radius * one.space.scaleX;
        if (radius > 0 && !holds(placed, clip, radius)) clipRadius = radius;
        clip = cut(clip, placed);
      }
      if (isEmpty(clip)) continue;
      for (const placed of layer.images) {
        if (placed.density && placed.density !== density) continue;
        const frost = layer.frost && { ...layer.frost, radius: layer.frost.radius * layer.space.scaleX };
        const image = placed.tile && this.#images.get(placed.tile.image);
        if (placed.tile && !image) continue;
        if (frost) signature.push(near(frost.radius), ...frost.color);
        add({ texture: image?.texture ?? null, source: placed.tile?.source ?? [], rect: placeIn(layer.space, placed), clip, clipRadius, opacity, frost }, image?.version ?? 0);
      }
    }
    return pieces;
  }

  /** Glass that other glass lies over is drawn into a texture too, from now on. */
  #keep(surface: Surface, index: number, ratio: number): void {
    const frame = surface.frame!;
    surface.output = createTarget(this.#gl, Math.max(1, Math.round(frame.width * ratio)), Math.max(1, Math.round(frame.height * ratio)));
    const area = areaOf(frame, ratio);
    this.#surface(surface, frame, this.#pieces(index, area, [], ratio), area, ratio, -1);
  }

  #surface(surface: Surface, frame: Frame, pieces: readonly Piece[], area: Box, ratio: number, row: number): void {
    const gl = this.#gl;
    const { recipe, shape, pill } = frame;
    const density = densityOf(recipe, ratio);
    const softest = Math.max(recipe[at.blur], recipe[at.fillBlur], recipe[at.bleedOpacity] > 0 ? recipe[at.bleedBlur] / 2 : 0, ...pieces.map(({ frost }) => (frost ? 1.2 * frost.radius : 0)));
    const levels = Math.max(2, Math.ceil(Math.log2(softest * density * 1.6)) + 1);
    // Sizes come in steps, so that glass that grows a little keeps its texture.
    const step = Math.max(64, 2 ** (levels - 1));
    const [width, height] = [area.width, area.height].map((length) => Math.ceil((length * density) / step) * step);
    let backdrop = this.#pool.get(width, height, levels);
    gl.enable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, backdrop.framebuffers[0]);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const piece of pieces) {
      if (piece.frost) {
        backdrop = this.#freeze(backdrop, piece, piece.frost, area, density);
        continue;
      }
      gl.bindTexture(gl.TEXTURE_2D, piece.texture);
      this.#tile.draw({ uTarget: [width, height], uRect: boxIn(piece.rect, area, density), uSource: piece.source, ...clipIn(piece, area, density), uOpacity: piece.opacity });
    }
    gl.disable(gl.BLEND);
    this.#soften(backdrop);
    const pixel = 1 / ratio;
    const uniforms = {
      uBackdrop: 0,
      uShape: middled(shape),
      uPill: pill ? middled(pill) : [0, 0, 0, 0],
      uPillFace: pillMatrix(frame.dark),
      uTint: frame.tint,
      uRadius: frame.radius,
      uCorners: frame.corners,
      uFull: frame.full,
      uBud: frame.bud,
      uTail: frame.tail,
      uClear: frame.clear,
      uRecipe: recipe,
      uPixel: pixel,
      uDensity: density * frame.scaleX,
      uMap: [(frame.scaleX * density) / width, (frame.scaleY * density) / height, ((frame.x - area.x) * density) / width, ((frame.y - area.y) * density) / height],
      uFace: toneMatrix(recipe[at.faceWhite], recipe[at.faceBlack], recipe[at.faceSaturation], recipe[at.faceVeil]),
      uBleed: toneMatrix(recipe[at.bleedWhite], recipe[at.bleedBlack], recipe[at.bleedSaturation], 0),
    };
    const [wide, tall] = [Math.round(frame.width * ratio), Math.round(frame.height * ratio)];
    if (surface.output) {
      if (surface.output.width !== wide || surface.output.height !== tall) {
        deleteTarget(gl, surface.output);
        surface.output = createTarget(gl, wide, tall);
      }
      gl.bindTexture(gl.TEXTURE_2D, backdrop.texture);
      gl.bindFramebuffer(gl.FRAMEBUFFER, surface.output.framebuffers[0]);
      gl.viewport(0, 0, wide, tall);
      this.#glass.draw({ ...uniforms, uTarget: [wide, tall], uRect: [0, 0, wide, tall], uFragment: [pixel, pixel, 0, 0] });
      surface.version = ++this.#version;
    }
    if (row < 0) return;
    // The canvas counts its rows from the bottom.
    const bottom = this.#canvas.height - row - tall;
    const canvas = [this.#canvas.width, this.#canvas.height];
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas[0], canvas[1]);
    gl.bindTexture(gl.TEXTURE_2D, surface.output?.texture ?? backdrop.texture);
    if (surface.output) this.#tile.draw({ uTarget: canvas, uRect: [0, bottom, wide, tall], uSource: [0, 1, 1, -1], uClip: [wide / 2, bottom + tall / 2, wide, tall], uClipRadius: 0, uOpacity: 1 });
    else this.#glass.draw({ ...uniforms, uTarget: canvas, uRect: [0, bottom, wide, tall], uFragment: [pixel, -pixel, 0, (bottom + tall) * pixel] });
  }

  /** Copies a backdrop with the part under a frosted element blurred, and goes on in the copy. */
  #freeze(from: Target, piece: Piece, { radius, color }: Frost, area: Box, density: number): Target {
    const gl = this.#gl;
    const { width, height, levels } = from;
    gl.disable(gl.BLEND);
    this.#soften(from);
    const to = this.#pool.get(width, height, levels, from);
    gl.bindTexture(gl.TEXTURE_2D, from.texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.framebuffers[0]);
    gl.viewport(0, 0, width, height);
    this.#frost.draw({ uTarget: [width, height], uRect: [0, 0, width, height], ...clipIn(piece, area, density), uOpacity: piece.opacity, uBlur: radius * density, uColor: color });
    gl.enable(gl.BLEND);
    return to;
  }

  /** Fills the levels of a backdrop, each the one above blurred. Drawn aside and copied in, for some drivers refuse to draw into a texture they read from. */
  #soften({ texture, width: full, height: tall, levels }: Target): void {
    const gl = this.#gl;
    const aside = this.#pool.get(full >> 1 || 1, tall >> 1 || 1, 1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.bindFramebuffer(gl.FRAMEBUFFER, aside.framebuffers[0]);
    for (let level = 1; level < levels; level += 1) {
      const [width, height] = [full >> level || 1, tall >> level || 1];
      gl.viewport(0, 0, width, height);
      this.#blur.draw({ uTarget: [width, height], uRect: [0, 0, width, height], uTexel: [1 / width, 1 / height], uLevel: level - 1 });
      gl.copyTexSubImage2D(gl.TEXTURE_2D, level, 0, 0, 0, 0, width, height);
    }
  }
}

/** Whether all corners of a rounded clip lie outside what is left to draw. */
const holds = (clip: Box, area: Box, radius: number) =>
  clip.x + radius <= area.x && clip.y + radius <= area.y && clip.x + clip.width - radius >= area.x + area.width && clip.y + clip.height - radius >= area.y + area.height;

/** A box in the texels of a backdrop that shows the page from `area` on. */
const boxIn = (box: Box, area: Box, density: number) => [(box.x - area.x) * density, (box.y - area.y) * density, box.width * density, box.height * density];

const clipIn = ({ clip, clipRadius }: Piece, area: Box, density: number) => {
  const [x, y, width, height] = boxIn(clip, area, density);
  return { uClip: [x + width / 2, y + height / 2, width / 2, height / 2], uClipRadius: clipRadius * density };
};

/** Differences too small to see do not count. */
const near = (value: number) => Math.round(value * 64);
