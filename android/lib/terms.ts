/** The term that the demo account is in and those before it, summers left out. */
const NOW = { year: 115, half: 1 };

/** The term so many before this one, as the app writes it: `115-1`. */
export function termBefore(ago: number): string {
  const all = NOW.year * 2 + NOW.half - 1 - ago;
  return `${Math.floor(all / 2)}-${(all % 2) + 1}`;
}
