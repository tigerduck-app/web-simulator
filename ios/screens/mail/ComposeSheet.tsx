import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { text } from '../../lib/demo';
import { fileSize } from '../../lib/fileSize';
import { k, useLocale, type Locale, type Translate } from '../../lib/i18n';
import { DEFAULT, useListMotion } from '../../lib/listMotion';
import { useSettings } from '../../lib/settings';
import { TextField } from '../../ui/fields';
import { BarButton } from '../../ui/bar';
import { Icon, sf } from '../../ui/Icon';
import { LinesSpan, setText } from '../../ui/Lines';
import { useJoined } from '../../ui/list';
import { useOverlays, useSheet, type AlertButton } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { useShowFile } from '../course/files';
import { formatAddress, parseAddress, shownName, splitTopLevel, takeTokens, type Address } from './addresses';
import { fullDateTime } from '../../lib/time';
import { bodyText, contacts, OWN, senderOf, suggestions, useMailbox, type Attachment, type Mail } from './mailbox';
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
  const empty: Draft = { to, cc: '', bcc: '', subject: '', body: '', attachments: [] };
  if (!mail || mode === 'new') return empty;
  const subject = text(mail.subject, locale);
  const body = bodyText(mail, locale);
  const from = formatAddress({ address: mail.from.address, name: text(mail.from.name, locale) });
  if (mode === 'draft') return { ...empty, to: mail.to.join(', '), cc: mail.cc.join(', '), bcc: mail.bcc?.join(', ') ?? '', subject, body, attachments: mail.attachments };
  if (mode === 'forward') {
    const head = [
      t('school_mail_forwarded_header'), t('school_mail_forward_from', from), t('school_mail_forward_date', fullDateTime(mail.date)),
      t('school_mail_forward_subject', subject), t('school_mail_details_to', mail.to.join(', ')),
    ];
    return { ...empty, subject: startsWith(subject, ['fwd:', 'fw:']) ? subject : `Fwd: ${subject}`, body: `\n\n${head.join('\n')}\n\n${body}`, attachments: mail.attachments };
  }
  const taken = new Set([mail.from.address.toLowerCase(), OWN.address]);
  const cc = mode === 'replyAll' ? [...mail.to, ...mail.cc].filter((one) => !taken.has(one.toLowerCase()) && taken.add(one.toLowerCase())) : [];
  const quote = body.split('\n').map((line) => `> ${line}`).join('\n');
  return {
    ...empty, to: from, cc: cc.join(', '),
    subject: startsWith(subject, ['re:']) ? subject : `Re: ${subject}`,
    body: `\n\n${t('school_mail_quote_header', fullDateTime(mail.date), senderOf(mail, t, locale))}\n${quote}`,
  };
}

const same = (a: Draft, b: Draft) =>
  a.to === b.to && a.cc === b.cc && a.bcc === b.bcc && a.subject === b.subject && a.body === b.body && a.attachments.length === b.attachments.length && a.attachments.every((file, index) => file === b.attachments[index]);

/** What a mail may hold, encoded. */
const MOST_BYTES = 50 * 1024 * 1024;
/** As many as they are once they are text, 57 bytes to a line of 78. */
/** The app's estimateEncodedSize: a text as quoted-printable in lines of 75, files as base64 in lines of 57 bytes, and their headers. */
function encodedSize({ body, attachments }: Draft): number {
  let [total, column] = [4096, 0];
  for (const byte of new TextEncoder().encode(body)) {
    const cost = byte >= 33 && byte <= 126 && byte !== 61 ? 1 : 3;
    if (column + cost > 75) [total, column] = [total + 3, 0];
    total += cost;
    column += cost;
  }
  return attachments.reduce((sum, { size = 0 }) => sum + Math.ceil(size / 57) * 78 + 512, total);
}

