/** The day of the demo account: its classes, rooms and deadlines stand only then as in the app's pictures, and so do the steps that open a screen. */
const DEMO_DAY = Date.parse('2026-12-15T09:41:00+08:00');
const real = Date.now;
let start = 0;

/** Sets the phone's clock to that morning. It goes on from there. */
export function startDay(): void {
  start = real();
}

startDay();
Date.now = () => DEMO_DAY + real() - start;
