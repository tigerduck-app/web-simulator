/** A run of source text and what it is, by highlight.js's names. */
export type Token = [text: string, kind?: string];

const KEYWORDS = /^(?:class|constexpr|delete|for|if|new|private|public|return|struct|throw|while)$/;
const TYPES = /^(?:bool|const|int|static|void)$/;
const TOKEN = /(\/\/.*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(\d+)\b|([A-Za-z_]\w*)/g;
/** What stands before a function's name where it is declared, on its line. */
const DECLARES = /^(?:\s*(?:\w+[\s*&]+)+)?$/;

/**
 * The runs of each line of C or C++, coloured as highlight.js colours the demo account's files.
 * shortcut: knows only the words and forms those files use; take highlight.js itself for any other source.
 */
export function highlight(source: string, cpp: boolean): Token[][] {
  let params = false;
  return source.replace(/\n$/, '').split('\n').map((line): Token[] => {
    const directive = line.match(/^#(\w+)(.*)$/);
    if (directive) {
      const [, word, rest] = directive;
      const path = word === 'include' ? rest.match(/^(\s*)(.*)$/)! : null;
      return [['#', 'meta'], [word, 'keyword'], ...(path ? [[path[1], 'meta'], [path[2], 'string']] as Token[] : [[rest, 'meta']] as Token[])];
    }
    const runs: Token[] = [];
    const plain = (text: string) => {
      for (const part of text.split(/(\))/)) {
        if (part) runs.push([part, params ? 'params' : undefined]);
        if (part === ')') params = false;
      }
    };
    let last = 0;
    let before = '';
    for (const match of line.matchAll(TOKEN)) {
      const [text, comment, string, number, word] = match;
      plain(line.slice(last, match.index));
      last = match.index + text.length;
      if (comment) {
        const [, start, tag, rest] = comment.match(/^(\/\/\s*)(TODO:)?(.*)$/)!;
        runs.push([start, 'comment'], ...(tag ? [[tag, 'doctag']] as Token[] : []), [rest, 'comment']);
      } else if (string) runs.push([text, 'string']);
      else if (number) runs.push([text, 'number']);
      else if (KEYWORDS.test(word)) runs.push([text, 'keyword']);
      else if (TYPES.test(word)) runs.push([text, 'type']);
      else if (word === 'nullptr') runs.push([text, 'literal']);
      else if (/^(?:class|struct)$/.test(before) && /^\s*\{/.test(line.slice(last))) runs.push([text, 'class']);
      else if (line[last] === '(') {
        const declared = DECLARES.test(line.slice(0, match.index)) && (match.index === 0 || /\w[\s*&]+$/.test(line.slice(0, match.index)));
        runs.push([text, declared ? 'title' : cpp ? 'built_in' : undefined]);
        params = declared;
      } else runs.push([text, params ? 'params' : undefined]);
      before = text;
    }
    plain(line.slice(last));
    return runs;
  });
}
