import type { DemoCourse } from '../../lib/demo';

/** The app's class table codes, which its scanner reads: PackedShareCode, and the one of the other school app, TAT. */
const PREFIX = 'HTTPS://SHARE.TIGERDUCK.APP/CLASSTABLE/';
const TAT_PREFIX = 'HTTPS://NTUST-TAT.WEB.APP/S/TAT2';
const EPOCH = Date.UTC(2023, 11, 31, 16);
const HEADS =
  '3N 3NG 3T 3TG AC AD AI AS AT BA BB BE CC CE CH CI CS CT CX DT EC EE EN EO EP ES ET FB FE FL FN GD GE HC IB IC IM IS MA MB ME MG MI PA PE RD SD SI TB TC TE TM TU TX VE ZA'.split(' ');

const bits = (value: number, count: number) => (count ? value.toString(2).padStart(count, '0') : '');
const gamma = (value: number) => '0'.repeat(value.toString(2).length - 1) + value.toString(2);
const choose = (n: number, k: number) => {
  let result = k <= n ? 1 : 0;
  for (let i = 0; i < k; i++) result = (result * (n - i)) / (i + 1);
  return result;
};
/** Which of `n` things are there, as the number of the combination. */
const rank = (indices: number[], n: number, nonEmpty: boolean) =>
  gamma(indices.length + (nonEmpty ? 0 : 1)) +
  bits(indices.reduce((sum, index, i) => sum + choose(index, i + 1), 0), choose(n, indices.length) > 1 ? (choose(n, indices.length) - 1).toString(2).length : 0);

