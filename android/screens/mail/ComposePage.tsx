import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useBack } from '../../lib/back';
import { useLocale } from '../../lib/i18n';
import { useNav } from '../../lib/nav';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon } from '../../ui/Icon';
import { PushedPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Snackbar } from '../../ui/Snackbar';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { toast } from '../../ui/toast';
import { prefilled } from './body';
import { OWN, useMail, type Address } from './mailbox';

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
  const { draft, add, remove } = useMail();
  const first = useMemo(() => prefilled(draft.kind, draft.of, locale, {
    quote: (date, sender) => t('school_mail_quote_header', date, sender), forwarded: t('school_mail_forwarded_header'), from: (value) => t('school_mail_forward_from', value),
    date: (value) => t('school_mail_forward_date', value), subject: (value) => t('school_mail_forward_subject', value), to: (value) => t('school_mail_details_to', value),
  }), []);
  const [to, setTo] = useState(first.to);
  const [cc, setCc] = useState<string[]>([]);
  const [bcc, setBcc] = useState<string[]>([]);
  const [hasCopies, setCopies] = useState(false);
  const [subject, setSubject] = useState(first.subject);
  const [body, setBody] = useState(first.body);
  const [asks, setAsks] = useState<'send' | 'leave' | 'whom' | 'wrong'>();
  const [isHeld, setHeld] = useState(false);
  const [isBack, setBack] = useState(false);
  const isChanged = to.join() !== first.to.join() || cc.length + bcc.length > 0 || subject !== first.subject || body !== first.body;
  const answer = () => setAsks(undefined);
  const wrong = [...to, ...cc, ...bcc].filter((one) => !isAddress(one));

  const keep = (folder: 'sent' | 'drafts') => {
    // A draft that is written on or sent takes the place of the one it was.
    if (draft.kind === 'draft') remove(draft.of!.id);
    add({ folder, from: OWN, to: [...to, ...cc].map(addressOf), subject, date: Date.now(), seen: true, flagged: false, plain: body, remoteImages: false, attachments: [] });
    pop();
  };
  const leave = () => {
    if (isHeld) return;
    if (isChanged) setAsks('leave');
    else pop();
  };
  useBack(true, leave);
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
        <Recipients label={t('school_mail_to')} value={to} onChange={setTo} />
        {hasCopies ? (
          <><Recipients label={t('school_mail_cc')} value={cc} onChange={setCc} /><Recipients label={t('school_mail_bcc')} value={bcc} onChange={setBcc} /></>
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
        isOpen={asks === 'leave'} title={t('school_mail_leave_title')} dismiss={t('school_mail_keep_editing')} onDismiss={answer}
        confirm={{ label: t('school_mail_save_draft'), onConfirm: () => { answer(); toast(t('school_mail_saved')); keep('drafts'); } }}
      >
        <Pressable className="text-button dialog-choice risky-words" onClick={() => { answer(); pop(); }}><Text of="label-large">{t('school_mail_discard')}</Text></Pressable>
      </Dialog>
    </PushedPage>
  );
}

/** Whom a mail goes to (MailRecipientTokenField): a bubble for each, and behind them the one being typed. */
function Recipients({ label, value, onChange }: { label: string; value: readonly string[]; onChange: (value: string[]) => void }) {
  const { t } = useLocale();
  const id = useId();
  const [typed, setTyped] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const finish = (words = typed) => {
    const found = words.split(/[,;\n]/).map((one) => one.trim()).filter(Boolean);
    setTyped('');
    if (found.length) onChange([...value, ...found.filter((one) => !value.includes(one))]);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Enter') finish();
    else if (event.key !== 'Backspace' || typed || !value.length) return;
    else {
      setTyped(value.at(-1)!);
      onChange(value.slice(0, -1));
    }
    event.preventDefault();
  };
  return (
    <div className="field square recipients" data-filled={typed || value.length ? '' : undefined} onClick={(event) => event.target === event.currentTarget && input.current!.focus()}>
      {value.map((one) => (
        <span key={one} className={`bubble ${isAddress(one) ? '' : 'wrong'}`}>
          <button type="button" className="bubble-words" onClick={() => { finish(); onChange(value.filter((other) => other !== one)); setTyped(one); input.current!.focus(); }}><Text of="body-medium" className="lines">{[one.slice(0, one.lastIndexOf(' ') + 1), <span key="address" className="unbroken">{one.slice(one.lastIndexOf(' ') + 1)}</span>]}</Text></button>
          <button type="button" className="bubble-remove" aria-label={`${t('action_remove')} ${one}`} onClick={() => onChange(value.filter((other) => other !== one))}><Icon name={icon('Close')} size={16} /></button>
        </span>
      ))}
      <input ref={input} id={id} type="text" inputMode="email" autoComplete="off" spellCheck={false} aria-label={label} value={typed} onChange={({ target }) => (/[,;\n]/.test(target.value) ? finish(target.value) : setTyped(target.value))} onKeyDown={onKey} onBlur={() => finish()} />
      <label htmlFor={id}><Text of="body-large">{label}</Text></label>
      <fieldset aria-hidden="true"><legend><Text of="body-small">{label}</Text></legend></fieldset>
    </div>
  );
}
