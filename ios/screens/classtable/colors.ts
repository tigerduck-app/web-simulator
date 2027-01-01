/** The color of each course, by its number: `#RRGGBB`. */
export type Colors = Readonly<Record<string, string>>;

/** Flipping these bits of a color's blue does not show. */
const UNSEEN = 0b111;
const numberOf = (color: string) => parseInt(color.slice(1), 16);
/** The app's ColorState.looksLike. */
export const looksLike = (a: string, b: string) => (numberOf(a) | UNSEEN) === (numberOf(b) | UNSEEN);

/** The app's ColorState.pickUnusedHex: a course's place in the palette or the next free one, and none that looks like those `beside` it.
    shortcut: where eight courses have each color left the app makes one up, which no term here comes to. */
export function unusedColor(courseNo: string, used: ReadonlySet<string>, beside: string[], palette: readonly string[]): string {
  let hash = 0;
  for (const char of courseNo) hash = (hash * 31 + char.codePointAt(0)!) & 0x7fffffff;
  const start = hash % palette.length;
  const order = [...palette.slice(start), ...palette.slice(0, start)];
  const other = order.filter((color) => !beside.some((shown) => looksLike(shown, color)));
  const flipped = other.flatMap((color) => Array.from({ length: UNSEEN }, (_, bits) => `#${(numberOf(color) ^ (bits + 1)).toString(16).padStart(6, '0').toUpperCase()}`));
  return [...other, ...flipped].find((color) => !used.has(color)) ?? order[0];
}

/** Gives a course a color, unless it has one that looks the same. Another course with such a one takes a free one, unless it is of those `shared`: Moodle gives two courses one color when their ids end alike. */
export function assignColor(colors: Colors, courseNo: string, color: string, palette: readonly string[], shared: readonly string[]): Colors {
  if (colors[courseNo] && looksLike(colors[courseNo], color)) return colors;
  const next = { ...colors, [courseNo]: color };
  const displaced = Object.keys(colors).filter((other) => other !== courseNo && looksLike(colors[other], color) && !shared.includes(colors[other])).sort();
  for (const other of displaced) delete next[other];
  for (const other of displaced) next[other] = unusedColor(other, new Set(Object.values(next)), [color], palette);
  return next;
}

/** The colors with one more for each of a term's courses that has none: its `own`, or a free one of the palette. */
export function withColors(colors: Colors, courseNos: string[], own: (courseNo: string) => string | undefined, palette: readonly string[]): Colors {
  const next = { ...colors };
  for (const courseNo of [...courseNos].sort()) next[courseNo] ??= own(courseNo) ?? unusedColor(courseNo, new Set(Object.values(next)), courseNos.flatMap((other) => next[other] ?? []), palette);
  return next;
}

/** The app's ColorState.reassignAll: the courses of a term get new colors, and every other course keeps its own.
    shortcut: the app shuffles the palette first, which shows once a course of the current term is not on Moodle. */
export const freshColors = (colors: Colors, courseNos: string[], own: (courseNo: string) => string | undefined, palette: readonly string[]) =>
  withColors(Object.fromEntries(Object.entries(colors).filter(([courseNo]) => !courseNos.includes(courseNo))), courseNos, own, palette);
