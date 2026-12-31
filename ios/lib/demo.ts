import type { Locale } from './i18n';
import raw from '../../demo/demo.json';
import { DAY_MS, parseDemoTime, taipei } from './time';

/** A demo.json field that is one string or a `{ zh, en }` pair. */
export type DemoText = string | { zh?: string; en?: string };

export interface DemoCourse {
  courseNo: string;
  name: DemoText;
  instructor?: DemoText;
  credits?: number;
  classroom?: string;
  /** What the student calls it. */
  customName?: DemoText;
  /** Who takes it, of how many. */
  students?: number;
  capacity?: number;
  /** The course search's letters. */
  dimension?: string;
  allYear?: string;
  requireOption?: string;
  /** On the table, though the student has left it. */
  withdrawn?: boolean;
  colorHex?: string;
  /** Weekday ("1" is Monday) to period ids. */
  schedule?: Record<string, string[]>;
  /** `weekday-period` to the room that meeting uses instead. */
  classroomMap?: Record<string, string>;
}

export interface DemoClassmate {
  studentId: string;
  nickname: DemoText;
  courses?: DemoCourse[];
}

/** What one student lets another see, as the backend writes it. */
export type Shared = 'latest_class_table' | 'past_class_tables' | 'clubs' | 'assignments';
export type Allows = Record<Shared, boolean>;

/** Without `courses` a pen pal shares no class table; a switch left out is on. */
export interface DemoPenPal {
  studentId: string;
  name: DemoText;
  nickname?: DemoText;
  placement?: 'rotation' | 'longPressMenu' | 'other';
  pairedAt: string;
  pairedByMe?: boolean;
  pausedBy?: string;
  allowsMe?: Allows;
  iAllow?: Allows;
  courses?: DemoCourse[];
  clubs?: { id: number; colorHex?: string }[];
  assignments?: { id: number; courseNo: string; title: DemoText; due: string; description?: DemoText }[];
}

export interface DemoPenPalRequest {
  studentId: string;
  /** Left out on one sent by student ID, which names nobody. */
  name?: DemoText;
  date: string;
  withdrawn?: boolean;
}

export interface DemoAssignment {
  id: string;
  courseNo: string;
  courseName?: DemoText;
  title: DemoText;
  due: string;
  completed?: boolean;
}

export interface DemoBulletin {
  id?: number;
  title: string;
  org?: string;
  summary?: string;
  tags?: string[];
  postedAt?: string;
}

export interface DemoCalendarEntry {
  id?: string;
  title: string;
  date: string;
  source?: string;
}

export interface DemoAddress {
  name?: DemoText;
  address: string;
}

export interface DemoMail {
  folder?: string;
  from: DemoAddress;
  to?: DemoAddress[];
  subject: DemoText;
  date: string;
  seen?: boolean;
  html?: DemoText;
  plain?: DemoText;
  /** Set by sync-demo, which leaves the HTML's images out. */
  remoteImages?: boolean;
  attachments?: { name: DemoText; type?: string; size?: number; body?: string }[];
}

export interface MoodleFile {
  name: string;
  size?: number;
  mime?: string;
  modified?: string;
  /** The file of demo/files that shows it, or what is in it when it is an archive. */
  body?: string;
  entries?: { name: string; size: number; modified: string; body: string }[];
}

