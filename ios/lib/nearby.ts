/** SwiftUI gives a touch that meets no control to the nearest button within this distance: measured from the app. */
const AROUND = 19.5;
/** What has the touch itself, and the bars, whose buttons take nothing around them. */
const TAKEN = 'button, a, input, textarea, select, label, [data-url], [role="tab"], [role="slider"], [role="switch"], [role="link"], .page-bar, .tabbar';

type Take = (event: PointerEvent) => void;
const buttons = new Map<HTMLButtonElement, Take>();

/** Lets a button take the touches beside it. Returns how to end that. */
export function takesNearby(button: HTMLButtonElement, take: Take): () => void {
  buttons.set(button, take);
  return () => void buttons.delete(button);
}

/** How far a point is from a box, 0 inside it. */
export const awayFrom = ({ left, top, right, bottom }: Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>, x: number, y: number) =>
  Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));

function onDown(event: PointerEvent) {
  const target = event.target as Element;
  if (event.button !== 0 || !target.closest || target.closest(TAKEN)) return;
  const [page, row] = [target.closest('.page'), target.closest('.list-row')];
  let nearest: Take | undefined;
  let least = AROUND;
  for (const [button, take] of buttons) {
    // A row of a list keeps its touches, and no page or sheet gives any to another.
    if (button.disabled || button.closest('.list-row') !== row || button.closest('.page') !== page || button.closest('[inert], .page-bar')) continue;
    const away = awayFrom(button.getBoundingClientRect(), event.clientX, event.clientY);
    if (away >= least) continue;
    least = away;
    nearest = take;
  }
  nearest?.(event);
}

if (typeof document !== 'undefined') document.addEventListener('pointerdown', onDown);
