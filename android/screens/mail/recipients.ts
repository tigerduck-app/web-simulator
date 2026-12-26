/** One bubble of a recipient field. A tap names it by `id`: two may read the same. */
export interface Token {
  id: number;
  text: string;
}
/** Whom a mail goes to (RecipientField): the bubbles, what is still being typed, and where among them that stands. */
export interface Recipients {
  tokens: readonly Token[];
  typed: string;
  at: number;
  next: number;
}

/**
 * Splits what is typed at each `,` and `;`, but for those in quotes or angle brackets, where they are part of a name (AddressParser). With
 * `spaceEnds`, a space ends one that has its `@`.
 */
export function split(words: string, spaceEnds = false): string[] {
  const parts = [''];
  let [isQuoted, isEscaped, hasAddress, depth] = [false, false, false, 0];
  for (const letter of words) {
    const isOpen = !isQuoted && depth === 0;
    if (!isEscaped && isOpen && (/[,;]/.test(letter) || (spaceEnds && hasAddress && /\s/.test(letter)))) {
      parts.push('');
      hasAddress = false;
      continue;
    }
    parts[parts.length - 1] += letter;
    if (isEscaped) isEscaped = false;
    else if (letter === '\\' && isQuoted) isEscaped = true;
    else if (letter === '"') isQuoted = !isQuoted;
    else if (letter === '<' && !isQuoted) depth += 1;
    else if (letter === '>' && !isQuoted) depth = Math.max(0, depth - 1);
    else if (letter === '@' && !isQuoted) hasAddress = true;
  }
  return parts;
}

/** `finished` become bubbles where the typing stands, and `typed` is what is still being typed. */
export function add(field: Recipients, finished: readonly string[], typed: string): Recipients {
  const made = finished.map((one) => one.trim()).filter(Boolean).map((text, i) => ({ id: field.next + i, text }));
  return { tokens: [...field.tokens.slice(0, field.at), ...made, ...field.tokens.slice(field.at)], typed, at: field.at + made.length, next: field.next + made.length };
}
export const recipientsOf = (all: readonly string[]) => add({ tokens: [], typed: '', at: 0, next: 0 }, all, '');
/** Every one in order, with the one being typed where it stands. */
export const entriesOf = ({ tokens, typed, at }: Recipients) => [...tokens.slice(0, at).map(({ text }) => text), typed.trim(), ...tokens.slice(at).map(({ text }) => text)].filter(Boolean);

/** Takes what the field holds now, and makes bubbles of what is finished in it. */
export function type(field: Recipients, words: string): Recipients {
  const parts = split(words, true);
  return add(field, parts.slice(0, -1), parts.at(-1)!.trimStart());
}
/** The typing is over: what there is of it becomes a bubble, and the next begins at the end. */
export function finish(field: Recipients): Recipients {
  const done = add(field, [field.typed], '');
  return { ...done, at: done.tokens.length };
}
/** Takes a bubble back into the text, in its own place. */
export function edit(field: Recipients, id: number): Recipients {
  const done = add(field, [field.typed], '');
  const at = done.tokens.findIndex((one) => one.id === id);
  return at < 0 ? field : { ...done, tokens: done.tokens.filter((one) => one.id !== id), typed: done.tokens[at].text, at };
}
export function remove(field: Recipients, id: number): Recipients {
  const at = field.tokens.findIndex((one) => one.id === id);
  return at < 0 ? field : { ...field, tokens: field.tokens.filter((one) => one.id !== id), at: at < field.at ? field.at - 1 : field.at };
}
