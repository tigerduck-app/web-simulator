import { demo, demoCourse, demoTime, moodleCourse, text, type MoodleAssignment } from './demo';
import type { Locale } from './i18n';
import { useEffect } from 'react';
import { phoneState, withMark } from './phoneState';

export interface Assignment {
  id: string;
  title: string;
  courseNo: string;
  courseName: string;
  due: number;
  submitted: boolean;
  moodle?: MoodleAssignment;
}

export function assignments(locale: Locale): Assignment[] {
  return (demo.assignments ?? [])
    .flatMap((a): Assignment[] => {
      const due = demoTime(a.due);
      if (due === null) return [];
      const course = demoCourse(a.courseNo);
      return [{
        id: a.id,
        title: text(a.title, locale),
        courseNo: a.courseNo,
        courseName: text(course?.name ?? a.courseName, locale) || a.courseNo,
        due,
        submitted: a.completed ?? false,
        moodle: moodleCourse(a.courseNo)?.assignments?.find((m) => String(m.id) === a.id),
      }];
    })
    .sort((a, b) => a.due - b.due);
}

/** The assignments the student ignores. */
export const IgnoredAssignments = phoneState<ReadonlySet<string>>('IgnoredAssignments', () => new Set());
/** The assignments whose submission the phone has read from Moodle: of the others Home does not know whether they were late. */
export const ReadSubmissions = phoneState<ReadonlySet<string>>('ReadSubmissions', () => new Set());
export function useReadsSubmission(id: string): void {
  const [, setRead] = ReadSubmissions.useValue();
  useEffect(() => setRead((all) => (all.has(id) ? all : withMark(all, id, true))), [id, setRead]);
}
/** The courses whose assignments the student ignores. */
export const IgnoredCourses = phoneState<ReadonlySet<string>>('IgnoredCourses', () => new Set());
