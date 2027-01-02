import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { COMES_BACK, useListMotion } from '../../lib/listMotion';
import { isClassDay } from '../../lib/academicCalendar';
import { meetingsOn } from '../../lib/schedule';
import { useReorder } from '../../lib/reorder';
import { hhmm, startOfTaipeiDay, timeRange, useNow } from '../../lib/time';
import { Avatar } from '../../ui/Avatar';
import { HEADLINE, setLine } from '../../ui/Lines';
import { HeaderIcon, HeaderMenu } from '../../ui/controls';
import { EmptyState } from '../../ui/EmptyState';
import { Icon, sf } from '../../ui/Icon';
import { useNav } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { Page, refreshed } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SwipeRow } from '../../ui/SwipeRow';
import { usePersonDialogs } from '../classtable/menus';
import { useCodes } from '../classtable/switcher';
import { coursesOf, mayRead, penPalData, type ShownPerson } from '../classtable/tables';
import { BlockedPage } from './BlockedPage';
import { usePenPals } from './order';
import { PenPalPage } from './PenPalPage';
import { usePenPalRequests } from './requests';
import { RequestsPage } from './RequestsPage';
import './penpals.css';

const STUDENT_ID = /^[A-Z][0-9]{8}$/;

/** The app's PenPalsView. */
export default function PenPalsScreen({ embedded }: { embedded?: boolean }) {
  const { t } = useLocale();
  const nav = useNav();
  const { alert, toast } = useOverlays();
  const { penPals, move } = usePenPals();
  const { waiting } = usePenPalRequests();
  const { end } = usePersonDialogs();
  const { scan, share } = useCodes();
  const { list, row, handle } = useReorder((id, y, rows) => {
    const next = rows.find(({ middle }) => y < middle)?.id;
    if (penPals[penPals.findIndex((one) => one.id === id) + 1]?.id !== next) move(id, next);
  }, true);
  /** The pen pal whose end is in question: the app takes them out of the list until the answer. */
  const [leaving, setLeaving] = useState<string>();
  const listed = penPals.filter(({ id }) => id !== leaving);
  const left = useRef(leaving);
  const still = useListMotion(list, listed.map(({ id }) => id).join(), 'data-reorder', COMES_BACK);
  if (left.current === leaving || !listed.some(({ id }) => id === left.current)) still();
  useLayoutEffect(() => void (left.current = leaving));

  const say = (title: string) => alert({ title, buttons: [{ label: t('action_got_it'), role: 'cancel' }] });
  const requests = () => nav.push(<RequestsPage />);
  const askForStudentId = () => alert({
    title: t('pen_pal_add_by_student_id_title'),
    field: { placeholder: t('sign_in_student_id'), ascii: true },
    buttons: [
      { label: t('action_cancel'), role: 'cancel' },
      { label: t('action_send'), onSelect: (typed) => say(STUDENT_ID.test(typed.trim().toUpperCase()) ? t('pen_pal_unavailable_demo') : t('pen_pal_student_id_invalid')) },
    ],
  });
  const reset = () => alert({
    title: t('pen_pal_link_reset_confirm_title'),
    message: t('pen_pal_link_reset_confirm_message'),
    buttons: [
      { label: t('pen_pal_link_reset_confirm'), role: 'destructive', onSelect: () => say(t('demo_account_unavailable')) },
      { label: t('action_cancel'), role: 'cancel' },
    ],
  });

  return (
    <Page
      title={t('feature_pen_pals')}
      headingWidth={90}
      hidesBack={embedded}
      onRefresh={refreshed}
      trailing={
        <>
          {waiting ? <HeaderIcon icon={sf('tray', 'medium', 'large')} label={t('pen_pal_requests_title')} dot={String(waiting)} onClick={requests} /> : null}
          <HeaderMenu
            icon={sf('person.badge.plus', 'medium', 'large')}
            label={t('pen_pal_add_title')}
            sections={[{ items: [
              { label: t('pen_pal_my_code'), icon: sf('qrcode'), onSelect: share },
              { label: t('action_scan'), icon: sf('qrcode.viewfinder'), onSelect: scan },
              { label: t('pen_pal_add_by_student_id'), icon: sf('number'), onSelect: askForStudentId },
              { label: t('pen_pal_link_copy'), icon: sf('link'), onSelect: () => toast(t('pen_pal_link_copied')) },
            ] }]}
          />
          <HeaderMenu sections={[
            { items: [
              { label: t('pen_pal_requests_title'), icon: sf('tray'), onSelect: requests },
              { label: t('pen_pal_blocked_title'), icon: sf('hand.raised'), onSelect: () => nav.push(<BlockedPage />) },
            ] },
            { items: [{ label: t('pen_pal_link_reset'), icon: sf('arrow.triangle.2.circlepath'), destructive: true, onSelect: reset }] },
          ]} />
        </>
      }
      overlay={penPals.length ? null : <div className="page-empty"><EmptyState icon={sf('person.2')} title={t('pen_pal_list_empty')} /></div>}
    >
      <div ref={list} className="pen-pals">
        {listed.map((person) => (
          <div key={person.id} className="pen-pal-row" {...row(person.id)}>
            <SwipeRow trailing={[{ label: t('pen_pal_end'), icon: sf('trash'), color: 'var(--ios-red)', hard: true, onSelect: () => { setLeaving(person.id); end(person, () => setLeaving(undefined)); } }]}>
              <div className="pen-pal-inset"><PenPalCard person={person} hold={leaving ? {} : handle(person.id)} onOpen={() => nav.push(<PenPalPage id={person.id} />)} /></div>
            </SwipeRow>
          </div>
        ))}
      </div>
    </Page>
  );
}

