import { useEffect, useState } from 'react';
import type { MoodleCourse } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { useCardBody } from '../../lib/look';
import { useSettings } from '../../lib/settings';
import { dateTime, fullDateTime, listDate, spokenDateTime } from '../../lib/time';
import { useBrowser } from '../browser/Browser';
import { useReadsInbox } from '../inbox/items';
import { Avatar } from '../../ui/Avatar';
import { HEADLINE, setLine } from '../../ui/Lines';
import { UnreadDot } from '../../ui/controls';
import { ContextMenu } from '../../ui/ContextMenu';
import { refreshed } from '../../ui/Page';
import { Icon, sf } from '../../ui/Icon';
import { useNav } from '../../ui/NavStack';
import { Pressable } from '../../ui/Pressable';
import { NothingFound } from '../../ui/NothingFound';
import { MemberPage } from './MembersPage';
import { announcementsOf, forumsOf, isUnread, memberOf, moodlePage, plainText, ReadDiscussions, spokenLong, threadOf, type Discussion, type Forum, type Post } from './moodle';
import { Clamped, CountRow, FILE_INSET, FileRow, fileRows, MoodleArticle, MoodleList, MoodleText, OPEN_ICON, Rows, Title, Wrapped } from './parts';

const discussionPage = (id: number) => moodlePage(`/mod/forum/discuss.php?d=${id}`);

export function AnnouncementsPage({ course }: { course: MoodleCourse }) {
  const { t, locale } = useLocale();
  return (
    <DiscussionList
      title={t('feature_announcements')}
      page={moodlePage(`/mod/forum/view.php?id=${course.moodleId * 10 + 2}`)}
      discussions={announcementsOf(course, locale)}
      open={(discussion) => <AnnouncementPage discussion={discussion} course={course} from={t('feature_announcements')} />}
    />
  );
}

/** The forums of a course that has more than one. */
export function ForumsPage({ course }: { course: MoodleCourse }) {
  const { t, locale } = useLocale();
  const nav = useNav();
  const [read] = ReadDiscussions.useValue();
  return (
    <MoodleList title={t('course_detail_forums_label')} page={moodlePage(`/mod/forum/index.php?id=${course.moodleId}`)}>
      <Rows>
        {forumsOf(course, locale).map((forum) => ({
          key: forum.id,
          inset: FILE_INSET,
          row: <CountRow icon={sf('bubble.left.and.bubble.right')} title={forum.name} subtitle={forum.intro} count={forum.discussions.length} unread={isUnread(forum.discussions, read)} onClick={() => nav.push(<ForumPage forum={forum} from={t('course_detail_forums_label')} />)} />,
        }))}
      </Rows>
    </MoodleList>
  );
}

export const ForumPage = ({ forum: { id, name, discussions }, from }: { forum: Forum; from?: string }) => (
  <DiscussionList title={name} from={from} page={moodlePage(`/mod/forum/view.php?id=${id}`)} discussions={discussions} open={(discussion) => <DiscussionPage discussion={discussion} from={name} />} footer />
);

function DiscussionList({ title, from, page, discussions, open, footer }: {
  title: string;
  from?: string;
  page: string;
  discussions: Discussion[];
  open: (discussion: Discussion) => React.ReactNode;
  footer?: boolean;
}) {
  const nav = useNav();
  const browse = useBrowser();
  const { t } = useLocale();
  const [query, setQuery] = useState('');
  const [read] = ReadDiscussions.useValue();
  const needle = query.trim().toLowerCase();
  const shown = discussions.filter((discussion) => [discussion.title, plainText(discussion.posts[0].html), discussion.posts[0].author].some((field) => field.toLowerCase().includes(needle)));
  return (
    <MoodleList className="discussions-list" title={title} from={from} page={page} search={{ query, onChange: setQuery }}>
      {needle && !shown.length ? <NothingFound query={query.trim()} /> : null}
      {shown.map((discussion) => (
        <div key={discussion.id} className="discussion-cell">
          <ContextMenu part=".discussion-card" sections={() => [{ items: [{ label: t('action_open_in_moodle'), icon: OPEN_ICON, onSelect: () => browse(discussionPage(discussion.id)) }] }]}>
            <DiscussionCard
              discussion={{ ...discussion, unread: discussion.unread && !read.has(discussion.id) }}
              footer={footer}
              onClick={() => nav.push(open(discussion))}
            />
          </ContextMenu>
        </div>
      ))}
    </MoodleList>
  );
}

