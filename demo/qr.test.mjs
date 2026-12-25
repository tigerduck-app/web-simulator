import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainCode, withMask } from './qr.mjs';

test('puts another mask over a code and takes it off again', () => {
  for (const content of ['B11308964-a code of the library', 'x'.repeat(60)]) {
    const code = plainCode(content);
    const masked = Array.from({ length: 8 }, (_, mask) => withMask(code, mask));
    assert.equal(new Set(masked.map(String)).size, 8);
    // One of the eight is the library's own choice, so the fixed parts and the format are where it puts them.
    assert.equal(masked.filter((one) => String(one) === String(code)).length, 1);
    for (const one of masked) assert.deepEqual(withMask(one, 5), masked[5]);
  }
});