export interface MoodlePost {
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

export interface MoodleAnnouncement {
  id: number;
  created: string;
  pinned?: boolean;
  unread?: boolean;
  author: DemoText;
  authorId?: number;
  title: DemoText;
  message: DemoText;
  attachments?: MoodleFile[];
}

export interface MoodleDiscussion {
  id: number;
  pinned?: boolean;
  title: DemoText;
  posts: MoodlePost[];
}

export interface MoodleForum {
  id: number;
  name: DemoText;
  intro?: DemoText;
  discussions?: MoodleDiscussion[];
}

export interface MoodleMaterialItem {
  id: number;
  type: string;
  name: DemoText;
  file?: MoodleFile;
  files?: MoodleFile[];
  url?: string;
  /** A label's text; its picture is `file`. */
  html?: DemoText;
}

export interface MoodleSection {
  id: number;
  name: DemoText;
  summary?: DemoText;
  items?: MoodleMaterialItem[];
}

export interface MoodleGrade {
  name?: DemoText;
  module?: string;
  cmid?: number;
  type?: string;
  grade?: string;
  max?: number;
  feedback?: DemoText;
}

export interface MoodleMember {
  id: number;
  name: DemoText;
  role?: string;
  idNumber?: string;
  email?: string;
  description?: DemoText;
  interests?: string[];
}

export interface MoodleAssignment {
  id: number;
  cmid?: number;
  intro?: DemoText;
  attachments?: MoodleFile[];
  teamSubmission?: boolean;
  /** Nothing is handed in on Moodle. */
  noSubmissions?: boolean;
  submission?: {
    status?: string;
    time?: string;
    text?: DemoText;
    files?: MoodleFile[];
    group?: { id: number; name: DemoText };
    comments?: { author: DemoText; time: string; content: DemoText }[];
    grade?: { grade?: string; gradedAt?: string; feedback?: DemoText };
  };
}

export interface MoodleCourse {
  courseNo: string;
  moodleId: number;
  fullname?: DemoText;
  summary?: DemoText;
  announcements?: MoodleAnnouncement[];
  forums?: MoodleForum[];
  materials?: MoodleSection[];
  grades?: MoodleGrade[];
  members?: MoodleMember[];
  assignments?: MoodleAssignment[];
}

/** A change of the school's course feed on the coming `weekday` (1 is Monday), counted from today. */
export interface DemoCourseChange {
  id: number;
  courseNo: string;
  kind: 'cancelled' | 'room' | 'start' | 'end' | 'note' | 'assessment' | 'online';
  weekday: number;
  periods?: string[];
  room?: string;
  /** `HH:mm`, of a class that begins or ends at another time. */
  start?: string;
  end?: string;
  note?: DemoText;
}

/** A club of the club directory; its activities fall on the coming `weekday`, as course changes do. */
export interface DemoClub {
  id: number;
  name: DemoText;
  attribute?: string;
  tagline?: DemoText | null;
  subscribed?: boolean;
  activities?: {
    id: number;
    name: DemoText;
    weekday: number;
    start: string;
    end: string;
    location?: DemoText;
    type?: string;
    content?: DemoText | null;
  }[];
}

/** The transcript of the current term and the regular ones before it, `termsAgo` counting back. */
export interface DemoScores {
  student?: DemoText;
  terms?: {
    termsAgo: number;
    semester?: DemoRank;
    cumulative?: DemoRank;
    courses?: DemoGrade[];
  }[];
}

/** `status` is `graded` and `creditType` `normal` when left out. `manualGrade` is what the student picked for a pending course. */
export interface DemoGrade {
  code: string;
  name: DemoText;
  credits?: number;
  creditType?: string;
  grade: string;
  status?: string;
  remark?: string;
  dimension?: string;
  distanceLearning?: boolean;
  manualGrade?: string;
  gradedAt?: string;
}

export interface DemoRank {
  classRank?: number;
  deptRank?: number;
  gpa?: number;
}

export interface DemoPortalEntry {
  category: string;
  name: DemoText;
  url: string;
}

export interface DemoEvaluations {
  courses: { courseNo: string; name: DemoText; teacher: DemoText; done?: boolean; withdrawn?: boolean }[];
  /** A question without options is answered in words. */
  questions: { section: DemoText; title: DemoText; options?: DemoText[] }[];
}

/** Moodle's own notification preferences, on or off for each way it can send them. */
export interface DemoMoodleNotifications {
  methods: { id: string; name: DemoText }[];
  components: { name: DemoText; preferences: { key: string; name: DemoText; enabled: string[] }[] }[];
}

export interface DemoData {
  /** The day the data was written as "today". */
  anchor: string;
  studentId: string;
  /** As the school's own page names it, in Chinese. */
  department?: string;
  mail?: { studentId?: string; displayName?: DemoText; messages?: DemoMail[] };
  libraryQr?: { content: string; modules?: string[] };
  courses?: DemoCourse[];
  /** Of the current term; `courses` does not list them. */
  withdrawnCourses?: DemoCourse[];
  pastTerms?: { termsAgo: number; courses: DemoCourse[] }[];
  classmates?: DemoClassmate[];
  penPals?: DemoPenPal[];
  penPalRequests?: { received: DemoPenPalRequest[]; sent: DemoPenPalRequest[] };
  assignments?: DemoAssignment[];
  bulletins?: DemoBulletin[];
  calendar?: DemoCalendarEntry[];
  moodle?: { ownMemberId?: number; courses?: MoodleCourse[]; notifications?: DemoMoodleNotifications };
  emptyClassroom?: {
    buildings?: Record<string, string>;
    classes?: { name: DemoText; teacher?: DemoText }[];
    rooms?: Record<string, Record<string, string>>;
  };
  informationSystem?: DemoPortalEntry[];
  courseEvaluations?: DemoEvaluations;
  courseChanges?: DemoCourseChange[];
  scores?: DemoScores;
  clubs?: DemoClub[];
}

const DAY_PREFIX = /^\d{4}-\d{2}-\d{2}/;
const dayNumber = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / DAY_MS;

/** The app's DemoFixture.shifted: every string that starts with a day moves by `days`, the rest kept. So are the `entries` of an archive, which the app reads from the file. */
export function shifted<T>(value: T, days: number): T {
  if (typeof value === 'string') {
    if (!DAY_PREFIX.test(value)) return value;
    return (new Date((dayNumber(value) + days) * DAY_MS).toISOString().slice(0, 10) + value.slice(10)) as T;
  }
  if (Array.isArray(value)) return value.map((inner) => shifted(inner, days)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, key === 'entries' ? inner : shifted(inner, days)])) as T;
  }
  return value;
}

const today = taipei(Date.now());
const days = Date.UTC(today.year, today.month - 1, today.day) / DAY_MS - dayNumber((raw as { anchor: string }).anchor);

/** The demo data, moved so that its anchor day is today in Taipei. */
export const demo = shifted(raw as unknown as DemoData, days);

export function text(value: DemoText | undefined, locale: Locale): string {
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  return (locale === 'zh' ? value.zh || value.en : value.en || value.zh) ?? '';
}

/** A demo.json time, already moved to today, in epoch milliseconds. */
export function demoTime(value: string | undefined): number | null {
  return parseDemoTime(value);
}

export function moodleCourse(courseNo: string): MoodleCourse | undefined {
  return demo.moodle?.courses?.find((course) => course.courseNo === courseNo);
}

export function demoCourse(courseNo: string): DemoCourse | undefined {
  return demo.courses?.find((course) => course.courseNo === courseNo);
}
