import assert from 'node:assert/strict';
import { test } from 'node:test';
import table from '../../demo/strings.json' with { type: 'json' };
import type { Prefs } from '../../lib/prefs.ts';
import { search, type State } from './catalog.ts';

const strings = table.en as Record<string, string>;
const t = (key: string) => {
  assert.ok(strings[key], `a text for ${key}`);
  return strings[key];
};
const state: State = { prefs: { mailQuiet: false, sync: { courses: true }, shortRooms: true } as Prefs, isSignedIn: { mail: false, library: true }, hasPeople: true, features: ['feature_home'] };
const found = (query: string, now = state) => search(query, now, 'en', t).map(({ path }) => path.join(' › '));

test('finds a row by its words and what the page it opens holds', () => {
  // The reference shot settings-search has just these: the row that opens a page is not in the app's own list (SettingsRow).
  assert.deepEqual(found('moodle'), [
    'Other settings › Storage › Moodle files', 'Other settings › Storage › Moodle data', 'Other settings › Moodle › Pin myself', 'Other settings › Moodle › Storage', 'Other settings › Moodle › Storage › Moodle files', 'Other settings › Moodle › Storage › Moodle data',
  ]);
  assert.deepEqual(found('  '), []);
  assert.deepEqual(found('ｖｉｂｒａｔｉｏｎ')[0], 'Other settings › Vibration');
});

test('leaves out what is on a page that can not be opened now', () => {
  assert.ok(!found('quiet hours').length);
  assert.ok(found('quiet hours', { ...state, isSignedIn: { mail: true, library: true } }).length > 0);
});

test('tells two items of one name apart by their section', () => {
  const [app, widgets] = search('text size', state, 'en', t).filter(({ item }) => item.section);
  assert.deepEqual([app.item.section, widgets.item.section], ['In the app', 'Widgets']);
});
