/** A color by its hue in degrees, and how full and how bright it is, from 0 to 1. */
export interface Hsv {
  hue: number;
  sat: number;
  value: number;
}
const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const hexOf = (parts: readonly number[]) => `#${parts.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

export function hsvOf(hex: string): Hsv {
  const [red, green, blue] = channels(hex).map((part) => part / 255);
  const [most, least] = [Math.max(red, green, blue), Math.min(red, green, blue)];
  const span = most - least;
  const hue = !span ? 0 : most === red ? ((green - blue) / span + 6) % 6 : most === green ? (blue - red) / span + 2 : (red - green) / span + 4;
  return { hue: hue * 60, sat: most ? span / most : 0, value: most };
}
export function hexOfHsv({ hue, sat, value }: Hsv): string {
  const part = (n: number) => {
    const k = (n + hue / 60) % 6;
    return (value - value * sat * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  };
  return hexOf([part(5), part(3), part(1)]);
}
/** What was typed as a color's code, if it is a whole one. */
export function codeOf(typed: string): string | undefined {
  const code = typed.trim().replace(/^#/, '');
  return /^[0-9a-f]{6}$/i.test(code) ? `#${code.toUpperCase()}` : undefined;
}

const light = (hex: string) => {
  const [red, green, blue] = channels(hex).map((part) => (part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};
export function contrast(one: string, other: string): number {
  const [a, b] = [light(one) + 0.05, light(other) + 0.05];
  return Math.max(a, b) / Math.min(a, b);
}
const mixed = (from: string, to: string, share: number) => hexOf(channels(from).map((part, i) => part + (channels(to)[i] - part) * share));

/** The accents to choose from, as they are on a light ground and on a dark one (AppPreferences.themeColors). */
export const PRESETS: readonly [light: string, dark: string][] = [
  ['#007AFF', '#0A84FF'], ['#AF52DE', '#BF5AF2'], ['#FF2D55', '#FF375F'], ['#FF3B30', '#FF453A'], ['#FF9500', '#FF9F0A'], ['#34C759', '#32D74B'], ['#5AC8FA', '#64D2FF'], ['#5856D6', '#5E5CE6'],
];
/** What the demo phone's wallpaper gives, from its first color to its third (dynamicLightColorScheme). */
export const WALLPAPER = { light: ['#575992', '#79536A'], dark: ['#C0C1FF', '#E9B9D3'] } as const;
const [LIGHT_CARD, DARK_CARD, DARK_TEXT, MIN_CONTRAST] = ['#F2F2F7', '#3A3A3C', '#1C1C1E', 3];

/** An accent as the app draws it: a preset's own on a dark ground, and any other as far from its ground as it needs to be read (AccentPolicy.fixedColor). */
export function drawnAccent(hex: string, isDark: boolean): string {
  const preset = PRESETS.find(([one]) => one === hex);
  if (preset && isDark) return preset[1];
  const [card, end] = isDark ? [DARK_CARD, '#FFFFFF'] : [LIGHT_CARD, '#000000'];
  for (let step = 0; step <= 20; step += 1) {
    const tone = mixed(hex, end, step / 20);
    if (contrast(tone, card) >= MIN_CONTRAST) return tone;
  }
  return end;
}
/** What reads best on an accent of the student's own. On a preset it is always white. */
export function onAccent(hex: string, isDark: boolean): string {
  if (PRESETS.some(([one]) => one === hex)) return '#FFFFFF';
  const drawn = drawnAccent(hex, isDark);
  return contrast('#FFFFFF', drawn) >= contrast(DARK_TEXT, drawn) ? '#FFFFFF' : DARK_TEXT;
}

export type GradientStyle = 'linear' | 'radial' | 'angular' | 'mesh';
export const DIRECTIONS = ['to bottom', 'to right', 'to top right', 'to bottom right', 'to top', 'to left', 'to bottom left', 'to top left'] as const;
export interface Accent {
  stops: readonly string[];
  style: GradientStyle;
  direction: (typeof DIRECTIONS)[number];
}
export const solid = (hex: string): Accent => ({ stops: [hex], style: 'linear', direction: 'to bottom right' });
export const MOST_STOPS = 5;
/** Where a mesh has its colors, by how many there are (AccentGradient.meshColors). */
const SPOTS = [[[50, 50]], [[0, 0], [100, 100]], [[0, 0], [100, 0], [50, 100]], [[0, 0], [100, 0], [100, 100], [0, 100]], [[0, 0], [100, 0], [100, 100], [0, 100], [50, 50]]];

/** An accent as a CSS background, each of its colors as `tone` has it. */
export function brush({ stops, style, direction }: Accent, tone: (hex: string) => string): string {
  const all = stops.map(tone);
  if (all.length === 1) return all[0];
  if (style === 'linear') return `linear-gradient(${direction}, ${all.join()})`;
  if (style === 'radial') return `radial-gradient(circle farthest-side, ${all.join()})`;
  if (style === 'angular') return `conic-gradient(from 90deg, ${[...all, all[0]].join()})`;
  return [...all.map((hex, i) => `radial-gradient(circle at ${SPOTS[all.length - 1][i].join('% ')}%, ${hex}, transparent 90%)`), all[0]].join();
}
