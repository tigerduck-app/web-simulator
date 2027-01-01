/**
 * Text as the browser laid it out: the lines of a text node, which characters are on each, and
 * drawing them. Whole lines are drawn rather than glyphs, so shaping, kerning, right-to-left
 * runs and emoji come from the same engine that laid the page out.
 */

import { isClear, px, shadowsOf } from "./css";
import type { Box, Shadow } from "./css";
import type { Space } from "./spaces";

export interface Decoration {
  readonly line: string;
  readonly color: string;
  readonly thickness: string;
  readonly offset: number;
}

export interface TextStyle {
  readonly font: string;
  readonly size: number;
  readonly color: string;
  readonly direction: CanvasDirection;
  readonly letterSpacing: string;
  readonly wordSpacing: number;
  readonly kerning: CanvasFontKerning;
  readonly keepsSpace: boolean;
  readonly tabSize: number;
  readonly tabular: boolean;
  readonly shadows: readonly Shadow[];
  readonly decorations: readonly Decoration[];
  readonly key: string;
}

export interface Line extends Box {
  readonly text: string;
}

/** The decorations an element adds to the text in it, its descendants' included. */
export function decorate(
  style: CSSStyleDeclaration,
  inherited: readonly Decoration[],
): readonly Decoration[] {
  const line = style.textDecorationLine;
  if (line === "none" || line === "") return inherited;
  return [
    ...inherited,
    {
      line,
      color: style.textDecorationColor,
      thickness: style.textDecorationThickness,
      offset: px(style.textUnderlineOffset),
    },
  ];
}

export function textStyle(
  style: CSSStyleDeclaration,
  decorations: readonly Decoration[],
): TextStyle {
  const size = px(style.fontSize);
  const text = {
    font: `${style.fontStyle.split(" ")[0]} ${style.fontWeight} ${size}px ${style.fontFamily}`,
    size,
    color: style.webkitTextFillColor || style.color,
    direction: style.direction as CanvasDirection,
    letterSpacing: style.letterSpacing === "normal" ? "0px" : style.letterSpacing,
    wordSpacing: px(style.wordSpacing),
    kerning: style.fontKerning as CanvasFontKerning,
    keepsSpace: /pre|break-spaces/.test(style.whiteSpace) && style.whiteSpace !== "pre-line",
    tabSize: px(style.tabSize) || 8,
    tabular: style.fontVariantNumeric.includes("tabular-nums"),
    shadows: shadowsOf(style.textShadow, 1).filter((shadow) => !isClear(shadow.color)),
    decorations,
  };
  return { ...text, key: JSON.stringify(text) };
}

let ruler: OffscreenCanvasRenderingContext2D | undefined;
const rule = () => (ruler ??= new OffscreenCanvas(1, 1).getContext("2d")!);
const metrics = new Map<string, { ascent: number; descent: number }>();

/** Fonts that have just loaded measure differently. */
export function forgetFonts(): void {
  metrics.clear();
  lines = new WeakMap();
}

function metricsOf({ font }: TextStyle): { ascent: number; descent: number } {
  let known = metrics.get(font);
  if (!known) {
    rule().font = font;
    const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } =
      rule().measureText("x");
    known = { ascent, descent };
    metrics.set(font, known);
  }
  return known;
}

function useStyle(context: OffscreenCanvasRenderingContext2D, style: TextStyle): void {
  context.font = style.font;
  context.direction = style.direction;
  context.letterSpacing = style.letterSpacing;
  context.wordSpacing = `${style.wordSpacing}px`;
  context.fontKerning = style.kerning;
}

export function measure(text: string, style: TextStyle): number {
  useStyle(rule(), style);
  return rule().measureText(text).width;
}

/** The characters as drawn: spaces collapsed, soft hyphens gone. */
export function displayText(raw: string, style: TextStyle): string {
  let text = raw;
  if (style.keepsSpace) text = text.replace(/\r?\n/g, "").replace(/\t/g, " ".repeat(style.tabSize));
  else text = text.replace(/[\t\n\r\f ]+/g, " ").trim();
  return text.replaceAll("\u00ad", "");
}

let range: Range | undefined;
let lines = new WeakMap<Text, { shape: string; texts: string[] }>();