function DiscussionCard({ discussion, footer, onClick }: { discussion: Discussion; footer?: boolean; onClick: () => void }) {
  const { t, locale } = useLocale();
  const body = useCardBody();
  const [first] = discussion.posts;
  const preview = plainText(first.html);
  const replies = discussion.posts.length - 1;
  const spoken = [
    discussion.unread && t('bulletin_unread_dot_label'),
    discussion.pinned && t('course_forum_pinned'),
    discussion.title,
    spokenLong(footer ? discussion.modified : first.created, locale),
    preview,
    first.files.length > 0 && t('school_mail_attachments'),
    footer && first.author,
    footer && replies > 0 && `${t('school_mail_reply')} ${replies}`,
  ].filter(Boolean).join(', ');
  return (
    <Pressable className="discussion-slot" aria-label={spoken} onClick={onClick}>
      <span className="card discussion-card">
        <span className="discussion-first">
          <span className="discussion-title">
            {discussion.unread ? <UnreadDot /> : null}
            {discussion.pinned ? <Icon className="discussion-pin" name={sf('pin.fill')} size={12} /> : null}
            <Clamped key={String(discussion.unread)} className={discussion.unread ? 'semibold' : ''}>{discussion.title}</Clamped>
          </span>
          <span className="discussion-time caption secondary digits">
            {first.files.length ? <Icon name={sf('paperclip')} size={12} /> : null}
            {listDate(footer ? discussion.modified : first.created)}
          </span>
        </span>
        {preview ? <Clamped key={body} className={`secondary ${body}`}>{preview}</Clamped> : null}
        {footer ? (
          <span className="discussion-footer caption secondary">
            <Avatar name={first.author} studentId={first.studentId} size={18} />
            <span className="one-line">{setLine(first.author)}</span>
            {replies > 0 ? (
              <span className="discussion-replies digits"><Icon name={sf('bubble.left')} size={12} />{replies}</span>
            ) : null}
          </span>
        ) : null}
      </span>
    </Pressable>
  );
}

/** Marks the discussion read once its page is there. */
function useReading(discussion: Discussion): boolean {
  const [read, setRead] = ReadDiscussions.useValue();
  const [unread] = useState(discussion.unread && !read.has(discussion.id));
  useEffect(() => setRead((all) => (all.has(discussion.id) ? all : new Set(all).add(discussion.id))), [discussion.id, setRead]);
  return unread;
}

export function AnnouncementPage({ discussion, course, from }: { discussion: Discussion; course: MoodleCourse; from: string }) {
  const { t, locale } = useLocale();
  const nav = useNav();
  const { settings } = useSettings();
  const [post] = discussion.posts;
  const author = course.members?.find((member) => member.id === post.authorId);
  const page = discussionPage(discussion.id);
  useReading(discussion);
  useReadsInbox(['announcement'], discussion.id);
  return (
    <MoodleArticle page={page} from={from}>
      <div className="article-author">
        <Avatar name={post.author} studentId={post.studentId} size={24} />
        {author ? (
          <Pressable className="footnote semibold accent one-line" onClick={() => nav.push(<MemberPage member={memberOf(author, locale, settings.guessDepartments)} course={course} />)}>{post.author}</Pressable>
        ) : (
          <span className="footnote semibold accent one-line">{setLine(post.author, HEADLINE)}</span>
        )}
        <span className="article-date caption secondary digits" aria-label={spokenDateTime(post.created, locale)}>{fullDateTime(post.created)}</span>
      </div>
      <Title className="title-2 bold">{discussion.title}</Title>
      <i className="moodle-line" />
      <MoodleText html={post.html} />
      {post.files.length ? (
        <section className="article-files">
          <h2 className="headline">{t('school_mail_attachments')}</h2>
          <Rows>{fileRows(post.files, `post-${post.id}`, page, post.created)}</Rows>
        </section>
      ) : null}
    </MoodleArticle>
  );
}

function DiscussionPage({ discussion, from }: { discussion: Discussion; from: string }) {
  const unread = useReading(discussion);
  const page = discussionPage(discussion.id);
  return (
    <MoodleArticle page={page} from={from} className="lazy discussion" onRefresh={refreshed}>
      {threadOf(discussion.posts).map(({ post, depth, replyingTo }) => (
        <div key={post.id} className="post-slot" style={{ paddingLeft: depth * 16 }}>
          {Array.from({ length: depth }, (_, level) => <i key={level} className="post-guide" style={{ left: 7.5 + level * 16 }} />)}
          <PostCard post={post} title={depth === 0 ? discussion.title : undefined} unread={unread && post.unread} replyingTo={replyingTo} page={page} />
        </div>
      ))}
    </MoodleArticle>
  );
}

function PostCard({ post, title, unread, replyingTo, page }: { post: Post; title?: string; unread: boolean; replyingTo?: string; page: string }) {
  const { t } = useLocale();
  const owner = `post-${post.id}`;
  return (
    <article className="card post">
      <div className="post-text" data-first={title === undefined ? undefined : ''}>
        <div className="post-head">
          <Avatar name={post.author} studentId={post.studentId} size={32} />
          <span className="subheadline semibold one-line">{setLine(post.author, HEADLINE)}</span>
          {unread ? <UnreadDot /> : null}
          <span className="article-date caption secondary digits">{dateTime(post.created)}</span>
        </div>
        {title === undefined ? null : <Title className="title-3 semibold">{title}</Title>}
        {replyingTo ? (
          <span className="post-answers caption secondary" aria-label={`${t('school_mail_reply')} ${replyingTo}`}>
            <Icon name={sf('arrowshape.turn.up.left')} size={12} />
            <span className="one-line">{setLine(replyingTo)}</span>
          </span>
        ) : null}
        {post.deleted ? <Wrapped className="post-deleted">{plainText(post.html)}</Wrapped> : <MoodleText html={post.html} />}
      </div>
      {post.deleted ? null : post.files.map((file) => (
        <div key={file.name}>
          <i className="moodle-line" style={{ marginLeft: 56 }} />
          <FileRow item={{ file, owner }} created={post.created} page={page} />
        </div>
      ))}
    </article>
  );
}
