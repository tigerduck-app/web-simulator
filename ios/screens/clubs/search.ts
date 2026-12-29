import type { DemoClub, DemoText } from '../../lib/demo';

const ORDER = ['學藝性', '藝術性', '體育性', '聯誼性', '服務性', '自治性'];
/** A club of another attribute, or of none, comes after these. */
const groupOf = ({ attribute }: DemoClub) => (ORDER.indexOf(attribute ?? '') + ORDER.length + 1) % (ORDER.length + 1);

/** The app's `ClubDirectory.listed`: by attribute, then by name. */
export function listed(clubs: readonly DemoClub[], nameOf: (club: DemoClub) => string, language: string): DemoClub[] {
  const { compare } = new Intl.Collator(language, { numeric: true });
  return [...clubs].sort((a, b) => groupOf(a) - groupOf(b) || compare(nameOf(a), nameOf(b)) || a.id - b.id);
}

const folded = (words: string) => words.normalize('NFKC').toLowerCase();
const inBoth = (name: DemoText) => (typeof name === 'string' ? [name] : [name.zh ?? '', name.en ?? '']).map(folded);

/** Whether the characters of `word` stand in `name` in their order, as those of "gdgoc" do in "Google Developer Groups on Campus". */
function abbreviates(name: string, word: string): boolean {
  let from = 0;
  return [...word].every((letter) => (from = name.indexOf(letter, from) + 1) > 0);
}

/** The app's `ClubDirectory.matching`: clubs whose names or keywords hold every word, then those with a keyword a word abbreviates. */
export function matching(query: string, clubs: readonly DemoClub[], keywords: Readonly<Record<number, string[]>>): DemoClub[] {
  const words = folded(query).split(/\s+/).filter(Boolean);
  const [exact, short]: [DemoClub[], DemoClub[]] = [[], []];
  for (const club of clubs) {
    const also = (keywords[club.id] ?? []).map(folded);
    const names = [...inBoth(club.name), ...also];
    const holds = (word: string) => names.some((name) => name.includes(word));
    if (words.every(holds)) exact.push(club);
    else if (words.every((word) => holds(word) || also.some((name) => abbreviates(name, word)))) short.push(club);
  }
  return [...exact, ...short];
}
