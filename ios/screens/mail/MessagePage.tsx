import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { text } from '../../lib/demo';
import { fileSize } from '../../lib/fileSize';
import { k, useLocale } from '../../lib/i18n';
import { useSettings } from '../../lib/settings';
import { useKeepMail } from '../settings/storage';
import { BackButton, BarButton, BarButtons } from '../../ui/bar';
import { TintBadge, WarningBanner } from '../../ui/controls';
import { Icon, sf, type Symbol } from '../../ui/Icon';
import { LinesSpan, setLine, setText } from '../../ui/Lines';
import { List, Row, Section, useJoined } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { useOverlays, useSheet, type MenuSection } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { useBrowser } from '../browser/Browser';
import { useShowFile } from '../course/files';
import { MoveSheet, REPLIES, useDeleteMail } from './ActionsSheet';
import { ComposeSheet, type ComposeContext } from './ComposeSheet';
import { fullDateTime, spokenDateTime } from '../../lib/time';
import { bodyText, isExternal, langOf, linkIssues, OWN, senderOf, subjectOf, useMailbox, warnings, type Mail } from './mailbox';
import { readableOnBlack } from './readable';
import { HoldBar } from './sendHold';
import { sourceOf } from './source';

type View = 'formatted' | 'plain' | 'source';
const VIEWS: { id: View; title: string; icon: Symbol }[] = [
  { id: 'formatted', title: k('school_mail_view_formatted'), icon: sf('doc.richtext') },
  { id: 'plain', title: k('school_mail_view_plain'), icon: sf('doc.plaintext') },
  { id: 'source', title: k('school_mail_view_source'), icon: sf('chevron.left.forwardslash.chevron.right') },
];
const isDark = () => document.documentElement.dataset.theme === 'dark';

/** Whether a mail brings colours of its own. */
const isColoured = (html: string) => /style="[^"]*color:/.test(html);

