/** What two texts do not share at their start and end: from where, and up to where in each. */
export function changeOf(before: string, after: string): [from: number, untilBefore: number, untilAfter: number] {
  let from = 0;
  while (from < before.length && from < after.length && before[from] === after[from]) from += 1;
  let same = 0;
  while (same < before.length - from && same < after.length - from && before.at(-1 - same) === after.at(-1 - same)) same += 1;
  return [from, before.length - same, after.length - same];
}
