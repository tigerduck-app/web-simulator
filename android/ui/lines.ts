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

/** What stays together where a line breaks: a Chinese letter with the marks that belong to it, or a word with the marks and the space after it. */
const UNIT = /^[「『（【〈《〔]*(?:[\u3400-\u9fff]|[^\s\u3000-\u9fff\uff00-\uffef]+)[」』）】〉》〕，。、：；！？]*\s*/;

/** Has the lines of a text take the words that Android still fits on them, for its letters stand a little closer than a browser's. */
export function filled(of: TextStyle, lines: readonly string[], width: number): string[] {
  const all = [...lines];
  for (let i = 0; i < all.length - 1; i += 1) {
    // A line break of the text's own stays, and a word goes over only whole.
    while (all[i + 1] && !all[i].endsWith('\n') && (hasHan(all[i].at(-1)!) || hasHan(all[i + 1][0]) || all[i].endsWith(' '))) {
      const [word] = (hasHan(all[i + 1]) ? UNIT : /^\S+\s*/).exec(all[i + 1]) ?? [''];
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
