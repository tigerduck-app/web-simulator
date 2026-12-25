import type { Locale } from './i18n';

const UNITS = ['KB', 'MB', 'GB'];

/** Apple's ByteCountFormatter for files. */
export function fileSize(bytes: number, locale: Locale): string {
  if (bytes < 1000) return `${bytes} byte${locale === 'en' && bytes !== 1 ? 's' : ''}`;
  let [size, unit] = [bytes / 1000, 0];
  while (size >= 999.5 && unit < 2) [size, unit] = [size / 1000, unit + 1];
  return `${unit === 0 ? Math.round(size) : Number(size.toFixed(unit === 1 ? 1 : 2))} ${UNITS[unit]}`;
}
