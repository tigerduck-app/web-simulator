/**
 * Keeps tools that restyle pages (Dark Reader and the like) off the simulator, which draws its own
 * dark theme. Dark Reader reads the `darkreader-lock` meta in index.html and stays away; this undoes
 * what others add: style elements that are not ours, constructed sheets, and marks on the root.
 */
export function guard() {
  const root = document.documentElement;
  const ours = new WeakSet<Node>(document.querySelectorAll('style, link'));
  // Vite adds the simulator's own styles later, each with a mark or from this origin.
  const isOurs = (node: Element) =>
    ours.has(node) || node.hasAttribute('data-vite-dev-id') || (node instanceof HTMLLinkElement && new URL(node.href, location.href).origin === location.origin);
  const own = new Set(['lang', 'translate', 'style', 'data-theme', 'data-instant']);
  const clean = () => {
    for (const node of document.querySelectorAll('style, link[rel~="stylesheet"]')) if (!isOurs(node)) node.remove();
    if (document.adoptedStyleSheets.length) document.adoptedStyleSheets = [];
    for (const { name } of [...root.attributes]) if (!own.has(name)) root.removeAttribute(name);
    for (const name of [...root.style]) if (name !== 'color-scheme') root.style.removeProperty(name);
    document.body.removeAttribute('style');
  };
  clean();
  new MutationObserver(clean).observe(root, { attributes: true, childList: true, subtree: false });
  new MutationObserver(clean).observe(document.head, { childList: true });
  new MutationObserver(clean).observe(document.body, { attributes: true, childList: true });
}
