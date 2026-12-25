import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { text } from '../../lib/demo';
import { k, useLocale, type Locale, type Translate } from '../../lib/i18n';
import { useSettings } from '../../lib/settings';
import { TextField } from '../../ui/fields';
import { BarButton } from '../../ui/bar';
import { Icon, sf } from '../../ui/Icon';
import { LinesSpan } from '../../ui/Lines';
import { List, Row, Section } from '../../ui/list';
import { useOverlays, useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SwipeRow } from '../../ui/SwipeRow';
import { formatAddress, parseAddress, splitTopLevel, takeTokens, type Address } from './addresses';
import { bodyText, contacts, detailDate, OWN, senderOf, suggestions, useMailbox, type Attachment, type Mail } from './mailbox';
import { useSendHold } from './sendHold';

type Mode = 'new' | 'reply' | 'replyAll' | 'forward' | 'draft';
const TITLES: Record<Mode, string> = {
  new: k('school_mail_compose'), draft: k('school_mail_compose'), reply: k('school_mail_reply'), replyAll: k('school_mail_reply_all'), forward: k('school_mail_forward'),
};

interface Draft {
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  body: string;
  /** Shows the fields for copies. */
  copies: boolean;
  attachments: Attachment[];
}
export interface ComposeContext {
  mode: Mode;
  mail?: Mail;
  /** A new mail to somebody. */
  to?: string;
  /** What was written before the visitor took the mail back. */
  written?: Draft;
}

const startsWith = (subject: string, prefixes: string[]) => prefixes.some((prefix) => subject.trim().toLowerCase().startsWith(prefix));

/** The app's MailComposePrefill and MailReplyComposer. */
function prefill({ mode, mail, to = '' }: ComposeContext, t: Translate, locale: Locale): Draft {
  const empty: Draft = { to, cc: '', bcc: '', subject: '', body: '', copies: false, attachments: [] };
  if (!mail || mode === 'new') return empty;
  const subject = text(mail.subject, locale);
  const body = bodyText(mail, locale);
  const from = formatAddress(mail.from);
  if (mode === 'draft') return { ...empty, to: mail.to.join(', '), cc: mail.cc.join(', '), copies: mail.cc.length > 0, subject, body, attachments: mail.attachments };
  if (mode === 'forward') {
    const head = [
      t('school_mail_forwarded_header'), t('school_mail_forward_from', from), t('school_mail_forward_date', detailDate(mail.date)),
      t('school_mail_forward_subject', subject), t('school_mail_details_to', mail.to.join(', ')),
    ];
    return { ...empty, subject: startsWith(subject, ['fwd:', 'fw:']) ? subject : `Fwd: ${subject}`, body: `\n\n${head.join('\n')}\n\n${body}`, attachments: mail.attachments };
  }
  const taken = new Set([mail.from.address.toLowerCase(), OWN.address]);
  const cc = mode === 'replyAll' ? [...mail.to, ...mail.cc].filter((one) => !taken.has(one.toLowerCase()) && taken.add(one.toLowerCase())) : [];
  const quote = body.split('\n').map((line) => `> ${line}`).join('\n');
  return {
    ...empty, to: from, cc: cc.join(', '), copies: cc.length > 0,
    subject: startsWith(subject, ['re:']) ? subject : `Re: ${subject}`,
    body: `\n\n${t('school_mail_quote_header', detailDate(mail.date), senderOf(mail, t))}\n${quote}`,
  };
}

const same = (a: Draft, b: Draft) =>
  a.to === b.to && a.cc === b.cc && a.bcc === b.bcc && a.subject === b.subject && a.body === b.body && a.attachments.length === b.attachments.length && a.attachments.every((file, index) => file === b.attachments[index]);

