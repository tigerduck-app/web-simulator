/** How a list row follows the finger that pulls it, in points; measured from the app's recordings. */

/** The row sets off once the finger has gone this far, and does not make up for it. */
const SETS_OFF = 25;
/** While the finger moves the row is this much behind, less once it has come so far. It makes up for that when the finger rests. */
const BEHIND = 5.3;
const CLOSER = 4.3;
const CLOSER_AT = 47;
/** So much of the row must be free for a full swipe. From there on it falls more and more behind the finger. */
const FULL = 0.54;
/** A finger that moves is taken for where it would be after so many seconds. */
const FORESEES = 0.05;
/** What is hard to undo takes a row so far out, whose point that the finger took hold of is so near to the page's other edge. */
const HARD_OUT = 250;
const HARD_EDGE = 69;
/** Or one of which only so much is left. */
const HARD_LEFT = 26;
/** The row then goes by itself, until this is left, and hardly follows the finger any more. */
export const LEAVES = 28.4;
const CREEPS = 0.268;
/** A finger that leaves slower than this throws nothing: the row settles from rest. */
const THROWS = 300;

/** What the buttons of a side have: `room` for all of them, and in a `full` swipe the row's width. `hard`: the first one's action is hard to undo. */
export interface Side { room: number; full: number; hard?: boolean }

/** `own`: within the room of its buttons, `beyond` it, or in a `full` swipe, which the first button takes for itself. */
export type Reach = 'own' | 'beyond' | 'full';

/** How far a closed row comes out for a finger that has gone so far, and rests or is `moving`. */
export function pulledOut(gone: number, moving: boolean): number {
  const far = gone - SETS_OFF;
  const behind = !moving ? 0 : far - BEHIND > CLOSER_AT ? CLOSER : BEHIND;
  return Math.max(0, far - behind);
}

/** Where a row stands that is pulled `out` so far. */
export function resisted(out: number, { room, full, hard }: Side): number {
  if (!room) return 0;
  if (hard) return out;
  const free = full * FULL;
  const over = out - free;
  return over <= 0 ? out : free + 60 * (1 - 1 / ((over * 0.34) / 60 + 1));
}

/** Where it stands that a full swipe of what is hard to undo sent on when the finger had it `sentAt`, and now has it `out` so far. */
export const sentOn = (out: number, { full }: Side, sentAt: number) => full - LEAVES + (out - sentAt) * CREEPS;

/** `speed`: the finger's, away from the edge, in points per second, and 0 for one that rests. `grip`: how far the point of the row that it took hold of is from the page's other edge. */
export function reachOf(out: number, { room, full, hard }: Side, speed: number, grip = Infinity): Reach {
  const then = out + speed * FORESEES;
  if (hard ? then > full - HARD_LEFT || (then > HARD_OUT && grip - speed * FORESEES < HARD_EDGE) : then > full * FULL) return 'full';
  return out + (speed ? CLOSER : 0) > room ? 'beyond' : 'own';
}

/** Whether a row stays open that a finger lets go. */
export const staysOpen = (out: number, { room }: Side, speed: number) => (out > room / 2 || speed > THROWS) && speed > -THROWS;

/** The speed it goes on with. */
export const thrown = (speed: number) => (Math.abs(speed) > THROWS ? speed : 0);
