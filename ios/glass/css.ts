/** Reading computed CSS values. They arrive resolved (lengths in px), so this only splits them. */

import type { Box } from './renderer';

export type { Box };

/** Corner radii clockwise from the top left, each `[horizontal, vertical]`. */
export type Radii = readonly (readonly [number, number])[];

export interface Shadow {
  readonly inset: boolean;
  readonly x: number;
  readonly y: number;
  readonly blur: number;
  readonly spread: number;
  readonly color: string;
}

export const px = (value: string): number => Number.parseFloat(value) || 0;

export const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

export const holds = (outer: Box, box: Box): boolean =>
  outer.x <= box.x && outer.y <= box.y && outer.x + outer.width >= box.x + box.width && outer.y + outer.height >= box.y + box.height;

export const grown = ({ x, y, width, height }: Box, across: number, down = across): Box => ({ x: x - across, y: y - down, width: width + 2 * across, height: height + 2 * down });

export const inset = (box: Box, [top, right, bottom, left]: readonly number[]): Box => ({
  x: box.x + left!,
  y: box.y + top!,
  width: Math.max(0, box.width - left! - right!),
  height: Math.max(0, box.height - top! - bottom!),
});

export const sides = (style: CSSStyleDeclaration, name: "padding" | "border"): number[] =>
  (["Top", "Right", "Bottom", "Left"] as const).map((side) =>
    px(name === "border" ? style[`border${side}Width`] : style[`padding${side}`]),
  );

/** Splits on a separator that isn't inside parentheses or quotes. */
export function split(text: string, separator: "," | " "): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let part = "";
  for (const char of text) {
    if (quote) quote = char === quote ? "" : quote;
    else if (char === '"' || char === "'") quote = char;
    else if (char === "(") depth++;
    else if (char === ")") depth--;
    if (char === separator && depth === 0 && !quote) {
      if (part.trim()) parts.push(part.trim());
      part = "";
    } else part += char;
  }
  if (part.trim()) parts.push(part.trim());
  return parts;
}

const keywords: Record<string, string> = {
  left: "0%",
  top: "0%",
  center: "50%",
  right: "100%",
  bottom: "100%",
};

/** A length, a percentage of `basis`, or a sum of both as `calc()` computes to. */
export function length(value: string, basis: number): number {
  let sum = 0;
  let sign = 1;
  for (const [token, number, unit] of (keywords[value] ?? value).matchAll(
    /(-?[\d.]+(?:e-?\d+)?)(px|%)?|\s[+-]\s/g,
  )) {
    if (number === undefined) sign = token.includes("-") ? -1 : 1;
    else sum += sign * Number(number) * (unit === "%" ? basis / 100 : 1);
  }
  return sum;
}

/** The radii of a border box, shrunk together where neighbours would overlap, as CSS does. */
export function radiiOf(style: CSSStyleDeclaration, { width, height }: Box, zoom: number): Radii {
  const corners = [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ];
  if (corners.every((corner) => corner === "0px")) return [];
  const radii = corners.map((corner) => {
    const [x = "0", y = x] = corner.split(" ");
    const scale = (value: string) => (value.endsWith("%") ? 1 : zoom);
    return [length(x, width) * scale(x), length(y, height) * scale(y)] as const;
  });
  // A squarer corner takes more room than the round one it stands for.
  const shape = Number(/superellipse\(([\d.]+)\)/.exec(style.getPropertyValue("corner-top-left-shape"))?.[1] ?? 1);
  if (shape > 1.3) for (const [index, [x, y]] of radii.entries()) radii[index] = [x / 1.528, y / 1.528] as const;
  const [a, b, c, d] = radii as [Radii[0], Radii[0], Radii[0], Radii[0]];
  const fit = Math.min(
    1,
    width / Math.max(a[0] + b[0], c[0] + d[0], 1e-6),
    height / Math.max(a[1] + d[1], b[1] + c[1], 1e-6),
  );
  return radii.map(([x, y]) => [x * fit, y * fit] as const);
}

/** Radii grown (or shrunk) with their box. */
export const growRadii = (radii: Radii, by: number): Radii =>
  radii.map(([x, y]) => [x > 0 ? Math.max(0, x + by) : 0, y > 0 ? Math.max(0, y + by) : 0]);

/** Box or text shadows, the first one on top. */
export function shadowsOf(value: string, zoom: number): Shadow[] {
  if (value === "none") return [];
  return split(value, ",").map((layer) => {
    const lengths: number[] = [];
    const color: string[] = [];
    let isInset = false;
    for (const token of split(layer, " ")) {
      if (token === "inset") isInset = true;
      else if (/^-?[\d.]/.test(token)) lengths.push(px(token) * zoom);
      else color.push(token);
    }
    const [x = 0, y = 0, blur = 0, spread = 0] = lengths;
    return { inset: isInset, x, y, blur, spread, color: color.join(" ") };
  });
}

/** Red, green, blue and opacity of a computed colour, from 0 to 1. */
export function colorOf(value: string): number[] {
  const [red = 0, green = 0, blue = 0, opacity = 1] = (value.replace(/^color\(\S+/, '').match(/-?[\d.]+(?:e-?\d+)?/g) ?? [0, 0, 0, 0]).map(Number);
  const most = value.startsWith('color(') ? 1 : 255;
  return [red / most, green / most, blue / most, opacity];
}

/** Whether a colour paints nothing. */
export const isClear = (color: string): boolean =>
  color === "transparent" || /^rgba\(.*,\s*0\)$|\/\s*0(?:\.0+)?%?\s*\)$/.test(color);

export const isOpaque = (color: string): boolean =>
  color.startsWith("rgb(") && !color.includes("/");

/** How far a transform scales and turns what it is on. */
export function scaleAndAngle(style: CSSStyleDeclaration): { scale: number; angle: number } {
  let scale = Number(style.zoom) || 1;
  let angle = 0;
  if (style.transform !== "none") {
    const { a, b } = new DOMMatrixReadOnly(style.transform);
    scale *= Math.hypot(a, b);
    angle += Math.atan2(b, a);
  }
  if (style.scale !== "none") scale *= px(style.scale);
  if (style.rotate !== "none") angle += (px(style.rotate) * Math.PI) / 180;
  return { scale, angle };
}

/** What `backdrop-filter` does: a blur, and three rows of a colour matrix (r, g, b, bias). */
export function backdropFilterOf(
  style: CSSStyleDeclaration,
): { radius: number; color: number[] } | null {
  const value = style.backdropFilter || style.getPropertyValue("-webkit-backdrop-filter");
  if (!value || value === "none") return null;
  let radius = 0;
  let color = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  for (const [, name, argument = ""] of value.matchAll(/([a-z-]+)\(([^)]*)\)/g)) {
    const amount = Number.parseFloat(argument) / (argument.endsWith("%") ? 100 : 1);
    if (name === "blur") radius = amount;
    else if (name === "brightness") color = color.map((it) => it * amount);
    else if (name === "contrast")
      color = color.map((it, index) => it * amount + (index % 4 === 3 ? (1 - amount) / 2 : 0));
    else if (name === "saturate" || name === "grayscale") {
      const keep = name === "saturate" ? amount : 1 - amount;
      const luma = (at: number) =>
        0.213 * color[at]! + 0.715 * color[at + 4]! + 0.072 * color[at + 8]!;
      const lumas = [luma(0), luma(1), luma(2), luma(3)];
      color = color.map((it, index) => it * keep + lumas[index % 4]! * (1 - keep));
    }
  }
  return { radius, color };
}