type Field = 'to' | 'cc' | 'bcc' | 'subject' | 'body';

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
  const [focused, setFocused] = useState<Field>();
  const [unfolded, setUnfolded] = useState(() => draft.cc !== '' || draft.bcc !== '');
  const page = useRef<HTMLDivElement>(null);
  const to = useRef<HTMLInputElement>(null);
  const subject = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const rows = useRef<HTMLDivElement>(null);
  useListMotion(rows, String(unfolded), 'data-item', DEFAULT);
  const changed = !same(draft, start);
  /** A second tap on Send as the sheet goes sends nothing more. */
  const sent = useRef(false);
  /** Frees pictures picked here; those of the draft that was opened are still in the mailbox. */
  const release = (files: Attachment[]) => {
    for (const file of files) if (file.picture && !start.attachments.includes(file)) URL.revokeObjectURL(file.picture);
  };
  const change = (now: Partial<Draft>) => setDraft((all) => ({ ...all, ...now }));
  const known = useMemo(() => contacts(box.mails, Date.now(), locale), [box.mails, locale]);

  useEffect(() => sheet?.keep(changed), [sheet, changed]);
  // The app starts where there is something to write.
  useEffect(() => {
    const first = context.mode === 'reply' || context.mode === 'replyAll' ? body : context.mode === 'forward' || (context.mode === 'new' && !draft.to) ? to : undefined;
    first?.current!.focus({ preventScroll: true });
    if (first === body) body.current!.setSelectionRange(0, 0);
  }, []);
  const focus = (field: Field) => {
    setFocused(field);
    setUnfolded(field === 'cc' || field === 'bcc' || draft.cc !== '' || draft.bcc !== '');
  };

  const complain = (message: string) => {
    setError(message);
    overlays.alert({ title: t('feature_school_mail'), message, buttons: [{ label: t('action_got_it') }] });
  };
  const read = (field: string) => split(field).map(parseAddress);
  /** The recipients, or null once the visitor knows what is wrong with them. */
  const recipients = (): Record<'to' | 'cc' | 'bcc', string[]> | null => {
    const wrong = [draft.to, draft.cc, draft.bcc].flatMap(split).filter((one) => !parseAddress(one));
    setError('');
    if (wrong.length) complain(t('school_mail_invalid_recipients', wrong.join(', ')));
    else if (encodedSize(draft) > MOST_BYTES) complain(t('school_mail_too_large'));
    else {
      const [a, b, c] = [draft.to, draft.cc, draft.bcc].map((field) => read(field).map((one) => one!.address));
      return { to: a, cc: b, bcc: c };
    }
    return null;
  };
  const from = context.mode === 'draft' ? context.mail?.id : undefined;
  const filed = (folder: 'sent' | 'drafts', { to, cc, bcc }: Record<'to' | 'cc' | 'bcc', string[]>) => ({
    folder, from: { ...OWN, name: settings.mailDisplayName?.trim() || undefined }, to, cc, bcc: folder === 'drafts' ? bcc : undefined, subject: draft.subject, date: Date.now(),
    seen: true, plain: draft.body, remoteImages: false, attachments: draft.attachments,
  });

  const send = (button: HTMLButtonElement) => {
    const people = recipients();
    if (!people) return;
    const go = () => {
      if (sent.current) return;
      sent.current = true;
      const mail = filed('sent', people);
      hold.hold({ draft: from, deliver: () => box.file(mail, from), composer: <ComposeSheet {...context} written={draft} /> });
      sheet?.dismiss();
    };
    if (draft.subject.trim()) return go();
    overlays.dialog({ title: t('school_mail_empty_subject_title'), buttons: [{ label: t('school_mail_send'), onSelect: go }, { label: t('school_mail_keep_editing'), role: 'cancel' }] }, button);
  };
  const close = (button: HTMLButtonElement) => {
    if (!changed) return sheet?.dismiss();
    const dismiss = () => sheet?.dismiss();
    const discard = () => {
      release(draft.attachments);
      dismiss();
    };
    const buttons: AlertButton[] = [
      {
        label: t('school_mail_delete_draft'), role: 'destructive',
        onSelect: () => {
          if (from !== undefined) box.move(from, 'trash');
          discard();
        },
      },
      ...(context.mode === 'draft' ? [{ label: t('school_mail_discard_changes'), onSelect: discard }] : []),
      {
        label: t('school_mail_save_draft'),
        onSelect: () => {
          const people = recipients();
          if (!people) return;
          box.file(filed('drafts', people), from);
          dismiss();
        },
      },
      { label: t('school_mail_keep_editing'), role: 'cancel' },
    ];
    overlays.dialog({ buttons }, button);
  };
  const attach = (files: File[]) => {
    setError('');
    let room = MOST_BYTES - draft.attachments.reduce((sum, { size = 0 }) => sum + size, 0);
    // Only the names and sizes of what the visitor picks are read, and its picture shows from where it is.
    const fit = files.filter(({ size }) => size <= room && ((room -= size), true));
    change({ attachments: [...draft.attachments, ...fit.map((file): Attachment => ({ name: file.name, type: file.type, size: file.size, picture: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined }))] });
    if (fit.length < files.length) complain(t('school_mail_too_large'));
    requestAnimationFrame(() => page.current?.scrollTo({ top: page.current.scrollHeight, behavior: 'smooth' }));
  };

  const people = (key: 'to' | 'cc' | 'bcc', title: string) => (
    <Recipients
      item={key} ref={key === 'to' ? to : undefined} title={title} value={draft[key]} focused={focused === key} known={known}
      onFocus={() => focus(key)} onBlur={() => setFocused(undefined)} onChange={(value) => change({ [key]: value })}
      others={(['to', 'cc', 'bcc'] as const).filter((other) => other !== key).map((other) => draft[other])}
    />
  );
  const [cc, bcc] = [t('school_mail_cc'), t('school_mail_bcc')];
  const addressed = [draft.to, draft.cc, draft.bcc].flatMap(read).some(Boolean);
  const isAddressing = focused === 'to' || focused === 'cc' || focused === 'bcc';

  return (
    <Page
      title={draft.subject.trim() ? draft.subject : t(TITLES[context.mode])}
      heading="large"
      className="compose"
      scrollRef={page}
      leading={<BarButton label={t('action_close')} icon={sf('xmark', 'medium', 'large')} plain onClick={close} />}
      trailing={<BarButton label={t('school_mail_send')} icon={sf('arrow.up', 'semibold', 'large')} prominent disabled={!addressed} onClick={send} />}
      overlay={
        <div className="compose-attach" data-away={isAddressing ? '' : undefined} inert={isAddressing}>
          <Pressable
            press="glass" className="glass" aria-haspopup="menu" aria-label={t('school_mail_attachments')}
            onClick={(event) => overlays.menu(event.currentTarget, [{
              items: [
                { label: t('school_mail_add_attachment'), icon: sf('doc'), onSelect: () => pick(picker.current!, '') },
                { label: t('school_mail_photo_library'), icon: sf('photo.on.rectangle'), onSelect: () => pick(picker.current!, 'image/*') },
              ],
            }])}
          >
            <Icon name={sf('paperclip', 'medium')} size={20} />
          </Pressable>
        </div>
      }
    >
      <div ref={rows} className="compose-rows">
        {people('to', t('school_mail_to'))}
        {people('cc', unfolded ? cc : `${cc}/${bcc}`)}
        {unfolded ? people('bcc', bcc) : null}
        <Line item="subject" title={t('school_mail_subject')} onClick={() => subject.current?.focus()}>
          <TextField
            ref={subject} value={draft.subject} aria-label={t('school_mail_subject')} enterKeyHint="next" keepsFocus
            onFocus={() => focus('subject')} onBlur={() => setFocused(undefined)} onChange={(value) => change({ subject: value })} onSubmit={() => body.current?.focus()}
          />
        </Line>
        <TextEditor ref={body} label={t('school_mail_body')} value={draft.body} onChange={(value) => change({ body: value })} onFocus={() => focus('body')} onBlur={() => setFocused(undefined)} />
        <div data-item="end">
          {draft.attachments.map((file, index) => (
            <Attached
              key={index} file={file}
              onRemove={() => {
                release([file]);
                change({ attachments: draft.attachments.filter((one) => one !== file) });
              }}
            />
          ))}
          {error ? <p className="compose-error caption"><Icon name={sf('xmark.circle')} size={12} /><span className="lines">{error}</span></p> : null}
        </div>
      </div>
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files.length) attach(files);
        }}
      />
    </Page>
  );
}

