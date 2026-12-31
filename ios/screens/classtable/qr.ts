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

/** The standard's score of a code; the mask with the lowest is the one to use. */
function penalty(cells: boolean[][]): number {
  const n = cells.length;
  let score = 0;
  for (const line of [...cells, ...cells.map((_, c) => cells.map((row) => row[c]))]) {
    const text = line.map(Number).join('');
    for (const run of text.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
    score += 40 * (text.match(/(?=10111010000|00001011101)/g) ?? []).length;
  }
  for (let r = 1; r < n; r++) {
    for (let c = 1; c < n; c++) if (cells[r][c] === cells[r][c - 1] && cells[r][c] === cells[r - 1][c] && cells[r][c] === cells[r - 1][c - 1]) score += 3;
  }
  const dark = cells.flat().filter(Boolean).length / (n * n);
  return score + 10 * Math.floor(Math.abs(dark * 100 - 50) / 5);
}

/** The rows and columns of the middles of a code's small marks. */
function alignments(n: number): number[] {
  const count = Math.floor((n - 17) / 28) + 2;
  const step = n === 145 ? 26 : 2 * Math.ceil((n - 13) / (2 * count - 2));
  return n === 21 ? [] : [6, ...Array.from({ length: count - 1 }, (_, i) => n - 7 - i * step).reverse()];
}

/** Where the 15 bits that name the mask stand, twice. */
const formatPlaces = (n: number) => [
  [[0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [7, 8], [8, 8], [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0]],
  Array.from({ length: 15 }, (_, i) => (i < 8 ? [8, n - 1 - i] : [n - 15 + i, 8])),
];

/**
 * The cells of `text`'s QR code as Core Image draws them, which takes the standard's best mask and
 * writes a long number as one; the library scores masks its own way.
 */
export function qrCells(text: string, level: 'M' | 'H'): boolean[][] {
  const made = qrcode(0, level);
  for (const part of text.split(/(\d{14,})/)) if (part) made.addData(part, /^\d+$/.test(part) ? 'Numeric' : 'Alphanumeric');
  made.make();
  const n = made.getModuleCount();
  const cells = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => made.isDark(r, c)));
  const [first] = formatPlaces(n);
  const format = first.reduce((sum, [r, c], i) => sum + (cells[r][c] ? 1 << i : 0), 0) ^ 0x5412;
  const now = MASKS[(format >> 10) & 7];
  const marks = alignments(n);
  /** The small marks, but for the three places that the corners' marks have. */
  const inMark = (r: number, c: number) => marks.some((y) => Math.abs(r - y) <= 2 && marks.some((x) => Math.abs(c - x) <= 2 && !(y === 6 && (x === 6 || x === n - 7)) && !(x === 6 && y === n - 7)));
  const isFixed = (r: number, c: number) =>
    (r < 9 && c < 9) || (r < 9 && c >= n - 8) || (r >= n - 8 && c < 9) || r === 6 || c === 6 || inMark(r, c)
    || (n >= 45 && ((r < 6 && c >= n - 11) || (c < 6 && r >= n - 11)));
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

const FINDER = 7;
/** iOS's continuous corner, by how far along both sides from it its curves go, in radii. */
const BEND = [[1.52866471, 0], [1.08849296, 0, 0.86840694, 0, 0.63149379, 0.07491139], [0.37282383, 0.16905956, 0.16905956, 0.37282383, 0.07491139, 0.63149379], [0, 0.86840694, 0, 1.08849296, 0, 1.52866471]];

/** A square with iOS's continuous corners. */
export function smoothSquare(at: number, top: number, side: number, radius: number): string {
  const corner = (x: number, y: number, along: [number, number], down: [number, number]) => BEND.map((points, i) => {
    const pairs = points.flatMap((far, j) => (j % 2 ? [] : [`${+(x + (along[0] * far + down[0] * points[j + 1]) * radius).toFixed(3)} ${+(y + (along[1] * far + down[1] * points[j + 1]) * radius).toFixed(3)}`]));
    return (i ? 'C' : 'L') + pairs.join(' ');
  }).join('');
  const [right, bottom] = [at + side, top + side];
  return `${corner(right, top, [-1, 0], [0, 1])}${corner(right, bottom, [0, -1], [-1, 0])}${corner(at, bottom, [1, 0], [0, -1])}${corner(at, top, [0, 1], [1, 0])}Z`.replace('L', 'M');
}

/** The app's RoundedQRCode, `side` points wide: what it fills, and the marks' rings, which it strokes as wide as a module. `emptyMiddle` is the share of a side left out for a picture. */
export function roundedCode(cells: readonly (readonly boolean[])[], side: number, emptyMiddle = 0) {
  const count = cells.length;
  const unit = side / count;
  const hole = emptyMiddle ? Math.round(count * emptyMiddle) | 1 : 0;
  const inMiddle = (at: number) => at >= (count - hole) / 2 && at < (count + hole) / 2;
  const isMark = (row: number, column: number) => (row < FINDER && (column < FINDER || column >= count - FINDER)) || (column < FINDER && row >= count - FINDER);
  const dark = (row: number, column: number) => (cells[row]?.[column] ?? false) && !isMark(row, column) && !(inMiddle(row) && inMiddle(column));
  // The sliver over a module's edge closes the hairline between two joined ones.
  const [size, radius] = [unit + 0.15, unit / 2];
  const n = (value: number) => +value.toFixed(3);
  let fill = '';
  for (let row = 0; row < count; row += 1) {
    for (let column = 0; column < count; column += 1) {
      if (!dark(row, column)) continue;
      const [up, down, left, right] = [dark(row - 1, column), dark(row + 1, column), dark(row, column - 1), dark(row, column + 1)];
      const [topLeft, topRight, bottomRight, bottomLeft] = [up || left, up || right, down || right, down || left].map((joined) => (joined ? 0 : radius));
      const arc = (r: number, x: number, y: number) => (r ? `a${n(r)} ${n(r)} 0 0 1 ${n(x * r)} ${n(y * r)}` : '');
      fill += `M${n(column * unit + topLeft)} ${n(row * unit)}h${n(size - topLeft - topRight)}${arc(topRight, 1, 1)}v${n(size - topRight - bottomRight)}${arc(bottomRight, -1, 1)}h${n(bottomRight + bottomLeft - size)}${arc(bottomLeft, -1, -1)}v${n(bottomLeft + topLeft - size)}${arc(topLeft, 1, -1)}z`;
    }
  }
  const marks = [[0, 0], [0, count - FINDER], [count - FINDER, 0]].map(([row, column]) => [column * unit, row * unit]);
  return {
    fill: fill + marks.map(([x, y]) => smoothSquare(x + unit * 2, y + unit * 2, unit * 3, unit * 0.95)).join(''),
    rings: marks.map(([x, y]) => smoothSquare(x + unit / 2, y + unit / 2, unit * 6, unit * 1.9)).join(''),
    unit,
  };
}