/** The lines of a text node in the pixels of its space, `zoom` of those to one of its own. */
export function linesOf(node: Text, style: TextStyle, space: Space, zoom: number): Line[] {
  range ??= document.createRange();
  range.selectNodeContents(node);
  const boxes: { left: number; right: number; top: number; bottom: number }[] = [];
  for (const rect of range.getClientRects()) {
    if (rect.width <= 0 || rect.height <= 0) continue;
    const last = boxes.at(-1);
    // Right-to-left runs give one line several boxes.
    if (last && min(last.bottom, rect.bottom) - max(last.top, rect.top) > rect.height / 2) {
      last.left = min(last.left, rect.left);
      last.right = max(last.right, rect.right);
      last.top = min(last.top, rect.top);
      last.bottom = max(last.bottom, rect.bottom);
    } else {
      const { left, right, top, bottom } = rect;
      boxes.push({ left, right, top, bottom });
    }
  }
  if (boxes.length === 0) return [];
  const { data } = node;
  const width = (box: { left: number; right: number }) =>
    ((box.right - box.left) / space.scaleX / zoom).toFixed(1);
  const shape = `${data} ${boxes.map(width).join()} ${style.key}`;
  let known = lines.get(node);
  if (known?.shape !== shape) {
    const starts = boxes.length === 1 ? [0] : startsOf(node, boxes);
    known = {
      shape,
      texts: starts.map((start, index) => {
        const raw = data.slice(start, starts[index + 1]);
        const text = displayText(raw, style);
        // A space that follows another element's text is part of the line.
        if (index === 0 && !style.keepsSpace && /^\s/.test(raw) && widthAt(node, 0) > 0)
          return ` ${text}`;
        const next = data[starts[index + 1] ?? -1] ?? "";
        return raw.endsWith("\u00ad") && /\p{L}/u.test(next) ? `${text}-` : text;
      }),
    };
    lines.set(node, known);
  }
  return boxes.map(({ left, right, top, bottom }, index) => ({
    ...space.into({ x: left, y: top, width: right - left, height: bottom - top }),
    text: known.texts[index]!,
  }));
}

function widthAt(node: Text, offset: number): number {
  range!.setStart(node, offset);
  range!.setEnd(node, offset + 1);
  return range!.getBoundingClientRect().width;
}

/** Where each line starts in the node's text, found by bisection. */
function startsOf(node: Text, boxes: readonly { top: number; bottom: number }[]): number[] {
  const { data } = node;
  /** The line of the first character at or after `offset` that has a box. */
  const lineOf = (offset: number): number => {
    for (let index = offset; index < data.length; index++) {
      if (/\s/.test(data[index]!)) continue;
      const wide = data.codePointAt(index)! > 0xffff ? 2 : 1;
      range!.setStart(node, index);
      range!.setEnd(node, min(data.length, index + wide));
      const rect = range!.getBoundingClientRect();
      if (rect.height <= 0) continue;
      const middle = (rect.top + rect.bottom) / 2;
      const line = boxes.findIndex((box) => middle < box.bottom);
      return line < 0 ? boxes.length - 1 : line;
    }
    return boxes.length;
  };
  const starts = [0];
  for (let line = 1; line < boxes.length; line++) {
    let low = starts[line - 1]!;
    let high = data.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (lineOf(middle) >= line) high = middle;
      else low = middle + 1;
    }
    starts.push(low);
  }
  return starts;
}

/** Shortens text the way `text-overflow: ellipsis` does. */
export function ellipsize(text: string, style: TextStyle, width: number): string {
  if (measure(text, style) <= width + 1) return text;
  const points = [...text];
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (measure(`${points.slice(0, middle).join("")}…`, style) <= width) low = middle;
    else high = middle - 1;
  }
  return `${points.slice(0, low).join("")}…`;
}

const { max, min } = Math;

/** Draws one line into its box. */
export function paintLine(
  context: OffscreenCanvasRenderingContext2D,
  line: Line,
  style: TextStyle,
  zoom: number,
): void {
  const { ascent, descent } = metricsOf(style);
  const width = line.width / zoom;
  const height = line.height / zoom;
  context.save();
  context.translate(line.x, line.y);
  context.scale(zoom, zoom);
  // As the browser does, on a whole pixel.
  const { d, f } = context.getTransform();
  const baseline = (Math.round(((height - ascent - descent) / 2 + ascent) * d + f) - f) / d;
  useStyle(context, style);
  if (style.tabular && line.text) {
    // A canvas has no figures of one width: what the text lacks of its own is spread over it.
    const spare = (width - context.measureText(line.text).width) / line.text.length;
    if (Math.abs(spare) < style.size / 5) context.letterSpacing = `${px(style.letterSpacing) + spare}px`;
  }
  context.textBaseline = "alphabetic";
  context.textAlign = "left";
  context.fillStyle = style.color;
  const { a, b } = context.getTransform();
  const scale = Math.hypot(a, b);
  for (const shadow of style.shadows.toReversed()) {
    // The shadow alone: the text is drawn far off to the side.
    context.shadowColor = shadow.color;
    context.shadowBlur = shadow.blur * scale;
    context.shadowOffsetX = (shadow.x + 9999) * scale;
    context.shadowOffsetY = shadow.y * scale;
    context.fillText(line.text, -9999, baseline);
  }
  context.shadowColor = "transparent";
  context.fillText(line.text, 0, baseline);
  for (const { line: kind, color, thickness, offset } of style.decorations) {
    context.fillStyle = color;
    const thick = thickness.endsWith("px") ? px(thickness) : max(1, style.size / 10);
    const draw = (y: number) => context.fillRect(0, y, width, thick);
    if (kind.includes("underline")) draw(baseline + offset + max(1, Math.ceil(thick / 2)));
    if (kind.includes("line-through")) draw(baseline - ascent / 3 - thick / 2);
  }
  context.restore();
}
