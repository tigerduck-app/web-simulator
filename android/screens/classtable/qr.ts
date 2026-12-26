import qrcode from 'qrcode-generator';

const MASKS: ((row: number, column: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** The score of a code, as the app's library (ZXing) reckons it; the mask with the lowest is the one to use. */
function penalty(cells: boolean[][]): number {
  const n = cells.length;
  let score = 0;
  for (const line of [...cells, ...cells.map((_, c) => cells.map((row) => row[c]))]) {
    const text = line.map(Number).join('');
    for (const run of text.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
    // A finder's likeness counts once, with white on either side of it or on both.
    for (const { index } of text.matchAll(/(?=1011101)/g)) if (text.slice(Math.max(0, index - 4), index) === '0000' || text.slice(index + 7, index + 11) === '0000') score += 40;
  }
  for (let r = 1; r < n; r++) {
    for (let c = 1; c < n; c++) if (cells[r][c] === cells[r][c - 1] && cells[r][c] === cells[r - 1][c] && cells[r][c] === cells[r - 1][c - 1]) score += 3;
  }
  const dark = cells.flat().filter(Boolean).length / (n * n);
  return score + 10 * Math.floor(Math.abs(dark * 2 - 1) * 10);
}

/** Where the 15 bits that name the mask stand, twice. */
const formatPlaces = (n: number) => [
  [[0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [7, 8], [8, 8], [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0]],
  Array.from({ length: 15 }, (_, i) => (i < 8 ? [8, n - 1 - i] : [n - 15 + i, 8])),
];

/**
 * The cells of `text`'s QR code as the app draws them, all of it written one way and with the mask
 * that the app's library picks; the library here scores masks its own way.
 */
export function qrCells(text: string, level: 'M' | 'H'): boolean[][] {
  const made = qrcode(0, level);
  made.addData(text, 'Alphanumeric');
  made.make();
  const n = made.getModuleCount();
  const cells = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => made.isDark(r, c)));
  // Up to version 6, whose one alignment mark is easy to place; larger codes keep the library's mask.
  if (n > 41) return cells;
  const [first] = formatPlaces(n);
  const format = first.reduce((sum, [r, c], i) => sum + (cells[r][c] ? 1 << i : 0), 0) ^ 0x5412;
  const now = MASKS[(format >> 10) & 7];
  const isFixed = (r: number, c: number) =>
    (r < 9 && c < 9) || (r < 9 && c >= n - 8) || (r >= n - 8 && c < 9) || r === 6 || c === 6 || (Math.abs(r - n + 7) <= 2 && Math.abs(c - n + 7) <= 2);
  const choices = MASKS.map((mask, index) => {
    const masked = cells.map((row, r) => row.map((dark, c) => (isFixed(r, c) ? dark : dark !== (now(r, c) !== mask(r, c)))));
    const data = ((format >> 13) << 3) | index;
    let rest = data;
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >> 9) * 0x537);
    const bits = ((data << 10) | rest) ^ 0x5412;
    for (const places of formatPlaces(n)) places.forEach(([r, c], i) => (masked[r][c] = ((bits >> i) & 1) === 1));
    return masked;
  });
  const scores = choices.map(penalty);
  return choices[scores.indexOf(Math.min(...scores))];
}
