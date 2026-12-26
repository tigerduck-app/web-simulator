import type { ComponentType } from 'react';
import { usePlace, type Route } from '../../lib/nav';
import { AnnouncementPage, AnnouncementsPage } from './AnnouncementPages';
import { AssignmentPage, AssignmentsPage } from './AssignmentPages';
import { FilesPage, TextPage } from './FilePages';
import { ForumPage, ThreadPage } from './ForumPages';
import { GradesPage } from './GradesPage';
import { MemberPage, MembersPage } from './MemberPages';
import { PalAssignmentPage } from './PalAssignmentPage';

const PAGES: Partial<Record<Route, ComponentType>> = {
  assignment: AssignmentPage, 'course/announcements': AnnouncementsPage, 'course/announcement': AnnouncementPage, 'course/files': FilesPage, 'course/text': TextPage, 'course/assignments': AssignmentsPage, 'course/grades': GradesPage,
  'course/members': MembersPage, 'course/member': MemberPage, 'course/forum': ForumPage, 'course/thread': ThreadPage, 'course/pal-assignment': PalAssignmentPage,
};

/** The page behind a course that a route names. */
export function CoursePages() {
  const Page = PAGES[usePlace().route];
  return Page ? <Page /> : null;
}
