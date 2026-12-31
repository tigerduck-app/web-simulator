/** The cells of a CSV file. One in quotes may hold commas, line breaks and doubled quotes. */
export function cellsOf(source: string): string[][] {
  const rows: string[][] = [[]];
  for (const [, quoted, plain, ends] of source.replace(/^\ufeff/, '').trimEnd().matchAll(/(?:"((?:[^"]|"")*)"|([^,\r\n]*))(,|\r?\n|$)/g)) {
    rows.at(-1)!.push(quoted?.replaceAll('""', '"') ?? plain);
    if (!ends) break;
    if (ends !== ',') rows.push([]);
  }
  return rows;
}
