import type { Placed, Placement } from './state.ts';

/** The rows of the list of class tables: a heading for each place, the student after the first, and those who stand there (ClassTableListRows). */
export type Line = { kind: 'head'; placement: Placement } | { kind: 'own' } | { kind: 'person'; id: Placed['id'] };
export const PLACEMENTS: readonly Placement[] = ['rotation', 'menu', 'other'];

export const keyOf = (line: Line) => (line.kind === 'person' ? line.id : line.kind === 'head' ? line.placement : 'own');

export const linesOf = (placed: readonly Placed[]): Line[] =>
  PLACEMENTS.flatMap((placement): Line[] => [{ kind: 'head', placement }, ...(placement === 'rotation' ? [{ kind: 'own' } as const] : []), ...placed.filter((one) => one.placement === placement).map(({ id }) => ({ kind: 'person' as const, id }))]);

/** The rows with the one at `at` a step further, or nothing where it can not go: nobody stands before the student. */
export function stepped(lines: readonly Line[], at: number, step: 1 | -1): Line[] | undefined {
  const past = lines[at + step];
  if (!past || past.kind === 'own' || at + step === 0) return undefined;
  return lines.toSpliced(at, 1).toSpliced(at + step, 0, lines[at]);
}

/** Who stands where after the rows were moved. */
export function placedBy(lines: readonly Line[]): Placed[] {
  let placement: Placement = 'rotation';
  return lines.flatMap((line) => {
    if (line.kind === 'head') placement = line.placement;
    return line.kind === 'person' ? [{ id: line.id, placement }] : [];
  });
}
