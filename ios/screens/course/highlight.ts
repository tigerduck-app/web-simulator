/** A run of source text and what it is, by highlight.js's names. */
export type Token = [text: string, kind?: string];

const KEYWORDS = /^(?:and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)$/;
const BUILT_IN = /^(?:open|print|sum)$/;
const TOKEN = /(#.*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(\d+(?:\.\d+)?)\b|([A-Za-z_]\w*)/g;

/**
 * The runs of each line of Python, coloured as highlight.js colours the demo account's files.
 * shortcut: knows only the forms those files use, no text of several lines or decorator; take highlight.js itself for any other source.
 */
export function highlight(source: string): Token[][] {
  return source.split('\n').map((line) => {
    const runs: Token[] = [];
    const [, declared, params] = line.match(/^\s*def (\w+)\((.*)\)/) ?? [];
    const inside = params ? line.indexOf(params, line.indexOf('(')) : -1;
    let last = 0;
    const add = (text: string, kind?: string) => text && runs.push([text, kind ?? (last >= inside && last < inside + (params ?? '').length ? 'params' : undefined)]);
    for (const { 0: text, 1: comment, 2: string, 3: number, index } of line.matchAll(TOKEN)) {
      if (params && last < inside && index >= inside) {
        add(line.slice(last, inside));
        last = inside;
      }
      add(line.slice(last, index));
      last = index;
      add(text, comment ? 'comment' : string ? 'string' : number ? 'number' : KEYWORDS.test(text) ? 'keyword' : text === declared ? 'title' : BUILT_IN.test(text) ? 'built_in' : undefined);
      last += text.length;
    }
    add(line.slice(last));
    return runs;
  });
}
