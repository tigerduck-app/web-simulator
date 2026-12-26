import { useRef, useState } from 'react';
import { text } from '../../lib/demo';
import { useFinger } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { useLink } from '../../lib/link';
import { useNav } from '../../lib/nav';
import { useSession } from '../../lib/session';
import { clock, dayOf, MINUTE_MS, monthDay, useNow } from '../../lib/time';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon } from '../../ui/Icon';
import { Menu } from '../../ui/Menu';
import { TabPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SignInCard } from '../../ui/SignInCard';
import { useSwipe } from '../../ui/swipe';
import { Text } from '../../ui/Text';
import { OWN_NAME } from '../classtable/table';
import { useFolderName } from './folders';
import { FOLDERS, inFolder, isExternal, useMail, type Message } from './mailbox';
import { MoveDialog } from './MoveDialog';

/** What stands for the school password that the app has already. */
const KEPT = '·'.repeat(11);

/** The school's mail (SchoolMailScreen.kt): its own sign-in, and then the mailbox. */
export function MailScreen() {
  const { mail } = useSession();
  return mail ? <Mailbox /> : <SignIn />;
}

function SignIn() {
  const { t } = useLocale();
  const { setMail } = useSession();
  const openLink = useLink();
  return (
    <TabPage title={t('feature_school_mail')} className="mail">
      <SignInCard
        title={t('school_mail_sign_in_prompt_title')} note={t('school_mail_sign_in_note')} labels={{ account: t('sign_in_student_id'), password: t('sign_in_password') }}
        account={OWN_NAME} password={KEPT} button={t('action_sign_in')} onSignIn={() => setMail(true)}
      >
        <Pressable className="text-button forgot" onClick={() => openLink('https://mail.ntust.edu.tw')}><Text of="label-medium">{t('school_mail_forgot_password')}</Text></Pressable>
      </SignInCard>
    </TabPage>
  );
}

function Mailbox() {
  const { t } = useLocale();
  const { push } = useNav();
  const { mails, folder, setFolder, unreadOnly, setUnreadOnly, notifies, setNotifies, readAll, change, remove, setOpened, setDraft } = useMail();
  const [menu, setMenu] = useState<'more' | 'unread'>();
  const [moving, setMoving] = useState<Message>();
  const [losing, setLosing] = useState<Message>();
  const [more, unread] = [useRef<HTMLButtonElement>(null), useRef<HTMLButtonElement>(null)];
  const { handlers, spent } = useFinger({ onHold: () => setMenu('unread') });
  const nameOf = useFolderName();
  const shown = inFolder(mails, folder, unreadOnly);
  const close = () => setMenu(undefined);
  const open = (mail: Message) => {
    if (mail.folder === 'drafts') {
      setDraft({ kind: 'draft', of: mail });
      return push('mail/compose');
    }
    setOpened(mail.id);
    push('mail/message');
  };
  return (
    <>
      <TabPage
        title={t('feature_school_mail')} className="mail"
        actions={<>
          <Pressable ref={unread} className="icon-button plain" role="switch" aria-checked={unreadOnly} aria-label={t('school_mail_unread_only')} {...handlers} onClick={() => spent.current || setUnreadOnly(!unreadOnly)}><Icon name={unreadOnly ? icon('FilterAlt') : icon('FilterAltOff')} /></Pressable>
          <Menu isOpen={menu === 'unread'} from={unread} onClose={close} sections={[[{ label: t('school_mail_mark_all_read'), icon: icon('DoneAll'), isOff: shown.every(({ seen }) => seen), onSelect: () => readAll(shown.map(({ id }) => id)) }]]} />
          <Pressable ref={more} className="icon-button" aria-label={t('action_more_actions')} aria-expanded={menu === 'more'} onClick={() => setMenu('more')}><Icon name={icon('MoreVert')} /></Pressable>
          <Menu
            isOpen={menu === 'more'} from={more} onClose={close}
            sections={[
              [{ label: t('school_mail_settings_notifications'), checked: notifies, onSelect: () => setNotifies(!notifies) }],
              [{ label: t('action_settings'), icon: icon('Settings'), onSelect: () => push('settings/mail') }],
            ]}
          />
        </>}
      >
        <div className="chips" role="radiogroup">
          {(['all', ...FOLDERS] as const).map((one) => (
            <Pressable key={one} className="chip" role="radio" aria-checked={one === folder} onClick={() => setFolder(one)}><span><Text of="label-large">{nameOf(one)}</Text></span></Pressable>
          ))}
        </div>
        {shown.length ? (
          <div className="mails">
            {shown.map((mail) => (
              <Row
                key={mail.id} mail={mail} onOpen={() => open(mail)} onMove={() => setMoving(mail)}
                onDelete={() => (mail.folder === 'trash' ? setLosing(mail) : change(mail.id, { folder: 'trash' }))}
              />
            ))}
          </div>
        ) : (
          <div className="empty no-mail"><Icon name={icon('Mail')} size={48} /><Text of="title-medium">{t('school_mail_empty_title')}</Text><Text of="body-small">{t('school_mail_empty_message')}</Text></div>
        )}
      </TabPage>
      <Pressable className="compose-button" aria-label={t('school_mail_compose')} onClick={() => { setDraft({ kind: 'new' }); push('mail/compose'); }}><Icon name={icon('Edit')} /></Pressable>
      <MoveDialog mail={moving} onClose={() => setMoving(undefined)} />
      <Dialog
        isOpen={losing !== undefined} title={t('school_mail_delete_forever_title')} message={t('school_mail_delete_forever_message')} dismiss={t('action_cancel')} onDismiss={() => setLosing(undefined)}
        confirm={{ label: t('school_mail_delete'), isRisky: true, onConfirm: () => { remove(losing!.id); setLosing(undefined); } }}
      />
    </>
  );
}

