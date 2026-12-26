/** As Android's `formatShortFileSize` writes it. */
export function shortSize(bytes: number): string {
  let [value, unit] = [bytes, 'B'];
  for (const next of ['kB', 'MB', 'GB']) if (value > 900) [value, unit] = [value / 1000, next];
  return `${value.toFixed(unit === 'B' || value >= 10 ? 0 : value < 1 ? 2 : 1)} ${unit}`;
}
