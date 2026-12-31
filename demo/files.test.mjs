import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { pdfToSvg, takeBodies, unzip } from './files.mjs';

const pdf = (content) => Buffer.from(`%PDF-1.4\n<< /MediaBox [0 0 300 170] >>\nstream\n${content}\nendstream\n`);

function zip(name, body, method) {
  const data = method ? deflateRawSync(Buffer.from(body)) : Buffer.from(body);
  const local = Buffer.alloc(30);
  local.writeUInt16LE(name.length, 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt16LE(method, 10);
  entry.writeUInt16LE(8 << 11, 12);
  entry.writeUInt16LE(((2026 - 1980) << 9) | (9 << 5) | 14, 14);
  entry.writeUInt32LE(data.length, 20);
  entry.writeUInt32LE(body.length, 24);
  entry.writeUInt16LE(name.length, 28);
  const end = Buffer.from('PK\x05\x06'.padEnd(22, '\0'), 'latin1');
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(30 + name.length + data.length, 16);
  return Buffer.concat([local, Buffer.from(name), data, entry, Buffer.from(name), end]);
}

test('draws a PDF page upside up', () => {
  const page = pdfToSvg(pdf('0.5 0 1 rg\n40 105 160 14 re f\n0 0 0 rg\nBT /F1 11 Tf 208.0 108.0 Td (a < b) Tj ET'));
  assert.match(page, /viewBox="0 0 300 170"/);
  assert.match(page, /<path d="M40 65h160v-14h-160z" fill="rgb\(128,0,255\)"\/>/);
  assert.match(page, /<text x="208\.06" y="62\.045" [^>]*font-size="11"[^>]*>a &lt; b<\/text>/);
  assert.match(pdfToSvg(pdf('BT /F1 9 Tf 18 TL 40 95 Td (a) Tj T* (b) Tj ET')), /x="40\.06" y="75\.045".*x="40\.06" y="93\.045"/);
});

test('draws each text of a line in its own colour and size', () => {
  const page = pdfToSvg(pdf('0 0 0 rg BT /F1 11 Tf 40 95 Td (a $&) Tj 1 0 0 rg (b) Tj /F1 9 Tf (c) Tj ET'));
  assert.match(page, /<text x="40\.06" [^>]*font-size="11"[^>]*>a \$&amp;<tspan fill="rgb\(255,0,0\)">b<\/tspan><tspan fill="rgb\(255,0,0\)" font-size="9">c<\/tspan><\/text>/);
});

test('keeps the font of a PDF', () => {
  const text = pdf('BT /F1 14 Tf 40 95 Td (a) Tj ET');
  assert.match(pdfToSvg(text), /font-family="Helvetica/);
  assert.match(pdfToSvg(Buffer.concat([text, Buffer.from('/BaseFont /Courier')])), /font-family="Courier/);
});

test('refuses a PDF it cannot draw', () => {
  assert.throws(() => pdfToSvg(pdf('/Im1 Do')), /operator Do/);
});

for (const method of [0, 8]) {
  test(`reads a ZIP packed by method ${method}`, () => {
    const [file] = unzip(zip('a.cpp', 'int main() {}', method));
    assert.deepEqual({ ...file, data: String(file.data) }, { name: 'a.cpp', size: 13, modified: '2026-09-14T08:00', data: 'int main() {}' });
  });
}

test('takes bodies out and names them', () => {
  const file = (name, data) => ({ name, base64: Buffer.from(data).toString('base64') });
  const demo = { a: [file('x.cpp', 'x')], b: file('y.zip', zip('z.c', 'z', 8)), c: { name: 'plain' } };
  const bodies = new Map();
  takeBodies(demo, bodies);
  assert.deepEqual(demo, {
    a: [{ name: 'x.cpp', body: 'x.cpp' }],
    b: { name: 'y.zip', entries: [{ name: 'z.c', size: 1, modified: '2026-09-14T08:00', body: 'z.c' }] },
    c: { name: 'plain' },
  });
  assert.deepEqual([...bodies].map(([name, body]) => [name, String(body)]), [['x.cpp', 'x'], ['z.c', 'z']]);
  const more = [file('x.cpp', 'other'), file('x.cpp', 'x')];
  takeBodies(more, bodies);
  assert.deepEqual(more, [{ name: 'x.cpp', body: 'x-2.cpp' }, { name: 'x.cpp', body: 'x.cpp' }]);
  assert.throws(() => takeBodies(file('x.exe', ''), bodies), /cannot be shown/);
});
