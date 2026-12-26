import { moodle } from '../../demo/demo.json';
import { text, type DemoText } from '../../lib/demo';
import type { Locale } from '../../lib/i18n';

interface Material {
  files?: unknown[];
}
interface MoodleCourse {
  courseNo: string;
  summary?: DemoText;
  assignments?: unknown[];
  announcements?: { unread?: boolean }[];
  forums?: { discussions: { posts: { unread?: boolean }[] }[] }[];
  materials?: { items: Material[] }[];
  grades?: { type?: string }[];
  members?: unknown[];
}
export type Counts = Record<'announcements' | 'materials' | 'assignments' | 'grades' | 'members' | 'forums', { count: number; hasUnread?: boolean }>;

const courseIn = (courseNo: string) => (moodle.courses as unknown as MoodleCourse[]).find((course) => course.courseNo === courseNo);

/** How much of each kind a course has in Moodle. */
export function countsOf(courseNo: string): Counts | undefined {
  const course = courseIn(courseNo);
  if (!course) return;
  const { announcements = [], forums = [], materials = [], assignments = [], grades = [], members = [] } = course;
  const talks = forums.flatMap(({ discussions }) => discussions);
  return {
    announcements: { count: announcements.length, hasUnread: announcements.some(({ unread }) => unread) },
    // A folder and what is in it.
    materials: { count: materials.flatMap(({ items }) => items.flatMap((item) => [item, ...(item.files ?? [])])).length },
    assignments: { count: assignments.length },
    // The course's own total is no grade of it.
    grades: { count: grades.filter(({ type }) => type !== 'course').length },
    members: { count: members.length },
    forums: { count: talks.length, hasUnread: talks.some(({ posts }) => posts.some(({ unread }) => unread)) },
  };
}

/** The teacher's words on the course, without their form. One that only repeats the course code says nothing. */
export function summaryOf(courseNo: string, locale: Locale): string {
  const words = text(courseIn(courseNo)?.summary, locale).replace(/<\/?(?:em|strong)>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return words === courseNo ? '' : words;
}
