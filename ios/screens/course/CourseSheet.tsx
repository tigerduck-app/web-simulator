import { lazy, useEffect } from 'react';
import type { DemoCourse } from '../../lib/demo';
import type { Meeting } from '../../lib/schedule';
import { NavStack } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';

const load = () => import('./CoursePage');
const CoursePage = lazy(load);

/** Opens a course's sheet; `meeting` is the class it was opened from, whose changes its cards show. */
export function useOpenCourse(): (course: DemoCourse, meeting?: Meeting) => void {
  const { sheet } = useOverlays();
  useEffect(() => void load(), []);
  return (course, meeting) => sheet(<NavStack root={<CoursePage course={course} meeting={meeting} />} />, { detents: ['medium', 'large'], flicks: true });
}