/** The app's MailMessageView. */
export function MessagePage({ mail: opened }: { mail: Mail }) {
  const { t, locale } = useLocale();
  const nav = useNav();
  const overlays = useOverlays();
  const box = useMailbox();
  const openLink = useBrowser();
  const { settings } = useSettings();
  // A mail that has just moved stays on its page while the page leaves.
  const mail = box.mails.find((one) => one.id === opened.id) ?? opened;
  const html = text(mail.html, locale);
  const [view, setView] = useState<View>(html ? 'formatted' : 'plain');
  // The app shows a mail that brings colours of its own on a light page.
  const [light, setLight] = useState(() => isColoured(html));
  const source = useMemo(() => (view === 'source' ? sourceOf(mail, locale) : ''), [view, mail, locale]);

  const { change } = box;
  const keep = useKeepMail();
  useEffect(() => {
    change(opened.id, { seen: true });
    keep(opened.origin);
  }, [opened.id]);

  const compose = (context: ComposeContext) => overlays.sheet(<ComposeSheet {...context} />);
  const follow = (url: string) => {
    if (/^mailto:/i.test(url)) compose({ mode: 'new', to: url.slice(7).split('?')[0] });
    else openLink(url);
  };
  const askLink = (shown: string, url: string) => {
    let open = false;
    overlays.sheet(<LinkSheet url={url} issues={linkIssues(shown, url, t)} onOpen={() => (open = true)} />, { detents: ['medium'], onDismiss: () => open && follow(url) });
  };
  const remove = useDeleteMail();
  const move = () =>
    overlays.sheet(
      <MoveSheet
        mail={mail}
        onMove={(to) => {
          box.move(mail.id, to);
          nav.pop();
        }}
      />,
      { detents: ['medium', 'large'] }
    );

  const actions = (): MenuSection[] => [
    ...(showsSource ? [] : [{ controls: useTextSize(), items: [] }]),
    { items: VIEWS.filter(({ id }) => html || id !== 'formatted').map(({ id, title, icon }) => ({ label: t(title), icon, checked: view === id, onSelect: () => setView(id) })) },
    ...(view === 'formatted' && isDark() ? [{ items: [{ label: t('school_mail_view_light_mode'), icon: sf('sun.max'), checked: light, onSelect: () => setLight(!light) }] }] : []),
    {
      items: [
        { label: t(mail.flagged ? k('school_mail_unflag') : k('school_mail_flag')), icon: mail.flagged ? sf('flag.slash') : sf('flag'), onSelect: () => box.change(mail.id, { flagged: !mail.flagged }) },
        {
          label: t(mail.seen ? k('school_mail_mark_unread') : k('school_mail_mark_read')),
          icon: mail.seen ? sf('envelope.badge') : sf('envelope.open'),
          onSelect: () => box.change(mail.id, { seen: !mail.seen }),
        },
        { label: t('school_mail_move_to'), icon: sf('folder'), onSelect: move },
      ],
    },
    { items: [{ label: t('school_mail_delete'), icon: sf('trash'), destructive: true, onSelect: () => remove(mail, nav.pop) }] },
  ];

  const zoom = settings.mailTextZoom / 100;
  const showsSource = view === 'source';
  const top = (
    <>
      <Head mail={mail} />
      {warnings(mail, t, locale).map((warning) => <WarningBanner key={warning} text={warning} />)}
    </>
  );
  return (
    <Page
      title=""
      heading="center"
      className={showsSource ? 'message message-raw' : 'message'}
      leading={<BackButton label={t('feature_school_mail')} onClick={nav.pop} />}
      trailing={
        <BarButtons
          items={[
            {
              label: t('school_mail_reply_menu'),
              icon: sf('arrowshape.turn.up.left', 'medium', 'large'),
              menu: true, onClick: (button) => overlays.menu(button, [{ items: REPLIES.map(({ action, label, icon }) => ({ label: t(label), icon, onSelect: () => compose({ mode: action, mail }) })) }]),
            },
            { label: t('school_mail_message_actions'), icon: sf('ellipsis', 'medium', 'large'), menu: true, onClick: (button) => overlays.menu(button, actions) },
          ]}
        />
      }
      overlay={
        <>
          {showsSource ? (
            <AboveSource>
              {top}
              <i className="hairline" />
              <Pressable className="caption semibold touch-area" onClick={() => overlays.toast(t('school_mail_source_copied'))}>{t('school_mail_copy_all')}</Pressable>
            </AboveSource>
          ) : null}
          <div className="mail-bottom"><HoldBar /></div>
        </>
      }
    >
      {/* iOS reads each line of it as a field of its own. */}
      {showsSource ? <div className="message-source">{source.split('\n').map((line, i) => <pre key={i}>{line ? <span role="textbox" aria-readonly tabIndex={-1}>{line}</span> : null}</pre>)}</div> : <div className="message-body">
        {top}
        {mail.remoteImages && view === 'formatted' ? (
          // The demo account loads none either.
          <WarningBanner icon={sf('photo')} text={t('school_mail_remote_images_blocked')} action={{ label: t('school_mail_load_images'), onClick: () => {} }} />
        ) : null}
        {view === 'formatted' ? <i className="hairline" data-light-page={light ? '' : undefined} /> : <i className="hairline" />}
        {view === 'formatted' ? <HtmlBody html={html} light={light} zoom={zoom} onLink={askLink} /> : null}
        {view === 'plain' ? <p className="message-plain body" style={{ zoom }} {...follows(askLink)}>{linkified(bodyText(mail, locale))}</p> : null}
        {mail.attachments.length ? <Attachments mail={mail} /> : null}
      </div>}
    </Page>
  );
}

/** What stands still over the raw source, which scrolls from its lower end on and has a place of its own, as the body has. */
function AboveSource({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = box.current!;
    const page = node.closest<HTMLElement>('.page')!;
    const watch = new ResizeObserver(() => page.style.setProperty('--above', `${node.offsetTop + node.offsetHeight}px`));
    watch.observe(node);
    const scroller = page.querySelector('.page-scroll')!;
    scroller.scrollTop = 0;
    return () => {
      watch.disconnect();
      scroller.scrollTop = 0;
    };
  }, []);
  return <div ref={box} className="message-body message-above">{children}</div>;
}

const [SMALLEST, LARGEST, STEP] = [50, 200, 10];
/** The app's TextSizeControl, whose menu stays open. */
export function useTextSize(): NonNullable<MenuSection['controls']> {
  const { t } = useLocale();
  const { settings: { mailTextZoom: zoom }, set } = useSettings();
  return [
    { label: t('text_size_smaller'), icon: sf('textformat.size.smaller'), disabled: zoom <= SMALLEST, onSelect: () => set('mailTextZoom', zoom - STEP) },
    { label: `${t('text_size_reset')}, ${zoom}%`, text: `${zoom}%`, onSelect: () => set('mailTextZoom', 100) },
    { label: t('text_size_larger'), icon: sf('textformat.size.larger'), disabled: zoom >= LARGEST, onSelect: () => set('mailTextZoom', zoom + STEP) },
  ];
}

