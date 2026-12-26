import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { copy } from '../../lib/copy';
import { text } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { useLink } from '../../lib/link';
import { useNav } from '../../lib/nav';
import { shortSize } from '../../lib/size';
import { useTheme } from '../../lib/theme';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon } from '../../ui/Icon';
import { Menu } from '../../ui/Menu';
import { PushedPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { hasHan, Text } from '../../ui/Text';
import { fullDate, linked, placeOf, plainOf, warningsOf, written, type Link } from './body';
import { cleaned } from '../../lib/clean';
import { isExternal, useMail, type Draft, type Message } from './mailbox';
import { MoveDialog } from './MoveDialog';

/** Text goes from half its size to twice it (PageZoom). */
const [SMALLEST, LARGEST, STEP] = [50, 200, 10];

/** One mail (SchoolMailMessageScreen.kt). */
export function MessagePage() {
  const { t, locale } = useLocale();
  const { pop, push } = useNav();
  const { mails, opened, change, remove, setDraft } = useMail();
  const last = useRef<Message>(undefined);
  // It stays on the page that goes once it is thrown away.
  const mail = mails.find(({ id }) => id === opened) ?? last.current!;
  last.current = mail;
  const [hasMenu, setMenu] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [view, setView] = useState<'formatted' | 'plain' | 'source'>(mail.html ? 'formatted' : 'plain');
  const isFormatted = view === 'formatted';
  const plain = plainOf(mail, locale);
  const source = `From: ${mail.from.address}\nSubject: ${text(mail.subject, locale)}\n\n${plain}`;
  const isDark = useTheme() === 'dark';
  // One that brings colors of its own is read on white paper, unless the student wants it dark.
  const [onPaper, setOnPaper] = useState(() => /style="[^"]*color:/.test(text(mail.html, locale)));
  const [isMoving, setMoving] = useState(false);
  const [isLosing, setLosing] = useState(false);
  const [hasImages, setImages] = useState(!mail.remoteImages);
  const [link, setLink] = useState<Link>();
  const more = useRef<HTMLButtonElement>(null);
  const compose = (kind: Draft['kind']) => {
    setDraft({ kind, of: mail });
    push('mail/compose');
  };
  const throwAway = () => {
    if (mail.folder === 'trash') return setLosing(true);
    change(mail.id, { folder: 'trash' });
    pop();
  };
  const style = { '--zoom': zoom / 100 } as CSSProperties;
  return (
    <PushedPage
      title=""
      actions={<>
        <Pressable className="icon-button" aria-label={t('school_mail_reply')} onClick={() => compose('reply')}><Icon name={icon('automirrored/filled/Reply')} /></Pressable>
        <Pressable className="icon-button" aria-label={t('school_mail_reply_all')} onClick={() => compose('replyAll')}><Icon name={icon('automirrored/filled/ReplyAll')} /></Pressable>
        <Pressable className="icon-button" aria-label={t('school_mail_forward')} onClick={() => compose('forward')}><Icon name={icon('automirrored/filled/Forward')} /></Pressable>
        <Pressable ref={more} className="icon-button" aria-label={t('school_mail_message_actions')} aria-expanded={hasMenu} onClick={() => setMenu(true)}><Icon name={icon('MoreVert')} /></Pressable>
        <Menu
          isOpen={hasMenu} from={more} onClose={() => setMenu(false)}
          head={view === 'source' ? undefined : <div className="menu-zoom">
            <Pressable className="icon-button plain" aria-label={t('text_size_smaller')} disabled={zoom <= SMALLEST} onClick={() => setZoom(zoom - STEP)}><Icon name={icon('TextDecrease')} /></Pressable>
            <Pressable className="text-button" aria-label={`${t('text_size_reset')}, ${zoom}%`} onClick={() => setZoom(100)}><Text of="label-large">{`${zoom}%`}</Text></Pressable>
            <Pressable className="icon-button plain" aria-label={t('text_size_larger')} disabled={zoom >= LARGEST} onClick={() => setZoom(zoom + STEP)}><Icon name={icon('TextIncrease')} /></Pressable>
          </div>}
          sections={[
            [
              ...(mail.html ? [{ label: t('school_mail_view_formatted'), radio: isFormatted, onSelect: () => setView('formatted') }] : []),
              { label: t('school_mail_view_plain'), radio: view === 'plain', onSelect: () => setView('plain') },
              { label: t('school_mail_view_source'), radio: view === 'source', onSelect: () => setView('source') },
              ...(isDark && isFormatted ? [{ label: t('school_mail_view_light_mode'), isTicked: onPaper, onSelect: () => setOnPaper(!onPaper) }] : []),
            ],
            [
              { label: mail.seen ? t('school_mail_mark_unread') : t('school_mail_mark_read'), onSelect: () => change(mail.id, { seen: !mail.seen }) },
              { label: mail.flagged ? t('school_mail_unflag') : t('school_mail_flag'), onSelect: () => change(mail.id, { flagged: !mail.flagged }) },
              { label: t('school_mail_move_to'), onSelect: () => setMoving(true) },
            ],
            [{ label: t('school_mail_delete'), isRisky: true, onSelect: throwAway }],
          ]}
        />
      </>}
    >
      <article className="message">
        <header className="message-head">
          <Text of="headline-small-semibold" className="lines">{text(mail.subject, locale) || t('school_mail_no_subject')}</Text>
          <div className="message-from">
            <div><Text of="title-small" className="cut">{mail.from.name}</Text><Text of="body-small" className="message-faint">{mail.from.address}</Text></div>
            {isExternal(mail.from) ? <span className="mail-external"><Text of="label-small">{t('school_mail_external_badge')}</Text></span> : null}
          </div>
          <Text of="label-small" className="message-faint">{fullDate(mail.date)}</Text>
          {([['school_mail_to', mail.to], ['school_mail_cc', mail.cc ?? []]] as const).map(([label, all]) => (all.length ? <div key={label} className="message-to message-faint"><Text of="label-medium">{t(label)}</Text><Text of="label-medium">{all.map(written).join(', ')}</Text></div> : null))}
        </header>
        {warningsOf(mail, locale).map((warning) => (
          <Warning key={warning} words={warning === 'sender' ? `${t('school_mail_warning_external')}\n${mail.from.address}` : t('school_mail_warning_password')} />
        ))}
        {hasImages || !isFormatted ? null : <Warning words={t('school_mail_remote_images_blocked')} action={t('school_mail_load_images')} onAction={() => setImages(true)} />}
        {view === 'source' ? <div className="message-source"><Pressable className="text-button" onClick={() => copy(source)}><Text of="label-large">{t('school_mail_copy_all')}</Text></Pressable><pre>{source}</pre></div> : view === 'plain' ? <Plain words={plain} style={style} onLink={setLink} /> : <Formatted html={text(mail.html, locale)} zoom={zoom} withImages={hasImages} onPaper={isDark && onPaper} onLink={setLink} />}
        {mail.attachments.length ? (
          <section className="attachments">
            <Text of="title-medium" className="section-title">{t('school_mail_attachments')}</Text>
            {mail.attachments.map((one) => (
              <div key={text(one.name, locale)} className="attachment">
                <Icon name={icon('AttachFile')} size={18} />
                <span><Text of="body-medium" className="cut">{text(one.name, locale)}</Text><Text of="label-small" className="message-faint">{shortSize(one.size)}</Text></span>
                {/* What a file is opened, saved and shared with is not drawn yet. */}
                <Pressable className="text-button"><Text of="label-large">{t('school_mail_open')}</Text></Pressable>
                <Pressable className="text-button"><Text of="label-large">{t('action_save')}</Text></Pressable>
                <Pressable className="icon-button accent" aria-label={t('school_mail_attachment_share')}><Icon name={icon('Share')} /></Pressable>
              </div>
            ))}
          </section>
        ) : null}
      </article>
      <LinkDialog link={link} onClose={() => setLink(undefined)} />
      <MoveDialog mail={isMoving ? mail : undefined} onClose={() => setMoving(false)} onMoved={pop} />
      <Dialog
        isOpen={isLosing} title={t('school_mail_delete_forever_title')} message={t('school_mail_delete_forever_message')} dismiss={t('action_cancel')} onDismiss={() => setLosing(false)}
        confirm={{ label: t('school_mail_delete'), isRisky: true, onConfirm: () => { remove(mail.id); pop(); } }}
      />
    </PushedPage>
  );
}

