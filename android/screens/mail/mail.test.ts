import assert from 'node:assert/strict';
import test from 'node:test';
import { shortSize } from '../../lib/size.ts';
import { linked, placeOf, plainOf, prefilled, warningsOf } from './body.ts';
import { inFolder, mailsOf, OWN } from './mailbox.ts';

const NOW = Date.UTC(2026, 11, 15, 1, 41);
const mails = mailsOf(NOW);
const say = { quote: (date: string, sender: string) => `${date} ${sender}:`, forwarded: '--', from: (value: string) => `F ${value}`, date: (value: string) => `D ${value}`, subject: (value: string) => `S ${value}`, to: (value: string) => `T ${value}` };
const by = (name: string) => mails.find(({ from }) => from.name === name)!;

test('the mails are moved to today, and all mail leaves out junk and what was thrown away', () => {
  assert.equal(new Date(mails[0].date).toISOString().slice(0, 10), '2026-12-14');
  assert.equal(inFolder(mails, 'all', false).length, mails.length);
  assert.ok(inFolder(mails, 'all', true).every(({ seen }) => !seen));
  assert.equal(inFolder([{ ...mails[0], folder: 'trash' }], 'all', false).length, 0);
});

test('a link ends before the mark of its sentence, and an address is one', () => {
  assert.deepEqual(linked('See https://a.tw. Or b@c.tw, now'), ['See ', { words: 'https://a.tw', href: 'https://a.tw' }, '. Or ', { words: 'b@c.tw', href: 'mailto:b@c.tw' }, ', now']);
  assert.deepEqual(linked('nothing'), ['nothing']);
});

test('a link that reads as another place says so', () => {
  assert.deepEqual(placeOf({ words: 'https://mail.ntust.edu.tw', href: 'https://ntust-mail-verify.com/login' }), { host: 'ntust-mail-verify.com', claimed: 'mail.ntust.edu.tw' });
  assert.equal(placeOf({ words: 'here', href: 'https://a.tw/b' }).claimed, undefined);
});

test('only a sender from outside is warned of, and more so when they ask for the password', () => {
  assert.deepEqual(warningsOf(by('NTUST Mail Admin'), 'en'), ['sender', 'password']);
  assert.deepEqual(warningsOf(by('Coursera'), 'zh'), ['sender']);
  assert.deepEqual(warningsOf(by('教務處'), 'zh'), []);
});

test('an answer quotes the mail under it and goes to who sent it, with everyone else in Cc', () => {
  const reply = prefilled('reply', by('圖書館'), 'en', say);
  assert.deepEqual(reply.to, ['圖書館 <library@mail.ntust.edu.tw>']);
  assert.ok(reply.subject.startsWith('Re: ') && reply.body.startsWith('\n\n2026/12/13 14:30 圖書館 <library@mail.ntust.edu.tw>:\n> Hello,\n> \n> '));
  const own = mails.find(({ folder }) => folder === 'sent')!;
  assert.equal(own.from.address, OWN.address);
  // The app answers an own mail to oneself, too.
  assert.deepEqual(prefilled('reply', own, 'en', say).to, [`${OWN.name} <${OWN.address}>`]);
  const many = { ...by('Coursera'), to: [OWN, { name: 'A', address: 'a@b.tw' }], cc: [{ name: '', address: 'A@b.tw' }, { name: '', address: 'c@d.tw' }] };
  const all = prefilled('replyAll', many, 'en', say);
  assert.deepEqual([all.to, all.cc], [['Coursera <no-reply@t.mail.coursera.org>'], ['A <a@b.tw>', 'c@d.tw']]);
  assert.deepEqual(prefilled('reply', many, 'en', say).cc, []);
  assert.deepEqual(prefilled('draft', many, 'en', say).cc, ['A@b.tw', 'c@d.tw']);
  assert.equal(prefilled('reply', own, 'en', say).subject.indexOf('Re: Re:'), -1);
  assert.deepEqual(prefilled('forward', own, 'en', say).to, []);
});

test('a mail with a form reads as plain text, and sizes as Android writes them', () => {
  assert.equal(plainOf(by('教務處'), 'en'), [
    'Midterm exams', 'Dear students,', "Midterm week is coming up. Please check each course's announcements for its exam time.", 'Midterm week See the academic calendar', 'Office of Academic Affairs',
  ].join('\n'));
  assert.deepEqual([686, 1687, 25_300, 3_400_000].map(shortSize), ['686 B', '1.7 kB', '25 kB', '3.4 MB']);
});
