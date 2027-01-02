import { k, useLocale } from '../../lib/i18n';
import { BarButton } from '../../ui/bar';
import { SheetClose } from '../../ui/controls';
import { Icon, pictureOf, sf, type Symbol } from '../../ui/Icon';
import { setLine } from '../../ui/Lines';
import { List, Row, Section } from '../../ui/list';
import { useOverlays, useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { langOf, ROLES, senderOf, subjectOf, useMailbox, type Mail, type Role } from './mailbox';

export type RowAction = 'reply' | 'replyAll' | 'forward' | 'read' | 'flag' | 'move' | 'trash';

export const REPLIES = [
  { action: 'reply', label: k('school_mail_reply'), icon: sf('arrowshape.turn.up.left'), filled: sf('arrowshape.turn.up.left.fill') },
  { action: 'replyAll', label: k('school_mail_reply_all'), icon: sf('arrowshape.turn.up.left.2'), filled: sf('arrowshape.turn.up.left.2.fill') },
  { action: 'forward', label: k('school_mail_forward'), icon: sf('arrowshape.turn.up.right'), filled: sf('arrowshape.turn.up.right.fill') },
] as const;

/** iOS rounds a row up to whole pixels, and a third of a point comes out a trace too large. */
const rowOf = (icon: Symbol) => {
  const { height } = pictureOf(icon, 20);
  return Number.isInteger(height) ? height : height + 1 / 3;
};

/** What else can be done with a mail of the list, in the app's groups. */
export const groupsOf = ({ seen, flagged }: Mail) => [
  [
    { action: 'flag', label: flagged ? k('school_mail_unflag') : k('school_mail_flag'), icon: flagged ? sf('flag.slash') : sf('flag') },
    { action: 'read', label: seen ? k('school_mail_mark_unread') : k('school_mail_mark_read'), icon: seen ? sf('envelope.badge') : sf('envelope.open') },
  ],
  [{ action: 'move', label: k('school_mail_move_to'), icon: sf('folder') }],
] as const;

/** Moves a mail to the trash, and one that is there goes for good once the student confirms. `then` runs when it has gone, `stays` when it does not go. */
export function useDeleteMail() {
  const { t } = useLocale();
  const { dialog } = useOverlays();
  const box = useMailbox();
  return ({ id, folder }: Mail, then?: () => void, stays?: () => void) => {
    const leave = () => {
      if (folder === 'trash') box.remove(id);
      else box.move(id, 'trash');
      then?.();
    };
    if (folder !== 'trash') return leave();
    dialog({
      title: t('school_mail_delete_forever_title'),
      message: t('school_mail_delete_forever_message'),
      buttons: [{ label: t('school_mail_delete'), role: 'destructive', onSelect: leave }, { label: t('action_cancel'), role: 'cancel', onSelect: stays }],
    });
  };
}

/** The app's MailRowActionsSheet: what can be done with a mail of the list. */
export function ActionsSheet({ mail, onChoose }: { mail: Mail; onChoose: (action: RowAction) => void }) {
  const { t, locale } = useLocale();
  const sheet = useSheet();
  const choose = (action: RowAction) => {
    onChoose(action);
    sheet?.dismiss();
  };
  return (
    <Page title={senderOf(mail, t, locale)} heading="none" className="mail-actions glass-sheet">
      <div className="mail-actions-head">
        <span>
          <b className="headline one-line" lang={langOf(senderOf(mail, t, locale), locale)}>{setLine(senderOf(mail, t, locale))}</b>
          <span className="subheadline secondary one-line">{setLine(subjectOf(mail, t, locale))}</span>
        </span>
        <SheetClose />
      </div>
      <div className="mail-tiles">
        {[...REPLIES, { action: 'trash', label: k('school_mail_delete'), filled: sf('trash') } as const].map(({ action, label, filled }) => (
          <Pressable key={action} className="mail-tile" data-red={action === 'trash' ? '' : undefined} onClick={() => choose(action)}>
            <Icon name={filled} size={22} />
            <span className="subheadline lines">{t(label)}</span>
          </Pressable>
        ))}
      </div>
      <List>
        {groupsOf(mail).map((group) => (
          <Section key={group[0].action}>
            {group.map(({ action, label, icon }) => (
              <Row key={action} title={t(label)} trailing={<span className="mail-action-icon" style={{ height: rowOf(icon) }}><Icon name={icon} size={20} /></span>} onClick={() => choose(action)} />
            ))}
          </Section>
        ))}
      </List>
    </Page>
  );
}

/** The app's MailMoveSheet: every folder but the mail's own. */
export function MoveSheet({ mail, onMove }: { mail: Mail; onMove: (folder: Role) => void }) {
  const { t } = useLocale();
  const sheet = useSheet();
  return (
    <Page title={t('school_mail_move_to')} heading="center" className="glass-sheet" leading={<BarButton label={t('action_cancel')} onClick={() => sheet?.dismiss()} />}>
      <List>
        <Section>
          {ROLES.filter(({ id }) => id !== mail.folder).map(({ id, title }) => (
            <Row
              key={id}
              title={t(title)}
              tint="accent"
              onClick={() => {
                onMove(id);
                sheet?.dismiss();
              }}
            />
          ))}
        </Section>
      </List>
    </Page>
  );
}