function crc32(bytes: number[]): number {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

const headValue = (head: string) => {
  const letters = [...head].map((char) => char.charCodeAt(0) - 65);
  if (head.length === 2 && head[0] === '3') return 676 * 2 + letters[1];
  return (head.length === 3 ? 676 : 0) + letters.at(-2)! * 26 + letters.at(-1)!;
};

const digit36 = (char: string) => parseInt(char, 36);

function tailBits(tail: string, level: number | null): { code: string; level: number | null } {
  let m = tail.match(/^(\d)(\d{3})([37])(\d\d)$/);
  if (m && +m[4]) {
    const own = +m[1];
    const written = own >= 1 && own <= 4 ? `0${bits(own - 1, 2)}` : own === 5 ? '10' : `11${bits(own, 4)}`;
    const step = level === null ? written : own === level ? '0' : own === level + 1 ? '10' : `11${written}`;
    return { code: `0${step}${bits(+m[2], 10)}${m[3] === '7' ? 1 : 0}${gamma(+m[4])}`, level: own };
  }
  m = tail.match(/^(\d{3})([AB])0(\d\d)$/);
  if (m && +m[3]) return { code: `100${bits(+m[1], 10)}${m[2] === 'B' ? 1 : 0}${gamma(+m[3])}`, level };
  m = tail.match(/^G(\d{3})3(\d\d)$/);
  if (m && +m[2]) return { code: `101${bits(+m[1], 10)}${gamma(+m[2])}`, level };
  m = tail.match(/^(\d{3})7(\d\d)$/);
  if (m && +m[2]) return { code: `110${bits(+m[1], 10)}${gamma(+m[2])}`, level };
  if (/^\d{7}$/.test(tail)) return { code: `1110${bits(+tail, 24)}`, level };
  return { code: `1111${bits(tail.length - 6, 1)}${[...tail].map((char) => bits(digit36(char), 6)).join('')}`, level };
}

/** The courses of a term, which is written 1151. */
export interface SharedTerm {
  semester: string;
  courses: DemoCourse[];
}

const KINDS = '12H';
const yearOf = (semester: string) => +semester.slice(0, 3);
const slotOf = (semester: string) => yearOf(semester) * 3 + KINDS.indexOf(semester[3]);

/** The code for the courses of `terms`, the newest first. */
// shortcut: only terms that end in 1, 2 or H and begin no later than the next school year, which the demo account's all do; others need PackedShareCode's explicit list.
export function encodeClassTable(studentId: string, sharedAt: number, terms: SharedTerm[]): string {
  const semesters = terms.map(({ semester }) => semester);
  const year = yearOf(semesters[0]);
  const oldest = yearOf(semesters.at(-1)!);
  const shared = new Date(sharedAt + 8 * 3_600_000);
  const distance = shared.getUTCFullYear() - 1911 - (shared.getUTCMonth() < 7 ? 1 : 0) - year;
  const student = studentId.match(/^([A-Z])(\d{3})(\d{5})$/);

  let data = bits(Math.floor((sharedAt - EPOCH) / 60_000), 24);
  data += `0${gamma(terms.length)}${gamma(distance === 0 ? 1 : distance === -1 ? 2 : distance + 2)}${bits(KINDS.indexOf(semesters[0][3]), 2)}`;
  data += semesters.slice(1).map((semester, i) => gamma(slotOf(semesters[i]) - slotOf(semester))).join('');
  if (student && oldest >= +student[2]) {
    const letter = 'BMD'.indexOf(student[1]);
    data += `0${letter < 0 ? `111${bits(student[1].charCodeAt(0) - 65, 5)}` : `${'1'.repeat(letter)}0`}${gamma(oldest - +student[2] + 1)}${bits(+student[3], 17)}`;
  } else {
    data += `1${gamma(studentId.length)}${[...studentId].map((char) => bits(digit36(char), 6)).join('')}`;
  }

  const byTerm = terms.map(({ courses }) => {
    const tails = new Map<string, string[]>();
    for (const courseNo of [...new Set(courses.map((course) => course.courseNo))].sort()) {
      const m = courseNo.match(/^(3[A-Z]{2}|[A-Z]{2}|3[A-Z])([A-Z0-9]{6,7})$/);
      if (m) tails.set(m[1], [...(tails.get(m[1]) ?? []), m[2]]);
    }
    return tails;
  });
  const used = new Set(byTerm.flatMap((tails) => [...tails.keys()]));
  const known = HEADS.filter((head) => used.has(head));
  const unknown = [...used].filter((head) => !HEADS.includes(head)).sort((a, b) => headValue(a) - headValue(b));
  data += rank(known.map((head) => HEADS.indexOf(head)), HEADS.length, false) + gamma(unknown.length + 1) + unknown.map((head) => bits(headValue(head), 11)).join('');
  const heads = [...known, ...unknown];
  if (terms.length > 1 && heads.length > 1) data += heads.map((head) => rank(byTerm.flatMap((tails, i) => (tails.has(head) ? [i] : [])), terms.length, true)).join('');
  for (const tails of byTerm) {
    const present = heads.flatMap((head) => (tails.has(head) ? [tails.get(head)!] : []));
    data += present.map((all) => gamma(all.length)).join('');
    for (const all of present) {
      let level: number | null = null;
      for (const tail of all) {
        const written = tailBits(tail, level);
        data += written.code;
        level = written.level;
      }
    }
  }

  const rest = (32 + data.length) % 31;
  data += '0'.repeat(rest > 25 ? 31 - rest : (5 - (rest % 5)) % 5);
  const bytes = (data.match(/.{1,8}/g) ?? []).map((byte) => parseInt(byte.padEnd(8, '0'), 2));
  const all = bits(crc32([...`${PREFIX}1`].map((char) => char.charCodeAt(0)).concat(bytes)), 32) + data;
  const digits = (all.match(/.{1,31}/g) ?? []).map((group) => parseInt(group, 2).toString(36).toUpperCase().padStart(group.length === 31 ? 6 : group.length / 5, '0'));
  return `${PREFIX}1${digits.join('')}`;
}

const TAT_PERIODS: Record<string, string> = { 5: 'N', 6: '5', 7: '6', 8: '7', 9: '8', 10: '9' };

export function encodeTat(studentId: string, { semester, courses }: SharedTerm): string {
  const written = courses.filter(({ courseNo }) => courseNo.length === 9).map(({ courseNo, schedule = {} }) =>
    courseNo + Object.keys(schedule).sort().map((day) => `.${day}${schedule[day].map((period) => TAT_PERIODS[period] ?? period).join('')}`).join(''));
  return `${TAT_PREFIX}${semester}${studentId.padEnd(9)}${written.join('-')}`;
}

/** Whether `link` is a code this phone made for the student's own courses. */
export function isOwnCode(link: string, studentId: string, terms: SharedTerm[]): boolean {
  const code = decodeURIComponent(link.trim()).toUpperCase().replace(/^HTTP:/, 'HTTPS:');
  if (code.startsWith(TAT_PREFIX)) return code.slice(TAT_PREFIX.length + 4, TAT_PREFIX.length + 13).trim() === studentId;
  // The checksum's 32 bits, then 24 of the minute it was made in.
  const groups = code.slice(PREFIX.length + 1, PREFIX.length + 13).match(/.{6}/g) ?? [];
  const minute = parseInt(groups.map((group) => bits(parseInt(group, 36), 31)).join('').slice(32, 56), 2);
  return terms.length > 0 && [terms, ...terms.map((term) => [term])].some((shared) => encodeClassTable(studentId, EPOCH + minute * 60_000, shared) === code);
}
