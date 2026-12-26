/** SwiftUI gives a touch that meets no control to the nearest button within this distance: measured from the app. */
const AROUND = 20;
/** On a card, and from what a card or a row holds, it reaches less far. */
const AROUND_ON_CARD = 14.4;
const HELD = '.card, :is(.list-row, .card) *';
/** What a list lays out as one keeps its touches. */
const CELL = '.list-row, .list-header, .swipe-row';
/** A row that scrolls sideways gives its buttons the touches between them and none from above or below it. */
const ROW = '.side-scroll';
/** What has the touch itself, and the bars, whose buttons take nothing around them. */
const TAKEN = 'button, a, input, textarea, select, label, [role="textbox"], [data-url], [role="tab"], [role="slider"], [role="switch"], [role="link"], .page-bar, .page-time, .tabbar';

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

/** Whether a row has scrolled a box out of what it shows. */
const isPast = (row: DOMRect, box: DOMRect) => box.right <= row.left || box.left >= row.right;

function onDown(event: PointerEvent) {
  const target = event.target as Element;
  if (event.button !== 0 || !target.closest || target.closest(TAKEN)) return;
  const [page, cell, row] = [target.closest('.page'), target.closest(CELL), target.closest(ROW)];
  let nearest: Take | undefined;
  let least = target.matches(HELD) ? AROUND_ON_CARD : AROUND;
  for (const [button, take] of buttons) {
    // No page or sheet gives a touch to another.
    if (button.disabled || button.closest(CELL) !== cell || button.closest(ROW) !== row || button.closest('.page') !== page || button.closest('[inert], .page-bar')) continue;
    const box = button.getBoundingClientRect();
    if (row && isPast(row.getBoundingClientRect(), box)) continue;
    const away = awayFrom(box, event.clientX, event.clientY);
    if (away >= least) continue;
    least = away;
    nearest = take;
  }
  nearest?.(event);
}

if (typeof document !== 'undefined') document.addEventListener('pointerdown', onDown);
