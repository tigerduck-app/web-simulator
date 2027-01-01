import { useLocale } from '../../lib/i18n';
import { listDate, spokenListDate } from '../../lib/time';
import { Avatar } from '../../ui/Avatar';
import { EmptyState } from '../../ui/EmptyState';
import { Icon, sf } from '../../ui/Icon';
import { Section } from '../../ui/list';
import { NavStack } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { Page, refreshed } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { usePenPalBlocks } from './blocks';
import { ReportPage } from './ReportPage';
import { usePenPalRequests, type PenPalRequest } from './requests';
import { StudentRow, Students } from './StudentRow';

/** The app's PenPalRequestsView. The demo account may refuse and withdraw, but accepts nobody. */
export function RequestsPage() {
  const { t, locale } = useLocale();
  const { alert, menu, sheet } = useOverlays();
  const { received, sent, drop } = usePenPalRequests();
  const { block } = usePenPalBlocks();
  const refuseAndBlock = ({ studentId, name }: PenPalRequest) => {
    block(studentId, name);
    drop(studentId);
  };

  const accept = () => alert({ title: t('demo_account_unavailable'), buttons: [{ label: t('action_got_it'), role: 'cancel' }] });
  const report = ({ studentId, name }: PenPalRequest) => sheet(<NavStack root={<ReportPage studentId={studentId} name={name} />} />);
  const more = t('action_more_actions');
  /** Who asked or was asked, and since when. */
  const spoken = ({ name, studentId, date, withdrawn }: PenPalRequest) => [name, studentId, withdrawn ? t('pen_pal_request_withdrawn') : spokenListDate(date, locale)].filter(Boolean).join(', ');

  return (
    <Page
      title={t('pen_pal_requests_title')}
      hidesBack
      onRefresh={refreshed}
      overlay={received.length || sent.length ? null : <div className="page-empty"><EmptyState icon={sf('tray')} title={t('pen_pal_requests_empty')} /></div>}
    >
      <Students ids={[...received, ...sent].map(({ studentId }) => studentId)}>
        {received.length ? (
          <Section header={t('pen_pal_requests_received')}>
            {received.map((request) => (
              <div key={request.studentId} className="list-row request" data-item={request.studentId}>
                <div className="request-who" role="group" aria-label={spoken(request)}>
                  <Avatar name={request.name} studentId={request.studentId} size={44} />
                  <span>
                    <span className="headline">{request.name ?? request.studentId}</span>
                    {request.name ? <span className="subheadline digits">{request.studentId}</span> : null}
                  </span>
                  <span className="footnote digits">{request.withdrawn ? t('pen_pal_request_withdrawn') : listDate(request.date)}</span>
                  {request.withdrawn ? (
                    <Pressable
                      className="request-circle" aria-label={more} aria-haspopup="menu"
                      onClick={(event) => menu(event.currentTarget, [{ items: [
                        { label: t('pen_pal_request_clear'), icon: sf('xmark'), onSelect: () => drop(request.studentId) },
                        { label: t('pen_pal_report'), icon: sf('flag'), onSelect: () => report(request) },
                        { label: t('pen_pal_block'), icon: sf('hand.raised'), destructive: true, onSelect: () => refuseAndBlock(request) },
                      ] }], 'text')}
                    ><Icon name={sf('ellipsis')} size={17} /></Pressable>
                  ) : null}
                </div>
                {request.withdrawn ? null : (
                  <div className="request-answers">
                    <Pressable className="request-accept" onClick={accept}><span className="headline">{t('pen_pal_accept')}</span></Pressable>
                    <span className="request-refuse">
                      <Pressable onClick={() => drop(request.studentId)}><span className="body">{t('pen_pal_refuse')}</span></Pressable>
                      <i />
                      <Pressable
                        aria-label={more} aria-haspopup="menu"
                        onClick={(event) => menu(event.currentTarget, [{ items: [{ label: t('pen_pal_refuse_and_block'), icon: sf('hand.raised'), destructive: true, onSelect: () => refuseAndBlock(request) }] }], 'text')}
                      ><Icon name={sf('chevron.down', 'semibold')} size={13} /></Pressable>
                    </span>
                    <Pressable className="request-circle" aria-label={t('pen_pal_report')} onClick={() => report(request)}><Icon name={sf('flag')} size={17} /></Pressable>
                  </div>
                )}
              </div>
            ))}
          </Section>
        ) : null}
        {sent.length ? (
          <Section header={t('pen_pal_requests_sent')}>
            {sent.map((request) => (
              <StudentRow key={request.studentId} studentId={request.studentId} name={request.name} note={listDate(request.date)} label={spoken(request)} action={t('pen_pal_request_withdraw')} onAction={() => drop(request.studentId)} />
            ))}
          </Section>
        ) : null}
      </Students>
    </Page>
  );
}
