import { k, useLocale } from '../../lib/i18n';
import { BarButton } from '../../ui/bar';
import { Icon, sf, StackedIcon } from '../../ui/Icon';
import { List, Row, Section } from '../../ui/list';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { langOf, ROLES, senderOf, subjectOf, type Mail, type Role } from './mailbox';

export type RowAction = 'reply' | 'replyAll' | 'forward' | 'read' | 'flag' | 'move' | 'trash';

export const REPLIES = [
  { action: 'reply', label: k('school_mail_reply'), icon: sf('arrowshape.turn.up.left') },
  { action: 'replyAll', label: k('school_mail_reply_all'), icon: sf('arrowshape.turn.up.left.2') },
  { action: 'forward', label: k('school_mail_forward'), icon: sf('arrowshape.turn.up.right') },
] as const;

/** The app's MailRowActionsSheet: what else can be done with a mail of the list. */
export function ActionsSheet({ mail, onChoose }: { mail: Mail; onChoose: (action: RowAction) => void }) {
  const { t, locale } = useLocale();
  const sheet = useSheet();
  const choose = (action: RowAction) => {
    onChoose(action);
    sheet?.dismiss();
  };
  return (
    <Page title={senderOf(mail, t)} heading="none" className="mail-actions glass-sheet">
      <div className="mail-actions-head">
        <span>
          <b className="headline one-line" lang={langOf(senderOf(mail, t), locale)}>{senderOf(mail, t)}</b>
          <span className="subheadline secondary one-line">{subjectOf(mail, t, locale)}</span>
        </span>
        <Pressable className="mail-close" aria-label={t('action_close')} onClick={() => sheet?.dismiss()}><Icon name={sf('xmark', 'semibold')} size={15} /></Pressable>
      </div>
      <div className="mail-tiles">
        {REPLIES.map(({ action, label, icon }) => (
          <Pressable key={action} className="mail-tile" onClick={() => choose(action)}>
            <StackedIcon name={icon} size={20} />
            <span className="caption lines">{t(label)}</span>
          </Pressable>
        ))}
      </div>
      <List>
        <Section>
          <Row
            title={mail.seen ? t('school_mail_mark_unread') : t('school_mail_mark_read')}
            className={mail.seen ? 'mail-mark-unread' : undefined}
            icon={mail.seen ? sf('envelope.badge', 'regular', 'large') : sf('envelope.open', 'regular', 'large')}
            onClick={() => choose('read')}
          />
          <Row
            title={mail.flagged ? t('school_mail_unflag') : t('school_mail_flag')}
            icon={mail.flagged ? sf('flag.slash', 'regular', 'large') : sf('flag', 'regular', 'large')}
            onClick={() => choose('flag')}
          />
          <Row title={t('school_mail_move_to')} icon={sf('folder', 'regular', 'large')} onClick={() => choose('move')} />
        </Section>
        <Section>
          <Row className="mail-delete" title={t('school_mail_delete')} icon={sf('trash', 'regular', 'large')} iconColor="var(--ios-red)" tint="destructive" onClick={() => choose('trash')} />
        </Section>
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
