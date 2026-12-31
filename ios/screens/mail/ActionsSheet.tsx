import { k, useLocale } from '../../lib/i18n';
import { BarButton } from '../../ui/bar';
import { SheetClose } from '../../ui/controls';
import { sf, StackedIcon, type Symbol } from '../../ui/Icon';
import { setLine } from '../../ui/Lines';
import { List, Row, Section } from '../../ui/list';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { langOf, ROLES, senderOf, subjectOf, type Mail, type Role } from './mailbox';

export type RowAction = 'reply' | 'replyAll' | 'forward' | 'read' | 'flag' | 'move' | 'trash';

export const REPLIES = [
  { action: 'reply', label: k('school_mail_reply'), icon: sf('arrowshape.turn.up.left'), filled: sf('arrowshape.turn.up.left.fill') },
  { action: 'replyAll', label: k('school_mail_reply_all'), icon: sf('arrowshape.turn.up.left.2'), filled: sf('arrowshape.turn.up.left.2.fill') },
  { action: 'forward', label: k('school_mail_forward'), icon: sf('arrowshape.turn.up.right'), filled: sf('arrowshape.turn.up.right.fill') },
] as const;

/** How high the app's rows are with these, less their padding. */
const ROW_HEIGHTS: Partial<Record<Symbol, number>> = { [sf('flag')]: 23, [sf('flag.slash')]: 26, [sf('envelope.badge')]: 23.67, [sf('envelope.open')]: 26 };

/** What else can be done with a mail of the list, in the app's groups. */
export const groupsOf = ({ seen, flagged }: Mail) => [
  [
    { action: 'flag', label: flagged ? k('school_mail_unflag') : k('school_mail_flag'), icon: flagged ? sf('flag.slash') : sf('flag') },
    { action: 'read', label: seen ? k('school_mail_mark_unread') : k('school_mail_mark_read'), icon: seen ? sf('envelope.badge') : sf('envelope.open') },
  ],
  [{ action: 'move', label: k('school_mail_move_to'), icon: sf('folder') }],
] as const;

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
            <StackedIcon name={filled} size={22} />
            <span className="subheadline lines">{t(label)}</span>
          </Pressable>
        ))}
      </div>
      <List>
        {groupsOf(mail).map((group) => (
          <Section key={group[0].action}>
            {group.map(({ action, label, icon }) => (
              <Row key={action} title={t(label)} trailing={<span className="mail-action-icon"><StackedIcon name={icon} size={20} height={ROW_HEIGHTS[icon]} /></span>} onClick={() => choose(action)} />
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
