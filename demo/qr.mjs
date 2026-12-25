// The library's entry code as Core Image draws it in the app.
import qrcode from 'qrcode-generator';

const MASKS = [
  (r, c) => (r + c) % 2, (r) => r % 2, (_, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2,
  (r, c) => ((r * c) % 2) + ((r * c) % 3), (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2,
];

/** The 15 format bits of level M and a mask, the first one highest. */
function format(mask) {
  let rest = mask << 10;
  for (let bit = 14; bit >= 10; bit -= 1) if (rest & (1 << bit)) rest ^= 0b10100110111 << (bit - 10);
  return ((mask << 10) | rest) ^ 0b101010000010010;
}

/** Where the format bits stand, each of them twice. */
const places = (size) => Array.from({ length: 15 }, (_, i) => [
  i < 8 ? [8, i < 6 ? i : i + 1] : [i === 8 ? 7 : 14 - i, 8],
  i < 7 ? [size - 1 - i, 8] : [8, size - 15 + i],
]);

const readMask = (rows) => MASKS.findIndex((_, mask) => places(rows.length).every(([[r, c]], i) => rows[r][c] === ((format(mask) >> (14 - i)) & 1)));

/** A code of versions 2 to 6, level M, with another mask over the same data. */
export function withMask(rows, mask) {
  const size = rows.length;
  const old = readMask(rows);
  const fixed = (r, c) => (r < 9 && (c < 9 || c >= size - 8)) || (r >= size - 8 && c < 9) || r === 6 || c === 6
    || (Math.abs(r - size + 7) < 3 && Math.abs(c - size + 7) < 3);
  const out = rows.map((row, r) => row.map((dark, c) => (fixed(r, c) ? dark : dark ^ (MASKS[old](r, c) === 0) ^ (MASKS[mask](r, c) === 0))));
  places(size).forEach((both, i) => both.forEach(([r, c]) => (out[r][c] = (format(mask) >> (14 - i)) & 1)));
  return out;
}

export function plainCode(content) {
  const qr = qrcode(0, 'M');
  // Core Image gives capitals and digits their denser mode from the length on where that costs no more.
  for (const part of content.split(/([0-9A-Z $%*+\-./:]{10,})/)) if (part) qr.addData(part, /^[0-9A-Z $%*+\-./:]{10,}$/.test(part) ? 'Alphanumeric' : 'Byte');
  qr.make();
  const side = Array.from({ length: qr.getModuleCount() }, (_, i) => i);
  return side.map((r) => side.map((c) => Number(qr.isDark(r, c))));
}

// shortcut: Core Image's choice for the demo's code, read off the app's own shot; read it again when that code changes.
const APP_MASK = 2;
export const qrModules = (content) => withMask(plainCode(content), APP_MASK).map((row) => row.join(''));
