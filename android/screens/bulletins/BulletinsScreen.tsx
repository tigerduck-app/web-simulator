import { useRef, useState } from 'react';
import { useFinger } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { useNav } from '../../lib/nav';
import { MINUTE_MS, monthDay, useNow } from '../../lib/time';
import { icon, Icon } from '../../ui/Icon';
import { Menu } from '../../ui/Menu';
import { TabPage } from '../../ui/Page';
import { Paragraph } from '../../ui/Paragraph';
import { Pressable } from '../../ui/Pressable';
import { useReveal } from '../../ui/reveal';
import { SearchField } from '../../ui/SearchList';
import { useSwipe } from '../../ui/swipe';
import { Text } from '../../ui/Text';
import { bulletinsOf, hasWords, useBulletins, type Bulletin } from './bulletins';

/** The school's bulletins (AnnouncementsScreen.kt). The demo account has no list of departments and categories to filter them by. */
export function BulletinsScreen() {
  const { t } = useLocale();
  const { push } = useNav();
  const { read, markRead } = useBulletins();
  const now = useNow(MINUTE_MS);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [isTyping, setTyping] = useState(false);
  const [menu, setMenu] = useState<'more' | 'unread'>();
  const [page, more, unread] = [useRef<HTMLElement>(null), useRef<HTMLButtonElement>(null), useRef<HTMLButtonElement>(null)];
  const hasSearch = useReveal(page, isTyping || query !== '');
  const { handlers, spent } = useFinger({ onHold: () => setMenu('unread') });
  const found = bulletinsOf(now).filter((one) => hasWords(one, query));
  const shown = found.filter(({ id }) => !unreadOnly || !read.has(id));
  const close = () => setMenu(undefined);
  return (
    <TabPage
      ref={page} title={t('feature_announcements')} className="bulletins"
      actions={<>
        <Pressable ref={unread} className="icon-button plain" role="switch" aria-checked={unreadOnly} aria-label={t('bulletin_show_unread_only_action')} {...handlers} onClick={() => spent.current || setUnreadOnly(!unreadOnly)}><Icon name={unreadOnly ? icon('FilterAlt') : icon('FilterAltOff')} /></Pressable>
        <Menu isOpen={menu === 'unread'} from={unread} onClose={close} sections={[[{ label: t('bulletin_mark_all_read_action'), icon: icon('DoneAll'), isOff: found.every(({ id }) => read.has(id)), onSelect: () => markRead(found.map(({ id }) => id)) }]]} />
        <Pressable ref={more} className="icon-button" aria-label={t('action_more_actions')} aria-expanded={menu === 'more'} onClick={() => setMenu('more')}><Icon name={icon('MoreVert')} /></Pressable>
        <Menu isOpen={menu === 'more'} from={more} onClose={close} sections={[[{ label: t('action_settings'), icon: icon('Settings'), onSelect: () => push('settings/bulletins') }]]} />
      </>}
    >
      {hasSearch ? <SearchField label={t('bulletin_search_prompt')} query={query} onQuery={setQuery} onFocusChange={setTyping} /> : null}
      {shown.length ? <div className="bulletin-list">{shown.map((one) => <Row key={one.id} bulletin={one} />)}</div> : (
        <div className="empty no-bulletins"><Icon name={icon('Campaign')} size={48} /><Text of="title-medium">{unreadOnly ? t('bulletin_no_unread_title') : t('bulletin_no_bulletins_title')}</Text><Text of="body-small">{t('bulletin_no_match_message')}</Text></div>
      )}
    </TabPage>
  );
}

/** A bulletin's card, which a swipe to the right marks read or unread (SwipeableBulletinCard). */
function Row({ bulletin: { id, title, org, summary, tags, at } }: { bulletin: Bulletin }) {
  const { t } = useLocale();
  const { push } = useNav();
  const { read, toggleRead } = useBulletins();
  const isRead = read.has(id);
  const { row, drag } = useSwipe({ onRight: () => toggleRead(id) });
  const { handlers, spent } = useFinger({ drag });
  return (
    <div ref={row} className="mail-swipe">
      <span className="mail-under" aria-hidden="true"><Icon name={isRead ? icon('MarkEmailUnread') : icon('MarkEmailRead')} size={26} className="read" /></span>
      <Pressable className="mail-card bulletin-card" {...handlers} onClick={() => spent.current || push('bulletin', id)} aria-description={isRead ? undefined : t('bulletin_unread_dot_label')}>
        <span className="bulletin-head">
          {isRead ? null : <i className="bulletin-dot" />}
          <span className="bulletin-org"><Text of="label-medium">{org}</Text></span>
          <Text of="label-small" className="bulletin-date">{monthDay(at)}</Text>
        </span>
        <Text of={isRead ? 'title-small-regular' : 'title-small'} className="two-lines">{title}</Text>
        <Paragraph of="body-small" className="bulletin-words" most={2}>{summary}</Paragraph>
        {tags.length ? <span className="bulletin-tags">{tags.map((tag, i) => <Text key={i} of="label-small">{`#${tag}`}</Text>)}</span> : null}
      </Pressable>
    </div>
  );
}