const Warning = ({ words, action, onAction }: { words: string; action?: string; onAction?: () => void }) => (
  <div className="warning">
    <Icon name={icon('WarningAmber')} />
    <Text of="title-small" className="lines">{words}</Text>
    {action ? <Pressable className="text-button" onClick={onAction}><Text of="label-large">{action}</Text></Pressable> : null}
  </div>
);

/** A mail's words, as text like any other's: a visitor may select it, and a screen reader reads it on. */
const Plain = ({ words, style, onLink }: { words: string; style: CSSProperties; onLink: (link: Link) => void }) => (
  <div className={`message-text ${hasHan(words.split('\n', 1)[0]) ? 'tall' : ''}`} style={style}>
    {linked(words).map((part, i) => (typeof part === 'string' ? part : <button key={i} type="button" role="link" onClick={() => onLink(part)}>{part.words}</button>))}
  </div>
);

const FONT = "Roboto, 'Noto Sans CJK TC', system-ui, sans-serif";
const EDGES = 'inset 0 12px 12px -12px rgb(0 0 0 / 0.5), inset 0 -12px 12px -12px rgb(0 0 0 / 0.5)';
/** What the app gives a mail's own page (MailHtmlDocument). */
const PAGE = `
:host { display: block; font: 400 16px/normal ${FONT}; color: var(--text); background: var(--surface); }
div.page { padding: 16px; box-shadow: ${EDGES}; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
:host-context([data-theme='dark']) div.page { padding: 0 16px; box-shadow: none; }
[data-url] { color: #0000ee; text-decoration: underline; cursor: pointer; }
:host-context([data-theme='dark']) [data-url] { color: #c5c7ff; }
:host(.paper) { color: #000; background: #fff; }
:host(.paper) div.page { padding: 16px !important; box-shadow: ${EDGES} !important; }
:host(.paper) [data-url] { color: #0000ee !important; }
img { max-width: 100%; height: auto; } table { max-width: 100%; }
div.page > :first-child, div.page > :first-child > :first-child { margin-top: 0; }
`;