/** The app's MailMessagePeek: a mail over the menu of its row, which leaves it unread. */
export function MailPeek({ mail }: { mail: Mail }) {
  const { t, locale } = useLocale();
  const { settings } = useSettings();
  const html = text(mail.html, locale);
  const light = isColoured(html);
  const zoom = settings.mailTextZoom / 100;
  return (
    <div className="message mail-peek">
      <div className="message-body">
        <Head mail={mail} />
        {warnings(mail, t, locale).map((warning) => <WarningBanner key={warning} text={warning} />)}
        <i className="hairline" data-light-page={html && light ? '' : undefined} />
        {html ? <HtmlBody html={html} light={light} zoom={zoom} onLink={() => {}} /> : <p className="message-plain body" style={{ zoom }}>{linkified(bodyText(mail, locale))}</p>}
      </div>
    </div>
  );
}

function Head({ mail }: { mail: Mail }) {
  const { t, locale } = useLocale();
  const subject = subjectOf(mail, t, locale);
  return (
    <div className="message-head">
      <div className="message-from">
        <span className="headline lines" lang={langOf(senderOf(mail, t, locale), locale)}>{senderOf(mail, t, locale)}</span>
        {isExternal(mail.from.address) ? <TintBadge text={t('school_mail_external_badge')} tint="var(--tint-orange)" /> : null}
        <span className="message-date caption secondary" aria-label={spokenDateTime(mail.date, locale)}>{fullDateTime(mail.date)}</span>
      </div>
      {mail.from.name ? <p className="caption secondary lines message-select">{mail.from.address}</p> : null}
      <h1 className="title-2 bold lines">{setText(subject)}</h1>
      <People label={t('school_mail_details_to', '').trim()} people={mail.to} />
      <People label={t('school_mail_details_cc', '').trim()} people={mail.cc} />
    </div>
  );
}

/** The app's MailRecipientRow: one name, and a tap shows the others. */
function People({ label, people }: { label: string; people: string[] }) {
  const [open, setOpen] = useState(false);
  const joined = useJoined();
  if (!people.length) return null;
  const shown = open ? people : people.slice(0, 1);
  const others = people.length > shown.length ? `  +${people.length - shown.length}` : '';
  const line = (
    <>
      <span>{setLine(label)}</span>
      <span className="message-people lines message-select">
        {shown.map((one, index) => (
          <Fragment key={one}>{index ? ',\n' : ''}<span data-own={one.toLowerCase() === OWN.address ? '' : undefined}>{one}</span></Fragment>
        ))}
        {others}
      </span>
    </>
  );
  if (people.length === 1) return <div className="message-row caption secondary">{line}</div>;
  return (
    <Pressable className="message-row message-row-more caption secondary" aria-label={joined(label, shown.join(', ') + others)} aria-expanded={open} onClick={() => setOpen(!open)}>
      {line}
      <Icon name={sf('chevron.down', 'semibold')} size={11} className="message-chevron" />
    </Pressable>
  );
}

type FollowLink = (shown: string, url: string) => void;
/** For a body whose links carry only `data-url`. */
function follows(onLink: FollowLink) {
  const follow = (target: EventTarget) => {
    const link = target instanceof Element ? target.closest<HTMLElement>('[data-url]') : null;
    if (link) onLink(link.textContent ?? '', link.dataset.url!);
    return link !== null;
  };
  return {
    onClick: (event: MouseEvent) => void follow(event.target),
    onKeyDown: (event: KeyboardEvent) => event.key === 'Enter' && follow(event.target) && event.preventDefault(),
  };
}

/**
 * The mail's own HTML. `demo/html.mjs` wrote it again from a list of tags and styles, so it holds no
 * script, no address to load and no link the browser could follow.
 */
