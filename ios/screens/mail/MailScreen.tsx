import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { wait } from '../../lib/background';
import { k, useLocale, type Translate } from '../../lib/i18n';
import { COMES_BACK, SNAPPY, useListMotion } from '../../lib/listMotion';
import { useMouseScroll } from '../../lib/mouseScroll';
import { useSettings } from '../../lib/settings';
import { prefersReducedMotion } from '../../lib/springs';
import { listDate, spokenListDate, useNow } from '../../lib/time';
import { FloatingCircle, HeaderMenu, UnreadDot, TintBadge } from '../../ui/controls';
import { ContextMenu } from '../../ui/ContextMenu';
import { EmptyState } from '../../ui/EmptyState';
import { SearchField } from '../../ui/fields';
import { Icon, sf, type Symbol } from '../../ui/Icon';
import { LinesSpan, setLine } from '../../ui/Lines';
import { useJoined } from '../../ui/list';
import { useNav, useShows } from '../../ui/NavStack';
import { useOverlays, type MenuSection } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SwipeRow, type SwipeAction } from '../../ui/SwipeRow';
import { UnreadFilter } from '../../ui/UnreadFilter';
import { usePageSettings } from '../settings/pageSettings';
import { ActionsSheet, groupsOf, MoveSheet, REPLIES, useDeleteMail, type RowAction } from './ActionsSheet';
import { ComposeSheet, type ComposeContext } from './ComposeSheet';
import { HoldBar, useSendHold } from './sendHold';
import { inFolder, isExternal, langOf, matches, ROLES, senderOf, subjectOf, useMailbox, type Folder, type Mail } from './mailbox';
import { useKeepLists } from '../settings/storage';
import { MailLogin } from './MailLogin';
import { MailPeek, MessagePage } from './MessagePage';
import '../../ui/sidescroll.css';
import './mail.css';

const FOLDERS: { id: Folder; title: string }[] = [{ id: 'all', title: k('school_mail_folder_all') }, ...ROLES];

export function MailScreen({ embedded }: { embedded?: boolean }) {
  const { settings } = useSettings();
  const nav = useNav();
  // An open mail belongs to the one who opened it.
  useEffect(() => {
    if (!settings.mailSignedIn) queueMicrotask(() => nav.popTo(nav.depth));
  }, [settings.mailSignedIn]);
  return settings.mailSignedIn ? <MailList embedded={embedded} /> : <MailLogin embedded={embedded} />;
}

