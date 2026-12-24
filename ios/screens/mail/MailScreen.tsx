import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { k, useLocale, type Translate } from '../../lib/i18n';
import { useMouseScroll } from '../../lib/mouseScroll';
import { useSettings } from '../../lib/settings';
import { useNow } from '../../lib/time';
import { HeaderMenu } from '../../ui/controls';
import { EmptyState } from '../../ui/EmptyState';
import { PullSearch, SearchField, usePullSearch } from '../../ui/fields';
import { Icon, iconDrop, sf } from '../../ui/Icon';
import { LinesSpan } from '../../ui/Lines';
import { useJoined } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SwipeRow, type SwipeAction } from '../../ui/SwipeRow';
import { UnreadFilter } from '../../ui/UnreadFilter';
import { usePageSettings } from '../settings/pageSettings';
import { ActionsSheet, MoveSheet } from './ActionsSheet';
import { ComposeSheet, type ComposeContext } from './ComposeSheet';
import { HoldBar, useSendHold } from './sendHold';
import { inFolder, isExternal, langOf, listDate, matches, ROLES, senderOf, subjectOf, useMailbox, type Folder, type Mail } from './mailbox';
import { MailLogin } from './MailLogin';
import { MessagePage } from './MessagePage';
import '../../ui/sidescroll.css';
import './mail.css';

const FOLDERS: { id: Folder; title: string }[] = [{ id: 'all', title: k('school_mail_folder_all') }, ...ROLES];

export function MailScreen({ embedded }: { embedded?: boolean }) {
  const { settings } = useSettings();
  return settings.mailSignedIn ? <MailList embedded={embedded} /> : <MailLogin embedded={embedded} />;
}

function MailList({ embedded }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const now = useNow();
  const nav = useNav();
  const overlays = useOverlays();
  const { settings, set } = useSettings();
  const openSettings = usePageSettings();
  const box = useMailbox();
  const { hidden } = useSendHold();
  const [folder, setFolder] = useState<Folder>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const search = usePullSearch(focused || text !== '');
  const chips = useRef<HTMLDivElement>(null);
  useMouseScroll(chips, 'x');
  // iOS rounds each one's width up to a pixel, and the next begins there.
  useLayoutEffect(() => {
    const row = chips.current!;
    const at = row.scrollLeft;
    for (const chip of row.children as HTMLCollectionOf<HTMLElement>) {
      chip.style.width = '';
      chip.style.width = `${Math.ceil(parseFloat(getComputedStyle(chip).width) * 3 - 0.1) / 3}px`;
    }
    row.scrollLeft = at;
  }, [folder, locale]);
  // A finger that scrolls puts the keyboard away: `scrollDismissesKeyboard(.immediately)`.
  useEffect(() => {
    if (!focused) return;
    const leave = () => (document.activeElement as HTMLElement | null)?.blur();
    addEventListener('touchmove', leave, { once: true, passive: true });
    return () => removeEventListener('touchmove', leave);
  }, [focused]);

  const shown = useMemo(
    () => inFolder(box.mails, folder).filter((mail) => mail.id !== hidden && !(unreadOnly && mail.seen) && (!query || matches(mail, query, locale))),
    [box.mails, folder, hidden, unreadOnly, query, locale]
  );
  const unread = shown.filter((mail) => !mail.seen);
  const compose = (context: ComposeContext) => overlays.sheet(<ComposeSheet {...context} />);
  const open = (mail: Mail) => (mail.folder === 'drafts' ? compose({ mode: 'draft', mail }) : nav.push(<MessagePage mail={mail} />));

  const remove = (mail: Mail) => {
    if (mail.folder !== 'trash') return box.move(mail.id, 'trash');
    overlays.dialog({
      title: t('school_mail_delete_forever_title'),
      message: t('school_mail_delete_forever_message'),
      buttons: [
        { label: t('school_mail_delete'), role: 'destructive', onSelect: () => box.remove(mail.id) },
        { label: t('action_cancel'), role: 'cancel' },
      ],
    });
  };
  const more = (mail: Mail) => {
    // The sheet leaves before what it chose comes, as the app's does.
    let next: (() => void) | undefined;
    overlays.sheet(
      <ActionsSheet
        mail={mail}
        onChoose={(action) => {
          next = {
            read: () => box.change(mail.id, { seen: !mail.seen }),
            flag: () => box.change(mail.id, { flagged: !mail.flagged }),
            move: () => overlays.sheet(<MoveSheet mail={mail} onMove={(to) => box.move(mail.id, to)} />, { detents: ['medium', 'large'] }),
            trash: () => remove(mail),
            reply: () => compose({ mode: 'reply', mail }),
            replyAll: () => compose({ mode: 'replyAll', mail }),
            forward: () => compose({ mode: 'forward', mail }),
          }[action];
        }}
      />,
      { detents: ['medium', 'large'], onDismiss: () => next?.() }
    );
  };

  return (
    <Page
      title={t('feature_school_mail')}
      hidesBack={embedded}
      className="mail"
      onRefresh={REFRESH}
      onOffset={search.onOffset}
      trailing={
        <>
          <UnreadFilter
            on={unreadOnly}
            onToggle={() => setUnreadOnly((on) => !on)}
            label={t('school_mail_unread_only')}
            readAllLabel={t('school_mail_mark_all_read')}
            readAll={unread.length ? () => box.readAll(new Set(unread.map((mail) => mail.id))) : undefined}
          />
          <HeaderMenu
            sections={[
              { items: [{ label: t('school_mail_settings_notifications'), checked: settings.mailNotifications, onSelect: () => set('mailNotifications', !settings.mailNotifications) }] },
              { items: [{ label: t('action_settings'), icon: sf('gearshape'), onSelect: () => openSettings('schoolMail') }] },
            ]}
          />
        </>
      }
      overlay={
        <div className="mail-bottom">
          <HoldBar />
          <Pressable press="glass" className="mail-compose glass glass-tinted" data-away={focused ? '' : undefined} inert={focused} aria-label={t('school_mail_compose')} onClick={() => compose({ mode: 'new' })}>
            <Icon name={PENCIL} size={22} style={{ top: iconDrop(PENCIL, 22) - GLYPH_LIFT }} />
          </Pressable>
        </div>
      }
    >
      <PullSearch
        shown={search.shown}
        field={
          <SearchField
            value={text}
            prompt={t('school_mail_search_prompt')}
            onChange={(value) => {
              setText(value);
              if (!value) setQuery('');
            }}
            onSubmit={() => setQuery(text.trim())}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          />
        }
      >
        <div ref={chips} className="mail-chips" data-scrolls-x>
          {FOLDERS.map(({ id, title }) => (
            <Pressable key={id} className="mail-chip subheadline" aria-pressed={folder === id} onClick={() => { setFolder(id); setQuery(text.trim()); }}>{t(title)}</Pressable>
          ))}
        </div>
        {shown.map((mail) => (
          <SwipeRow key={mail.id} {...swipes(mail, t, box.change, remove, more)}>
            <MailRow mail={mail} now={now} onOpen={() => open(mail)} />
          </SwipeRow>
        ))}
        {shown.length ? null : <EmptyState icon={unreadOnly ? sf('envelope.open') : sf('tray')} title={t('school_mail_empty_title')} message={t('school_mail_empty_message')} height={200} />}
      </PullSearch>
    </Page>
  );
}

