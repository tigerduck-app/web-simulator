import { useState } from 'react';
import { assignments } from '../../lib/assignments';
import { moodleCourse } from '../../lib/demo';
import { k, useLocale } from '../../lib/i18n';
import { later } from '../../lib/later';
import { listDate, spokenListDate } from '../../lib/time';
import { EmptyState } from '../../ui/EmptyState';
import { sf, StackedIcon, type Symbol } from '../../ui/Icon';
import { LinesSpan, setLine } from '../../ui/Lines';
import { useJoined } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { Page, refreshed } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SwipeRow } from '../../ui/SwipeRow';
import { UnreadFilter } from '../../ui/UnreadFilter';
import { useClassTables } from '../classtable/tables';
import { AssignmentPage } from '../course/AssignmentPage';
import { AnnouncementPage } from '../course/DiscussionsPage';
import { announcementsOf } from '../course/moodle';
import { Back } from '../course/parts';
import { PenPalPage } from '../penpals/PenPalPage';
import { RequestsPage } from '../penpals/RequestsPage';
import { useInbox, type InboxItem, type InboxKind } from './items';
import './inbox.css';

const ScoresScreen = later(() => import('../scores/ScoresScreen').then((module) => module.default));

/** `name` is left out where the title alone tells. */
const KINDS: Record<InboxKind, { icon: Symbol; tint: string; name?: string }> = {
  announcement: { icon: sf('megaphone.fill', 'semibold'), tint: 'var(--tint-blue)', name: k('inbox_kind_announcement') },
  assignment: { icon: sf('book.fill', 'semibold'), tint: 'var(--tint-orange)', name: k('inbox_kind_assignment') },
  graded: { icon: sf('checkmark.seal.fill', 'semibold'), tint: 'var(--tint-green)', name: k('inbox_kind_graded') },
  termGrade: { icon: sf('graduationcap.fill', 'semibold'), tint: 'var(--tint-purple)', name: k('inbox_kind_term_grade') },
  penPalRequest: { icon: sf('person.badge.plus', 'semibold'), tint: 'var(--tint-cyan)' },
  penPalPaired: { icon: sf('person.2.fill', 'semibold'), tint: 'var(--tint-cyan)' },
};

/** The app's InboxView. */
export default function InboxScreen() {
  const { t, locale } = useLocale();
  const nav = useNav();
  const { items, hasUnread, setRead } = useInbox();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const shown = unreadOnly ? items.filter(({ isRead }) => !isRead) : items;

  const mark = (isRead: boolean, { id }: InboxItem) => setRead(isRead, (item) => item.id === id);
  const pageOf = ({ kind, of, course }: InboxItem) => {
    if (kind === 'termGrade') return <ScoresScreen from={t('inbox_title')} />;
    if (kind === 'penPalRequest') return <RequestsPage />;
    if (kind === 'penPalPaired') return <PenPalPage id={of} />;
    if (kind !== 'announcement') return <AssignmentPage assignment={assignments(locale).find(({ id }) => id === of)!} from={t('inbox_title')} atGrade={kind === 'graded'} />;
    const moodle = moodleCourse(course!.courseNo)!;
    return <AnnouncementPage from={t('inbox_title')} course={moodle} discussion={announcementsOf(moodle, locale).find(({ id }) => String(id) === of)!} />;
  };

  return (
    <Page
      title={t('inbox_title')}
      leading={<Back to={t('feature_home')} />}
      rowsSwipeRight
      onRefresh={refreshed}
      trailing={
        <UnreadFilter
          on={unreadOnly}
          onToggle={() => setUnreadOnly(!unreadOnly)}
          label={t('inbox_show_unread_only_action')}
          readAllLabel={t('inbox_mark_all_read_action')}
          readAll={hasUnread ? () => setRead(true, () => true) : undefined}
        />
      }
    >
      {shown.map((item) => (
        <SwipeRow
          key={item.id}
          className="inbox-row"
          leading={[{
            label: t(item.isRead ? k('inbox_mark_as_unread_action') : k('inbox_mark_as_read_action')),
            icon: item.isRead ? sf('envelope.badge.fill') : sf('envelope.open.fill'),
            color: 'var(--accent)',
            onSelect: () => mark(!item.isRead, item),
          }]}
        >
          <InboxRow item={item} onClick={() => {
            mark(true, item);
            nav.push(pageOf(item));
          }} />
        </SwipeRow>
      ))}
      {shown.length ? null : <EmptyState icon={sf('bell')} title={t(unreadOnly ? k('inbox_no_unread_title') : k('inbox_empty_title'))} height={200} />}
    </Page>
  );
}

function InboxRow({ item, onClick }: { item: InboxItem; onClick: () => void }) {
  const { t, locale } = useLocale();
  const { names } = useClassTables();
  const joined = useJoined();
  const { icon, tint, name } = KINDS[item.kind];
  const course = item.course && (names[item.course.courseNo]?.[locale] ?? item.course.name);
  const subtitle = [name && t(name), course, item.detail].filter(Boolean).join(' · ');
  return (
    <Pressable
      press="card"
      className="inbox-item card"
      data-read={item.isRead ? '' : undefined}
      aria-label={joined(item.title, spokenListDate(item.date, locale), subtitle, item.isRead ? undefined : t('inbox_unread_label'))}
      onClick={onClick}
    >
      <span className="inbox-icon" style={{ color: tint, background: `rgb(from ${tint} r g b / 0.12)` }}><StackedIcon name={icon} size={15} /></span>
      <span className="inbox-first">
        <LinesSpan className="inbox-title headline">{item.title}</LinesSpan>
        <span className="caption secondary digits">{listDate(item.date)}</span>
      </span>
      <span className="inbox-second">
        <span className="subheadline secondary one-line">{setLine(subtitle)}</span>
        {item.isRead ? null : <i className="unread-dot" />}
      </span>
    </Pressable>
  );
}
