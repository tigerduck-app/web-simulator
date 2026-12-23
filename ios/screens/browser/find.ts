export type Mode = 'plain' | 'regex';
export interface Match {
  /** Which of the texts, and from where to where in it. */
  text: number;
  start: number;
  end: number;
}

/** The app's BrowserFind.ranges: every match ignoring case, plain text taking any white space where the query has some. */
export function matchesIn(texts: string[], query: string, mode: Mode): Match[] {
  if (mode === 'plain' ? !query.trim() : !query) return [];
  const pattern = mode === 'regex' ? query : query.split(/\s+/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  let expression: RegExp;
  try {
    expression = new RegExp(pattern, 'giu');
  } catch {
    return [];
  }
  // shortcut: a slow expression is not stopped, fine for the demo page's two short lines.
  return texts.flatMap((text, index) =>
    [...text.matchAll(expression)].filter((match) => match[0]).map((match) => ({ text: index, start: match.index, end: match.index + match[0].length })));
}