const PENCIL = sf('square.and.pencil');
/** The app raises the pencil by this much. */
const GLYPH_LIFT = 2;

/** The demo's mailbox is on the phone, so a refresh takes no longer than its ring needs to show. */
const REFRESH = () => new Promise<void>((done) => setTimeout(done, 300));

function swipes(mail: Mail, t: Translate, change: ReturnType<typeof useMailbox>['change'], remove: (mail: Mail) => void, more: (mail: Mail) => void): { leading: SwipeAction[]; trailing: SwipeAction[] } {
  return {
    leading: [mail.seen
      ? { label: t('school_mail_mark_unread'), icon: sf('envelope.badge.fill'), color: 'var(--accent)', onSelect: () => change(mail.id, { seen: false }) }
      : { label: t('school_mail_mark_read'), icon: sf('envelope.open.fill'), color: 'var(--accent)', onSelect: () => change(mail.id, { seen: true }) }],
    trailing: [
      { label: t('school_mail_delete'), icon: sf('trash.fill'), color: 'var(--ios-red)', onSelect: () => remove(mail) },
      mail.flagged
        ? { label: t('school_mail_unflag'), icon: sf('flag.slash.fill'), color: 'var(--ios-orange)', onSelect: () => change(mail.id, { flagged: false }) }
        : { label: t('school_mail_flag'), icon: sf('flag.fill'), color: 'var(--ios-orange)', onSelect: () => change(mail.id, { flagged: true }) },
      { label: t('school_mail_message_actions'), icon: sf('ellipsis.circle.fill'), color: 'var(--gray)', onSelect: () => more(mail) },
    ],
  };
}

function MailRow({ mail, now, onOpen }: { mail: Mail; now: number; onOpen: () => void }) {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const [sender, subject, date] = [senderOf(mail, t), subjectOf(mail, t, locale), listDate(mail.date, now)];
  const external = isExternal(mail.from.address);
  return (
    <Pressable
      className="mail-cell"
      aria-label={joined(
        !mail.seen && t('bulletin_unread_dot_label'), sender, external && t('school_mail_external_badge'), mail.flagged && t('school_mail_flagged'),
        mail.attachments.length > 0 && t('school_mail_attachments'), date, subject
      )}
      onClick={onOpen}
    >
      <span className="mail-card card" data-seen={mail.seen ? '' : undefined}>
        <span className="mail-head">
          {mail.seen ? null : <i className="mail-dot" />}
          <span className="mail-sender headline one-line" lang={langOf(sender, locale)}>{sender}</span>
          {external ? <span className="mail-external caption-2">{t('school_mail_external_badge')}</span> : null}
          <span className="mail-marks caption">
            {mail.flagged ? <Icon className="mail-flag" name={sf('flag.fill')} size={12} /> : null}
            {mail.attachments.length ? <Icon name={sf('paperclip')} size={12} /> : null}
            <span>{date}</span>
          </span>
        </span>
        <LinesSpan className="mail-subject">{subject}</LinesSpan>
      </span>
    </Pressable>
  );
}