function HtmlBody({ html, light, zoom, onLink }: { html: string; light: boolean; zoom: number; onLink: FollowLink }) {
  // A colour too dark for the dark page is lifted there, as the app does. A picture that is not loaded is a box with its name, which other browsers draw otherwise.
  const shown = useMemo(() => ({ __html: html.replace(/<img alt="([^"]*)">/g, '<span role="img" aria-label="$1" class="unloaded">$1</span>').replace(/(style="(?:[^"]*; )?color: )(#[0-9a-f]{6})\b/gi, (_, before, color) => `${before}light-dark(${color}, ${readableOnBlack(color)})`) }), [html]);
  const page = useRef<HTMLDivElement>(null);
  // The app gives the page a whole number of points.
  useLayoutEffect(() => {
    const body = page.current!;
    const round = () => {
      body.style.height = '';
      body.style.height = `${Math.ceil(parseFloat(getComputedStyle(body).height) - 0.01)}px`;
    };
    round();
    for (const picture of body.querySelectorAll('img')) picture.onload = round;
  }, [shown, zoom, light]);
  return (
    <div
      ref={page}
      className="message-html"
      data-light-page={light ? '' : undefined}
      {...follows(onLink)}
    >
      <div style={{ zoom, '--zoom': zoom } as CSSProperties} data-larger={zoom > 1 ? '' : undefined} dangerouslySetInnerHTML={shown} />
    </div>
  );
}

const LINKS = /https?:\/\/[^\s<>"，。、；：（）「」]+[^\s<>"，。、；：（）「」.,;:!?)]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

/** The links Apple's data detector finds in the demo's plain bodies: web and mail addresses. A button could not go on in the next line. */
function linkified(body: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let from = 0;
  for (const match of body.matchAll(LINKS)) {
    const [found] = match;
    const [scheme, rest] = found.split('://');
    parts.push(<Fragment key={-from - 1}>{setLine(body.slice(from, match.index), undefined, found)}</Fragment>, (
      <a key={match.index} role="link" tabIndex={0} className="message-link" data-url={rest ? found : `mailto:${found}`} data-dot={/w\.$/.test(body.slice(0, match.index + found.length + 1)) ? '' : undefined}>{rest ? <>{scheme}://<wbr />{rest}</> : found}</a>
    ));
    from = match.index + found.length;
  }
  return [...parts, <Fragment key={-from - 1}>{setLine(body.slice(from))}</Fragment>];
}

function Attachments({ mail }: { mail: Mail }) {
  const { t, locale } = useLocale();
  const show = useShowFile();
  return (
    <div className="message-files">
      <h2 className="headline">{t('school_mail_attachments')}</h2>
      {mail.attachments.map((file, index) => {
        const name = text(file.name, locale);
        return (
          <div key={index} className="message-file card">
            <Icon name={sf('doc')} size={17} />
            <span className="message-file-name">
              <span className="one-line">{setLine(name)}</span>
              {file.size === undefined ? null : <span className="caption secondary">{fileSize(file.size)}</span>}
            </span>
            <Pressable className="touch-area" aria-label={t('school_mail_open')} disabled={!file.body && !file.picture} onClick={() => show({ name, body: file.body, picture: file.picture })}><Icon name={sf('eye')} size={17} /></Pressable>
            {/* iOS's own share sheet, which this phone does not have. */}
            <Pressable className="touch-area" aria-label={t('school_mail_attachment_share')} onClick={() => {}}><Icon name={sf('square.and.arrow.up')} size={17} /></Pressable>
          </div>
        );
      })}
    </div>
  );
}

/** The app's MailLinkConfirmation: where a link really goes, before it opens. */
function LinkSheet({ url, issues, onOpen }: { url: string; issues: string[]; onOpen: () => void }) {
  const { t } = useLocale();
  const sheet = useSheet();
  return (
    <Page title={t('school_mail_link_title')} heading="center" className="mail-link glass-sheet" leading={<BarButton label={t('action_cancel')} onClick={() => sheet?.dismiss()} />}>
      <List className="link-sheet">
        <Section>
          <Row title={<LinesSpan className="message-select" style={issues.length ? { color: 'var(--tint-red)' } : undefined}>{t('school_mail_link_host', url)}</LinesSpan>} />
          {issues.map((issue) => <Row key={issue} className="message-issue" icon={sf('exclamationmark.triangle.fill', 'regular', 'large')} iconColor="var(--tint-red)" title={issue} />)}
        </Section>
        <Section>
          <Row
            title={t('school_mail_open')}
            tint="accent"
            onClick={() => {
              onOpen();
              sheet?.dismiss();
            }}
          />
        </Section>
      </List>
    </Page>
  );
}
