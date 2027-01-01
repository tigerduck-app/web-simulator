import { useLayoutEffect, useRef } from 'react';
import { useLocale } from '../../lib/i18n';
import { listDate, spokenListDate } from '../../lib/time';
import { useListMotion, DEFAULT } from '../../lib/listMotion';
import { Avatar } from '../../ui/Avatar';
import { EmptyState } from '../../ui/EmptyState';
import { Icon, sf } from '../../ui/Icon';
import { List, Section } from '../../ui/list';
import { NavStack } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { ReportPage } from './ReportPage';
import { usePenPalRequests, type PenPalRequest } from './requests';
import './penpals.css';

/** The app's PenPalRequestsView. The demo account may refuse and withdraw, but accepts nobody. */
export function RequestsPage() {
  const { t, locale } = useLocale();
  const { alert, menu, sheet } = useOverlays();
  const { received, sent, drop } = usePenPalRequests();
  const box = useRef<HTMLDivElement>(null);
  // iOS begins the line under a row where its first text does, and the letters in a picture are one.
  useLayoutEffect(() => {
    const text = document.createRange();
    for (const row of box.current!.querySelectorAll<HTMLElement>('.list-row')) {
      const avatar = row.querySelector('.avatar')!;
      text.selectNodeContents(avatar.querySelector('.sf') ? avatar.nextElementSibling! : avatar);
      const { left, width } = row.getBoundingClientRect();
      row.style.setProperty('--line', `${((text.getBoundingClientRect().left - left) * row.offsetWidth) / width}px`);
    }
  }, [received, sent, locale]);
  useListMotion(box, [...received, ...sent].map(({ studentId }) => studentId).join(), 'data-item', DEFAULT);

  const accept = () => alert({ title: t('pen_pal_unavailable_demo'), buttons: [{ label: t('action_got_it'), role: 'cancel' }] });
  const report = ({ studentId, name }: PenPalRequest) => sheet(<NavStack root={<ReportPage studentId={studentId} name={name} />} />);
  const more = t('action_more_actions');
  /** Who asked or was asked, and since when. */
  const spoken = ({ name, studentId, date, withdrawn }: PenPalRequest) => [name, studentId, withdrawn ? t('pen_pal_request_withdrawn') : spokenListDate(date, locale)].filter(Boolean).join(', ');

  return (
    <Page
      title={t('pen_pal_requests_title')}
      hidesBack
      overlay={received.length || sent.length ? null : <div className="page-empty"><EmptyState icon={sf('tray')} title={t('pen_pal_requests_empty')} /></div>}
    >
      <div ref={box} className="requests">
        <List>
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
                          { label: t('pen_pal_block'), icon: sf('hand.raised'), destructive: true, onSelect: () => drop(request.studentId) },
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
                          onClick={(event) => menu(event.currentTarget, [{ items: [{ label: t('pen_pal_refuse_and_block'), icon: sf('hand.raised'), destructive: true, onSelect: () => drop(request.studentId) }] }], 'text')}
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
                <div key={request.studentId} className="list-row request-sent" data-item={request.studentId}>
                  <Avatar name={request.name} studentId={request.studentId} size={44} />
                  <span role="group" aria-label={spoken(request)}>
                    <span>{request.name ?? request.studentId}</span>
                    <span className="footnote digits">{request.name ? `${request.studentId} · ` : ''}{listDate(request.date)}</span>
                  </span>
                  <Pressable className="small-button bordered subheadline" onClick={() => drop(request.studentId)}>{t('pen_pal_request_withdraw')}</Pressable>
                </div>
              ))}
            </Section>
          ) : null}
        </List>
      </div>
    </Page>
  );
}
