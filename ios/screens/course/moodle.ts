import { assignments, type Assignment } from '../../lib/assignments';
import { demo, demoTime, moodleCourse, text, type DemoCourse, type DemoText, type MoodleCourse, type MoodleFile, type MoodleGrade, type MoodleMember, type MoodlePost } from '../../lib/demo';
import { fileSize } from '../../lib/fileSize';
import { k, translator, type Locale, type Translate } from '../../lib/i18n';
import { phoneState } from '../../lib/phoneState';
import type { Settings } from '../../lib/settings';
import { shortDate, tagOf } from '../../lib/time';
import { sf, type Symbol } from '../../ui/Icon';

/** The discussions the student has opened here, which are read from then on. */
export const ReadDiscussions = phoneState<ReadonlySet<number>>('ReadDiscussions', () => new Set());
/** The files downloaded here, by their owner and name. */
export const Downloads = phoneState<ReadonlySet<string>>('Downloads', () => new Set());

/* ---------- The course ---------- */

/** A shown course is a copy of the demo account's, and still has its timetable. */
const isFrom = (list: DemoCourse[] | undefined, { schedule }: DemoCourse) => schedule !== undefined && (list ?? []).some((one) => one.schedule === schedule);

/** The classmate or pen pal whose course it is, if not the student's own. */
export const ownerOf = (course: DemoCourse) => [...(demo.classmates ?? []), ...(demo.penPals ?? [])].find(({ courses }) => isFrom(courses, course));

/** The app's CourseGrade.finalGrade of a course of the student's own: what the school gave it in its term. */
export function finalGrade(course: DemoCourse, t: Translate): string | null {
  const termsAgo = demo.pastTerms?.find(({ courses }) => isFrom(courses, course))?.termsAgo ?? 0;
  const found = demo.scores?.terms?.find((term) => term.termsAgo === termsAgo)?.courses?.findLast(({ code }) => code === course.courseNo);
  if (course.withdrawn || found?.status === 'withdrew') return t('score_grade_withdrew');
  if (found?.status === 'exempted') return t('score_grade_exempted');
  if (found?.status === 'passed') return t('score_grade_passed');
  return found && !found.status ? found.grade : null;
}

/* ---------- Text ---------- */

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"' };

/** The app's MoodleHTMLText.plainText: the visible text, its blocks and lines a space apart. */
export function plainText(html: string): string {
  return html
    .replace(/<\/?(?:br|p|div|h\d|li|ol|ul|pre|table|thead|tbody|tr|td|th)\b[^>]*>/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:amp|lt|gt|quot);/g, (entity) => ENTITIES[entity])
    .replace(/\s+/g, ' ')
    .trim();
}

/** The app's MoodlePersonName: NTUST's Moodle writes a full name as "student ID @ name". */
export function displayName(fullName: string): string {
  const at = fullName.indexOf('@');
  return (at < 0 ? '' : fullName.slice(at + 1).trim()) || fullName.trim();
}
const idIn = (fullName: string) => fullName.match(/^([^@]+)@/)?.[1].trim();

export const compareNames = (locale: Locale) => new Intl.Collator(tagOf(locale), { numeric: true, sensitivity: 'base' }).compare;

const comparable = (words: string) => words.replace(/\s/g, '').toLowerCase();

/** A course's summary, unless it only repeats the course's name or code. */
export function summaryOf(course: MoodleCourse, locale: Locale): string {
  const html = text(course.summary, locale);
  const plain = comparable(plainText(html));
  return /\p{L}/u.test(plain) && ![course.courseNo, text(course.fullname, locale)].some((name) => comparable(name) === plain) ? html : '';
}

/* ---------- Files ---------- */

/** What a file belongs to, as the app keeps its downloads apart. */
export interface FileRef {
  file: MoodleFile;
  owner: string;
}
export const fileKey = ({ file, owner }: FileRef) => `${owner}/${file.name}`;

