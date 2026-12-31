import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeClassTable, encodeTat, isOwnCode } from './shareCode.ts';

/** The code as the link that the app copies. */
const linkOf = (code: string) => code.replace(/^HTTPS:\/\/[^/]+/, (host) => host.toLowerCase()).replaceAll(' ', '%20');

// The app's own ClassTableShareCodeVectors.txt, which its Android and iOS tests pin.
const taipei = (text: string) => Date.parse(`${text}:00+08:00`);
const share = 'HTTPS://SHARE.TIGERDUCK.APP/CLASSTABLE/';
const term = (semester: string, courseNos: string) => ({ semester, courses: courseNos.split(' ').map((courseNo) => ({ courseNo, name: '' })) });

test('encodes one term as the app does', () => {
  assert.equal(
    encodeClassTable('B00015999', taipei('2026-10-13T14:05'), [term('1151', 'CS2001301 CS2006301 CS2007302 EE2005301 FL1002301 MA2001301 PE1006301 TCG032301')]),
    `${share}1KNTO5SJB234O09283J89PYINHMLGU86XQH3K2WVREW0CHIZS78`
  );
  assert.equal(encodeClassTable('X0000000000000AB', taipei('2027-03-02T23:59'), [term('1152', 'ME3001301')]), `${share}16V0RAQJIRG0R158Q9S0000000000005NB6ZK0K`);
  assert.equal(
    encodeClassTable('D00015997', taipei('2026-10-13T14:05'), [term('1151', '3CS3003302 3CS3003303 3N1004701 3NG115701 3T5287701 3TG015301 CS1001001 CS1A01B01 ZZ0000099')]),
    `${share}1XGGDD7JB234OQP6KRJAJKY0XNM3APH8VOQPLT62AKG4SF7KU24A8E42KE99404OK5DJHPM2O2U`
  );
});

test('encodes several terms as the app does', () => {
  assert.equal(
    encodeClassTable('M00015998', taipei('2026-09-01T08:30'), [
      term('1151', 'CS5140701 CS5164701'), term('114H', 'CS5001701'), term('1142', 'BA130A001 CS5003701 EE5428701'), term('1141', 'AS5140701 CS5001702'),
    ]),
    `${share}1G7XI6UJ8QNWKLS5E0UHI2L0EHI1B2EDHW5C1YZ7PXCXYT3IPC0N2O`
  );
});

test('writes the periods of TAT, whose noon is N', () => {
  assert.equal(
    encodeTat('B1130896', { semester: '1151', courses: [{ courseNo: 'CS3005301', name: '', schedule: { 3: ['6', '7'], 1: ['4', '5', 'A'] } }] }),
    'HTTPS://NTUST-TAT.WEB.APP/S/TAT21151B1130896 CS3005301.14NA.356'
  );
});

test('knows its own code again, however it was pasted', () => {
  const terms = [term('1151', 'CS3005301 AB1234567'), term('1142', 'CS2006301')];
  const link = linkOf(encodeClassTable('B11308964', taipei('2026-12-15T09:41'), [terms[1]]));
  assert.ok(link.startsWith('https://share.tigerduck.app/CLASSTABLE/1'));
  assert.ok(isOwnCode(` ${link} `, 'B11308964', terms));
  assert.ok(isOwnCode(linkOf(encodeClassTable('B11308964', taipei('2026-12-15T09:41'), terms)), 'B11308964', terms));
  assert.ok(isOwnCode(linkOf(encodeTat('B11308964', terms[0])), 'B11308964', terms));
  assert.ok(!isOwnCode(link, 'B11308965', terms));
  assert.ok(!isOwnCode('https://example.com/', 'B11308964', terms));
});
