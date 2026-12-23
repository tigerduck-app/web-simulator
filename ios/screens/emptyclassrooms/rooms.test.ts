import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildingShown, buildingsOf, floorsOf, freeUntil, moveBetween, nearby, placeOf, suggest, type Room, type Slot } from './rooms.ts';

const room = (name: string, week: string): Room => ({ room: name, slots: [...week].map((mark): Slot => (mark === '.' ? 'free' : 'booked')) });

test('reads a room’s building and floor', () => {
  assert.deepEqual(placeOf('TR-310-1'), { room: 'TR-310-1', building: 'TR', level: 3, number: 310 });
  assert.deepEqual(placeOf('EE-B03'), { room: 'EE-B03', building: 'EE', level: 0, number: 3 });
  assert.equal(placeOf('IB-1006')?.level, 10);
  assert.equal(placeOf('T4-B2')?.level, -1);
  assert.equal(placeOf('HHC-A304')?.building, 'HHC-A');
  assert.equal(placeOf('待定'), null);
});

test('suggests the closest room that lasts until the next class', () => {
  const rooms = [room('TR-411', '..b.'), room('TR-513', '....'), room('IB-508', '....'), room('TR-209', 'bb..')];
  const classes = [{ room: 'TR-313', first: 3, last: 3 }];
  const found = suggest(rooms, 1, classes)!;
  assert.deepEqual(found.rooms.map(({ room: { room: name } }) => name), ['TR-513', 'IB-508', 'TR-411']);
  assert.equal(suggest(rooms, 3, classes), null);
  assert.equal(suggest(rooms, 1, []), null);
  assert.equal(freeUntil(rooms[0], 0), 1);
  assert.equal(freeUntil(rooms[0], 2), null);
  assert.deepEqual(moveBetween(placeOf('TR-313'), placeOf('TR-513')), { kind: 'floors', floors: 2 });
  assert.deepEqual(moveBetween(placeOf('TR-313'), placeOf('IB-508')), { kind: 'walk', minutes: 9 });
});

test('lists the buildings and their floors', () => {
  const buildings = buildingsOf([room('TR-513', '.'), room('TR-209', '.'), room('E1-306', 'b'), room('T4-301', '.'), room('IB-508', '.')], 0);
  assert.deepEqual(buildings.map(({ code, free }) => [code, free.length]), [['E1', 0], ['IB', 1], ['T4', 1], ['TR', 2]]);
  assert.deepEqual(floorsOf(buildings[3]).map(({ level }) => level), [2, 5]);
  assert.deepEqual(nearby(buildings, 'E1').map(({ code }) => code), ['T4', 'IB']);
  assert.equal(buildingShown(buildings, null)?.code, 'TR');
  assert.equal(buildingShown(buildings, 'E1', 'IB')?.code, 'E1');
  assert.equal(buildingShown(buildings, null, 'IB')?.code, 'IB');
});
