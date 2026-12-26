import demo from '../../demo/demo.json' with { type: 'json' };
import { demoTime, text, type DemoText } from '../../lib/demo.ts';
import { k, type Locale } from '../../lib/i18n.ts';
import { shortSize } from '../../lib/size.ts';
import { clock, DAY_MS, HOUR_MS, MINUTE_MS, monthDay, yearOf } from '../../lib/time.ts';

export interface MoodleFile {
  name: string;
  size: number;
  modified?: string;
  mime?: string;
  /** What of it can be shown here (demo/files.mjs), or what is in it. */
  body?: string;
  entries?: MoodleFile[];
}
interface WrittenPost {
  id: number;
  parent?: number;
  created: string;
  author: DemoText;
  authorId?: number;
  message: DemoText;
  attachments?: MoodleFile[];
  unread?: boolean;
  deleted?: boolean;
}
interface Material {
  id: number;
  type: string;
  name: DemoText;
  url?: string;
  html?: DemoText;
  file?: MoodleFile;
  files?: MoodleFile[];
}
interface Member {
  id: number;
  name: DemoText;
  role: string;
  idNumber?: string;
  email?: string;
  description?: DemoText;
  interests?: string[];
}
export interface MoodleAssignment {
  id: number;
  teamSubmission?: boolean;
  intro?: DemoText;
  attachments?: MoodleFile[];
  submission?: {
    status: string;
    time?: string;
    text?: DemoText;
    files?: MoodleFile[];
    group?: { name: DemoText };
    comments?: { author: DemoText; time: string; content: DemoText }[];
    grade?: { grade?: string; gradedAt?: string; feedback?: DemoText };
  };
}
export interface MoodleCourse {
  courseNo: string;
  moodleId: number;
  summary?: DemoText;
  assignments?: MoodleAssignment[];
  announcements?: (WrittenPost & { title: DemoText; pinned?: boolean })[];
  forums?: { id: number; name: DemoText; intro?: DemoText; discussions: { id: number; pinned?: boolean; title: DemoText; posts: WrittenPost[] }[] }[];
  materials?: { id: number; name: DemoText; summary?: DemoText; items: Material[] }[];
  grades?: { name?: DemoText; type?: string; module?: string; grade?: string; max?: number; feedback?: DemoText }[];
  members?: Member[];
}

const { courses, ownMemberId } = demo.moodle as unknown as { courses: MoodleCourse[]; ownMemberId: number };
export const OWN_ID = ownMemberId;
export const moodleOf = (courseNo: string) => courses.find((course) => course.courseNo === courseNo);
/** The course an assignment is of, and what Moodle has of it. */
export function assignmentOf(id: string): { course: MoodleCourse; assignment: MoodleAssignment } | undefined {
  for (const course of courses) {
    const assignment = course.assignments?.find((one) => String(one.id) === id);
    if (assignment) return { course, assignment };
  }
}

/* What a page is told of its place in the stack: a course, and what of it. */
export const placeIn = (courseNo: string, ...ids: (string | number)[]) => [courseNo, ...ids].join('/');
export const partsOf = (of = '') => of.split('/');

/* ---------- Words ---------- */

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"' };
/** The words of some HTML in one line (MoodleHtmlText.plainText). */
export const plainText = (html: string) => html
  .replace(/<\/?(?:br|p|div|h\d|li|ol|ul|pre|table|thead|tbody|tr|td|th)\b[^>]*>/g, ' ').replace(/<[^>]*>/g, '')
  .replace(/&(?:amp|lt|gt|quot);/g, (entity) => ENTITIES[entity]).replace(/\s+/g, ' ').trim();

/** NTUST's Moodle writes a full name as "student ID @ name" (MoodlePersonName). */
export function personName(full: string): string {
  const at = full.indexOf('@');
  return (at < 0 ? '' : full.slice(at + 1).trim()) || full.trim();
}

/** The teacher's words on the course, without their form. One that only repeats the course code says nothing. */
export function summaryOf(courseNo: string, locale: Locale): string {
  const words = plainText(text(moodleOf(courseNo)?.summary, locale));
  return words === courseNo ? '' : words;
}

/* ---------- Times (MoodleDates) ---------- */

