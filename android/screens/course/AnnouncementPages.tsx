import { useEffect } from 'react';
import { useLocale } from '../../lib/i18n';
import { useMoodleSite, useTextLink } from '../../lib/link';
import { useNav } from '../../lib/nav';
import { MINUTE_MS, useNow } from '../../lib/time';
import { icon, Icon } from '../../ui/Icon';
import { Paragraph } from '../../ui/Paragraph';
import { Pressable } from '../../ui/Pressable';
import { Rich } from '../../ui/Rich';
import { Text } from '../../ui/Text';
import { announcementsOf, dateTime, listDate, memberIn, placeIn, plainText, type Discussion } from './moodle';
import { ArticlePage, Avatar, Files, Held, MoodlePage, useCourse } from './parts';
import { useMoodle } from './state';

/** A course's announcements (MoodleAnnouncementsScreen). */
export function AnnouncementsPage() {
  const { t, locale } = useLocale();
  const { push } = useNav();
  const { courseNo, course } = useCourse();
  const { read } = useMoodle();
  const now = useNow(MINUTE_MS);
  return (
    <MoodlePage title={t('feature_announcements')} path={`/mod/forum/index.php?id=${course.moodleId}`}>
      <div className="moodle-list">
        {announcementsOf(course, locale, now, read).map((one) => <DiscussionCard key={one.id} discussion={one} at={one.created} now={now} onOpen={() => push('course/announcement', placeIn(courseNo, one.id))} />)}
      </div>
    </MoodlePage>
  );
}

/** A discussion in a list (MoodleDiscussionCard); in a forum's, with who began it and how many answered. */
export function DiscussionCard({ discussion, at, now, hasFoot, onOpen }: { discussion: Discussion; at: number; now: number; hasFoot?: boolean; onOpen: () => void }) {
  const { t } = useLocale();
  const openSite = useMoodleSite();
  const { title, isPinned, isUnread, posts: [first, ...replies] } = discussion;
  const words = plainText(first.html);
  const spoken = [
    isUnread && t('bulletin_unread_dot_label'), isPinned && t('course_forum_pinned'), title, dateTime(at), words, first.files.length > 0 && t('school_mail_attachments'), hasFoot && first.author, hasFoot && replies.length > 0 && `${t('school_mail_reply')} ${replies.length}`,
  ].filter(Boolean).join(', ');
  return (
    <Held className="discussion" label={spoken} onClick={onOpen} items={[{ label: t('action_open_in_moodle'), icon: icon('automirrored/filled/OpenInNew'), onSelect: () => openSite(`/mod/forum/discuss.php?d=${discussion.id}`) }]}>
      <span className="discussion-head">
        {isUnread ? <i className="unread-dot" /> : null}
        {isPinned ? <Icon name={icon('PushPin')} size={16} className="pinned" /> : null}
        <Text of={isUnread ? 'title-medium' : 'title-medium-regular'} className="two-lines">{title}</Text>
        {first.files.length ? <Icon name={icon('AttachFile')} size={16} className="faint clip" /> : null}
        <Text of="label-medium" className="faint discussion-date">{listDate(at, now)}</Text>
      </span>
      {words ? <Paragraph of="body-medium" className="faint" most={2}>{words}</Paragraph> : null}
      {hasFoot ? (
        <span className="discussion-foot faint">
          <Avatar name={first.author} size={18} /><Text of="label-medium" className="cut">{first.author}</Text>
          {replies.length ? <><Icon name={icon('automirrored/outlined/Chat')} size={14} /><Text of="label-medium">{String(replies.length)}</Text></> : null}
        </span>
      ) : null}
    </Held>
  );
}

/** One announcement (MoodleAnnouncementScreen), which is read from then on. */
export function AnnouncementPage() {
  const { t, locale } = useLocale();
  const { push } = useNav();
  const { courseNo, course, ids: [id] } = useCourse();
  const { read, open } = useMoodle();
  const openLink = useTextLink();
  const now = useNow(MINUTE_MS);
  useEffect(() => open(id), [id]);
  const { title, created, posts: [{ author, authorId, html, files }] } = announcementsOf(course, locale, now, read).find((one) => one.id === id)!;
  const member = memberIn(course, authorId, locale);
  return (
    <ArticlePage path={`/mod/forum/discuss.php?d=${id}`}>
      <div className="byline">
        <Avatar name={author} size={28} />
        <div>{member ? <Pressable className="author" onClick={() => push('course/member', placeIn(courseNo, member.id))}><Text of="label-large">{author}</Text></Pressable> : <Text of="label-large">{author}</Text>}</div>
        <Text of="label-medium" className="faint">{dateTime(created)}</Text>
      </div>
      <Text of="headline-small-semibold" className="lines">{title}</Text>
      <hr />
      <Rich html={html} onLink={openLink} />
      {files.length ? <section className="article-part spaced"><Text of="title-small">{t('school_mail_attachments')}</Text><Files files={files} path={`/mod/forum/discuss.php?d=${id}`} owner={`p${id}`} posted={created} /></section> : null}
    </ArticlePage>
  );
}
