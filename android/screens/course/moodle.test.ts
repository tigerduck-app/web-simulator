import assert from 'node:assert/strict';
import test from 'node:test';
import { shortSize } from '../../lib/size.ts';
import { announcementsOf, countsOf, dateOf, durationText, fileLine, forumsOf, gradesOf, listDate, memberIn, membersOf, moodleOf, OWN_ID, personName, plainText, saidTime, scoreOf, sectionsOf, threadOf, type Post } from './moodle.ts';

const NOW = Date.UTC(2026, 11, 15, 1, 41);
const none = new Set<number>();
const course = moodleOf('CS3005301')!;

test('announcements have the pinned one first, then the latest, and are read one by one', () => {
  assert.deepEqual(announcementsOf(course, 'en', NOW, none).map(({ id, isUnread }) => [id, isUnread]), [[95001, false], [95004, true], [95003, false], [95002, true]]);
  const read = new Set([95004]);
  assert.deepEqual(announcementsOf(course, 'en', NOW, read).filter(({ isUnread }) => isUnread).map(({ id }) => id), [95002]);
  assert.equal(countsOf('CS3005301', read)!.announcements.hasUnread, true);
  assert.equal(countsOf('CS3005301', new Set([95004, 95002]))!.announcements.hasUnread, false);
  // Another course's stay as they are.
  assert.equal(countsOf('CS3204301', new Set([95004, 95002]))!.announcements.hasUnread, true);
  assert.equal(countsOf('GE1001301', none), undefined);
});

test('a course counts its files, not its folders', () => {
  const { announcements, materials, assignments, grades, members, forums } = countsOf('CS3005301', none)!;
  assert.deepEqual([announcements, materials, assignments, grades, members, forums].map(({ count }) => count), [4, 12, 1, 4, 20, 3]);
});

test('a forum goes by its last answers', () => {
  const [forum] = forumsOf(course, 'en', NOW, none);
  assert.deepEqual(forum.discussions.map(({ id, posts }) => [id, posts.length]), [[96001, 1], [96003, 2], [96002, 6]]);
});

const post = (id: number, parent?: number): Post => ({ id, parent, created: 0, author: `P${id}`, html: '', files: [], isUnread: false, isDeleted: false });
test('a thread sets each answer under what it answers, three levels deep, and loses none', () => {
  const [, , { posts }] = forumsOf(course, 'en', NOW, none)[0].discussions;
  assert.deepEqual(threadOf(posts).map(({ post: { id }, depth, answers }) => [id, depth, answers]), [[960020, 0, undefined], [960021, 1, undefined], [960022, 2, undefined], [960023, 3, undefined], [960024, 3, 'TA Lin'], [960025, 1, undefined]]);
  assert.deepEqual(threadOf([post(1), post(2, 9), post(3, 4), post(4, 3), post(5, 5)]).map(({ post: { id }, depth }) => [id, depth]), [[1, 0], [2, 1], [5, 1], [3, 1], [4, 2]]);
});

test('a search keeps a section by its name whole, a folder by its files, and an item by its words', () => {
  const rows = (query: string) => sectionsOf(course, 'en', query).flatMap((section) => section.rows.map((row) => ('name' in row ? row.name : row.words.slice(0, 10))));
  assert.equal(rows('WEEK 1').length, 7);
  assert.deepEqual(rows('stack'), ['Example code', 'array_stack.cpp']);
  assert.deepEqual(rows('chapter'), ['Read chapt']);
  assert.deepEqual(rows('syllabus.pdf'), ['Syllabus']);
  assert.deepEqual(rows('nothing'), []);
  assert.equal(rows('  ').length, 13);
});

test('grades are numbers without their last zeros, and a most only beside a number', () => {
  const { total, items } = gradesOf(course, 'en');
  assert.deepEqual([total!.grade, total!.max], ['88.5', '100']);
  assert.deepEqual(items.map(({ grade, max }) => [grade, max]), [['92', '100'], ['85', '100'], ['8', '10'], ['A', undefined]]);
  assert.deepEqual([scoreOf('92.00 / 100.00'), scoreOf('100'), scoreOf('Pass / Fail')], [{ value: '92', max: '100' }, { value: '100' }, { value: 'Pass / Fail' }]);
});

test('members go by role, and the student first only if they want it', () => {
  const roles = membersOf(course, 'en', { isPinned: true });
  assert.deepEqual(roles.map(({ role, people }) => [role, people.length]), [['editingteacher', 1], ['teacher', 1], ['auditor_student', 1], ['student', 17]]);
  assert.equal(roles[3].people[0].id, OWN_ID);
  const ids = membersOf(course, 'en')[3].people.map(({ studentId }) => studentId!);
  assert.deepEqual(ids, [...ids].sort());
  assert.notEqual(membersOf(course, 'en')[3].people[0].id, OWN_ID);
  assert.deepEqual(membersOf(course, 'en', { query: 'computer', departmentOf: (key) => (key === 'cs' ? 'Computer Science' : '') }).flatMap(({ people }) => people).every(({ department }) => department === 'cs'), true);
  assert.equal(memberIn(course, undefined, 'en'), undefined);
});

test('names, words, sizes and times read as the app writes them', () => {
  assert.deepEqual([personName('B1 @ Ming'), personName('Ming'), personName('Ming @')], ['Ming', 'Ming', 'Ming @']);
  assert.equal(plainText('<p>a <b>b</b>&amp;</p><ul><li>c</li></ul>'), 'a b& c');
  assert.deepEqual([298, 958, 1687, 25_300, 3_400_000].map(shortSize), ['298 B', '0.96 kB', '1.7 kB', '25 kB', '3.4 MB']);
  assert.deepEqual([listDate(NOW, NOW), listDate(NOW - 86_400_000, NOW), dateOf(Date.UTC(2025, 0, 5), NOW)], ['09:41', '12/14', '2025/01/05']);
  assert.equal(fileLine({ name: 'a.PDF', size: 298 }, NOW, NOW), '12/15 · 298 B · PDF');
  assert.equal(fileLine({ name: 'README', size: 298 }, undefined, NOW), '298 B');
  assert.deepEqual([90_000_000, 51_500_000, 3_600_000, 10].map((ms) => durationText(ms, 'en')), ['1 day, 1 hr', '14 hr, 18 min', '1 hr', '1 min']);
  assert.deepEqual([saidTime(NOW, 'en'), saidTime(NOW, 'zh')], ['Tue, Dec 15, 09:41', '12月15日週二 09:41']);
});
