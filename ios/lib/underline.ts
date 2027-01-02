import { isWide } from './marks.ts';

/**
 * Where iOS draws the line under a line of text: it begins `under` of its pixels below the letters' foot and is `rows` high.
 * The app draws an assessment's three times, each a little lower; `spread` is how much lower the last one comes out.
 */
export function underline(text: string, size: number, weight: 500 | 600, spread: number): { under: number; rows: number } {
  // In points: where the middle of the font's own line is, and how thick that is.
  let [middle, thick] = weight === 500 ? [0.146 * size, 0.0711 * size] : [0.1421 * size, 0.0802 * size];
  // PingFang's grows in steps, and iOS takes SF's as soon as one letter is of that.
  if ([...text].every(isWide)) {
    thick = 0.23615 * (Math.floor(size / (size < 20 ? 4.147 : 7.142)) + 1);
    middle = 2 * thick;
  }
  return { under: Math.round((middle - thick / 2) * 3), rows: Math.ceil(thick * 3) + spread };
}