const pad = (value: number) => String(value).padStart(2, '0');
const fullDay = (ms: number) => [yearOf(ms), ...monthDay(ms).split('/').map((part) => pad(Number(part)))].join('/');
/** `yyyy/MM/dd HH:mm`. */
export const dateTime = (ms: number) => `${fullDay(ms)} ${clock(ms)}`;
/** `M/d` this year, `yyyy/MM/dd` before. */
export const dateOf = (ms: number, now: number) => (yearOf(ms) === yearOf(now) ? monthDay(ms) : fullDay(ms));
/** A list's: the time today, else the date. */
export const listDate = (ms: number, now: number) => (fullDay(ms) === fullDay(now) ? clock(ms) : dateOf(ms, now));
export const postDate = (ms: number, now: number) => `${dateOf(ms, now)} ${clock(ms)}`;
const TAGS = { zh: 'zh-TW', en: 'en-US' };
/** "Fri, Dec 11, 21:40" and "12月11日週五 21:40". */
export function saidTime(ms: number, locale: Locale): string {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(TAGS[locale], { ...options, timeZone: 'Asia/Taipei' }).format(ms);
  const [day, weekday] = [part({ month: 'short', day: 'numeric' }), part({ weekday: 'short' })];
  return locale === 'zh' ? `${day}${weekday} ${clock(ms)}` : `${weekday}, ${day}, ${clock(ms)}`;
}
/** How long in two of days, hours and minutes at most, rounded down, and a minute at least (AssignmentPageStatus.durationText). */
export function durationText(ms: number, locale: Locale): string {
  const all = Math.max(ms, MINUTE_MS);
  const units: [number, string][] = [[Math.floor(all / DAY_MS), 'day'], [Math.floor((all % DAY_MS) / HOUR_MS), 'hour'], [Math.floor((all % HOUR_MS) / MINUTE_MS), 'minute']];
  return units.filter(([value]) => value).slice(0, 2).map(([value, unit]) => new Intl.NumberFormat(TAGS[locale], { style: 'unit', unit, unitDisplay: 'short' }).format(value)).join(locale === 'zh' ? ' ' : ', ');
}

/* ---------- Files ---------- */

export type FileKind = 'pdf' | 'document' | 'presentation' | 'spreadsheet' | 'image' | 'archive' | 'text' | 'other';
const KINDS: Record<string, FileKind> = {
  pdf: 'pdf', doc: 'document', docx: 'document', ppt: 'presentation', pptx: 'presentation', xls: 'spreadsheet', xlsx: 'spreadsheet', csv: 'spreadsheet', png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', zip: 'archive', rar: 'archive', '7z': 'archive', txt: 'text', md: 'text',
};
export const extensionOf = (name: string) => (name.lastIndexOf('.') > 0 ? name.slice(name.lastIndexOf('.') + 1) : '');
export const kindOf = (name: string): FileKind => KINDS[extensionOf(name).toLowerCase()] ?? 'other';
/** "Date · size · type" (MoodleFileLine). A file without a date of its own has that of its post. */
export const fileLine = ({ name, size, modified }: MoodleFile, posted: number | undefined, now: number) => {
  const at = modified ? demoTime(modified, now) : posted;
  return [at === undefined ? '' : dateOf(at, now), shortSize(size), extensionOf(name).toUpperCase()].filter(Boolean).join(' · ');
};

/* ---------- Announcements and discussions ---------- */

export interface Post {
  id: number;
  parent?: number;
  created: number;
  author: string;
  authorId?: number;
  html: string;
  files: readonly MoodleFile[];
  isUnread: boolean;
  isDeleted: boolean;
}
export interface Discussion {
  id: number;
  title: string;
  isPinned: boolean;
  isUnread: boolean;
  created: number;
  /** When it was last answered. */
  modified: number;
  posts: readonly Post[];
}
const discussionOf = (id: number, title: DemoText, pinned: boolean | undefined, written: readonly WrittenPost[], locale: Locale, now: number, read: ReadonlySet<number>): Discussion => {
  const posts = written.map((post): Post => ({
    id: post.id, parent: post.parent, created: demoTime(post.created, now), author: personName(text(post.author, locale)), authorId: post.authorId, html: text(post.message, locale),
    files: post.attachments ?? [], isUnread: !read.has(id) && !!post.unread, isDeleted: !!post.deleted,
  }));
  return { id, title: text(title, locale), isPinned: !!pinned, isUnread: posts.some(({ isUnread }) => isUnread), created: posts[0].created, modified: Math.max(...posts.map(({ created }) => created)), posts };
};
/** The pinned ones first, then the latest. */
const sorted = (all: Discussion[], by: 'created' | 'modified') => all.sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b[by] - a[by] || b.id - a.id);
export const announcementsOf = (course: MoodleCourse, locale: Locale, now: number, read: ReadonlySet<number>) =>
  sorted((course.announcements ?? []).map((one) => discussionOf(one.id, one.title, one.pinned, [one], locale, now, read)), 'created');

export interface Forum {
  id: number;
  name: string;
  intro: string;
  discussions: Discussion[];
}
export const forumsOf = (course: MoodleCourse, locale: Locale, now: number, read: ReadonlySet<number>): Forum[] => (course.forums ?? []).filter(({ discussions }) => discussions.length).map((forum) => ({
  id: forum.id, name: text(forum.name, locale), intro: text(forum.intro, locale),
  discussions: sorted(forum.discussions.map((one) => discussionOf(one.id, one.title, one.pinned, one.posts, locale, now, read)), 'modified'),
}));