const KINDS = {
  pdf: [sf('doc.richtext.fill'), 'var(--ios-red)'],
  presentation: [sf('play.rectangle.on.rectangle.fill'), 'var(--ios-orange)'],
  spreadsheet: [sf('tablecells.fill'), 'var(--green)'],
  image: [sf('photo.fill'), 'var(--ios-purple)'],
  archive: [sf('doc.zipper'), 'var(--gray)'],
  text: [sf('doc.plaintext.fill'), 'var(--gray)'],
  other: [sf('doc.fill'), 'var(--gray)'],
} as const;
export type FileKind = keyof typeof KINDS;

const BY_EXTENSION: Record<string, FileKind> = {
  pdf: 'pdf', pptx: 'presentation', xlsx: 'spreadsheet', csv: 'spreadsheet', png: 'image', zip: 'archive', txt: 'text',
};
const extensionOf = (name: string) => name.slice(name.lastIndexOf('.') + 1);

/** The app's MoodleFileKind of the kinds that sync-demo knows. */
export const kindOf = (name: string): FileKind => BY_EXTENSION[extensionOf(name).toLowerCase()] ?? 'other';
export const symbolOf = (kind: FileKind) => ({ name: KINDS[kind][0], color: KINDS[kind][1] });

export function fileSubline(file: { name: string; size?: number; modified?: string }, created: number | null, now: number): string {
  const modified = demoTime(file.modified) ?? created;
  return [modified === null ? '' : shortDate(modified, now), fileSize(file.size ?? 0), extensionOf(file.name).toUpperCase()].filter(Boolean).join(' · ');
}

/* ---------- Members ---------- */

export interface Member {
  id: number;
  name: string;
  studentId?: string;
  /** The app's NTUSTDepartment, by its code. */
  department?: string;
  role: string;
  email?: string;
  description: string;
  interests: string[];
}

/** The departments the demo's students come from: the two digits after an ID's entry year. */
const DEPARTMENTS: Record<string, string> = { '02': 'et', '06': 'ch', '07': 'ee', '08': 'ba', '09': 'mi', '15': 'cs' };
export const DEPARTMENT_NAMES: Record<string, [name: string, short: string]> = {
  et: [k('course_member_department_et'), k('course_member_department_et_short')],
  ch: [k('course_member_department_ch'), k('course_member_department_ch_short')],
  ee: [k('course_member_department_ee'), k('course_member_department_ee_short')],
  ba: [k('course_member_department_ba'), k('course_member_department_ba_short')],
  mi: [k('course_member_department_mi'), k('course_member_department_mi_short')],
  cs: [k('course_member_department_cs'), k('course_member_department_cs_short')],
};

/** The department that the school's own page names in Chinese, `demo.department`. */
const OWN_DEPARTMENT = Object.keys(DEPARTMENT_NAMES).find((code) => translator('zh')(DEPARTMENT_NAMES[code][0]) === demo.department);

export const isOwn = (member: { id: number }) => member.id === demo.moodle?.ownMemberId;

/** `guesses`: the departments of the others show too, as their student IDs name them. One's own is the school's word. */
export function memberOf(member: MoodleMember, locale: Locale, guesses: boolean): Member {
  return {
    id: member.id,
    name: displayName(text(member.name, locale)),
    studentId: member.idNumber,
    department: isOwn(member) ? OWN_DEPARTMENT : guesses ? DEPARTMENTS[member.idNumber?.match(/^[BMD]\d{3}(\d{2})\d{3}$/)?.[1] ?? ''] : undefined,
    role: member.role ?? 'student',
    email: member.email,
    description: text(member.description, locale),
    interests: member.interests ?? [],
  };
}

/** The app's MoodleMemberSection placements, in their order. */
const PLACES: [role: string, title: string][] = [
  ['editingteacher', k('course_detail_instructor_label')],
  ['teacher', k('course_members_tas')],
  ['auditor_student', k('course_members_auditors')],
  ['student', k('course_members_students')],
];
export const roleTitle = (role: string) => PLACES.find(([name]) => name === role)![1];