/** The app's MailComposeView. What it sends is filed on this phone and goes nowhere. */
export function ComposeSheet(context: ComposeContext) {
  const { t, locale } = useLocale();
  const sheet = useSheet();
  const overlays = useOverlays();
  const box = useMailbox();
  const hold = useSendHold();
  const { settings } = useSettings();
  const [start] = useState(() => prefill(context, t, locale));
  const [draft, setDraft] = useState(context.written ?? start);
  const [error, setError] = useState('');
  const subject = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const changed = !same(draft, start);
  const change = (now: Partial<Draft>) => setDraft((all) => ({ ...all, ...now }));
  const known = useMemo(() => contacts(box.mails, Date.now()), [box.mails]);

  useEffect(() => sheet?.keep(changed), [sheet, changed]);

  const complain = (message: string) => {
    setError(message);
    overlays.alert({ title: t('feature_school_mail'), message, buttons: [{ label: t('action_got_it') }] });
  };
  /** The recipients, or null once the visitor knows what is wrong with them. */
  const recipients = (needsOne: boolean): { to: Address[]; cc: Address[]; bcc: Address[] } | null => {
    const read = (field: string) => splitTopLevel(field).map((one) => one.trim()).filter(Boolean);
    const [to, cc, bcc] = [draft.to, draft.cc, draft.bcc].map(read);
    const wrong = [...to, ...cc, ...bcc].filter((one) => !parseAddress(one));
    if (wrong.length) complain(t('school_mail_invalid_recipients', wrong.join(', ')));
    else if (needsOne && !to.length && !cc.length && !bcc.length) complain(t('school_mail_no_recipient'));
    else {
      setError('');
      const [a, b, c] = [to, cc, bcc].map((list) => list.map((one) => parseAddress(one)!));
      return { to: a, cc: b, bcc: c };
    }
    return null;
  };
  const from = context.mode === 'draft' ? context.mail?.id : undefined;
  const filed = (folder: 'sent' | 'drafts', { to, cc }: { to: Address[]; cc: Address[] }) => ({
    folder, from: { ...OWN, name: settings.mailDisplayName?.trim() || undefined }, to: to.map((one) => one.address), cc: cc.map((one) => one.address), subject: draft.subject, date: Date.now(),
    seen: true, plain: draft.body, remoteImages: false, attachments: draft.attachments,
  });

  const send = () => {
    const people = recipients(true);
    if (!people) return;
    const mail = filed('sent', people);
    hold.hold({ draft: from, deliver: () => box.file(mail, from), composer: <ComposeSheet {...context} written={draft} /> });
    sheet?.dismiss();
  };
  const cancel = (button: HTMLButtonElement) => {
    if (!changed) return sheet?.dismiss();
    overlays.dialog({
      title: t('school_mail_leave_title'),
      buttons: [
        {
          label: t('school_mail_save_draft'),
          onSelect: () => {
            const people = recipients(false);
            if (!people) return;
            box.file(filed('drafts', people), from);
            sheet?.dismiss();
          },
        },
        { label: t('school_mail_discard'), role: 'destructive', onSelect: () => sheet?.dismiss() },
        { label: t('school_mail_keep_editing'), role: 'cancel' },
      ],
    }, button.closest('.sheet'));
  };

  const people = (key: 'to' | 'cc' | 'bcc', label: string) => (
    <Recipients key={key} label={label} value={draft[key]} onChange={(value) => change({ [key]: value })} known={known} others={(['to', 'cc', 'bcc'] as const).filter((other) => other !== key).map((other) => draft[other])} />
  );
  const size = (bytes: number) => fileSize(bytes, locale);

  return (
    <Page
      title={t(TITLES[context.mode])}
      heading="center"
      className="compose"
      leading={<BarButton label={t('action_cancel')} onClick={cancel} />}
      trailing={<BarButton label={t('school_mail_send')} strong onClick={send} />}
    >
      <div onFocus={(event) => void event.currentTarget.toggleAttribute('data-typed', true)}><List>
        <Section>
          {people('to', t('school_mail_to'))}
          {draft.copies ? [people('cc', t('school_mail_cc')), people('bcc', t('school_mail_bcc'))] : (
            <Row title={t('school_mail_show_cc_bcc')} tint="accent" onClick={() => change({ copies: true })} />
          )}
          <div className="list-row">
            <TextField ref={subject} value={draft.subject} placeholder={t('school_mail_subject')} enterKeyHint="next" keepsFocus onChange={(value) => change({ subject: value })} onSubmit={() => body.current?.focus()} />
          </div>
        </Section>
        <Section header={t('school_mail_body')}>
          <div className="list-row"><TextEditor ref={body} label={t('school_mail_body')} value={draft.body} onChange={(value) => change({ body: value })} /></div>
        </Section>
        <Section header={t('school_mail_attachments')}>
          {draft.attachments.map((file, index) => (
            <SwipeRow
              key={index}
              className="compose-file"
              trailing={[{ label: t('school_mail_delete'), icon: sf('trash.fill'), color: 'var(--ios-red)', onSelect: () => change({ attachments: draft.attachments.filter((one) => one !== file) }) }]}
            >
              <Row icon={sf('doc', 'regular', 'large')} trailing={<span className="caption compose-size">{size(file.size ?? 0)}</span>}>
                <span className="list-texts"><span className="one-line">{text(file.name, locale)}</span></span>
              </Row>
            </SwipeRow>
          ))}
          <Row icon={sf('paperclip', 'regular', 'large')} title={t('school_mail_add_attachment')} tint="accent" onClick={() => pick(picker.current!, '')} />
          <Row icon={sf('photo', 'regular', 'large')} title={t('school_mail_add_photo')} tint="accent" onClick={() => pick(picker.current!, 'image/*')} />
        </Section>
        {error ? <Section><div className="list-row compose-error caption"><span className="list-icon"><Icon name={sf('xmark.circle')} size={13} /></span><span className="lines">{error}</span></div></Section> : null}
      </List></div>
      {/* Only the names and sizes of what the visitor picks are read. */}
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])].map((file): Attachment => ({ name: file.name, type: file.type, size: file.size }));
          event.target.value = '';
          if (files.length) change({ attachments: [...draft.attachments, ...files] });
        }}
      />
    </Page>
  );
}

