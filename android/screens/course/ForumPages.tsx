import { useEffect, useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { useTextLink } from '../../lib/link';
import { useNav } from '../../lib/nav';
import { MINUTE_MS, useNow } from '../../lib/time';
import { icon, Icon } from '../../ui/Icon';
import { Rich } from '../../ui/Rich';
import { Text } from '../../ui/Text';
import { DiscussionCard } from './AnnouncementPages';
import { dateTime, forumsOf, placeIn, plainText, postDate, threadOf, type ThreadEntry } from './moodle';
import { ArticlePage, Avatar, FileRow, MoodlePage, useCourse } from './parts';
import { useMoodle } from './state';

function useForum(id: number) {
  const { locale } = useLocale();
  const { course } = useCourse();
  const { read } = useMoodle();
  const now = useNow(MINUTE_MS);
  return { now, forum: forumsOf(course, locale, now, read).find((forum) => forum.id === id)! };
}

/** A forum's discussions (MoodleForumScreen). A course with one forum, as the demo's, opens it straight from its row. */
export function ForumPage() {
  const { push } = useNav();
  const { courseNo, ids: [id] } = useCourse();
  const { now, forum } = useForum(id);
  return (
    <MoodlePage title={forum.name} path={`/mod/forum/view.php?id=${forum.id}`}>
      <div className="moodle-list">
        {forum.discussions.map((one) => <DiscussionCard key={one.id} discussion={one} at={one.modified} now={now} hasFoot onOpen={() => push('course/thread', placeIn(courseNo, id, one.id))} />)}
      </div>
    </MoodlePage>
  );
}

/** A discussion with every answer in it (MoodleDiscussionScreen). It is read from then on, but what was unread keeps its dot while the page is open. */
export function ThreadPage() {
  const { open } = useMoodle();
  const { ids: [forumId, id] } = useCourse();
  const { now, forum } = useForum(forumId);
  const { title, posts } = forum.discussions.find((one) => one.id === id)!;
  const [unread] = useState(() => new Set(posts.filter(({ isUnread }) => isUnread).map((post) => post.id)));
  useEffect(() => open(id), [id]);
  return <ArticlePage path={`/mod/forum/discuss.php?d=${id}`}><div className="thread">{threadOf(posts).map((entry) => <PostCard key={entry.post.id} entry={entry} title={title} of={id} isUnread={unread.has(entry.post.id)} now={now} />)}</div></ArticlePage>;
}

function PostCard({ entry: { post, depth, answers }, title, of, isUnread, now }: { entry: ThreadEntry; title: string; /** The discussion it is in. */ of: number; isUnread: boolean; now: number }) {
  const { t } = useLocale();
  const openLink = useTextLink();
  const { id, author, created, html, files, isDeleted } = post;
  return (
    <div className="post" style={{ '--depth': depth } as React.CSSProperties}>
      {Array.from({ length: depth }, (_, level) => <i key={level} className="post-guide" style={{ left: level * 16 + 22 / 3 }} />)}
      <div className="moodle-card">
        <div className={`post-words ${depth ? '' : 'first'}`}>
          <div className="post-head" aria-label={[author, isUnread && t('bulletin_unread_dot_label'), dateTime(created)].filter(Boolean).join(', ')}>
            <Avatar name={author} size={32} />
            <Text of="title-small" className="cut">{author}</Text>
            {isUnread ? <i className="unread-dot" /> : null}
            <Text of="label-medium" className="faint post-date">{postDate(created, now)}</Text>
          </div>
          {depth ? null : <Text of="title-large-semibold" className="lines">{title}</Text>}
          {answers ? <div className="post-answers faint" aria-label={`${t('school_mail_reply')} ${answers}`}><Icon name={icon('automirrored/filled/Reply')} size={14} /><Text of="label-medium" className="cut">{answers}</Text></div> : null}
          {isDeleted ? <Text of="body-large" className="lines faint deleted">{plainText(html)}</Text> : <Rich html={html} onLink={openLink} />}
        </div>
        {isDeleted ? null : files.map((file, i) => <FileRow key={i} file={file} path={`/mod/forum/discuss.php?d=${of}`} owner={`p${id}`} posted={created} />)}
      </div>
    </div>
  );
}
