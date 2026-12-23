/** The app's MailCSSColor: moves a sender's colour in OKLab until it reads on a dark page. */
const MINIMUM = 7;
type RGB = [number, number, number];
type Lab = [number, number, number];

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const encoded = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const onBlack = ([r, g, b]: RGB) => (0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b) + 0.05) / 0.05;

function toLab(rgb: RGB): Lab {
  const [r, g, b] = rgb.map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function toLinear([lightness, a, b]: Lab): RGB {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}

/** Halves the way between a value that fails and one that passes. */
function search(fails: number, passes: number, test: (value: number) => boolean): number {
  for (let step = 0; step < 12; step += 1) {
    const middle = (fails + passes) / 2;
    if (test(middle)) passes = middle;
    else fails = middle;
  }
  return passes;
}

/** `#rrggbb` as the app shows it on black. */
export function readableOnBlack(hex: string): string {
  const rgb = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as RGB;
  if (onBlack(rgb) >= MINIMUM) return hex;
  const [start, a, b] = toLab(rgb);
  const at = (lightness: number): RGB => {
    const inside = (chroma: number) => toLinear([lightness, a * chroma, b * chroma]).every((c) => c >= -1e-9 && c <= 1 + 1e-9);
    const chroma = inside(1) ? 1 : search(1, 0, inside);
    return toLinear([lightness, a * chroma, b * chroma]).map((c) => encoded(Math.min(1, Math.max(0, c)))) as RGB;
  };
  const found = at(search(start, 1, (lightness) => onBlack(at(lightness)) >= MINIMUM));
  return `#${found.map((c) => Math.ceil(c * 255).toString(16).padStart(2, '0')).join('')}`;
}
