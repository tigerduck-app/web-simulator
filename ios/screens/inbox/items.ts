import { useEffect, useMemo } from 'react';
import { assignments } from '../../lib/assignments';
import { demo, demoCourse, demoTime, text } from '../../lib/demo';
import { useLocale, type Locale, type Translate } from '../../lib/i18n';
import { phoneState } from '../../lib/phoneState';
import { DAY_MS } from '../../lib/time';
import { penPalData, useClassTables } from '../classtable/tables';
import { usePenPalRequests, type PenPalRequest } from '../penpals/requests';

export type InboxKind = 'announcement' | 'assignment' | 'graded' | 'termGrade' | 'penPalRequest' | 'penPalPaired';

export interface InboxItem {
  id: string;
  kind: InboxKind;
  /** What it tells of: a discussion's, an assignment's or a student's ID, or a course's number. */
  of: string;
  title: string;
  course?: { courseNo: string; name: string };
  detail?: string;
  date: number;
  isRead: boolean;
}

/** The app lists what there is when it starts. What is older than three days is no news then. */
const STARTED = Date.now();
const NEWS_MS = 3 * DAY_MS;
/** A demo assignment was given a week before it is due. */
const GIVEN_MS = 7 * DAY_MS;

const itemOf = (kind: InboxKind, of: string | number, rest: Omit<InboxItem, 'id' | 'kind' | 'of' | 'isRead'>, isRead = false): InboxItem => ({ id: `${kind}-${of}`, kind, of: String(of), ...rest, isRead });

function onMoodle(locale: Locale): InboxItem[] {
  const rows = new Map(assignments(locale).map((row) => [row.id, row]));
  return (demo.moodle?.courses ?? []).flatMap(({ courseNo, announcements = [], assignments: given = [] }) => {
    const course = { courseNo, name: text(demoCourse(courseNo)?.name, locale) };
    const item = (kind: InboxKind, of: number, title: string, date: number) => itemOf(kind, of, { title, course, date }, STARTED - date > NEWS_MS);
    return [
      ...announcements.map(({ id, title, created }) => item('announcement', id, text(title, locale), demoTime(created)!)),
      ...given.flatMap(({ id, submission }) => {
        const row = rows.get(String(id));
        if (!row) return [];
        const graded = demoTime(submission?.grade?.gradedAt);
        return [item('assignment', id, row.title, row.due - GIVEN_MS), ...(graded === null ? [] : [item('graded', id, row.title, graded)])];
      }),
    ];
  }).filter(({ date }) => date <= STARTED);
}

function termGrades(locale: Locale, t: Translate): InboxItem[] {
  const given = demo.scores?.terms?.find(({ termsAgo }) => termsAgo === 0)?.courses ?? [];
  return given.flatMap(({ code, name, grade, status, gradedAt }) => {
    const date = demoTime(gradedAt);
    return date === null ? [] : [itemOf('termGrade', code, { title: text(name, locale), detail: status === 'passed' ? t('score_grade_passed') : grade, date })];
  });
}

const requested = (requests: PenPalRequest[], t: Translate) => requests.filter(({ withdrawn }) => !withdrawn)
  .map(({ studentId, name, date }) => itemOf('penPalRequest', studentId, { title: t('notification_pen_pal_request', name ?? studentId), detail: studentId, date }));

/** Those that another student's step made. */
const paired = (ids: string[], locale: Locale, t: Translate) => ids.map(penPalData).filter((penPal) => penPal?.pairedByMe === false)
  .map((penPal) => itemOf('penPalPaired', penPal!.studentId, { title: t('notification_pen_pal_paired', text(penPal!.name, locale)), detail: penPal!.studentId, date: demoTime(penPal!.pairedAt)! }));

/** What the student has marked, or opened, by its ID. */
export const InboxMarks = phoneState<ReadonlyMap<string, boolean>>('InboxMarks', () => new Map());

/** The app's InboxStore. */
export function useInbox() {
  const { locale, t } = useLocale();
  const { received } = usePenPalRequests();
  const { people } = useClassTables();
  const [marks, setMarks] = InboxMarks.useValue();
  const listed = useMemo(
    () => [...requested(received, t), ...paired(people.filter(({ isPenPal }) => isPenPal).map(({ id }) => id), locale, t), ...termGrades(locale, t), ...onMoodle(locale)]
      .sort((a, b) => b.date - a.date || (a.title < b.title ? -1 : 1)),
    [received, people, locale, t],
  );
  const items = useMemo(() => listed.map((item) => ({ ...item, isRead: marks.get(item.id) ?? item.isRead })), [listed, marks]);
  return {
    items,
    hasUnread: items.some(({ isRead }) => !isRead),
    setRead: (isRead: boolean, which: (item: InboxItem) => boolean) => setMarks((all) => new Map([...all, ...listed.filter(which).map(({ id }) => [id, isRead] as const)])),
  };
}

/** For a page that shows what the inbox tells of: marks that read once the page is there. */
export function useReadsInbox(kinds: InboxKind[], of?: string | number) {
  const { setRead } = useInbox();
  useEffect(() => setRead(true, (item) => kinds.includes(item.kind) && (of === undefined || item.of === String(of))), [of]);
}
