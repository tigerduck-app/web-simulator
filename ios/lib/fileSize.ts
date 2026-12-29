const UNITS = ['KB', 'MB', 'GB'];

/** The app's `fileSizeText`. */
export function fileSize(bytes: number): string {
  if (bytes > 0 && bytes < 1000) return `${bytes} B`;
  let [size, unit] = [bytes / 1000, 0];
  while (size >= 999.5 && unit < 2) [size, unit] = [size / 1000, unit + 1];
  return `${unit === 0 ? Math.round(size) : Number(size.toFixed(unit === 1 ? 1 : 2))} ${UNITS[unit]}`;
}