export function memberSections(course: MoodleCourse, query: string, { pinMyself, guessDepartments }: Settings, locale: Locale, t: Translate) {
  const needle = query.trim().toLowerCase();
  const compare = compareNames(locale);
  const shown = (course.members ?? []).map((member) => memberOf(member, locale, guessDepartments)).filter((member) =>
    [member.name, member.studentId, member.department && t(DEPARTMENT_NAMES[member.department][1])].some((field) => field?.toLowerCase().includes(needle))
  );
  return PLACES.map(([role, title]) => {
    const people = shown.filter((member) => member.role === role);
    const byId = role === 'student' || role === 'auditor_student';
    people.sort((a, b) => (byId ? (a.studentId ?? '~').localeCompare(b.studentId ?? '~') : compare(a.name, b.name)));
    if (pinMyself) people.sort((a, b) => Number(isOwn(b)) - Number(isOwn(a)));
    return { role, title, members: people };
  }).filter(({ members }) => members.length);
}

/* ---------- Announcements and forums ---------- */

export interface Post {
  id: number;
  parent?: number;
  created: number;
  author: string;
  /** The student ID in the author's name. */
  studentId?: string;
  authorId?: number;
  html: string;
  files: MoodleFile[];
  unread: boolean;
  deleted: boolean;
}

export interface Discussion {
  id: number;
  title: string;
  posts: Post[];
  /** When it was last answered. */
  modified: number;
  pinned: boolean;
  unread: boolean;
}

function postOf(post: Omit<MoodlePost, 'id'> & { id: number }, locale: Locale): Post {
  return {
    id: post.id,
    parent: post.parent,
    created: demoTime(post.created) ?? 0,
    author: displayName(text(post.author, locale)),
    studentId: idIn(text(post.author, locale)),
    authorId: post.authorId,
    html: text(post.message, locale),
    files: post.attachments ?? [],
    unread: post.unread ?? false,
    deleted: post.deleted ?? false,
  };
}

const byDate = (a: Discussion, b: Discussion) => Number(b.pinned) - Number(a.pinned) || b.modified - a.modified;

function discussionOf(id: number, title: DemoText, pinned: boolean | undefined, posts: Post[], locale: Locale): Discussion {
  return { id, title: text(title, locale), posts, modified: Math.max(...posts.map((post) => post.created)), pinned: pinned ?? false, unread: posts.some((post) => post.unread) };
}

export const announcementsOf = (course: MoodleCourse, locale: Locale): Discussion[] =>
  (course.announcements ?? []).map((entry) => discussionOf(entry.id, entry.title, entry.pinned, [postOf(entry, locale)], locale)).sort(byDate);

export interface Forum {
  id: number;
  name: string;
  intro: string;
  discussions: Discussion[];
}

/** The course's general forums, without empty ones. */
export const forumsOf = (course: MoodleCourse, locale: Locale): Forum[] =>
  (course.forums ?? []).map((forum) => ({
    id: forum.id,
    name: text(forum.name, locale),
    intro: plainText(text(forum.intro, locale)),
    discussions: (forum.discussions ?? []).map((entry) => discussionOf(entry.id, entry.title, entry.pinned, entry.posts.map((post) => postOf(post, locale)), locale)).sort(byDate),
  })).filter(({ discussions }) => discussions.length);

export const isUnread = (list: Discussion[], read: ReadonlySet<number>) => list.some((discussion) => discussion.unread && !read.has(discussion.id));

const MAX_DEPTH = 3;

/** The app's MoodleDiscussionThread.entries: each post under the one it answers, at most three deep. */
export function threadOf(posts: Post[]): { post: Post; depth: number; replyingTo?: string }[] {
  const ids = new Set(posts.map((post) => post.id));
  const entries: { post: Post; depth: number; replyingTo?: string }[] = [];
  const add = (post: Post, level: number, answering?: Post) => {
    entries.push({ post, depth: Math.min(level, MAX_DEPTH), replyingTo: level > MAX_DEPTH ? answering?.author : undefined });
    for (const reply of posts) if (reply.parent === post.id && reply.id !== post.id) add(reply, level + 1, post);
  };
  posts.filter((post) => post.parent === undefined || !ids.has(post.parent)).forEach((root, index) => add(root, index === 0 ? 0 : 1));
  return entries;
}

/* ---------- Grades ---------- */

