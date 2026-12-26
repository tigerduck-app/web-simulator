/**
 * What of a mail's HTML the app lets on its page (HtmlSanitizer, CssFilter). It is read in a document that runs and loads nothing, and every
 * element that is let through is made anew, with the attributes named here alone: no script, handler, frame or form of a sender gets in.
 */
const GONE = 'script, style, head, title, iframe, frame, frameset, object, embed, applet, form, input, button, select, option, textarea, meta, link, base, svg, math, audio, video, source, track, canvas, noscript, template';
const TAGS = new Set((
  'a abbr b big blockquote br caption center cite code col colgroup dd del div dl dt em font h1 h2 h3 h4 h5 h6 hr i img ins kbd li ol p pre q s small span strike strong sub sup table tbody td tfoot th thead tr tt u ul'
).split(' '));
const CELL = ['width', 'height', 'bgcolor', 'valign', 'colspan', 'rowspan', 'nowrap'];
const EVERY = ['dir', 'lang', 'title', 'align'];
const ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  img: ['alt', 'width', 'height', 'border'], table: ['width', 'height', 'border', 'cellpadding', 'cellspacing', 'bgcolor'], td: CELL, th: CELL, tr: ['bgcolor', 'valign'],
  col: ['span', 'width'], colgroup: ['span', 'width'], font: ['color', 'face', 'size'], ol: ['start', 'type'], ul: ['type'], li: ['value'],
};
const DATA_IMAGE = /^data:image\/(png|jpeg|gif|webp)[;,]/i;

const STYLES = new Set((
  'color background-color font font-family font-size font-style font-weight text-align text-decoration text-indent text-transform line-height letter-spacing word-spacing white-space direction vertical-align '
  + 'margin padding border border-radius border-collapse border-spacing width min-width max-width height min-height max-height display list-style list-style-type list-style-position table-layout float clear overflow'
).split(' '));
const SHOWN = new Set(['block', 'inline', 'inline-block', 'table', 'table-row', 'table-cell', 'list-item', 'none']);
/** What asks for an address or runs, however it is written. */
const FORBIDDEN = ['url(', 'expression', '@import', 'behavior', '-moz-binding', 'javascript:', '\\', '/*', 'image-set', 'image(', 'cross-fade', 'element('];

/** The declarations of a `style` that may stay. */
export const cleanedStyle = (style: string) => style.split(';').flatMap((declaration) => {
  const [, name = '', value = ''] = declaration.match(/^([^:]+):([^]*)$/) ?? [];
  const [property, words] = [name.trim().toLowerCase(), value.trim()];
  const lower = words.toLowerCase();
  if (!words || !/^[a-z-]+$/.test(property) || !(STYLES.has(property) || /^(margin|padding|border)-./.test(property))) return [];
  if (FORBIDDEN.some((one) => lower.includes(one)) || (property === 'display' && !SHOWN.has(lower.replace(/!important$/, '').trim()))) return [];
  return [`${property}: ${words}`];
}).join('; ');

/** What is left of a mail, with images from elsewhere only if `withImages`. */
export function cleaned(html: string, withImages: boolean): DocumentFragment {
  const dirty = new DOMParser().parseFromString(html, 'text/html');
  dirty.querySelectorAll(GONE).forEach((element) => element.remove());
  const room = document.createDocumentFragment();
  const copy = (from: Node, to: Node) => from.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) return void to.appendChild(document.createTextNode(node.nodeValue!));
    if (!(node.nodeType === Node.ELEMENT_NODE)) return;
    const element = node as Element;
    const tag = element.localName;
    // The app leaves out one that it does not know, and keeps what is in it.
    if (element.namespaceURI !== 'http://www.w3.org/1999/xhtml' || !TAGS.has(tag)) return copy(element, to);
    const made = document.createElement(tag);
    for (const name of [...EVERY, ...ATTRIBUTES[tag] ?? []]) if (element.hasAttribute(name)) made.setAttribute(name, element.getAttribute(name)!);
    const style = cleanedStyle(element.getAttribute('style') ?? '');
    if (style) made.setAttribute('style', style);
    // A link leads nowhere by itself: the page says first where it goes.
    const href = tag === 'a' ? (element.getAttribute('data-url') ?? element.getAttribute('href') ?? '').trim() : '';
    if (/^(https?|mailto):/i.test(href)) for (const [name, value] of [['role', 'link'], ['tabindex', '0'], ['data-url', href]]) made.setAttribute(name, value);
    const src = tag === 'img' ? (element.getAttribute('src') ?? '').trim() : '';
    if (DATA_IMAGE.test(src) || (withImages && /^https?:\/\//i.test(src))) {
      (made as HTMLImageElement).referrerPolicy = 'no-referrer';
      made.setAttribute('src', src);
    }
    copy(element, made);
    to.appendChild(made);
  });
  copy(dirty.body, room);
  return room;
}