/** A mail in the list (MailCard): dragged to the right it is marked read or unread, and to the left thrown away. */
function Row({ mail, onOpen, onMove, onDelete }: { mail: Message; onOpen: () => void; onMove: () => void; onDelete: () => void }) {
  const { t, locale } = useLocale();
  const { change } = useMail();
  const now = useNow(MINUTE_MS);
  const [hasMenu, setMenu] = useState(false);
  const place = useRef<HTMLDivElement>(null);
  const { seen, flagged, from, attachments, date } = mail;
  const read = () => change(mail.id, { seen: !seen });
  const { row, drag } = useSwipe({ onLeft: onDelete, onRight: read });
  const { handlers, spent } = useFinger({ onHold: () => setMenu(true), drag });
  const readLabel = seen ? t('school_mail_mark_unread') : t('school_mail_mark_read');
  return (
    <div ref={place} className="mail-place">
      <div ref={row} className="mail-swipe">
        <span className="mail-under" aria-hidden="true"><Icon name={seen ? icon('MarkEmailUnread') : icon('MarkEmailRead')} size={26} className="read" /><Icon name={icon('Delete')} size={26} className="delete" /></span>
        <Pressable className={`mail-card ${seen ? '' : 'unread'}`} {...handlers} onClick={() => spent.current || onOpen()}>
          <span className="mail-line">
            {seen ? null : <i className="mail-dot" />}
            <Text of={seen ? 'label-medium-regular' : 'label-medium'} className="cut mail-from">{from.name}</Text>
            {isExternal(from) ? <span className="mail-external"><Text of="label-small">{t('school_mail_external_badge')}</Text></span> : null}
            <span className="mail-marks">
              {flagged ? <span role="img" aria-label={t('school_mail_flagged')}><Icon name={icon('Flag')} size={14} className="flag" /></span> : null}
              {attachments.length ? <span role="img" aria-label={t('school_mail_attachments')}><Icon name={icon('AttachFile')} size={14} /></span> : null}
              <Text of="label-small">{dayOf(date) === dayOf(now) ? clock(date) : monthDay(date)}</Text>
            </span>
          </span>
          <Text of={seen ? 'title-small-regular' : 'title-small'} className="two-lines">{text(mail.subject, locale) || t('school_mail_no_subject')}</Text>
        </Pressable>
      </div>
      <Menu
        isOpen={hasMenu} from={place} onClose={() => setMenu(false)}
        sections={[
          [
            { label: readLabel, onSelect: read }, { label: flagged ? t('school_mail_unflag') : t('school_mail_flag'), onSelect: () => change(mail.id, { flagged: !flagged }) },
            { label: t('school_mail_move_to'), onSelect: onMove },
          ],
          [{ label: t('school_mail_delete'), isRisky: true, onSelect: onDelete }],
        ]}
      />
    </div>
  );
}