const NUMBER = /^-?\d+([.,]\d+)?$/;
const withoutZeros = (number: string) => (/[.,]/.test(number) ? number.replace(/[.,]?0+$/, '') : number);

export interface Grade {
  id: number;
  name: string;
  symbol: Symbol;
  grade: string | null;
  max: string | null;
  feedback: string;
  /** The activity's page on Moodle. */
  page?: string;
  assignment?: Assignment;
}

function gradeOf(entry: MoodleGrade, index: number, course: MoodleCourse, own: Assignment[], locale: Locale): Grade {
  const id = course.moodleId * 100 + index + 1;
  const number = entry.grade !== undefined && NUMBER.test(entry.grade);
  return {
    id,
    name: text(entry.name, locale),
    symbol: entry.module === 'assign' ? sf('doc.text') : entry.module === 'quiz' ? sf('checklist') : sf('number'),
    grade: entry.grade === undefined ? null : number ? withoutZeros(entry.grade) : entry.grade,
    max: number && entry.max !== undefined ? String(+entry.max.toFixed(2)) : null,
    feedback: entry.grade === undefined ? '' : text(entry.feedback, locale),
    page: entry.module ? moodlePage(`/mod/${entry.module}/view.php?id=${entry.cmid ?? id}`) : undefined,
    assignment: entry.module === 'assign' ? own.find((item) => item.moodle?.cmid === entry.cmid) : undefined,
  };
}

export function gradesOf(course: MoodleCourse, locale: Locale): { total?: Grade; listed: Grade[] } {
  const own = assignmentsOf(course, locale);
  const rows = (course.grades ?? []).map((entry, index) => ({ type: entry.type, row: gradeOf(entry, index, course, own, locale) }));
  return { total: rows.find(({ type }) => type === 'course')?.row, listed: rows.filter(({ type }) => type !== 'course').map(({ row }) => row) };
}

/** What Moodle reports an assignment got, the app's AssignmentGrades.grade(of:). */
export function reportedGrade(item: Assignment, locale: Locale): Grade | undefined {
  const course = moodleCourse(item.courseNo);
  const entries = course?.grades ?? [];
  const index = entries.findIndex(({ module, cmid, grade }) => module === 'assign' && cmid !== undefined && cmid === item.moodle?.cmid && grade !== undefined);
  return course && entries[index] && gradeOf(entries[index], index, course, [item], locale);
}

export function spokenGrade(grade: Pick<Grade, 'grade' | 'max'>, t: Translate): string {
  if (grade.grade === null) return t('course_moodle_grade_pending');
  return grade.max === null ? grade.grade : `${grade.grade}, ${t('course_moodle_grade_out_of', grade.max)}`;
}

/** The app's MoodleAssignmentDetails.score: "85.00 / 100.00" in its two parts, or the grade whole. */
export function scoreOf(grade: string): { value: string; max: string | null } {
  const parts = grade.split('/').map((part) => part.trim());
  return parts.length === 2 && parts.every((part) => NUMBER.test(part))
    ? { value: withoutZeros(parts[0]), max: withoutZeros(parts[1]) }
    : { value: grade, max: null };
}

/* ---------- Assignments and materials ---------- */

/** A course's assignments: those to come by due date, then those past, the latest first. */
export function assignmentsOf(course: MoodleCourse, locale: Locale): Assignment[] {
  const now = Date.now();
  return assignments(locale)
    .filter((item) => item.courseNo === course.courseNo && item.moodle)
    .sort((a, b) => Number(b.due >= now) - Number(a.due >= now) || (a.due >= now ? a.due - b.due : b.due - a.due));
}

export type Material =
  | { kind: 'text'; id: string; html: string; text: string; picture?: string; page: string }
  | { kind: 'file'; id: string; title: string; ref: FileRef; indent: boolean; page: string }
  | { kind: 'link'; id: string; title: string; url: string; page: string }
  | { kind: 'folder'; id: string; title: string; count: number };

export interface MaterialSection {
  id: number;
  name: string;
  rows: Material[];
}