export interface ThreadEntry {
  post: Post;
  depth: number;
  /** Whom one answers that lies deeper than the levels shown. */
  answers?: string;
}
const DEEPEST = 3;
/** A discussion's posts, each reply under what it answers (MoodleThreads.entries). One whose parent is missing, or in a loop, still shows. */
export function threadOf(posts: readonly Post[]): ThreadEntry[] {
  const ids = new Set(posts.map(({ id }) => id));
  const isReply = ({ id, parent }: Post) => parent !== undefined && parent !== id && ids.has(parent);
  const entries: ThreadEntry[] = [];
  const add = (post: Post, level: number, answered?: Post) => {
    if (entries.some((one) => one.post === post)) return;
    entries.push({ post, depth: Math.min(level, DEEPEST), answers: level > DEEPEST ? answered?.author || undefined : undefined });
    for (const one of posts) if (isReply(one) && one.parent === post.id) add(one, level + 1, post);
  };
  posts.filter((post) => !isReply(post)).forEach((post, i) => add(post, i ? 1 : 0));
  posts.forEach((post) => add(post, 1));
  return entries;
}

/* ---------- Materials ---------- */

export type MaterialRow =
  | { kind: 'text'; id: number; words: string; html: string; image?: MoodleFile }
  | { kind: 'link'; id: number; name: string; url: string }
  | { kind: 'folder'; id: number; name: string; files: number }
  | { kind: 'file'; id: number; name: string; file: MoodleFile; inFolder: boolean };
export interface Section {
  id: number;
  name: string;
  rows: MaterialRow[];
}
/** A section's own words have a page like a label's, by this for an id: no module has it. */
export const SUMMARY = 0;

function rowsOf(item: Material, locale: Locale): MaterialRow[] {
  const [id, name] = [item.id, text(item.name, locale)];
  if (item.type === 'label') return [{ kind: 'text', id, words: plainText(text(item.html, locale)), html: text(item.html, locale), image: item.file }];
  if (item.type === 'link') return [{ kind: 'link', id, name, url: item.url! }];
  if (item.type === 'folder') return [{ kind: 'folder', id, name, files: item.files!.length }, ...item.files!.map((file): MaterialRow => ({ kind: 'file', id, name: file.name, file, inFolder: true }))];
  return [{ kind: 'file', id, name: name || item.file!.name, file: item.file!, inFolder: false }];
}
/** Case and accents aside, as the app's search on the device compares (SearchText). */
const fold = (words: string) => words.toLowerCase().normalize('NFD').replace(/[̀-ͯ]+/g, '').normalize('NFC');
/** The sections, or what of them holds `query` (MoodleMaterialSearch): a section by its name whole, else its items by theirs, a folder by its files. */
export function sectionsOf(course: MoodleCourse, locale: Locale, query = ''): Section[] {
  const needle = fold(query.trim());
  const holds = (...words: (string | undefined)[]) => words.some((one) => one && fold(one).includes(needle));
  return (course.materials ?? []).flatMap((section) => {
    const name = text(section.name, locale);
    const isWhole = !needle || holds(name);
    const summary = text(section.summary, locale);
    const items = isWhole ? section.items : section.items.flatMap((item): Material[] => {
      if (holds(text(item.name, locale), item.type === 'file' ? item.file!.name : undefined, item.type === 'label' ? plainText(text(item.html, locale)) : undefined)) return [item];
      const files = item.files?.filter((file) => holds(file.name)) ?? [];
      return files.length ? [{ ...item, files }] : [];
    });
    const words = plainText(summary);
    const rows: MaterialRow[] = [...(summary && (isWhole || holds(words)) ? [{ kind: 'text' as const, id: SUMMARY, words, html: summary }] : []), ...items.flatMap((item) => rowsOf(item, locale))];
    return rows.length ? [{ id: section.id, name, rows }] : [];
  });
}
/** A link's place for its row, without `www.`. */
export const siteOf = (url: string) => new URL(url).host.replace(/^www\./, '');

/* ---------- Grades ---------- */

