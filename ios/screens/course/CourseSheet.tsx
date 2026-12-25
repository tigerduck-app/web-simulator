import type { DemoCourse } from '../../lib/demo';
import { later } from '../../lib/later';
import type { Meeting } from '../../lib/schedule';
import { NavStack } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';

const CoursePage = later(() => import('./CoursePage').then((module) => module.default));

/** Opens a course's sheet; `meeting` is the class it was opened from, whose changes its cards show. */
export function useOpenCourse(): (course: DemoCourse, meeting?: Meeting) => void {
  const { sheet } = useOverlays();
  return (course, meeting) => sheet(<NavStack root={<CoursePage course={course} meeting={meeting} />} />, { detents: ['medium', 'large'], flicks: true });
}
