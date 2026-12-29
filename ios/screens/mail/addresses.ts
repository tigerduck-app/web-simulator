/** A mail address as the app's MailAddress reads and writes it. */
export interface Address {
  name?: string;
  address: string;
}

const SHAPE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+$/;

/** Splits at `,` and `;`, or where `separates` says, outside angle brackets and quotes. The last piece is the rest. */
export function splitTopLevel(raw: string, separates = (char: string, _current: string): boolean => char === ',' || char === ';'): string[] {
  const pieces: string[] = [];
  let [current, quoted, angled, escaped] = ['', false, false, false];
  for (const char of raw) {
    if (escaped) escaped = false;
    else if (char === '\\' && quoted) escaped = true;
    else if (char === '"') quoted = !quoted;
    else if (char === '<' && !quoted) angled = true;
    else if (char === '>' && !quoted) angled = false;
    else if (!quoted && !angled && separates(char, current)) {
      pieces.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  return [...pieces, current];
}

/** An address to send to, or null for what is none. */
export function parseAddress(raw: string): Address | null {
  const token = raw.trim();
  const angled = /^(.*)<([^<>]*)>[^<>]*$/s.exec(token);
  const address = (angled ? angled[2] : token).trim();
  // The app sends to ASCII addresses only.
  if (!SHAPE.test(address) || /[^\x21-\x7e]/.test(address)) return null;
  const name = angled?.[1].trim().replace(/^"(.*)"$/s, (_, inner: string) => inner.replace(/\\(.)/g, '$1'));
  return name ? { name, address } : { address };
}

export function formatAddress({ name, address }: Address): string {
  if (!name) return address;
  return /[,;"<>():@\\]/.test(name) ? `"${name.replace(/[\\"]/g, '\\$&')}" <${address}>` : `${name} <${address}>`;
}

/** What a recipient is shown as: by a name, unless that reads as an address itself, since a sender picks the name a reply goes to. */
export function shownName(token: string): string {
  const name = parseAddress(token)?.name?.trim();
  return name && !name.normalize('NFKC').includes('@') ? name : token;
}

/** What a recipient field makes of its text: finished tokens, and the rest still being typed. */
export function takeTokens(typed: string): { finished: string[]; rest: string } {
  const pieces = splitTopLevel(typed, (char, current) => char === ',' || char === ';' || (char === ' ' && current.includes('@')));
  return { finished: pieces.slice(0, -1).map((piece) => piece.trim()).filter(Boolean), rest: pieces.at(-1)!.trimStart() };
}
