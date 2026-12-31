const contentOf = (node: HTMLElement) => node.querySelector<HTMLElement>(':scope > .page-content')!;

/** Where iOS ends a page: at a third of a point, and one that is a LazyVStack, of the class `lazy`, at the next whole one. */
function endOf(node: HTMLElement) {
  const { paddingTop, paddingBottom } = getComputedStyle(node);
  const exact = parseFloat(paddingTop) + parseFloat(getComputedStyle(contentOf(node)).height) + parseFloat(paddingBottom) - node.clientHeight;
  return node.closest('.page.lazy') ? Math.ceil(exact - 0.05) : Math.round(exact * 3) / 3;
}

/** The browser ends a page at a whole point: at its end the content moves by what is between them. */
export function endAsInIOS(node: HTMLElement) {
  if (rests.get(node) === node.scrollTop) return;
  rests.delete(node);
  const most = node.scrollHeight - node.clientHeight;
  const by = most > 0 && node.scrollTop >= most - 0.5 ? most - endOf(node) : 0;
  contentOf(node).style.translate = Math.abs(by) > 0.1 && Math.abs(by) < 1.1 ? `0 ${by}px` : '';
}

/** Where a page was put by `restAt`, until it scrolls on. */
const rests = new WeakMap<HTMLElement, number>();

/** Puts a page at an offset, also between two whole points, which a slow scroll shows. */
export function restAt(node: HTMLElement, offset: number) {
  node.scrollTop = offset;
  rests.set(node, node.scrollTop);
  const less = node.scrollTop - offset;
  contentOf(node).style.translate = less && Math.abs(less) < 1 ? `0 ${less}px` : '';
}

/** Lets a page that no longer scrolls stand on a whole point, where its text is sharp. */
export function restSharp(node: HTMLElement) {
  rests.delete(node);
  endAsInIOS(node);
}

/** Puts a page `short` of its end, where iOS leaves one whose content has shrunk under it. */
export const restBefore = (node: HTMLElement, short: number) => restAt(node, endOf(node) - short);