function pick(input: HTMLInputElement, accept: string) {
  input.accept = accept;
  input.click();
}

const UNITS = ['KB', 'MB', 'GB'];
/** Apple's ByteCountFormatter for files. */
export function fileSize(bytes: number, locale: Locale): string {
  if (bytes < 1000) return `${bytes} byte${locale === 'en' && bytes !== 1 ? 's' : ''}`;
  let [size, unit] = [bytes / 1000, 0];
  while (size >= 999.5 && unit < 2) [size, unit] = [size / 1000, unit + 1];
  return `${unit === 0 ? Math.round(size) : Number(size.toFixed(unit === 1 ? 1 : 2))} ${UNITS[unit]}`;
}

/**
 * iOS lets the empty half of a mark run past the end of a line, which here a little more room gives it.
 * shortcut: all lines of the text get that room, which matters if another has 19 characters and no mark; drop it once WebKit has `text-spacing-trim`.
 */
const FULL_LINE = /^[^\x00-\xff]{18}[。？！，、；：]/mu;

/** SwiftUI's TextEditor, as high as its text and 240 pt at least. */
function TextEditor({ label, value, onChange, ref }: { label: string; value: string; onChange: (value: string) => void; ref: RefObject<HTMLTextAreaElement | null> }) {
  useLayoutEffect(() => {
    const node = ref.current!;
    node.style.height = '0';
    node.toggleAttribute('data-long', node.scrollHeight > 240);
    node.style.height = `${Math.max(240, node.scrollHeight)}px`;
  }, [value, ref]);
  return <textarea ref={ref} className="text-editor" data-full={FULL_LINE.test(value) ? '' : undefined} aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />;
}

/** The app's MailRecipientTokenField: finished addresses stand as bubbles before what is being typed. */
function Recipients({ label, value, onChange, known, others }: { label: string; value: string; onChange: (value: string) => void; known: Address[]; others: string[] }) {
  const { t } = useLocale();
  const input = useRef<HTMLInputElement>(null);
  const [tokens, setTokens] = useState(() => split(value));
  const [typed, setTyped] = useState('');
  const [focused, setFocused] = useState(false);

  const put = (now: string[], rest: string) => {
    setTokens(now);
    setTyped(rest);
    onChange([...now, rest.trim()].filter(Boolean).join(', '));
  };
  const finish = () => typed.trim() && put([...tokens, typed.trim()], '');
  const taken = new Set([...tokens, ...others.flatMap(split)].map((one) => parseAddress(one)?.address.toLowerCase() ?? ''));
  const found = focused ? suggestions(known, typed, taken) : [];

  return (
    <>
      <div className="list-row compose-people" onClick={() => input.current?.focus()}>
        <span className="compose-label">{label}</span>
        <span className="compose-flow">
          {tokens.map((token, index) => (
            <span key={index} className="compose-token" data-wrong={parseAddress(token) ? undefined : ''}>
              <Pressable
                press="none"
                className="caption"
                onClick={(event) => {
                  event.stopPropagation();
                  put([...tokens.filter((_, at) => at !== index), ...(typed.trim() ? [typed.trim()] : [])], token);
                  input.current?.focus();
                }}
              >
                <LinesSpan>{token}</LinesSpan>
              </Pressable>
              <Pressable
                aria-label={`${t('action_remove')}, ${token}`}
                onClick={(event) => {
                  event.stopPropagation();
                  put(tokens.filter((_, at) => at !== index), typed);
                }}
              >
                <Icon name={sf('xmark', 'bold')} size={11} />
              </Pressable>
            </span>
          ))}
          <TextField
            ref={input}
            className={typed ? 'compose-typing compose-typed' : 'compose-typing'}
            type="text"
            inputMode="email"
            aria-label={label}
            value={typed}
            onSubmit={finish}
            onChange={(now) => {
              const { finished, rest } = takeTokens(now);
              put([...tokens, ...finished], rest);
            }}
            onKeyDown={(event) => event.key === 'Tab' && finish()}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              finish();
            }}
          />
        </span>
      </div>
      {found.length ? (
        <div className="list-row compose-found" role="group" aria-label={t('a11y_school_mail_recipient_suggestions')}>
          {found.map((one) => (
            <Pressable key={one.address} onMouseDown={(event) => event.preventDefault()} onClick={() => put([...tokens, formatAddress(one)], '')}>
              <span className="lines">{highlight(one.name ?? one.address, typed)}</span>
              {one.name ? <span className="subheadline secondary lines">{highlight(one.address, typed)}</span> : null}
            </Pressable>
          ))}
        </div>
      ) : null}
    </>
  );
}

const split = (value: string) => splitTopLevel(value).map((one) => one.trim()).filter(Boolean);

function highlight(shown: string, typed: string): ReactNode {
  const query = typed.trim();
  const at = query ? shown.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return shown;
  return <Fragment>{shown.slice(0, at)}<b className="semibold">{shown.slice(at, at + query.length)}</b>{shown.slice(at + query.length)}</Fragment>;
}