function pick(input: HTMLInputElement, accept: string) {
  input.accept = accept;
  input.click();
}

/** The app's MailComposeRow. A tap anywhere on it goes to its field. `name`: of one whose title changes, for its old and its new one to take turns. */
function Line({ item, name, title, onClick, children }: { item?: string; name?: string; title: string; onClick: () => void; children: ReactNode }) {
  const { t } = useLocale();
  return (
    <div className="compose-line" data-item={item} onClick={onClick}>
      <span key={title} className="compose-label" data-item={name && `${name}: ${title}`}>{setText(t('school_mail_field_label', title))}</span>
      {children}
    </div>
  );
}

/** A file of the mail: a tap shows it, the cross takes it out. */
function Attached({ file, onRemove }: { file: Attachment; onRemove: () => void }) {
  const { t, locale } = useLocale();
  const show = useShowFile();
  const joined = useJoined();
  const name = text(file.name, locale);
  const size = fileSize(file.size ?? 0);
  const picture = file.type?.startsWith('image/');
  // iOS cuts a long name in its middle: the end with what kind of file it is stays.
  const end = name.length > 24 ? name.length - 10 : name.length;
  return (
    <div className="compose-file">
      <Pressable className="compose-file-open" aria-label={joined(name, size)} disabled={!file.body && !file.picture} onClick={() => show({ name, body: file.body, picture: file.picture })}>
        <span className="compose-thumb">{file.picture ? <img src={file.picture} alt="" /> : <Icon name={picture ? sf('photo') : sf('doc')} size={20} />}</span>
        <span className="compose-file-name">
          <span className="compose-file-title"><span className="one-line">{name.slice(0, end)}</span>{name.slice(end)}</span>
          <span className="caption secondary">{size}</span>
        </span>
      </Pressable>
      <Pressable className="compose-file-out" aria-label={`${t('action_remove')}, ${name}`} onClick={onRemove}><Icon name={sf('xmark', 'semibold')} size={13} /></Pressable>
    </div>
  );
}