export function materialsOf(course: MoodleCourse, locale: Locale): MaterialSection[] {
  return (course.materials ?? []).map((section) => {
    const rows: Material[] = [];
    const summary = text(section.summary, locale);
    if (summary) rows.push({ kind: 'text', id: `summary-${section.id}`, html: summary, text: plainText(summary), page: moodlePage(`/course/view.php?id=${course.moodleId}`) });
    for (const item of section.items ?? []) {
      const id = String(item.id);
      const owner = `module-${id}`;
      const title = text(item.name, locale);
      if (item.type === 'label') {
        const html = text(item.html, locale);
        rows.push({ kind: 'text', id, html, text: plainText(html), picture: item.file?.body, page: moodlePage(`/course/view.php?id=${course.moodleId}#module-${id}`) });
      } else if (item.type === 'file') {
        rows.push({ kind: 'file', id, title, ref: { file: item.file!, owner }, indent: false, page: moodlePage(`/mod/resource/view.php?id=${id}`) });
      } else if (item.type === 'link') {
        rows.push({ kind: 'link', id, title, url: item.url!, page: moodlePage(`/mod/url/view.php?id=${id}`) });
      } else {
        const files = item.files ?? [];
        rows.push({ kind: 'folder', id, title, count: files.length });
        files.forEach((file) => rows.push({ kind: 'file', id: `${id}-${file.name}`, title: file.name, ref: { file, owner }, indent: true, page: moodlePage(`/mod/folder/view.php?id=${id}`) }));
      }
    }
    return { id: section.id, name: text(section.name, locale), rows };
  });
}

/** The app's MoodleCourseMaterials.sections(matching:): a section whose name fits, or its rows that do. */
export function matching(sections: MaterialSection[], query: string): MaterialSection[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return sections;
  const has = (value: string) => value.toLowerCase().includes(needle);
  return sections.flatMap((section) => {
    if (has(section.name)) return [section];
    // A folder that fits shows whole, and one with files that fit shows those.
    const folders = new Set(section.rows.flatMap((row) => (row.kind === 'folder' && has(row.title) ? [row.id] : [])));
    const rows = section.rows.filter((row) => {
      if (row.kind === 'text') return has(row.text);
      if (row.kind === 'file') return has(row.title) || has(row.ref.file.name) || folders.has(row.ref.owner.slice(7));
      if (row.kind === 'link') return has(row.title);
      return folders.has(row.id) || section.rows.some((file) => file.kind === 'file' && file.indent && file.ref.owner === `module-${row.id}` && has(file.title));
    }).map((row, _, shown) => (row.kind === 'folder' ? { ...row, count: shown.filter((file) => file.kind === 'file' && file.ref.owner === `module-${row.id}`).length } : row));
    return rows.length ? [{ ...section, rows }] : [];
  });
}

export const moodlePage = (path: string) => `https://moodle2.ntust.edu.tw${path}`;

/** The rows of the course sheet's Moodle section, in the app's order. */
export function sectionRows(course: MoodleCourse, read: ReadonlySet<number>, locale: Locale) {
  const news = announcementsOf(course, locale);
  const discussions = forumsOf(course, locale).flatMap((forum) => forum.discussions);
  const files = materialsOf(course, locale).reduce((sum, { rows }) => sum + rows.filter((row) => row.kind !== 'folder').length, 0);
  return [
    { kind: 'announcements', title: k('feature_announcements'), icon: sf('megaphone'), count: news.length, unread: isUnread(news, read) },
    { kind: 'materials', title: k('course_detail_files_label'), icon: sf('folder'), count: files, unread: false },
    { kind: 'assignments', title: k('course_detail_assignments_label'), icon: sf('doc.text'), count: assignmentsOf(course, locale).length, unread: false },
    { kind: 'grades', title: k('course_detail_moodle_grades_label'), icon: sf('chart.bar'), count: gradesOf(course, locale).listed.length, unread: false },
    { kind: 'members', title: k('course_detail_members_label'), icon: sf('person.2'), count: course.members?.length ?? 0, unread: false },
    { kind: 'forums', title: k('course_detail_forums_label'), icon: sf('bubble.left.and.bubble.right'), count: discussions.length, unread: isUnread(discussions, read) },
  ].filter(({ count }) => count > 0);
}
