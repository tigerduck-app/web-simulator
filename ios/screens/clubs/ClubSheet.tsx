import type { ClubOccurrence } from '../../lib/clubs';
import { useLocale } from '../../lib/i18n';
import { hhmm } from '../../lib/time';
import { CopyValue, EmphasisCard, Fact } from '../../ui/detail';
import { useOverlays } from '../../ui/overlays';
import { NavStack } from '../../ui/NavStack';
import { Lines, setText, useWrap } from '../../ui/Lines';
import { Page } from '../../ui/Page';
import './clubs.css';

/** Opens the sheet of a club's activity. */
export function useOpenClub(): (club: ClubOccurrence) => void {
  const { sheet } = useOverlays();
  return (club) => sheet(<NavStack root={<ClubSheet club={club} />} />, { detents: ['medium', 'large'], flicks: true });
}

/** The app's ClubActivityDetailSheet. */
function ClubSheet({ club }: { club: ClubOccurrence }) {
  const { t } = useLocale();
  const kind = { 社課或會議: t('class_table_club_activity_type_meeting'), 活動: t('class_table_club_activity_type_event') }[club.type ?? ''] ?? club.type ?? '';
  return (
    <Page title={club.clubName} heading="none" className="club-sheet">
      <h1 ref={useWrap<HTMLHeadingElement>(club.clubName)} className="title-1 bold lines">{setText(club.clubName, undefined, true)}</h1>
      {club.name ? <p className="club-activity secondary">{club.name}</p> : null}
      <i className="detail-color" style={{ background: club.color }} />
      <div className="detail-cards">
        <CopyValue label={t('class_table_club_location_label')} value={club.location} hint={t('class_table_copy_location')} toast={t('class_table_location_copied')} holds>
          <EmphasisCard label={t('class_table_club_location_label')} value={club.location || '—'} />
        </CopyValue>
        <EmphasisCard label={t('class_table_club_time_label')} value={`${hhmm(club.start)}–${hhmm(club.end)}`} spoken={t('a11y_time_range', hhmm(club.start), hhmm(club.end))} />
      </div>
      <Fact label={t('class_table_club_activity_type_label')} value={kind} />
      {club.content ? <Lines className="club-content">{club.content}</Lines> : null}
    </Page>
  );
}