/**
 * iOS lets the empty half of a mark run past the end of a line, which here a little more room gives it.
 * shortcut: all lines of the text get that room, which matters if another has 19 characters and no mark; drop it once WebKit has `text-spacing-trim`.
 */
const FULL_LINE = /^[^\x00-\xff]{18}[。？！，、；：]/mu;

/** SwiftUI's TextEditor, as high as its text and 200 pt at least. */
function TextEditor({ label, value, onChange, ref, ...heard }: { label: string; value: string; onChange: (value: string) => void; onFocus: () => void; onBlur: () => void; ref: RefObject<HTMLTextAreaElement | null> }) {
  useLayoutEffect(() => {
    const node = ref.current!;
    node.style.height = '0';
    node.style.height = `${Math.max(200, node.scrollHeight)}px`;
  }, [value, ref]);
  return <textarea ref={ref} data-item="body" className="text-editor" data-full={FULL_LINE.test(value) ? '' : undefined} aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} {...heard} />;
}

/** The app's MailRecipientTokenField: finished recipients stand as text before what is being typed. */
function Recipients({ item, title, value, focused, onFocus, onBlur, onChange, known, others, ref }: {
  item: string; title: string; value: string; focused: boolean; onFocus: () => void; onBlur: () => void; onChange: (value: string) => void; known: Address[]; others: string[]; ref?: RefObject<HTMLInputElement | null>;
}) {
  const { t } = useLocale();
  const joined = useJoined();
  const { menu } = useOverlays();
  const own = useRef<HTMLInputElement>(null);
  const input = ref ?? own;
  const [tokens, setTokens] = useState(() => split(value));
  const [typed, setTyped] = useState('');

  const put = (now: string[], rest: string) => {
    setTokens(now);
    setTyped(rest);
    onChange([...now, rest.trim()].filter(Boolean).join(', '));
  };
  const all = () => [...tokens, ...(typed.trim() ? [typed.trim()] : [])];
  const finish = () => typed.trim() && put(all(), '');
  const without = (index: number) => tokens.filter((_, at) => at !== index);
  const taken = new Set([...tokens, ...others.flatMap(split)].map((one) => parseAddress(one)?.address.toLowerCase() ?? ''));
  const found = focused ? suggestions(known, typed, taken) : [];

  return (
    <div data-item={item}>
      <Line name={item === 'cc' ? item : undefined} title={title} onClick={() => input.current?.focus()}>
        <span className="compose-flow" data-item={item === 'cc' ? 'cc-flow' : undefined}>
          {tokens.map((token, index) => (
            <Pressable
              key={index}
              className="compose-person"
              aria-label={parseAddress(token) ? token : t('school_mail_invalid_recipients', token)}
              aria-haspopup="menu"
              data-wrong={parseAddress(token) ? undefined : ''}
              onClick={(event) => {
                event.stopPropagation();
                menu(event.currentTarget, [{
                  title: token,
                  items: [
                    {
                      label: t('school_mail_edit_recipient'), icon: sf('pencil'),
                      onSelect: () => {
                        put(all().filter((_, at) => at !== index), token);
                        // The page is not free before the menu has gone.
                        requestAnimationFrame(() => input.current?.focus());
                      },
                    },
                    { label: t('action_remove'), icon: sf('minus.circle'), destructive: true, onSelect: () => put(without(index), typed) },
                  ],
                }], 'text');
              }}
            >
              {parseAddress(token) ? null : <Icon name={sf('exclamationmark.circle.fill')} size={13} />}
              {/* As in `Fact`: this hyphen keeps its kerning in WebKit. */}
              <LinesSpan>{`${shownName(token).replaceAll('-', '\u2011')}${index === tokens.length - 1 && !focused ? '' : ','}`}</LinesSpan>
            </Pressable>
          ))}
          <TextField
            ref={input}
            className="compose-typing"
            inputMode="email"
            aria-label={title}
            value={typed}
            onSubmit={finish}
            onChange={(now) => {
              const { finished, rest } = takeTokens(now);
              put([...tokens, ...finished], rest);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Tab') finish();
              if (event.key === 'Backspace' && !typed && tokens.length) put(without(tokens.length - 1), '');
            }}
            onFocus={onFocus}
            onBlur={(event) => {
              // Under an alert iOS leaves the field as it is, and gives it the focus back.
              if (event.relatedTarget?.closest('.alert')) return;
              onBlur();
              finish();
            }}
          />
        </span>
        {/* The list of contacts is iOS's own, which this phone does not have. */}
        <Pressable className="compose-contact" style={focused ? undefined : { visibility: 'hidden' }} aria-label={t('school_mail_add_contact')} onMouseDown={(event) => event.preventDefault()} onClick={finish}>
          <Icon name={sf('plus.circle.fill', 'regular', 'layers')} size={28} />
        </Pressable>
      </Line>
      {found.length ? (
        <div className="compose-found" role="group" aria-label={t('a11y_school_mail_recipient_suggestions')}>
          {found.map((one) => (
            <Pressable key={one.address} aria-label={joined(one.name, one.address)} onMouseDown={(event) => event.preventDefault()} onClick={() => put([...tokens, formatAddress(one)], '')}>
              <span className="lines">{highlight(one.name ?? one.address, typed)}</span>
              {one.name ? <span className="subheadline secondary lines">{highlight(one.address, typed)}</span> : null}
            </Pressable>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const split = (value: string) => splitTopLevel(value).map((one) => one.trim()).filter(Boolean);

function highlight(shown: string, typed: string): ReactNode {
  const query = typed.trim();
  const at = query ? shown.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return shown;
  return <Fragment>{shown.slice(0, at)}<b className="semibold">{shown.slice(at, at + query.length)}</b>{shown.slice(at + query.length)}</Fragment>;
}