function MailList({ embedded }: { embedded?: boolean }) {
  const keepLists = useKeepLists();
  const shows = useShows();
  useEffect(() => { if (shows) keepLists(); }, [shows]);
  const { t, locale } = useLocale();
  const now = useNow();
  const nav = useNav();
  const overlays = useOverlays();
  const { settings, set } = useSettings();
  const openSettings = usePageSettings();
  const box = useMailbox();
  const { hidden, deliveries } = useSendHold();
  const [folder, setFolder] = useState<Folder>('all');
  const [loads, setLoads] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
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

  const all = useMemo(() => inFolder(box.mails, folder), [box.mails, folder]);
  const shown = useMemo(
    () => all.filter((mail) => mail.id !== hidden && !(unreadOnly && mail.seen) && (!query || matches(mail, query, locale))),
    [all, hidden, unreadOnly, query, locale]
  );
  /** The mail whose end for good is in question: the app takes it out of the list until the answer. */
  const [leaving, setLeaving] = useState<number>();
  const listed = shown.filter(({ id }) => id !== leaving);
  const rows = useRef<HTMLDivElement>(null);
  useArrivals(rows, all, listed.map(({ id }) => id).join(), leaving);
  const unread = shown.filter((mail) => !mail.seen);
  const pick = (id: Folder) => {
    // The app has the others' mails at hand.
    if (id !== folder && (id === 'all' || id === 'trash')) setLoads(loads + 1);
    setFolder(id);
    setQuery(text.trim());
  };
  const compose = (context: ComposeContext) => overlays.sheet(<ComposeSheet {...context} />, { onDismiss: () => setLoads((count) => count + 1) });
  const open = (mail: Mail) => (mail.folder === 'drafts' ? compose({ mode: 'draft', mail }) : nav.push(<MessagePage mail={mail} />));

  const deleteMail = useDeleteMail();
  const remove = (mail: Mail) => {
    const answered = () => setLeaving(undefined);
    if (mail.folder === 'trash') setLeaving(mail.id);
    deleteMail(mail, answered, answered);
  };
  const answer = (mode: 'reply' | 'replyAll' | 'forward', mail: Mail) => {
    box.change(mail.id, { seen: true });
    compose({ mode, mail });
  };
  const act = (mail: Mail, action: RowAction) => ({
    read: () => box.change(mail.id, { seen: !mail.seen }),
    flag: () => box.change(mail.id, { flagged: !mail.flagged }),
    move: () => overlays.sheet(<MoveSheet mail={mail} onMove={(to) => box.move(mail.id, to)} />, { detents: ['medium', 'large'] }),
    trash: () => remove(mail),
    reply: () => answer('reply', mail),
    replyAll: () => answer('replyAll', mail),
    forward: () => answer('forward', mail),
  })[action]();
  const rowMenu = (mail: Mail): MenuSection[] => {
    const item = ({ action, label, icon }: { action: RowAction; label: string; icon: Symbol }) => ({ label: t(label), icon, destructive: action === 'trash', onSelect: () => act(mail, action) });
    return [
      { icons: true, items: REPLIES.map(item) },
      { items: [...groupsOf(mail).flat(), { action: 'trash', label: k('school_mail_delete'), icon: sf('trash') } as const].map(item) },
    ];
  };
  const more = (mail: Mail) => {
    // The sheet leaves before what it chose comes, as the app's does.
    let next: RowAction | undefined;
    overlays.sheet(
      <ActionsSheet
        mail={mail}
        onChoose={(action) => (next = action)}
      />,
      { detents: ['medium', 'large'], grabber: false, onDismiss: () => next && act(mail, next) }
    );
  };

  return (
    <Page
      title={t('feature_school_mail')}
      hidesBack={embedded}
      rowsSwipeRight
      className="mail"
      onRefresh={() => {
        keepLists();
        // The demo's mailbox is on the phone, so a refresh takes no longer than its ring needs to show.
        return wait(300);
      }}
      load={loads + deliveries}
      hiddenSearch={
        <SearchField
          value={text}
          prompt={t('action_search')}
          onChange={(value) => {
            setText(value);
            if (!value) setQuery('');
          }}
          onSubmit={() => setQuery(text.trim())}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      }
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
              { items: [{ label: t('school_mail_settings_notifications'), icon: sf('bell'), checked: settings.mailNotifications, onSelect: () => set('mailNotifications', !settings.mailNotifications) }] },
              { items: [{ label: t('action_settings'), icon: sf('gearshape'), onSelect: () => openSettings('schoolMail') }] },
            ]}
          />
        </>
      }
      overlay={
        <div className="mail-bottom">
          <HoldBar />
          <div className="mail-compose" data-away={focused ? '' : undefined} inert={focused}>
            <FloatingCircle icon={sf('square.and.pencil')} lift={2} label={t('school_mail_compose')} onClick={() => compose({ mode: 'new' })} />
          </div>
        </div>
      }
    >
        <div ref={chips} className="mail-chips" data-scrolls-x>
          {FOLDERS.map(({ id, title }) => (
            <Pressable key={id} className="chip subheadline touch-area" aria-pressed={folder === id} onClick={() => pick(id)}>{t(title)}</Pressable>
          ))}
        </div>
        <div ref={rows} className="mail-rows">{listed.map((mail) => (
          <SwipeRow key={mail.id} item={String(mail.id)} {...swipes(mail, t, box.change, remove, more)}>
            <ContextMenu part=".mail-card" sections={() => rowMenu(mail)} peek={() => ({ page: <MailPeek mail={mail} />, open: () => open(mail) })}>
              <MailRow mail={mail} now={now} onOpen={() => open(mail)} />
            </ContextMenu>
          </SwipeRow>
        ))}</div>
        {shown.length ? null : <EmptyState icon={unreadOnly ? sf('envelope.open') : sf('tray')} title={t('school_mail_empty_title')} message={t('school_mail_empty_message')} height={200} />}
    </Page>
  );
}

