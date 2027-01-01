import { createContext, type ReactNode } from 'react';
import type { DemoCourse } from '../../lib/demo';
import { later } from '../../lib/later';
import type { Meeting } from '../../lib/schedule';
import { NavStack } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';

const CoursePage = later(() => import('./CoursePage').then((module) => module.default));

/** What the sheet calls its course, where that is not the class table's name for it. */
export const SheetCourseName = createContext<string | undefined>(undefined);

/** Opens the sheet of a course, on a page that draws a `CourseBody`. */
export function useCourseSheet(): (page: ReactNode, name?: string) => void {
  const { sheet } = useOverlays();
  return (page, name) => sheet(<SheetCourseName value={name}><NavStack root={page} /></SheetCourseName>, { detents: ['medium', 'large'], flicks: true });
}

/** Opens a course of the class table; `meeting` is the class it was opened from, whose changes its cards show. */
export function useOpenCourse(): (course: DemoCourse, meeting?: Meeting) => void {
  const open = useCourseSheet();
  return (course, meeting) => open(<CoursePage course={course} meeting={meeting} />);
}
