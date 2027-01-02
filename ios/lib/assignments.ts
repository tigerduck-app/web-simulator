import { demo, demoCourse, demoTime, moodleCourse, text, type MoodleAssignment } from './demo';
import type { Locale } from './i18n';
import { phoneState } from './phoneState';

export interface Assignment {
  id: string;
  title: string;
  courseNo: string;
  courseName: string;
  due: number;
  submitted: boolean;
  /** When it was handed in, if it was. */
  submittedAt: number | null;
  moodle?: MoodleAssignment;
}

export function assignments(locale: Locale): Assignment[] {
  return (demo.assignments ?? [])
    .flatMap((a): Assignment[] => {
      const due = demoTime(a.due);
      if (due === null) return [];
      const course = demoCourse(a.courseNo);
      const moodle = moodleCourse(a.courseNo)?.assignments?.find((m) => String(m.id) === a.id);
      const submitted = a.completed ?? false;
      return [{
        id: a.id,
        title: text(a.title, locale),
        courseNo: a.courseNo,
        courseName: text(course?.name ?? a.courseName, locale) || a.courseNo,
        due,
        submitted,
        submittedAt: submitted ? demoTime(moodle?.submission?.time) : null,
        moodle,
      }];
    })
    .sort((a, b) => a.due - b.due);
}

/** The assignments the student ignores. */
export const IgnoredAssignments = phoneState<ReadonlySet<string>>('IgnoredAssignments', () => new Set());
/** The courses whose assignments the student ignores. */
export const IgnoredCourses = phoneState<ReadonlySet<string>>('IgnoredCourses', () => new Set());
