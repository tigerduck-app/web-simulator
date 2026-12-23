/** The app's AccentGradient: one colour, or a gradient of up to five. */
export interface Accent {
  stops: number[];
  style: 'linear' | 'radial' | 'angular' | 'mesh';
  /** Steps of 45 degrees clockwise from left to right. */
  direction: number;
}

const channels = (rgb: number) => [(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255];
const luminance = (rgb: number) => {
  const [r, g, b] = channels(rgb).map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number, b: number) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};
const mix = (rgb: number, toward: number, share: number) => {
  const to = channels(toward);
  return channels(rgb).reduce((sum, c, i) => sum * 256 + Math.round(c + (to[i] - c) * share), 0);
};

const DARK_CARD = 0x181818;
const LIGHT_CARD = 0xfcfcfd;
const MINIMUM = 3;
const reads = (rgb: number, card: number) => contrast(rgb, card) >= MINIMUM;
const firstMix = (rgb: number, toward: number, card: number) => {
  for (let step = 1; step <= 100; step += 1) {
    const mixed = mix(rgb, toward, step / 100);
    if (reads(mixed, card)) return mixed;
  }
  return toward;
};

/** The app's AccentContrast: a pick moved until it reads on the dark cards, or else on the light ones. */
export function readable(rgb: number): number {
  if (!reads(rgb, DARK_CARD)) return firstMix(rgb, 0xffffff, DARK_CARD);
  return readableOnLight(rgb);
}
export const readableOnLight = (rgb: number) => (reads(rgb, LIGHT_CARD) ? rgb : firstMix(rgb, 0, LIGHT_CARD));
export const whiteReads = (rgb: number) => reads(rgb, 0xffffff);

export const hex = (rgb: number) => `#${rgb.toString(16).padStart(6, '0')}`;
/** A colour of the accent as each theme shows it. */
export const accentColor = (rgb: number) => (readableOnLight(rgb) === rgb ? hex(rgb) : `light-dark(${hex(readableOnLight(rgb))}, ${hex(rgb)})`);

/** The accent as a CSS background of something `aspect` times as wide as it is high. SwiftUI blends in Oklab. */
export function accentFill({ stops, style, direction }: Accent, aspect = 1): string {
  if (stops.length === 1) return accentColor(stops[0]);
  const colors = stops.map(accentColor);
  if (style === 'radial') return `radial-gradient(closest-side in oklab, ${colors.join(', ')})`;
  if (style === 'angular') return `conic-gradient(in oklab, ${[...colors, colors[0]].join(', ')})`;
  if (style === 'linear') {
    // SwiftUI runs from corner to corner; CSS's "to bottom right" would turn with the other diagonal.
    const [x, y] = [Math.cos((direction * Math.PI) / 4), Math.sin((direction * Math.PI) / 4)];
    const angle = (Math.atan2(y, x * aspect) * 180) / Math.PI + 90;
    return `linear-gradient(${angle.toFixed(2)}deg in oklab, ${colors.join(', ')})`;
  }
  return mesh(stops);
}

const SPOTS = [
  [[0.5, 0.5]],
  [[0, 0], [1, 1]],
  [[0, 0], [1, 0], [0.5, 1]],
  [[0, 0], [1, 0], [1, 1], [0, 1]],
  [[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0.5]],
];

/** The app's 3 by 3 mesh. shortcut: CSS has no mesh, so each point is a soft spot; an SVG filter would blend them as iOS does. */
function mesh(stops: number[]): string {
  const spots = SPOTS[stops.length - 1];
  const colors = Array.from({ length: 9 }, (_, index) => {
    const [x, y] = [(index % 3) / 2, Math.floor(index / 3) / 2];
    const away = spots.map(([sx, sy]) => (sx - x) ** 2 + (sy - y) ** 2);
    const at = away.indexOf(0);
    if (at >= 0) return stops[at];
    const total = away.reduce((sum, d) => sum + 1 / d, 0);
    return [0, 1, 2].reduce((rgb, c) => rgb * 256 + Math.round(stops.reduce((sum, stop, i) => sum + channels(stop)[c] / away[i], 0) / total), 0);
  });
  const spotsOf = colors.map((rgb, i) => `radial-gradient(circle at ${(i % 3) * 50}% ${Math.floor(i / 3) * 50}%, ${accentColor(rgb)}, transparent 50%)`);
  return `${spotsOf.join(', ')}, ${accentColor(colors[4])}`;
}

/** What fills a tinted control: a mesh cannot, so the app gives those its colours from corner to corner. */
export const tintFill = (accent: Accent, aspect?: number) => accentFill(accent.style === 'mesh' ? { ...accent, style: 'linear', direction: 1 } : accent, aspect);
