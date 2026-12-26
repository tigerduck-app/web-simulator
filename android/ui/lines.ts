import { hasHan, lineSpan, spanOf, type TextStyle } from './Text';

/** The lines that the one text in an element breaks into, each with the space it ends in. */
export function linesOf(element: HTMLElement): string[] {
  const node = element.firstChild as globalThis.Text;
  const range = document.createRange();
  const lines: string[] = [];
  let top = -Infinity;
  for (let i = 0; i < node.length; i += 1) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const at = range.getBoundingClientRect();
    if (at.width && at.top > top + at.height / 2) {
      lines.push('');
      top = at.top;
    }
    lines[lines.length - 1] += node.data[i];
  }
  return lines;
}

/** Has the lines of an English text take the words that Android still fits on them, for its letters stand a little closer than a browser's. */
export function filled(of: TextStyle, lines: readonly string[], width: number): string[] {
  const all = [...lines];
  if (hasHan(lines.join(''))) return all;
  for (let i = 0; i < all.length - 1; i += 1) {
    while (all[i + 1] && all[i].endsWith(' ')) {
      const [word] = /^\S+\s*/.exec(all[i + 1]) ?? [''];
      if (!word || lineSpan(of, all[i] + word) > width) break;
      all[i] += word;
      all[i + 1] = all[i + 1].slice(word.length);
    }
    if (!all[i + 1]) all.splice(i + 1, 1);
  }
  return all;
}

/** How many letters a text would show if it ended in an ellipsis on line `most`, as Android counts them. */
export function lettersIn(of: TextStyle, lines: readonly string[], most: number, width: number): number {
  const before = lines.slice(0, most - 1).join('').length;
  const last = lines.slice(most - 1).join('');
  let shown = 0;
  while (shown < last.length && spanOf(of, last.slice(0, shown + 1)) <= width - spanOf(of, '…')) shown += 1;
  return before + last.slice(0, shown).trimEnd().length;
}
