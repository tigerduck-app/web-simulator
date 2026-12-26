import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useBack } from '../../lib/back';
import { useLocale } from '../../lib/i18n';
import { useAskBeforeLeaving, useNav } from '../../lib/nav';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon } from '../../ui/Icon';
import { PushedPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Snackbar } from '../../ui/Snackbar';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { toast } from '../../ui/toast';
import { distinct, prefilled } from './body';
import { OWN, useMail, type Address } from './mailbox';
import { edit, entriesOf, finish, recipientsOf, remove, type, type Recipients as Field } from './recipients';

/** So long the app keeps a mail back before it goes, for the student to think again. */
const HOLD_MS = 5000;
const isAddress = (words: string) => /^(?:[^<>]*<)?[\w.+-]+@[\w-]+(?:\.[\w-]+)+>?$/.test(words.trim());
const addressOf = (words: string): Address => {
  const [, name = '', address = words] = words.match(/^(.*?)\s*<(.+)>$/) ?? [];
  return { name, address };
};

/** Writes a mail (SchoolMailComposeScreen.kt). What is sent goes to this phone's own Sent and nowhere else. */
export function ComposePage() {
  const { t, locale } = useLocale();
  const { pop } = useNav();
  const { draft, add, remove: drop } = useMail();
  const first = useMemo(() => ({ ...prefilled(draft.kind, draft.of, locale, {
    quote: (date, sender) => t('school_mail_quote_header', date, sender), forwarded: t('school_mail_forwarded_header'), from: (value) => t('school_mail_forward_from', value),
    date: (value) => t('school_mail_forward_date', value), subject: (value) => t('school_mail_forward_subject', value), to: (value) => t('school_mail_details_to', value),
  }), ...(draft.to ? { to: [draft.to] } : {}) }), []);
  const [toField, setTo] = useState(() => recipientsOf(first.to));
  const [ccField, setCc] = useState(() => recipientsOf(first.cc));
  const [bccField, setBcc] = useState(() => recipientsOf([]));
  const [to, cc, bcc] = [toField, ccField, bccField].map(entriesOf);
  const [hasCopies, setCopies] = useState(first.cc.length > 0);
  const [subject, setSubject] = useState(first.subject);
  const [body, setBody] = useState(first.body);
  const [asks, setAsks] = useState<'send' | 'leave' | 'whom' | 'wrong'>();
  const [isHeld, setHeld] = useState(false);
  const [isBack, setBack] = useState(false);
  const isChanged = JSON.stringify([to, cc, bcc, subject, body]) !== JSON.stringify([first.to, first.cc, [], first.subject, first.body]);
  /** Where a tab would go, once the question is answered. */
  const move = useRef<() => void>(undefined);
  const answer = () => setAsks(undefined);
  const stay = () => {
    move.current = undefined;
    answer();
  };
  const go = () => (move.current ?? pop)();
  const wrong = [...to, ...cc, ...bcc].filter((one) => !isAddress(one));

  const keep = (folder: 'sent' | 'drafts') => {
    // A draft that is written on or sent takes the place of the one it was.
    if (draft.kind === 'draft') drop(draft.of!.id);
    add({ folder, from: OWN, to: distinct(to.map(addressOf)), cc: distinct(cc.map(addressOf)), subject: subject.trim(), date: Date.now(), seen: true, flagged: false, plain: body, remoteImages: false, attachments: [] });
    go();
  };
  const leave = () => {
    if (isHeld) return;
    if (isChanged) setAsks('leave');
    else pop();
  };
  useBack(true, leave);
  useAskBeforeLeaving((to) => {
    if (isHeld) return;
    if (!isChanged) return to();
    move.current = to;
    setAsks('leave');
  });
  useEffect(() => {
    if (!isHeld) return;
    const timer = window.setTimeout(() => keep('sent'), HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [isHeld]);

  const titles = { new: t('school_mail_compose'), draft: t('school_mail_compose'), reply: t('school_mail_reply'), replyAll: t('school_mail_reply_all'), forward: t('school_mail_forward') };
  const isOff = isHeld;
  return (
    <PushedPage
      title={titles[draft.kind]} onBack={leave}
      actions={<>
        {/* The pictures and files of the phone are not drawn yet. */}
        <Pressable className="icon-button" aria-label={t('school_mail_add_photo')} disabled={isOff}><Icon name={icon('Image')} /></Pressable>
        <Pressable className="icon-button" aria-label={t('school_mail_add_attachment')} disabled={isOff}><Icon name={icon('AttachFile')} /></Pressable>
        <Pressable className="text-button" disabled={isOff} onClick={() => setAsks(wrong.length ? 'wrong' : to.length + cc.length + bcc.length ? 'send' : 'whom')}><Text of="label-large">{t('school_mail_send')}</Text></Pressable>
      </>}
    >
      <div className="compose" inert={isOff}>
        <Recipients label={t('school_mail_to')} field={toField} onChange={setTo} />
        {hasCopies ? (
          <><Recipients label={t('school_mail_cc')} field={ccField} onChange={setCc} /><Recipients label={t('school_mail_bcc')} field={bccField} onChange={setBcc} /></>
        ) : <Pressable className="text-button compose-copies" onClick={() => setCopies(true)}><Text of="label-large">{t('school_mail_show_cc_bcc')}</Text></Pressable>}
        <TextField look="square" label={t('school_mail_subject')} value={subject} onChange={setSubject} />
        <TextField look="area" label={t('school_mail_body')} value={body} onChange={setBody} />
      </div>
      <Snackbar isOpen={isHeld} words={t('school_mail_sending_hold')} action={t('school_mail_undo_send')} onAction={() => { setHeld(false); setBack(true); }} />
      <Snackbar isOpen={isBack && !isHeld} words={t('school_mail_send_undone')} onGone={() => setBack(false)} />
      <Dialog
        isOpen={asks === 'send'} title={t('school_mail_send_confirm_title')} dismiss={t('school_mail_keep_editing')} onDismiss={answer}
        confirm={{ label: t('school_mail_send'), onConfirm: () => { answer(); setBack(false); setHeld(true); } }}
      />
      <Dialog
        isOpen={asks === 'whom' || asks === 'wrong'} title={t('feature_school_mail')} message={asks === 'wrong' ? t('school_mail_invalid_recipients', wrong.join(', ')) : t('school_mail_no_recipient')}
        confirm={{ label: t('action_got_it'), onConfirm: answer }} onDismiss={answer}
      />
      <Dialog
        isOpen={asks === 'leave'} title={t('school_mail_leave_title')} dismiss={t('school_mail_keep_editing')} onDismiss={stay}
        confirm={{ label: t('school_mail_save_draft'), onConfirm: () => {
          // One that could not be sent is not saved either.
          if (wrong.length) {
            move.current = undefined;
            return setAsks('wrong');
          }
          answer();
          toast(t('school_mail_saved'));
          keep('drafts');
        } }}
      >
        <Pressable className="text-button dialog-choice risky-words" onClick={() => { answer(); go(); }}><Text of="label-large">{t('school_mail_discard')}</Text></Pressable>
      </Dialog>
    </PushedPage>
  );
}

/** Whom a mail goes to (MailRecipientTokenField): a bubble for each, and among them the one being typed. */
function Recipients({ label, field, onChange }: { label: string; field: Field; onChange: (change: (field: Field) => Field) => void }) {
  const { t } = useLocale();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const { tokens, typed, at } = field;
  const onKey = (event: KeyboardEvent) => {
    // The keyboard's own: it is still picking the letters.
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') onChange(finish);
    else if (event.key === 'Backspace' && !typed && at) onChange((all) => edit(all, tokens[at - 1].id));
    else return;
    event.preventDefault();
  };
  const bubbles = tokens.map(({ id: token, text: one }) => (
    <span key={token} className={`bubble ${isAddress(one) ? '' : 'wrong'}`}>
      <button type="button" className="bubble-words" onClick={() => { onChange((all) => edit(all, token)); input.current!.focus(); }}><Text of="body-medium" className="lines">{[one.slice(0, one.lastIndexOf(' ') + 1), <span key="address" className="unbroken">{one.slice(one.lastIndexOf(' ') + 1)}</span>]}</Text></button>
      <button type="button" className="bubble-remove" aria-label={`${t('action_remove')} ${one}`} onClick={() => onChange((all) => remove(all, token))}><Icon name={icon('Close')} size={16} /></button>
    </span>
  ));
  return (
    <div className="field square recipients" data-filled={typed || tokens.length ? '' : undefined} onClick={(event) => event.target === event.currentTarget && input.current!.focus()}>
      {[
        ...bubbles.slice(0, at),
        <input
          key="typed" ref={input} id={id} type="text" inputMode="email" autoComplete="off" spellCheck={false} aria-label={label} value={typed}
          onChange={({ target: { value }, nativeEvent }) => onChange((all) => ((nativeEvent as InputEvent).isComposing ? { ...all, typed: value } : type(all, value)))}
          onCompositionEnd={({ currentTarget: { value } }) => onChange((all) => type(all, value))} onKeyDown={onKey} onBlur={() => onChange(finish)}
        />,
        ...bubbles.slice(at),
      ]}
      <label htmlFor={id}><Text of="body-large">{label}</Text></label>
      <fieldset aria-hidden="true"><legend><Text of="body-small">{label}</Text></legend></fieldset>
    </div>
  );
}