export interface Grade {
  id: number;
  name: string;
  module?: string;
  grade: string;
  /** Beside a number alone. */
  max?: string;
  feedback: string;
}
const NUMBER = /^-?\d+([.,]\d+)?$/;
const bare = (number: string) => (/[.,]/.test(number) ? number.replace(/0+$/, '').replace(/[.,]$/, '') : number);
export function gradesOf(course: MoodleCourse, locale: Locale): { total?: Grade; items: Grade[] } {
  const all = (course.grades ?? []).map((one, id) => {
    const isNumber = NUMBER.test(one.grade ?? '');
    return { type: one.type, id, name: text(one.name, locale), module: one.module, grade: isNumber ? bare(one.grade!) : one.grade ?? '', max: isNumber && one.max !== undefined ? String(Math.round(one.max * 100) / 100) : undefined, feedback: text(one.feedback, locale) };
  }).filter(({ grade }) => grade);
  return { total: all.find(({ type }) => type === 'course'), items: all.filter(({ type }) => type !== 'course') };
}
/** "85.00 / 100.00" as its two numbers. Any other grade stays whole. */
export function scoreOf(grade: string): { value: string; max?: string } {
  const parts = grade.split('/').map((part) => part.trim());
  return parts.length === 2 && parts.every((part) => NUMBER.test(part)) ? { value: bare(parts[0]), max: bare(parts[1]) } : { value: grade };
}

/* ---------- Members ---------- */

export interface Person {
  id: number;
  name: string;
  studentId?: string;
  /** Of `course_member_department_…`, by the code in the student ID. */
  department?: string;
  role: string;
  email?: string;
  description: string;
  interests: readonly string[];
}
/** The departments that the demo's students come from (MoodleDepartment). */
const DEPARTMENTS: Record<string, string> = { '02': 'et', '08': 'ba', '09': 'mi', '15': 'cs' };
/** Their names, whole and short. */
export const DEPARTMENT_NAMES: Record<string, readonly [string, string]> = {
  et: [k('course_member_department_et'), k('course_member_department_et_short')], ba: [k('course_member_department_ba'), k('course_member_department_ba_short')],
  mi: [k('course_member_department_mi'), k('course_member_department_mi_short')], cs: [k('course_member_department_cs'), k('course_member_department_cs_short')],
};
const personOf = (member: Member, locale: Locale): Person => ({
  id: member.id, name: personName(text(member.name, locale)), studentId: member.idNumber, department: DEPARTMENTS[member.idNumber?.match(/^[BMD]\d{3}(\d{2})\d{3}$/)?.[1] ?? ''], role: member.role, email: member.email,
  description: text(member.description, locale), interests: member.interests ?? [],
});
export const memberIn = (course: MoodleCourse, id: number | undefined, locale: Locale) => {
  const member = course.members?.find((one) => one.id === id);
  return member && personOf(member, locale);
};
/** In the order of the list. */
export const ROLE_NAMES: Record<string, string> = {
  editingteacher: k('course_detail_instructor_label'), teacher: k('course_members_tas'), auditor_student: k('course_members_auditors'), student: k('course_members_students'),
};
/** The members by role (MoodleMembers.sections): staff by name, auditors and students by ID, with the student first when they ask for it. */
export function membersOf(course: MoodleCourse, locale: Locale, { query = '', isPinned = false, departmentOf = (_: string) => '' }: { query?: string; isPinned?: boolean; departmentOf?: (key: string) => string } = {}) {
  const needle = query.trim().toLowerCase();
  const { compare } = new Intl.Collator(locale === 'zh' ? 'zh-Hant-TW' : 'en-US');
  const all = (course.members ?? []).map((member) => personOf(member, locale))
    .filter(({ name, studentId, department }) => [name, studentId, department && departmentOf(department)].some((one) => one?.toLowerCase().includes(needle)));
  const own = ({ id }: Person) => Number(isPinned && id === OWN_ID);
  return Object.keys(ROLE_NAMES).map((role) => ({
    role, people: all.filter((one) => one.role === role).sort((a, b) => own(b) - own(a) || (role.endsWith('student') ? (a.studentId ?? '~').localeCompare(b.studentId ?? '~') : 0) || compare(a.name, b.name) || a.id - b.id),
  })).filter(({ people }) => people.length);
}

/* ---------- Counts ---------- */

export type Counts = Record<'announcements' | 'materials' | 'assignments' | 'grades' | 'members' | 'forums', { count: number; hasUnread?: boolean }>;
/** How much of each kind a course has in Moodle. */
export function countsOf(courseNo: string, read: ReadonlySet<number>): Counts | undefined {
  const course = moodleOf(courseNo);
  if (!course) return;
  const [announcements, talks] = [announcementsOf(course, 'zh', 0, read), forumsOf(course, 'zh', 0, read).flatMap(({ discussions }) => discussions)];
  const isUnread = (one: Discussion) => one.isUnread;
  return {
    announcements: { count: announcements.length, hasUnread: announcements.some(isUnread) },
    // A folder by what is in it.
    materials: { count: sectionsOf(course, 'zh').flatMap(({ rows }) => rows).filter(({ kind }) => kind !== 'folder').length },
    assignments: { count: course.assignments?.length ?? 0 },
    grades: { count: gradesOf(course, 'zh').items.length },
    members: { count: course.members?.length ?? 0 },
    forums: { count: talks.length, hasUnread: talks.some(isUnread) },
  };
}