/** The app's PenPalRow, with the class the pen pal is in, or else their next one today. */
function PenPalCard({ person, hold, onOpen }: { person: ShownPerson; hold: object; onOpen: () => void }) {
  const { t, locale } = useLocale();
  const now = useNow();
  const penPal = penPalData(person.id)!;
  const shown = useMemo(() => {
    if (!mayRead(penPal, 'classTable') || !isClassDay(startOfTaipeiDay(now), new Set())) return undefined;
    return meetingsOn(coursesOf(person.id, {}), now, locale).find(({ end, cancelled }) => !cancelled && end > now);
  }, [penPal, person.id, now, locale]);
  const time = shown && timeRange(hhmm(shown.start), hhmm(shown.end));
  const room = shown?.room;
  return (
    <Pressable
      press="card" className="pen-pal-card card" onClick={onOpen} {...hold}
      aria-label={[person.name, person.isPaused && t('a11y_pen_pal_paused'), shown?.title, shown && t('a11y_time_range', hhmm(shown.start), hhmm(shown.end)), room].filter(Boolean).join(', ')}
    >
      <Avatar name={person.fallback} studentId={person.id} size={48} />
      <span className="pen-pal-texts">
        <span className="pen-pal-line">
          <span className="headline one-line">{setLine(person.name, HEADLINE)}</span>
          {time ? <span className="subheadline digits">{time}</span> : null}
        </span>
        {shown ? (
          <span className="pen-pal-line subheadline">
            <span className="one-line" data-now={shown.start <= now ? '' : undefined}>{setLine(shown.title)}</span>
            <span className="one-line">{room && setLine(room)}</span>
          </span>
        ) : person.isPaused ? (
          <span className="pen-pal-paused subheadline"><Icon name={sf('pause.circle')} size={15} />{t('a11y_pen_pal_paused')}</span>
        ) : null}
        {shown && shown.start <= now ? (
          <span className="pen-pal-progress" style={{ ['--course' as string]: shown.color }}><i style={{ width: `${((now - shown.start) / (shown.end - shown.start)) * 100}%` }} /></span>
        ) : null}
      </span>
    </Pressable>
  );
}