/** The app's NewItems: a mail that arrived fades in while the others make room, as one does that was `leaving` and stays. Any other change is there at once. */
function useArrivals(rows: RefObject<HTMLDivElement | null>, all: Mail[], order: string, leaving?: number) {
  const left = useRef(leaving);
  const returns = left.current !== leaving && all.some(({ id }) => id === left.current);
  const still = useListMotion(rows, order, 'data-item', returns ? COMES_BACK : SNAPPY);
  const held = useRef<Mail[]>([]);
  const arrived = all.filter((mail) => {
    const known = held.current.filter(({ folder }) => folder === mail.folder);
    return known.length > 0 && known.every(({ uid }) => mail.uid > uid);
  });
  if (!arrived.length && !returns) still();
  useLayoutEffect(() => {
    left.current = leaving;
    if (all.length) held.current = all;
    if (prefersReducedMotion()) return;
    for (const { id } of arrived) rows.current!.querySelector(`[data-item="${id}"] .mail-card`)?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: 'ease-out' });
  });
}

function swipes(mail: Mail, t: Translate, change: ReturnType<typeof useMailbox>['change'], remove: (mail: Mail) => void, more: (mail: Mail) => void): { leading: SwipeAction[]; trailing: SwipeAction[] } {
  return {
    leading: [mail.seen
      ? { label: t('school_mail_mark_unread'), icon: sf('envelope.badge'), color: 'var(--accent)', onSelect: () => change(mail.id, { seen: false }) }
      : { label: t('school_mail_mark_read'), icon: sf('envelope.open'), color: 'var(--accent)', onSelect: () => change(mail.id, { seen: true }) }],
    trailing: [
      { label: t('school_mail_delete'), icon: sf('trash'), color: 'var(--ios-red)', hard: true, onSelect: () => remove(mail) },
      mail.flagged
        ? { label: t('school_mail_unflag'), icon: sf('flag.slash'), color: 'var(--ios-orange)', onSelect: () => change(mail.id, { flagged: false }) }
        : { label: t('school_mail_flag'), icon: sf('flag'), color: 'var(--ios-orange)', onSelect: () => change(mail.id, { flagged: true }) },
      { label: t('school_mail_message_actions'), icon: sf('ellipsis'), color: 'var(--gray)', onSelect: () => more(mail) },
    ],
  };
}

function MailRow({ mail, now, onOpen }: { mail: Mail; now: number; onOpen: () => void }) {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const [sender, subject, date] = [senderOf(mail, t, locale), subjectOf(mail, t, locale), listDate(mail.date, now)];
  const external = isExternal(mail.from.address);
  return (
    <Pressable
      className="mail-cell"
      aria-label={joined(
        !mail.seen && t('bulletin_unread_dot_label'), sender, external && t('school_mail_external_badge'), mail.flagged && t('school_mail_flagged'),
        mail.attachments.length > 0 && t('school_mail_attachments'), spokenListDate(mail.date, locale, now), subject
      )}
      onClick={onOpen}
    >
      <span className="mail-card card" data-seen={mail.seen ? '' : undefined}>
        <span className="mail-head">
          {mail.seen ? null : <UnreadDot />}
          <span className="mail-sender headline one-line" lang={langOf(sender, locale)}>{setLine(sender)}</span>
          {external ? <TintBadge text={t('school_mail_external_badge')} tint="var(--tint-orange)" /> : null}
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
