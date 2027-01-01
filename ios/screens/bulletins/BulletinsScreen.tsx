import { useLayoutEffect, useMemo, useState } from 'react';
import { demo, demoTime, text } from '../../lib/demo';
import { k, useLocale, type Locale } from '../../lib/i18n';
import { useCardBody } from '../../lib/look';
import { fullDate, shortDate, spokenDate, spokenShortDate } from '../../lib/time';
import { TintBadge, UnreadDot } from '../../ui/controls';
import { EmptyState } from '../../ui/EmptyState';
import { SearchField } from '../../ui/fields';
import { sf } from '../../ui/Icon';
import { setText } from '../../ui/Lines';
import { useNav } from '../../ui/NavStack';
import { Page, refreshed } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SwipeRow } from '../../ui/SwipeRow';
import { useJoined } from '../../ui/list';
import { UnreadFilter } from '../../ui/UnreadFilter';
import { ReadBulletins } from './read';
import './bulletins.css';

interface Bulletin {
  id: number;
  title: string;
  org: string;
  summary: string;
  tags: string[];
  posted: number;
}

const bulletinsIn = (locale: Locale): Bulletin[] =>
  (demo.bulletins ?? []).map((item, index) => ({
    id: index + 1,
    title: text(item.title, locale),
    org: text(item.org, locale),
    summary: text(item.summary, locale),
    tags: (item.tags ?? []).map((tag) => text(tag, locale)),
    posted: demoTime(item.postedAt)!,
  }));

export default function BulletinsScreen({ embedded }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const nav = useNav();
  const joined = useJoined();
  const [read, setRead] = ReadBulletins.useValue();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [query, setQuery] = useState('');
  const all = useMemo(() => bulletinsIn(locale), [locale]);

  const wanted = query.trim().toLowerCase();
  const found = all.filter(({ title, summary }) => title.toLowerCase().includes(wanted) || summary.toLowerCase().includes(wanted));
  const unread = found.filter(({ id }) => !read.has(id));
  const shown = unreadOnly ? unread : found;
  const mark = (ids: number[], isRead: boolean) => setRead((now) => new Set(isRead ? [...now, ...ids] : [...now].filter((id) => !ids.includes(id))));

  return (
    <Page
      title={t('feature_announcements')}
      hidesBack={embedded}
      rowsSwipeRight
      onRefresh={refreshed}
      hiddenSearch={<SearchField prompt={t('action_search')} value={query} onChange={setQuery} />}
      trailing={
        <UnreadFilter
          on={unreadOnly}
          onToggle={() => setUnreadOnly(!unreadOnly)}
          label={t('bulletin_show_unread_only_action')}
          readAllLabel={t('bulletin_mark_all_read_action')}
          readAll={unread.length ? () => mark(unread.map(({ id }) => id), true) : undefined}
        />
      }
    >
        {shown.length ? shown.map((bulletin) => {
          const isRead = read.has(bulletin.id);
          return (
            <SwipeRow
              key={bulletin.id}
              className="bulletin-row"
              leading={[{
                label: t(isRead ? k('bulletin_mark_as_unread_action') : k('bulletin_mark_as_read_action')),
                icon: isRead ? sf('envelope.badge.fill') : sf('envelope.open.fill'),
                color: 'var(--accent)',
                onSelect: () => mark([bulletin.id], !isRead),
              }]}
            >
              <Pressable
                press="card"
                className="bulletin card"
                aria-label={joined(isRead ? undefined : t('bulletin_unread_dot_label'), bulletin.org, spokenShortDate(bulletin.posted, locale), bulletin.title, bulletin.summary, ...bulletin.tags.map((tag) => `#${tag}`))}
                onClick={() => nav.push(<BulletinPage bulletin={bulletin} />)}
              >
                <Card bulletin={bulletin} isRead={isRead} />
              </Pressable>
            </SwipeRow>
          );
        }) : (
          <EmptyState
            icon={unreadOnly ? sf('envelope.open') : sf('tray')}
            title={t(unreadOnly ? k('bulletin_no_unread_title') : k('bulletin_no_bulletins_title'))}
            message={t('bulletin_no_match_message')}
            height={200}
          />
        )}
    </Page>
  );
}

function Card({ bulletin, isRead }: { bulletin: Bulletin; isRead: boolean }) {
  const body = useCardBody();
  return (
    <>
      <span className="bulletin-top">
        {isRead ? null : <UnreadDot />}
        <span className="bulletin-org subheadline semibold">{bulletin.org}</span>
        <span className="bulletin-date caption">{shortDate(bulletin.posted)}</span>
      </span>
      <span className="headline lines" style={{ fontWeight: isRead ? 400 : undefined }}>{setText(bulletin.title)}</span>
      <span key={body} className={`bulletin-summary ${body} lines`}>{setText(bulletin.summary)}</span>
      <span className="bulletin-tags caption-2">{bulletin.tags.map((tag) => <span key={tag}>#{tag}</span>)}</span>
    </>
  );
}

function BulletinPage({ bulletin }: { bulletin: Bulletin }) {
  const [, setRead] = ReadBulletins.useValue();
  useLayoutEffect(() => setRead((now) => new Set([...now, bulletin.id])), [bulletin.id, setRead]);
  const { locale } = useLocale();
  return (
    <Page title={bulletin.title} heading="none" hidesBack>
      <article className="bulletin-page">
        <div className="bulletin-meta">
          <span className="footnote semibold">{bulletin.org}</span>
          <span className="caption digits" aria-label={spokenDate(bulletin.posted, locale)}>{fullDate(bulletin.posted)}</span>
        </div>
        <h1 className="title-2 bold lines">{setText(bulletin.title)}</h1>
        <i className="hairline" />
        <p className="body lines">{setText(bulletin.summary)}</p>
        <footer>
          <i className="hairline" />
          <div>{bulletin.tags.map((tag) => <TintBadge key={tag} text={`#${tag}`} large />)}</div>
        </footer>
      </article>
    </Page>
  );
}
