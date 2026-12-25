/**
 * A drop of glass under a finger that drags it, in points and seconds, read from seven recordings of the app's tab bar:
 * it goes where the finger was a moment ago, and its shape answers a little later to how it speeds up and slows down.
 */
const LAGS = 0.047;
const SOFTENS = 0.03;
const YIELDS = 0.076;
/** The spring of its shape: how quick, how damped, and by how much a point a second that it goes faster makes it lower. */
const QUICK = 7.4;
const DAMPED = 0.6;
const GIVES = 0.33;
/** As it gets lower by a point, the side that comes last falls behind by this much. */
const FALLS_BEHIND = 0.92;
/** How quickly it takes the width of what is under it. */
const WIDENS = 26;
const STEP = 1 / 240;
/** A finger that stands sends nothing: it set off this long before it is heard of. */
const HEARD = 1 / 60;

/** `down` is when the finger touched, and `widerAt` how much wider the drop is to be once it has gone so far. */
export function chase(down: number, widerAt: (by: number) => number) {
  const trail: [number, number][] = [[down, 0]];
  let at = down;
  let [by, late, speed, higher, rate, wider, widening, way] = [0, 0, 0, 0, 0, 0, 0, 0];

  const fingerAt = (time: number) => {
    const next = trail.findIndex(([when]) => when > time);
    if (next <= 0) return next ? trail[trail.length - 1][1] : 0;
    const [[from, left], [until, right]] = [trail[next - 1], trail[next]];
    return left + ((right - left) * (time - from)) / (until - from);
  };

  return {
    move(time: number, far: number) {
      const [when, was] = trail[trail.length - 1];
      if (time <= when) return;
      if (time - when > 2 * HEARD) trail.push([time - HEARD, was]);
      trail.push([time, far]);
      while (trail.length > 2 && trail[1][0] < at - LAGS - YIELDS) trail.shift();
    },
    /** How far the drop has gone by then, how much wider and higher it is, and how far its sides fall behind. */
    drawn(time: number) {
      for (; at + STEP <= time; at += STEP) {
        by += ((fingerAt(at - LAGS) - by) * STEP) / SOFTENS;
        const moved = ((fingerAt(at - LAGS - YIELDS) - late) * STEP) / SOFTENS;
        late += moved;
        const now = Math.abs(moved) / STEP;
        rate -= GIVES * (now - speed) + QUICK * (2 * DAMPED * rate + QUICK * higher) * STEP;
        speed = now;
        higher += rate * STEP;
        widening += WIDENS * (WIDENS * (widerAt(by) - wider) - 2 * widening) * STEP;
        wider += widening * STEP;
        way += (Math.sign(moved) - way) * Math.min(1, now / 50) * WIDENS * STEP;
      }
      const behind = FALLS_BEHIND * higher;
      return { by, wider, higher, left: (behind * (1 + way)) / 2, right: (-behind * (1 - way)) / 2 };
    },
    /** Nothing changes any more until the finger moves. */
    rests: () => at - trail[trail.length - 1][0] > LAGS + YIELDS && Math.abs(fingerAt(at) - by) < 0.05 && Math.abs(higher) + Math.abs(rate) / QUICK < 0.05 && Math.abs(widerAt(by) - wider) + Math.abs(widening) / WIDENS < 0.05,
  };
}
