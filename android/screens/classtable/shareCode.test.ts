import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeClassTable, encodeCompatible, isOwnCode } from './shareCode.ts';

/** The code as the link that the app copies. */
const linkOf = (code: string) => code.replace(/^HTTPS:\/\/[^/]+/, (host) => host.toLowerCase()).replaceAll(' ', '%20');

// The app's own ClassTableShareCodeVectors.txt, which its Android and iOS tests pin.
const taipei = (text: string) => Date.parse(`${text}:00+08:00`);
const share = 'HTTPS://SHARE.TIGERDUCK.APP/CLASSTABLE/';

test('encodes one term as the app does', () => {
  assert.equal(
    encodeClassTable('B00015999', taipei('2026-10-13T14:05'), '1151', 'CS2001301 CS2006301 CS2007302 EE2005301 FL1002301 MA2001301 PE1006301 TCG032301'.split(' ')),
    `${share}1KNTO5SJB234O09283J89PYINHMLGU86XQH3K2WVREW0CHIZS78`
  );
  assert.equal(encodeClassTable('X0000000000000AB', taipei('2027-03-02T23:59'), '1152', ['ME3001301']), `${share}16V0RAQJIRG0R158Q9S0000000000005NB6ZK0K`);
  assert.equal(
    encodeClassTable('D00015997', taipei('2026-10-13T14:05'), '1151', '3CS3003302 3CS3003303 3N1004701 3NG115701 3T5287701 3TG015301 CS1001001 CS1A01B01 ZZ0000099'.split(' ')),
    `${share}1XGGDD7JB234OQP6KRJAJKY0XNM3APH8VOQPLT62AKG4SF7KU24A8E42KE99404OK5DJHPM2O2U`
  );
});

test('writes the periods as the other app does, whose noon is N', () => {
  assert.equal(
    encodeCompatible('B1130896', '1151', [{ courseNo: 'CS3005301', name: '', colorHex: '', schedule: { 3: ['6', '7'], 1: ['4', '5', 'A'] } }]),
    'HTTPS://NTUST-TAT.WEB.APP/S/TAT21151B1130896 CS3005301.14NA.356'
  );
});

test('knows its own code again, however it was pasted', () => {
  const courses = [{ courseNo: 'CS3005301', name: '', colorHex: '', schedule: {} }, { courseNo: 'AB1234567', name: '', colorHex: '', schedule: {} }];
  const link = linkOf(encodeClassTable('B11308964', taipei('2026-12-15T09:41'), '1151', ['CS3005301', 'AB1234567']));
  assert.ok(link.startsWith('https://share.tigerduck.app/CLASSTABLE/1'));
  assert.ok(isOwnCode(` ${link} `, 'B11308964', ['1151']));
  assert.ok(isOwnCode(linkOf(encodeCompatible('B11308964', '1151', courses)), 'B11308964', ['1151']));
  // Whose it is counts, not what the class table has by now, in either app's code.
  assert.ok(isOwnCode(link, 'B11308964', ['1151']));
  assert.ok(isOwnCode(linkOf(encodeCompatible('B11308964', '1142', [])), 'B11308964', ['1151']));
  assert.ok(!isOwnCode(link, 'B11308965', ['1151']));
  assert.ok(!isOwnCode(linkOf(encodeCompatible('B11308964', '1151', courses)), 'B11308965', ['1151']));
  // One letter off, it is nobody's.
  assert.ok(!isOwnCode(`${link.slice(0, -1)}${link.endsWith('0') ? '1' : '0'}`, 'B11308964', ['1151']));
  assert.ok(!isOwnCode('https://example.com/', 'B11308964', ['1151']));
});

test('takes a link that is not written right for nobody\'s', () => {
  for (const link of ['https://example.com/50%off', '%', 'https://share.tigerduck.app/CLASSTABLE/1%E0%A4%A', '']) assert.equal(isOwnCode(link, 'B11308964', ['1151']), false, link);
});
