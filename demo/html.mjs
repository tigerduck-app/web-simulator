// Prepares the demo's data for the site, which renders its HTML fields as is.
import { parseFragment } from 'parse5';

// Only these tags are kept, written again without their attributes. Any other tag or attribute
// throws, so a change to the demo's HTML is reviewed before the site allows it.
const TAGS = new Set([
  'a', 'b', 'br', 'code', 'pre', 'div', 'em', 'h2', 'h4', 'li', 'ol', 'p', 'span', 'strong', 'ul',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
]);
const VOID_TAGS = new Set(['br']);
// A link becomes a name for its address, which the page's own browser shows, and the site fetches
// nothing from other servers, so these are dropped quietly.
const DROPPED_ATTRIBUTES = new Set(['href', 'style']);

const escapeText = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** What `<a>` carries: the address of a web page, never as a link the browser would follow. */
function linkAttributes(node) {
  const href = node.attrs.find((attribute) => attribute.name === 'href')?.value ?? '';
  return URL.canParse(href) && /^https?:$/.test(new URL(href).protocol) ? ` role="link" tabindex="0" data-url="${escapeText(new URL(href).href)}"` : '';
}

// Mail keeps its sender's looks: these styles, with values that can name nothing to load.
const STYLES = new Set(['border', 'border-collapse', 'color', 'font-family', 'padding', 'text-align']);
const STYLE_VALUE = /^[#\w .,%-]+$/;

function styleAttribute(node, where) {
  const styles = (node.attrs.find((attribute) => attribute.name === 'style')?.value ?? '').split(';').filter((style) => style.trim());
  const kept = styles.map((style) => {
    const [name, value = ''] = style.split(/:(.*)/s).map((part) => part.trim());
    if (!STYLES.has(name) || !STYLE_VALUE.test(value)) throw new Error(`${where}: the style "${style.trim()}" is not allowed`);
    return `${name}: ${value}`;
  });
  return kept.length ? ` style="${kept.join('; ')}"` : '';
}

// A picture that the mail itself carries, which loads nothing.
const OWN_PICTURE = /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/;

function rewrite(nodes, where, found) {
  return nodes
    .map((node) => {
      if (node.nodeName === '#text') return escapeText(node.value);
      if (node.nodeName === '#comment') return '';
      if (node.tagName === 'img') {
        const [src, alt] = ['src', 'alt'].map((name) => node.attrs.find((attribute) => attribute.name === name)?.value ?? '');
        const own = OWN_PICTURE.test(src);
        if (!own) found.images += 1;
        // Without its address, which the app blocks too, an image shows its words.
        return found.looks ? `<img${own ? ` src="${src}"` : ''} alt="${escapeText(alt)}">` : '';
      }
      if (!TAGS.has(node.tagName)) throw new Error(`${where}: <${node.nodeName}> is not allowed`);
      const unknown = node.attrs.find((attribute) => !DROPPED_ATTRIBUTES.has(attribute.name));
      if (unknown) throw new Error(`${where}: <${node.tagName} ${unknown.name}> is not allowed`);
      if (VOID_TAGS.has(node.tagName)) return `<${node.tagName}>`;
      return `<${node.tagName}${node.tagName === 'a' ? linkAttributes(node) : ''}${found.looks ? styleAttribute(node, where) : ''}>${rewrite(node.childNodes, where, found)}</${node.tagName}>`;
    })
    .join('');
}

/** The allowed part of `html`. `found.images` counts its images from elsewhere, none of which is loaded; `found.looks` keeps what mail shows. */
export function cleanHtml(html, where = 'html', found = { images: 0 }) {
  return html.includes('<') ? rewrite(parseFragment(html).childNodes, where, found) : html;
}

// Sign-in secrets and file bodies are not needed to draw the screens.
const DROPPED_KEYS = new Set(['school-password', 'library-password', 'password', 'base64']);

// The fields that hold HTML, by path with each array index written []; every other string is plain text.
const HTML_FIELDS = new Set([
  'mail.messages[].html',
  'moodle.courses[].summary',
  'moodle.courses[].materials[].items[].html',
  'moodle.courses[].materials[].summary',
  'moodle.courses[].announcements[].message',
  'moodle.courses[].forums[].intro',
  'moodle.courses[].forums[].discussions[].posts[].message',
  'moodle.courses[].grades[].feedback',
  'moodle.courses[].members[].description',
  'moodle.courses[].assignments[].intro',
  'moodle.courses[].assignments[].submission.text',
  'moodle.courses[].assignments[].submission.grade.feedback',
  'moodle.courses[].assignments[].submission.comments[].content',
]);

const FIELDS_WITH_LOOKS = new Set(['mail.messages[].html']);

// Plain-text fields allowed to hold text that looks like markup. Any other string that does fails
// the sync, so a new HTML field is listed before it ships.
const PLAIN_FIELDS = new Set();
const MARKUP = /<[A-Za-z/!?]/;

/** The demo without secrets, its HTML fields cleaned; an object whose HTML held images from elsewhere is marked `remoteImages`. */
export function stripDemo(value, where = '') {
  if (Array.isArray(value)) return value.map((inner, index) => stripDemo(inner, `${where}[${index}]`));
  if (typeof value === 'string') {
    const field = where.replace(/\[\d+\]/g, '[]').replace(/\.(zh|en)$/, '');
    if (MARKUP.test(value) && !PLAIN_FIELDS.has(field)) {
      throw new Error(`${where} looks like HTML: list ${field} in HTML_FIELDS or PLAIN_FIELDS`);
    }
    return value;
  }
  if (!value || typeof value !== 'object') return value;
  const found = { images: 0 };
  const copy = Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !DROPPED_KEYS.has(key))
      .map(([key, inner]) => {
        const at = where ? `${where}.${key}` : key;
        const field = at.replace(/\[\d+\]/g, '[]');
        if (!HTML_FIELDS.has(field) || inner === null) return [key, stripDemo(inner, at)];
        found.looks = FIELDS_WITH_LOOKS.has(field);
        // An HTML field is one string or a localized object of them.
        if (typeof inner === 'string') return [key, cleanHtml(inner, at, found)];
        return [key, Object.fromEntries(Object.entries(inner).map(([lang, html]) => [lang, cleanHtml(html, `${at}.${lang}`, found)]))];
      })
  );
  return found.images ? { ...copy, remoteImages: true } : copy;
}
