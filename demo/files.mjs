// Turns the bodies of the demo's files into what the simulators can show, one small file each.
import { inflateRawSync } from 'node:zlib';

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// WebKit draws an enlarged picture in whole points, which must not leave a gap beside it.
const svg = (width, height, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>\n`;
/** WebKit and PDFKit put a text on whole pixels, not always on the same one: this much further, it is. */
const pixelOf = (x, y) => [x + 0.06, y + 0.045].map((at) => +at.toFixed(3));
const label = (x, y, size, text, more = '', font = 'Helvetica, Arial, sans-serif') => `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" xml:space="preserve"${more}>${escape(text)}</text>`;

/** A PDF's string: in its brackets with escapes, or as the two-byte codes of a Chinese font. */
const unescaped = (text) => text.replace(/\\(.)/g, '$1');
const decoded = (codes) => codes.replace(/.{4}/g, (code) => String.fromCharCode(parseInt(code, 16)));
/** iOS has no MSung and takes this for it. */
const CHINESE = 'PingFang TC, sans-serif';

/** The one page of a PDF as simple as the demo's: lines, curves, boxes, Helvetica or Courier and Chinese, not compressed. */
export function pdfToSvg(data) {
  const source = data.toString('latin1');
  const [, width, height] = source.match(/\/MediaBox ?\[0 0 (\d+) (\d+)\]/).map(Number);
  const content = source.match(/stream\r?\n([\s\S]*?)\r?\nendstream/)[1];
  const font = source.includes('/BaseFont /Courier') ? 'Courier, monospace' : undefined;
  const color = (values) => `rgb(${values.map((value) => Math.round(value * 255)).join()})`;
  let [stroke, fill, line, path, size, leading, at, out] = ['#000', '#000', 1, '', 0, 0, [0, 0], ''];
  let stack = [];
  /** What stands on the line so far: each text with whether it is Chinese, its colour and its size. */
  let runs = [];
  const write = () => {
    if (!runs.length) return;
    const [first] = runs;
    const more = `${first.fill === 'rgb(0,0,0)' ? '' : ` fill="${first.fill}"`} style="font-kerning:none;text-rendering:geometricPrecision"`;
    const body = runs.map((run) => {
      const own = `${run.chinese ? ` font-family="${CHINESE}"` : ''}${run.fill === first.fill ? '' : ` fill="${run.fill}"`}${run.size === first.size ? '' : ` font-size="${run.size}"`}`;
      return own ? `<tspan${own}>${escape(run.text)}</tspan>` : escape(run.text);
    }).join('');
    out += label(...pixelOf(at[0], height - at[1]), first.size, '', more, font).replace('></text>', () => `>${body}</text>`);
    runs = [];
  };
  const points = () => stack.map((value, index) => +(index % 2 ? height - value : value).toFixed(2)).join(' ');
  const paint = (fills, strokes) => {
    out += `<path d="${path}" fill="${fills ? fill : 'none'}"${strokes ? ` stroke="${stroke}" stroke-width="${line}"` : ''}/>`;
    path = '';
  };
  const operators = {
    RG: () => { stroke = color(stack); },
    rg: () => { fill = color(stack); },
    w: () => { [line] = stack; },
    m: () => { path += `M${points()}`; },
    l: () => { path += `L${points()}`; },
    c: () => { path += `C${points()}`; },
    re: () => { path += `M${stack[0]} ${height - stack[1]}h${stack[2]}v${-stack[3]}h${-stack[2]}z`; },
    S: () => paint(false, true),
    f: () => paint(true, false),
    B: () => paint(true, true),
    BT: () => { at = [0, 0]; },
    ET: () => write(),
    Tf: () => { size = stack[1]; },
    TL: () => { [leading] = stack; },
    Td: () => {
      write();
      at = [at[0] + stack[0], at[1] + stack[1]];
    },
    'T*': () => {
      write();
      at = [at[0], at[1] - leading];
    },
    Tj: () => { runs.push({ text: stack[0][0], chinese: stack[0][1], fill, size }); },
  };
  for (const [token, text, codes] of content.matchAll(/\(((?:\\.|[^()\\]|\([^()]*\))*)\)|<([\da-f]+)>|[^\s()<>]+/g)) {
    if (text !== undefined) stack.push([unescaped(text), false]);
    else if (codes) stack.push([decoded(codes), true]);
    else if (/^[-\d.]+$/.test(token)) stack.push(Number(token));
    else if (token.startsWith('/')) stack.push(token);
    else if (operators[token]) {
      operators[token]();
      stack = [];
    } else throw new Error(`the PDF operator ${token} is not known`);
  }
  return svg(width, height, out);
}

/** iOS draws a slide's lines thinner than the file says, those of boxes most, and sets a box's text a little right of its middle and below it. */
const THIN = { sp: 0.7, cxnSp: 0.9 };

/** The first slide of a presentation as simple as the demo's: boxes with a text, and arrows. */
export function slideToSvg(entries) {
  const read = (name) => entries.find((entry) => entry.name === name).data.toString();
  const points = (value) => Number(value) / 12700;
  const [, width, height] = read('ppt/presentation.xml').match(/<p:sldSz cx="(\d+)" cy="(\d+)"/).map(points);
  const shapes = read('ppt/slides/slide1.xml').matchAll(/<p:(sp|cxnSp)>(.*?)<\/p:\1>/gs);
  const out = [...shapes].map(([, kind, shape]) => {
    const [, x, y, w, h] = shape.match(/<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/).map(points);
    const outline = shape.match(/<a:ln w="(\d+)"[^>]*><a:solidFill><a:srgbClr val="(\w+)"/);
    const pen = outline ? ` stroke="#${outline[2]}" stroke-width="${points(outline[1]) * THIN[kind]}"` : '';
    if (kind === 'cxnSp') {
      const head = shape.includes('tailEnd') ? `<path d="M${x + w} ${y + h}l-6.5 -4v8z" fill="#${outline[2]}"/>` : '';
      return `<path d="M${x} ${y}L${x + w - (head ? 6 : 0)} ${y + h}"${pen}/>${head}`;
    }
    const box = shape.match(/<p:spPr>.*?<\/p:spPr>/s)[0].replace(/<a:ln.*<\/a:ln>/s, '').match(/<a:srgbClr val="(\w+)"/);
    const text = shape.match(/<a:t>([^<]*)/);
    const size = Number(shape.match(/ sz="(\d+)"/)?.[1] ?? 1800) / 100;
    // The line lies around the box, from the box's corner on.
    const line = outline ? points(outline[1]) * THIN.sp : 0;
    return `<rect x="${x + line / 2}" y="${y + line / 2}" width="${w + line}" height="${h + line}" fill="${box ? `#${box[1]}` : 'none'}"${pen}/>`
      + (text ? label(x + w / 2 + 8, y + h / 2 + size * 0.36 + 3.7, size, text[1], ' text-anchor="middle"') : '');
  });
  return svg(width, height, out.join(''));
}

/** The numbers of a sheet's first page as the grid iOS makes of them, in its web page of 980 px. */
export function sheetToSvg(entries) {
  const sheet = entries.find(({ name }) => name === 'xl/worksheets/sheet1.xml').data.toString();
  const rows = [...sheet.matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map(([, row]) => [...row.matchAll(/<v>([^<]*)<\/v>/g)].map(([, value]) => value));
  return gridToSvg(rows);
}

function gridToSvg(rows) {
  const [wide, high] = [64, 17.6];
  const cells = rows.flatMap((row, y) => row.map((value, x) =>
    `<rect x="${x * wide + 0.75}" y="${(y * high + 0.75).toFixed(2)}" width="${wide}" height="${high}" fill="none" stroke="#d0d0de" stroke-width="1.5"/>${label((x + 1) * wide - 2, ((y + 1) * high - 3.6).toFixed(2), 12.6, value, ' text-anchor="end"', 'Verdana, sans-serif')}`));
  return svg(Math.max(...rows.map((row) => row.length)) * wide + 2, Math.ceil(rows.length * high + 2), cells.join(''));
}

/** The files in a ZIP: `[{ name, size, modified, data }]`. */
export function unzip(data) {
  const end = data.lastIndexOf('PK\x05\x06', undefined, 'latin1');
  let at = data.readUInt32LE(end + 16);
  return Array.from({ length: data.readUInt16LE(end + 10) }, () => {
    const [method, time, date] = [10, 12, 14].map((offset) => data.readUInt16LE(at + offset));
    const [packed, size] = [20, 24].map((offset) => data.readUInt32LE(at + offset));
    const [nameLength, extraLength, commentLength] = [28, 30, 32].map((offset) => data.readUInt16LE(at + offset));
    const local = data.readUInt32LE(at + 42);
    const name = data.toString('utf8', at + 46, at + 46 + nameLength);
    const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28);
    const body = data.subarray(start, start + packed);
    if (method !== 0 && method !== 8) throw new Error(`${name} is packed by method ${method}`);
    at += 46 + nameLength + extraLength + commentLength;
    const two = (value) => String(value).padStart(2, '0');
    const modified = `${1980 + (date >> 9)}-${two((date >> 5) & 15)}-${two(date & 31)}T${two(time >> 11)}:${two((time >> 5) & 63)}`;
    return { name, size, modified, data: method ? inflateRawSync(body) : body };
  });
}

/**
 * Takes the bodies out of every file in the demo: `bodies` gets a small file for each that a
 * simulator can load, and the entry its name as `body`, or its `entries` when it is an archive.
 */
export function takeBodies(value, bodies) {
  if (!value || typeof value !== 'object') return;
  if (typeof value.base64 === 'string') {
    const name = typeof value.name === 'string' ? value.name : value.name.en;
    Object.assign(value, shown(name, Buffer.from(value.base64, 'base64'), bodies));
    delete value.base64;
  }
  for (const inner of Object.values(value)) takeBodies(inner, bodies);
}

function shown(name, data, bodies) {
  const keep = (as, body) => {
    if (!/^[\w.-]+$/.test(as) || as.startsWith('.')) throw new Error(`${as} is no name for a file`);
    // Another file of the same name gets a number.
    for (let count = 1; ; count += 1) {
      const free = count === 1 ? as : as.replace(/(?=\.\w+$)/, `-${count}`);
      const known = bodies.get(free);
      if (known && !Buffer.from(known).equals(Buffer.from(body))) continue;
      bodies.set(free, body);
      return { body: free };
    }
  };
  const kind = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  const stem = name.slice(0, name.lastIndexOf('.'));
  if (kind === 'pdf') return keep(`${stem}.svg`, pdfToSvg(data));
  if (kind === 'pptx') return keep(`${stem}.svg`, slideToSvg(unzip(data)));
  if (kind === 'xlsx') return keep(`${stem}.svg`, sheetToSvg(unzip(data)));
  if (kind === 'zip') return { entries: unzip(data).map(({ data: inner, ...entry }) => ({ ...entry, ...shown(entry.name, inner, bodies) })) };
  if (['png', 'csv', 'cpp', 'c', 'h', 'py', 'txt'].includes(kind)) return keep(name, data);
  throw new Error(`the body of ${name} cannot be shown: teach demo/files.mjs its kind`);
}