/** A mail with a form of its own, as far as it is let in, in a room where the phone's styles do not reach it nor its styles the phone. */
function Formatted({ html, zoom, withImages, onPaper, onLink }: { html: string; zoom: number; withImages: boolean; onPaper: boolean; onLink: (link: Link) => void }) {
  const room = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = room.current!.shadowRoot ?? room.current!.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${PAGE}</style><div class="page" style="zoom: ${zoom / 100}"></div>`;
    root.lastElementChild!.append(cleaned(html.replaceAll('font-family: sans-serif', `font-family: ${FONT}`), withImages));
  }, [html, zoom, withImages]);
  useEffect(() => {
    const open = (event: Event) => {
      const link = (event.composedPath()[0] as Element).closest<HTMLElement>('[data-url]');
      if (!link || (event instanceof KeyboardEvent && event.key !== 'Enter')) return;
      onLink({ words: link.textContent!, href: link.dataset.url! });
    };
    const element = room.current!;
    for (const type of ['click', 'keydown'] as const) element.addEventListener(type, open);
    return () => ['click', 'keydown'].forEach((type) => element.removeEventListener(type, open));
  }, [onLink]);
  return <div ref={room} className={`message-html ${onPaper ? 'paper' : ''}`} />;
}

/** Says where a link leads before it is opened, and when it claims to lead elsewhere (LinkDialog). */
function LinkDialog({ link, onClose }: { link?: Link; onClose: () => void }) {
  const { t } = useLocale();
  const openLink = useLink();
  const { host, claimed } = link ? placeOf(link) : { host: '' };
  return (
    <Dialog isOpen={link !== undefined} title={t('school_mail_link_title')} confirm={{ label: t('school_mail_open'), onConfirm: () => { if (link) openLink(link.href); onClose(); } }} dismiss={t('action_cancel')} onDismiss={onClose}>
      <Text of="body-medium">{t('school_mail_link_host', host)}</Text>
      {claimed ? <Text of="body-medium" className="risky-words">{t('school_mail_link_mismatch', claimed, host)}</Text> : null}
      <Text of="label-small" className="message-faint link-whole">{link?.href ?? ''}</Text>
    </Dialog>
  );
}
